#!/usr/bin/env python3
"""Kerrytown Night Run: offline image-asset pipeline (Gemini image model).

Subcommands
  preview     Print the plan, every prompt and the estimated cost. No key, no network,
              no third-party imports.
  generate    Ask for the API key (hidden), call the model once per pending asset and keep
              the raw images. Resumable, capped, retries 429/5xx.
  process     Turn raw images into the shipped game PNGs (Pillow). No network.
  provenance  Print the provenance record.

Only the standard library is imported at module load. google-genai is imported inside
`generate`; Pillow inside `process` (and in `generate` only when an asset has reference
images). See README.md next to this file.
"""
from __future__ import annotations

import argparse
import base64
import datetime as _dt
import getpass
import hashlib
import json
import os
import random
import re
import struct
import sys
import time
from decimal import Decimal
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent


def find_repo_root(start: Path = TOOL_DIR) -> Path:
    for p in (start, *start.parents):
        if (p / "Web").is_dir() and (p / "Assets").is_dir():
            return p
    return start.parents[2]  # <repo>/Assets/Tools/night-run-assets


REPO_ROOT = find_repo_root()
DEFAULT_MANIFEST = TOOL_DIR / "manifest.json"
DEFAULT_RAW_DIR = TOOL_DIR / "raw"
DEFAULT_STATE = TOOL_DIR / "state.json"
DEFAULT_OUT_DIR = REPO_ROOT / "Web" / "assets" / "night-run"
PROVENANCE_NAME = "PROVENANCE.json"

ALLOWED_SIZES = ("1K", "2K", "4K", "8K")
ALLOWED_ASPECTS = ("1:1", "1:4", "1:8", "2:3", "3:2", "3:4", "4:1", "4:3", "4:5", "5:4",
                   "8:1", "9:16", "16:9", "21:9")
ALLOWED_BACKGROUNDS = ("TRANSPARENT", "OPAQUE")
MAX_ATTEMPTS = 3
BACKOFF_BASE_S = 4.0
ALPHA_TRIM_THRESHOLD = 8
DEFAULT_PAD = 0.03
DEFAULT_TILE_BAND = 0.08

EXIT_OK, EXIT_FAILED, EXIT_USAGE, EXIT_SDK, EXIT_INTERRUPTED = 0, 1, 2, 3, 130


class UsageError(Exception):
    """Bad arguments or manifest; nothing was sent."""


class SDKError(Exception):
    """The installed SDK is missing or rejected a request field; nothing was sent."""


class NoImageError(Exception):
    """The model answered but returned no image part (not retried)."""


# --------------------------------------------------------------------------- utilities

def utc_now() -> str:
    return _dt.datetime.now(_dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json(path: Path, default):
    if not path.exists():
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_bytes_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def write_json_atomic(path: Path, obj) -> None:
    write_bytes_atomic(path, (json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))


def show_path(path: Path) -> str:
    """Repo-relative POSIX path when inside the repo, else absolute."""
    path = Path(path).resolve()
    try:
        return path.relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return str(path)


def resolve_ref(p: str) -> Path:
    q = Path(p).expanduser()
    return q if q.is_absolute() else (REPO_ROOT / q)


def png_info(data: bytes) -> dict | None:
    """Stdlib PNG header/chunk scan: size, colour type, alpha, C2PA (caBX) chunk."""
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return None
    pos, info, types = 8, {}, []
    while pos + 8 <= len(data):
        length, ctype = struct.unpack(">I4s", data[pos:pos + 8])
        ctype = ctype.decode("latin-1")
        types.append(ctype)
        if ctype == "IHDR":
            w, h, depth, color = struct.unpack(">IIBB", data[pos + 8:pos + 18])
            info.update(width=w, height=h, bit_depth=depth, color_type=color)
        pos += 12 + length
        if ctype == "IEND":
            break
    info["has_alpha"] = info.get("color_type") in (4, 6) or "tRNS" in types
    info["c2pa_manifest_chunk_found"] = "caBX" in types
    info["ancillary_chunks"] = sorted({t for t in types if t[0].islower()})
    return info


def sniff_mime(data: bytes) -> str | None:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


EXT_FOR_MIME = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}

_KEY_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z_\-]{20,}"),                      # Google API key shape
    re.compile(r"(?i)((?:api[_-]?key|key|x-goog-api-key)[\"']?\s*[=:]\s*[\"']?)[^\s&\"',}]+"),
)


def scrub(text: str, key: str | None) -> str:
    """Remove the API key (and anything shaped like one) from text before it is shown or stored."""
    text = str(text)
    if key:
        text = text.replace(key, "[REDACTED]")
        k = key.strip()
        if k and k != key:
            text = text.replace(k, "[REDACTED]")
    text = _KEY_PATTERNS[0].sub("[REDACTED]", text)
    text = _KEY_PATTERNS[1].sub(lambda m: m.group(1) + "[REDACTED]", text)
    return text


# --------------------------------------------------------------------------- manifest

def load_manifest(path: Path) -> dict:
    m = load_json(path, None)
    if m is None:
        raise UsageError(f"manifest not found: {path}")
    seen = set()
    sets = m.get("sets", {})
    for a in m["assets"]:
        aid = a["id"]
        if aid in seen:
            raise UsageError(f"manifest: duplicate asset id {aid!r}")
        seen.add(aid)
        if a["size"] not in ALLOWED_SIZES:
            raise UsageError(f"manifest: {aid}: size {a['size']!r} not in {ALLOWED_SIZES}")
        if a["aspect"] not in ALLOWED_ASPECTS:
            raise UsageError(f"manifest: {aid}: aspect {a['aspect']!r} not in {ALLOWED_ASPECTS}")
        if a["background"] not in ALLOWED_BACKGROUNDS:
            raise UsageError(f"manifest: {aid}: background {a['background']!r} not in {ALLOWED_BACKGROUNDS}")
        if a["size"] not in m["pricing"]["per_output_image"]:
            raise UsageError(f"manifest: no price for size {a['size']}")
        for s in a.get("sets", []):
            if s not in sets:
                raise UsageError(f"manifest: {aid}: unknown set {s!r}")
        tw, th = a["target"]
        aw, ah = (int(x) for x in a["aspect"].split(":"))
        if abs(tw / th - aw / ah) > 0.02 * (aw / ah):
            raise UsageError(f"manifest: {aid}: target {tw}x{th} does not match aspect {a['aspect']}")
        if a.get("tile") not in (None, "x"):
            raise UsageError(f"manifest: {aid}: tile must be null or \"x\"")
        a.setdefault("references", [])
    return m


def compose_prompt(manifest: dict, asset: dict) -> str:
    suffix = manifest.get("prompt_suffix", "").strip()
    return asset["prompt"].strip() + ((" " + suffix) if suffix else "")


def split_ids(values) -> list[str]:
    out = []
    for v in values or []:
        out.extend(x.strip() for x in v.split(",") if x.strip())
    return out


def select_assets(manifest: dict, only, set_name, extra_ids=(), default_all=True) -> list[dict]:
    by_id = {a["id"]: a for a in manifest["assets"]}
    wanted: set[str] = set()
    ids = split_ids(only)
    unknown = [i for i in ids + list(extra_ids) if i not in by_id]
    if unknown:
        raise UsageError(f"unknown asset id(s): {', '.join(unknown)}. Known: {', '.join(by_id)}")
    wanted.update(ids)
    wanted.update(extra_ids)
    if set_name:
        if set_name not in manifest.get("sets", {}):
            raise UsageError(f"unknown set {set_name!r}. Known: {', '.join(manifest.get('sets', {}))}")
        wanted.update(a["id"] for a in manifest["assets"] if set_name in a.get("sets", []))
    if not ids and not set_name and not extra_ids:
        if not default_all:
            raise UsageError("choose what to generate: --set NAME, --only ID[,ID] or --force ID")
        wanted = set(by_id)
    return [a for a in manifest["assets"] if a["id"] in wanted]


def price(manifest: dict, size: str) -> Decimal:
    return Decimal(manifest["pricing"]["per_output_image"][size])


# --------------------------------------------------------------------------- paths / state

class Paths:
    def __init__(self, args):
        self.manifest = Path(args.manifest).resolve()
        self.raw_dir = Path(args.raw_dir).resolve()
        self.out_dir = Path(args.out_dir).resolve()
        self.state = Path(args.state).resolve()
        self.provenance = Path(args.provenance).resolve() if args.provenance else self.out_dir / PROVENANCE_NAME

    def out_path(self, asset: dict) -> Path:
        return self.out_dir / Path(asset["out"]).name


def load_state(path: Path) -> dict:
    st = load_json(path, None) or {}
    st.setdefault("schema", "nightrun-assets-state/1")
    st.setdefault("assets", {})
    return st


def load_provenance(path: Path, manifest: dict) -> dict:
    pv = load_json(path, None) or {}
    pv.setdefault("schema", "nightrun-assets-provenance/1")
    pv.setdefault("event", manifest.get("event"))
    pv.setdefault("generator", "Assets/Tools/night-run-assets/nightrun_assets.py")
    pv["content_credentials"] = manifest.get("content_credentials")
    pv.setdefault("assets", {})
    return pv


def save_provenance(path: Path, pv: dict, manifest: dict) -> None:
    order = [a["id"] for a in manifest["assets"]]
    assets = pv.get("assets", {})
    pv["assets"] = {k: assets[k] for k in sorted(assets, key=lambda k: (order.index(k) if k in order else 1 << 30, k))}
    pv["updated_at"] = utc_now()
    write_json_atomic(path, pv)


def raw_status(state: dict, raw_dir: Path, aid: str) -> tuple[bool, str]:
    rec = state["assets"].get(aid)
    if not rec:
        return False, "missing"
    if rec.get("status") != "complete":
        err = rec.get("last_error", "")
        return False, f"failed ({err[:80]})" if err else rec.get("status", "missing")
    p = raw_dir / rec.get("raw_file", "")
    if not p.is_file():
        return False, "missing (raw file gone)"
    if sha256_file(p) != rec.get("raw_sha256"):
        return False, "stale (raw sha256 mismatch)"
    return True, "done"


# --------------------------------------------------------------------------- plan / preview

def print_plan(manifest, paths, assets, state, cap, force=(), label="") -> list[dict]:
    model = manifest["model"]
    print("Kerrytown Night Run asset pipeline: plan")
    print(f"  model:        {model}  (API {manifest.get('api_version', 'v1beta')}, "
          f"timeout {manifest.get('timeout_seconds', 300)} s)")
    print(f"  request cap:  {cap} model calls per run (--cap N)")
    print(f"  manifest:     {show_path(paths.manifest)}")
    print(f"  raw dir:      {show_path(paths.raw_dir)}")
    print(f"  state file:   {show_path(paths.state)}")
    print(f"  output dir:   {show_path(paths.out_dir)}")
    print(f"  provenance:   {show_path(paths.provenance)}")
    print(f"  selection:    {label} ({len(assets)} asset{'s' if len(assets) != 1 else ''})")
    print()
    pending = []
    for i, a in enumerate(assets, 1):
        done, why = raw_status(state, paths.raw_dir, a["id"])
        forced = a["id"] in force
        will_run = forced or not done
        if will_run:
            pending.append(a)
        status = ("FORCED regenerate" if forced and done else why) + ("" if will_run else " -> skip")
        tw, th = a["target"]
        mode = "RGBA" if a["background"] == "TRANSPARENT" else "RGB"
        print(f"[{i}/{len(assets)}] {a['id']}  status: {status}")
        print(f"  purpose:    {a['purpose']}")
        print(f"  request:    size {a['size']}, aspect {a['aspect']}, background {a['background']}"
              f"  (${price(manifest, a['size'])} per image)")
        print(f"  output:     {show_path(paths.out_path(a))}  ->  {tw}x{th} {mode}"
              f"{', seamless tile x' if a.get('tile') == 'x' else ''}")
        print(f"  sets:       {', '.join(a.get('sets', [])) or '-'}")
        refs = a.get("references") or []
        print(f"  references: {', '.join(refs) if refs else 'none'}")
        prompt = compose_prompt(manifest, a)
        print(f"  prompt (exact, {len(prompt)} chars):")
        print("    " + prompt)
        print()

    by_size: dict[str, int] = {}
    for a in pending:
        by_size[a["size"]] = by_size.get(a["size"], 0) + 1
    total = sum((price(manifest, s) * n for s, n in by_size.items()), Decimal("0"))
    pr = manifest["pricing"]
    print("Summary")
    print(f"  assets selected:          {len(assets)}")
    print(f"  already done (skipped):   {len(assets) - len(pending)}")
    over = len(pending) > cap
    print(f"  requests this run:        {len(pending)}  (cap {cap}: {'OVER CAP, generate will refuse' if over else 'ok'})")
    print("  estimated cost:")
    for s in ALLOWED_SIZES:
        if s in by_size:
            print(f"    {by_size[s]:>3} x {s} @ ${price(manifest, s)} = ${price(manifest, s) * by_size[s]}")
    print(f"    total: ${total} {pr.get('currency', 'USD')}")
    print(f"  Estimate = sum of per-output-image prices, standard paid tier, prices as of {pr.get('as_of')}"
          f" ({pr.get('url')}). Input tokens (${pr.get('input_per_million_tokens')} per 1M) are excluded."
          f" Retries after 429/5xx errors (up to {MAX_ATTEMPTS} attempts per asset, never more than the cap"
          f" in total) and forced regenerations can add cost.")
    return pending


def cmd_preview(args, paths) -> int:
    manifest = load_manifest(paths.manifest)
    assets = select_assets(manifest, args.only, args.set, default_all=True)
    state = load_state(paths.state)
    cap = args.cap if args.cap is not None else manifest.get("request_cap", 24)
    label = f"set {args.set!r}" if args.set else (f"--only {','.join(split_ids(args.only))}" if args.only else "all assets")
    print("PREVIEW: no credentials, no network.\n")
    print_plan(manifest, paths, assets, state, cap, label=label)
    return EXIT_OK


# --------------------------------------------------------------------------- SDK seams

def default_load_types():
    try:
        from google.genai import types  # noqa: WPS433 (lazy on purpose)
    except ImportError as e:
        raise SDKError(
            "google-genai is not installed. Run generate with:\n"
            '  uv run --with "google-genai>=3.9" --with pillow python '
            "Assets/Tools/night-run-assets/nightrun_assets.py generate ...") from e
    return types


def default_client_factory(api_key: str, http_options):
    from google import genai
    return genai.Client(api_key=api_key, http_options=http_options)


def sdk_version() -> str | None:
    mod = sys.modules.get("google.genai")
    return getattr(mod, "__version__", None) if mod else None


def construct_sdk(types, cls_name: str, kwargs: dict):
    """Build an SDK config object; if a field is rejected (or silently dropped), say exactly which."""
    cls = getattr(types, cls_name, None)
    report = ("This field name comes from the Dec 2026 docs and could not be checked against a"
              " live SDK when this tool was written. Nothing was sent and transparency was NOT dropped."
              " Please report this message (field, value, SDK version {ver}) so the tool can be fixed.")
    if cls is None:
        raise SDKError(f"google.genai.types has no class {cls_name!r}. " + report.format(ver=sdk_version()))
    for name, value in kwargs.items():
        try:
            obj = cls(**{name: value})
        except Exception as e:  # pydantic ValidationError, TypeError, ...
            first = str(e).strip().splitlines()[0] if str(e).strip() else type(e).__name__
            raise SDKError(f"The installed google-genai SDK rejected field types.{cls_name}.{name}={value!r}"
                           f" ({type(e).__name__}: {first}). " + report.format(ver=sdk_version())) from None
        if getattr(obj, name, None) is None:
            raise SDKError(f"The installed google-genai SDK accepted but dropped field types.{cls_name}.{name}"
                           f"={value!r} (it reads back as None). " + report.format(ver=sdk_version()))
    try:
        return cls(**kwargs)
    except Exception as e:
        raise SDKError(f"The installed google-genai SDK rejected types.{cls_name}({', '.join(kwargs)}) together"
                       f" ({type(e).__name__}). " + report.format(ver=sdk_version())) from None


def build_request(types, asset: dict):
    image_kwargs = {"aspect_ratio": asset["aspect"], "image_size": asset["size"]}
    if asset["background"] == "TRANSPARENT":
        image_kwargs["background"] = "TRANSPARENT"
    # OPAQUE: the field is omitted (opaque is the model default; only TRANSPARENT is documented).
    image_config = construct_sdk(types, "ImageConfig", image_kwargs)
    cfg_kwargs = {"response_modalities": ["TEXT", "IMAGE"], "image_config": image_config}
    config = construct_sdk(types, "GenerateContentConfig", cfg_kwargs)
    record = {"response_modalities": ["TEXT", "IMAGE"], "image_config": image_kwargs,
              "manifest_background": asset["background"]}
    if asset["background"] != "TRANSPARENT":
        record["note"] = "background field omitted for OPAQUE (model default)"
    return config, record


def build_http_options(types, manifest: dict):
    timeout_ms = int(manifest.get("timeout_seconds", 300)) * 1000
    kwargs = {"api_version": manifest.get("api_version", "v1beta"), "timeout": timeout_ms}
    return construct_sdk(types, "HttpOptions", kwargs), kwargs


def error_code(e: BaseException):
    for attr in ("code", "status_code"):
        v = getattr(e, attr, None)
        if isinstance(v, int):
            return v
    resp = getattr(e, "response", None)
    v = getattr(resp, "status_code", None)
    return v if isinstance(v, int) else None


def is_transient(e: BaseException) -> bool:
    code = error_code(e)
    if code is not None:
        return code == 429 or 500 <= code <= 599
    name = type(e).__name__
    return any(s in name for s in ("Timeout", "ConnectError", "RemoteProtocolError", "ReadError"))


def extract_image(response) -> tuple[bytes, str, dict]:
    parts = []
    for c in getattr(response, "candidates", None) or []:
        content = getattr(c, "content", None)
        parts.extend(getattr(content, "parts", None) or [])
    if not parts:
        parts = list(getattr(response, "parts", None) or [])
    images, texts, thoughts = [], [], 0
    for p in parts:
        if getattr(p, "thought", False):
            thoughts += 1
            continue
        inline = getattr(p, "inline_data", None)
        data = getattr(inline, "data", None) if inline is not None else None
        if data:
            if isinstance(data, str):
                data = base64.b64decode(data)
            mime = sniff_mime(data) or getattr(inline, "mime_type", None) or "application/octet-stream"
            images.append((bytes(data), mime))
        elif getattr(p, "text", None):
            texts.append(p.text)
    if not images:
        finish = [str(getattr(c, "finish_reason", None)) for c in getattr(response, "candidates", None) or []]
        feedback = getattr(response, "prompt_feedback", None)
        raise NoImageError(f"no image in response (finish_reason={finish}, prompt_feedback={feedback},"
                           f" text={' '.join(texts)[:300]!r})")
    data, mime = images[0]
    return data, mime, {"images_in_response": len(images), "thought_parts_skipped": thoughts,
                        "text_parts": [t[:500] for t in texts]}


def usage_dict(response) -> dict | None:
    u = getattr(response, "usage_metadata", None)
    if u is None:
        return None
    out = {}
    for k in ("prompt_token_count", "candidates_token_count", "thoughts_token_count", "total_token_count"):
        v = getattr(u, k, None)
        if isinstance(v, int):
            out[k] = v
    return out or None


def load_references(asset: dict):
    """Returns (PIL images, provenance records). Pillow is imported only if there are references."""
    refs = asset.get("references") or []
    if not refs:
        return [], []
    try:
        from PIL import Image
    except ImportError as e:
        raise SDKError(f"{asset['id']} has reference images, which need Pillow (--with pillow).") from e
    images, records = [], []
    for r in refs:
        p = resolve_ref(r)
        if not p.is_file():
            raise UsageError(f"{asset['id']}: reference image not found: {r}")
        im = Image.open(p)
        im.load()
        images.append(im)
        records.append({"path": show_path(p), "sha256": sha256_file(p), "bytes": p.stat().st_size,
                        "size": list(im.size), "mode": im.mode})
    return images, records


# --------------------------------------------------------------------------- generate


def read_key(key_file=None) -> str:
    """The API key: from a private file the owner wrote themselves (--key-file; never echoed, logged or copied), else
    asked for with hidden input. Kept only in the caller's local variable."""
    if key_file:
        path = Path(key_file).expanduser()
        mode = path.stat().st_mode & 0o777
        if mode & 0o077:
            raise SystemExit(f"{path} is readable by others (mode {oct(mode)}): chmod 600 it first")
        key = path.read_text(encoding="utf-8").strip()
        if not key:
            raise SystemExit(f"{path} is empty")
        return key
    return getpass.getpass("Gemini API key (hidden): ")

def cmd_generate(args, paths, *, client_factory=None, load_types=None, sleep=None, input_fn=None) -> int:
    client_factory = client_factory or default_client_factory
    load_types = load_types or default_load_types
    sleep = sleep or time.sleep
    input_fn = input_fn or input

    manifest = load_manifest(paths.manifest)
    force = split_ids(args.force)
    assets = select_assets(manifest, args.only, args.set, extra_ids=force, default_all=False)
    state = load_state(paths.state)
    cap = args.cap if args.cap is not None else manifest.get("request_cap", 24)
    label = " + ".join(x for x in (
        f"set {args.set!r}" if args.set else "",
        f"--only {','.join(split_ids(args.only))}" if args.only else "",
        f"--force {','.join(force)}" if force else "") if x)

    pending = print_plan(manifest, paths, assets, state, cap, force=set(force), label=label)
    print()
    if not pending:
        print("Nothing to generate: every selected asset is already done. (--force ID to regenerate one.)")
        return EXIT_OK
    if len(pending) > cap:
        print(f"REFUSED: this run needs {len(pending)} requests but the cap is {cap}. Nothing was sent and no key"
              f" was asked for. Narrow the selection (--only/--set) or raise the cap (--cap N).", file=sys.stderr)
        return EXIT_USAGE
    if not args.yes:
        try:
            answer = input_fn(f"Proceed with {len(pending)} request(s)? [y/N] ")
        except EOFError:
            answer = ""
        if answer.strip().lower() not in ("y", "yes"):
            print("Aborted: nothing was sent.")
            return EXIT_FAILED

    # Everything that can fail without the key is checked before asking for it.
    types = load_types()
    requests = {a["id"]: build_request(types, a) for a in pending}
    http_options, http_record = build_http_options(types, manifest)
    references = {a["id"]: load_references(a) for a in pending}

    key = read_key(getattr(args, "key_file", None))
    try:
        if not key or not key.strip():
            print("No key entered: nothing was sent.", file=sys.stderr)
            return EXIT_USAGE
        try:
            client = client_factory(key, http_options)
        except Exception as e:
            print(f"Could not create the client: {type(e).__name__}: {scrub(e, key)}", file=sys.stderr)
            return EXIT_FAILED
        return _generate_loop(manifest, paths, pending, state, cap, client, requests, http_record,
                              references, sleep, lambda s: scrub(s, key))
    except Exception as e:  # never let a traceback (which could quote the key) reach the terminal
        print(f"generate stopped: {type(e).__name__}: {scrub(e, key)}. Finished assets are saved;"
              " re-run to resume.", file=sys.stderr)
        return EXIT_FAILED
    finally:
        key = None  # noqa: F841 (drop the only reference we hold)


def _generate_loop(manifest, paths, pending, state, cap, client, requests, http_record, references,
                   sleep, clean) -> int:
    model = manifest["model"]
    provenance = load_provenance(paths.provenance, manifest)
    calls, ok, failed, not_attempted = 0, [], [], []
    try:
        for idx, a in enumerate(pending, 1):
            aid = a["id"]
            if calls >= cap:
                not_attempted.append(aid)
                continue
            config, config_record = requests[aid]
            ref_images, ref_records = references[aid]
            prompt = compose_prompt(manifest, a)
            print(f"[{idx}/{len(pending)}] {aid}: requesting {a['size']} {a['aspect']} {a['background']} ...", flush=True)
            attempts, response, result, error = 0, None, None, None
            while attempts < MAX_ATTEMPTS and calls < cap:
                attempts += 1
                calls += 1
                try:
                    response = client.models.generate_content(model=model, contents=[prompt, *ref_images],
                                                              config=config)
                    result = extract_image(response)
                    error = None
                    break
                except NoImageError as e:
                    error = e
                    break
                except Exception as e:  # SDK / transport errors
                    error = e
                    if is_transient(e) and attempts < MAX_ATTEMPTS and calls < cap:
                        delay = BACKOFF_BASE_S * (2 ** (attempts - 1)) + random.uniform(0, 1)
                        print(f"    transient error ({error_code(e) or type(e).__name__}); retry"
                              f" {attempts + 1}/{MAX_ATTEMPTS} in {delay:.0f} s", flush=True)
                        sleep(delay)
                        continue
                    break
            prev = state["assets"].get(aid, {})
            if result is None:
                msg = clean(f"{type(error).__name__}: {error}")[:800] if error else "cap reached before a successful call"
                prev_ok, _ = raw_status(state, paths.raw_dir, aid)
                rec = dict(prev) if prev_ok else {"status": "failed"}
                rec.update(last_error=msg, last_attempts=attempts, updated_at=utc_now())
                state["assets"][aid] = rec
                write_json_atomic(paths.state, state)
                failed.append(aid)
                print(f"    FAILED after {attempts} attempt(s): {msg}" +
                      ("  (previous raw kept)" if prev_ok else ""), flush=True)
                continue

            data, mime, extra = result
            raw_path = paths.raw_dir / f"{aid}{EXT_FOR_MIME.get(mime, '.bin')}"
            write_bytes_atomic(raw_path, data)
            digest = sha256_bytes(data)
            info = png_info(data) or {}
            now = utc_now()
            state["assets"][aid] = {"status": "complete", "raw_file": raw_path.name, "raw_sha256": digest,
                                    "mime_type": mime, "attempts": attempts, "completed_at": now, "updated_at": now}
            write_json_atomic(paths.state, state)
            warnings = []
            if a["background"] == "TRANSPARENT" and info and not info.get("has_alpha"):
                warnings.append("requested TRANSPARENT but the returned PNG has no alpha channel")
            elif a["background"] == "TRANSPARENT" and mime != "image/png":
                warnings.append(f"requested TRANSPARENT but the model returned {mime} (no alpha)")
            provenance["assets"][aid] = {
                "id": aid,
                "generation": {
                    "model": model,
                    "model_version": getattr(response, "model_version", None),
                    "response_id": getattr(response, "response_id", None),
                    "sdk": {"package": "google-genai", "version": sdk_version()},
                    "http_options": http_record,
                    "request_config": config_record,
                    "prompt": prompt,
                    "references": ref_records,
                    "generated_at": now,
                    "attempts": attempts,
                    "raw": {"file": show_path(raw_path), "sha256": digest, "bytes": len(data), "mime_type": mime,
                            "width": info.get("width"), "height": info.get("height"),
                            "has_alpha": info.get("has_alpha"),
                            "c2pa_manifest_chunk_found": info.get("c2pa_manifest_chunk_found")},
                    "response": {**extra, "text_parts": [clean(t) for t in extra["text_parts"]]},
                    "usage": usage_dict(response),
                    "estimated_cost_usd": str(price(manifest, a["size"])),
                    "warnings": warnings,
                },
                "processing": None,
                "shipped": None,
                "content_credentials": manifest.get("content_credentials"),
            }
            save_provenance(paths.provenance, provenance, manifest)
            ok.append(aid)
            dims = f"{info.get('width')}x{info.get('height')}" if info else mime
            print(f"    ok: {show_path(raw_path)} ({dims}, {len(data)} bytes, sha256 {digest[:12]}...)"
                  + "".join(f"\n    WARNING: {w}" for w in warnings), flush=True)
    except KeyboardInterrupt:
        print("\nInterrupted. Finished assets are saved; re-run the same command to resume.", file=sys.stderr)
        return EXIT_INTERRUPTED

    print()
    print(f"Done: {len(ok)} generated, {len(failed)} failed, {len(not_attempted)} not attempted (cap), "
          f"{calls} model call(s) made.")
    if failed:
        print(f"  failed: {', '.join(failed)}  (re-run the same command to retry only these)")
    if not_attempted:
        print(f"  not attempted (cap {cap} reached): {', '.join(not_attempted)}")
    print(f"  state: {show_path(paths.state)}   provenance: {show_path(paths.provenance)}")
    return EXIT_OK if not failed and not not_attempted else EXIT_FAILED


# --------------------------------------------------------------------------- process

def _col_mad(ImageChops, ImageStat, im, x1: int, x2: int) -> float:
    h = im.height
    d = ImageChops.difference(im.crop((x1, 0, x1 + 1, h)), im.crop((x2, 0, x2 + 1, h)))
    m = ImageStat.Stat(d).mean
    return sum(m) / len(m)


def process_one(asset: dict, raw_path: Path, out_path: Path) -> tuple[dict, list[str], dict]:
    from PIL import Image, ImageChops, ImageStat

    steps, warnings = [], []
    tw, th = asset["target"]
    transparent = asset["background"] == "TRANSPARENT"
    im = Image.open(raw_path)
    im.load()
    steps.append({"step": "load", "file": show_path(raw_path), "format": im.format, "mode": im.mode,
                  "size": list(im.size), "sha256": sha256_file(raw_path)})

    has_alpha = im.mode in ("RGBA", "LA", "PA", "RGBa", "La") or "transparency" in im.info
    if transparent:
        src_mode = im.mode
        im = im.convert("RGBA")
        lo, hi = im.getchannel("A").getextrema()
        steps.append({"step": "convert", "to": "RGBA", "from": src_mode, "source_has_alpha": has_alpha,
                      "alpha_range": [lo, hi], "premultiplied": False})
        if not has_alpha or lo == 255:
            warnings.append("raw image has no transparent pixels: the requested TRANSPARENT background was not"
                            " delivered. The shipped PNG is RGBA but opaque; regenerate (generate --force ID).")
    else:
        if has_alpha:
            rgba = im.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
            im = Image.alpha_composite(bg, rgba)
            steps.append({"step": "flatten_alpha", "over": "#000000"})
        src_mode = im.mode
        im = im.convert("RGB")
        steps.append({"step": "convert", "to": "RGB", "from": src_mode})

    tile_check = None
    if asset.get("tile") == "x":
        band_frac = float(asset.get("tile_band", DEFAULT_TILE_BAND))
        band = max(2, round(tw * band_frac))
        ww = tw + band
        im, crop = _cover(im, ww, th)
        steps.append({"step": "crop_to_aspect", "box": crop, "aspect": f"{ww}:{th}", "anchor": "center"})
        im = im.resize((ww, th), Image.LANCZOS)
        steps.append({"step": "resize", "size": [ww, th], "filter": "LANCZOS",
                      "note": "working width = target + seam band"})
        mad_before = _col_mad(ImageChops, ImageStat, im, 0, tw - 1)
        neighbour = sum(_col_mad(ImageChops, ImageStat, im, x, x + 1) for x in range(band, tw - 1, max(1, tw // 16)))
        neighbour /= len(range(band, tw - 1, max(1, tw // 16)))
        left = im.crop((0, 0, band, th))
        right = im.crop((ww - band, 0, ww, th))
        mask = Image.new("L", (band, th))
        mask.putdata([round(255 * x / band) for _y in range(th) for x in range(band)])
        blended = Image.composite(left, right, mask)  # x=0 -> right band (continues the last column)
        im = im.crop((0, 0, tw, th))
        im.paste(blended, (0, 0))
        mad_after = _col_mad(ImageChops, ImageStat, im, 0, tw - 1)
        tile_check = {"axis": "x", "band_px": band, "band_fraction": band_frac,
                      "edge_mad_without_seaming": round(mad_before, 3),
                      "edge_mad_after": round(mad_after, 3),
                      "typical_adjacent_column_mad": round(neighbour, 3)}
        steps.append({"step": "seamless_x", "method": "cross-fade the first band with the band beyond the"
                      " last column, then cut that band off (linear ramp)", **tile_check})
        if mad_after > max(6.0, 2.5 * neighbour):
            warnings.append(f"seam check: edge MAD {mad_after:.2f} is high (adjacent columns {neighbour:.2f})")
    elif transparent:
        bbox = im.getchannel("A").point(lambda v: 255 if v > ALPHA_TRIM_THRESHOLD else 0).getbbox()
        if bbox is None:
            raise ValueError("raw image is fully transparent (nothing to trim to)")
        im = im.crop(bbox)
        steps.append({"step": "trim", "box": list(bbox), "alpha_threshold": ALPHA_TRIM_THRESHOLD})
        pad = float(asset.get("pad", DEFAULT_PAD))
        aw, ah = tw * (1 - 2 * pad), th * (1 - 2 * pad)
        scale = min(aw / im.width, ah / im.height)
        nw, nh = max(1, round(im.width * scale)), max(1, round(im.height * scale))
        im = im.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        pos = ((tw - nw) // 2, (th - nh) // 2)
        canvas.paste(im, pos)
        im = canvas
        steps.append({"step": "resize_contain", "size": [nw, nh], "filter": "LANCZOS", "pad_fraction": pad,
                      "canvas": [tw, th], "offset": list(pos),
                      "note": "Pillow resamples RGBA with internal premultiplication; output alpha is straight"})
    else:
        im, crop = _cover(im, tw, th)
        steps.append({"step": "crop_to_aspect", "box": crop, "aspect": f"{tw}:{th}", "anchor": "center"})
        im = im.resize((tw, th), Image.LANCZOS)
        steps.append({"step": "resize", "size": [tw, th], "filter": "LANCZOS"})

    vig = asset.get("alpha_vignette")
    if vig and transparent:
        inner, outer = float(vig[0]), float(vig[1])
        cx, cy, half = (tw - 1) / 2, (th - 1) / 2, min(tw, th) / 2
        vals = []
        for y in range(th):
            for x in range(tw):
                r = (((x - cx) ** 2 + (y - cy) ** 2) ** 0.5) / half
                t = 1.0 if r <= inner else 0.0 if r >= outer else (outer - r) / (outer - inner)
                vals.append(round(255 * t))
        mask = Image.new("L", (tw, th))
        mask.putdata(vals)
        im.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
        steps.append({"step": "alpha_vignette", "inner_radius": inner, "outer_radius": outer, "falloff": "linear",
                      "note": "radius as a fraction of half the shorter side; alpha multiplied, 0 beyond outer"})

    if transparent:
        a = im.getchannel("A")
        border = [a.crop(b).getextrema()[1] for b in ((0, 0, tw, 1), (0, th - 1, tw, th), (0, 0, 1, th), (tw - 1, 0, tw, th))]
        steps.append({"step": "check_border_alpha", "max_alpha_on_border": max(border)})

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_name(out_path.name + ".tmp")
    if out_path.suffix.lower() in (".jpg", ".jpeg") and not transparent:
        # an opaque picture (the key art): JPEG, a tenth of the PNG's size for a full-screen painting
        im.convert("RGB").save(tmp, format="JPEG", quality=86, optimize=True, progressive=True)
        save = {"step": "save", "format": "JPEG", "quality": 86, "progressive": True, "mode": "RGB"}
    else:
        im.save(tmp, format="PNG", optimize=True)
        save = {"step": "save", "format": "PNG", "optimize": True, "mode": im.mode}
    os.replace(tmp, out_path)
    save["metadata"] = "none copied from raw (C2PA manifest, ICC and text chunks are not carried over)"
    steps.append(save)
    with Image.open(out_path) as chk:
        shipped = {"file": show_path(out_path), "sha256": sha256_file(out_path), "bytes": out_path.stat().st_size,
                   "width": chk.width, "height": chk.height, "mode": chk.mode}
    return {"steps": steps, "tile_check": tile_check}, warnings, shipped


def _cover(im, w: int, h: int):
    sw, sh = im.size
    target = w / h
    if sw / sh > target:
        cw = round(sh * target)
        box = ((sw - cw) // 2, 0, (sw - cw) // 2 + cw, sh)
    else:
        ch = round(sw / target)
        box = (0, (sh - ch) // 2, sw, (sh - ch) // 2 + ch)
    return im.crop(box), list(box)


def cmd_process(args, paths) -> int:
    try:
        import PIL  # noqa: F401
    except ImportError:
        print("process needs Pillow: uv run --with pillow python Assets/Tools/night-run-assets/nightrun_assets.py"
              " process", file=sys.stderr)
        return EXIT_SDK
    manifest = load_manifest(paths.manifest)
    assets = select_assets(manifest, args.only, args.set, default_all=True)
    state = load_state(paths.state)
    provenance = load_provenance(paths.provenance, manifest)
    done, skipped, failed = [], [], []
    for a in assets:
        aid = a["id"]
        ok, why = raw_status(state, paths.raw_dir, aid)
        if not ok:
            skipped.append(f"{aid} ({why})")
            continue
        raw_path = paths.raw_dir / state["assets"][aid]["raw_file"]
        out_path = paths.out_path(a)
        try:
            processing, warnings, shipped = process_one(a, raw_path, out_path)
        except Exception as e:
            failed.append(aid)
            print(f"{aid}: FAILED: {type(e).__name__}: {e}")
            continue
        entry = provenance["assets"].setdefault(aid, {"id": aid, "generation": None,
                                                      "content_credentials": manifest.get("content_credentials")})
        gen = entry.get("generation")
        raw_sha = state["assets"][aid]["raw_sha256"]
        if gen is None:
            warnings.append("no generation record in provenance for this raw file")
        elif gen.get("raw", {}).get("sha256") != raw_sha:
            warnings.append("raw sha256 differs from the generation record in provenance")
        entry["processing"] = {"processed_at": utc_now(), "raw_sha256": raw_sha,
                               "tool": "Assets/Tools/night-run-assets/nightrun_assets.py process",
                               **processing, "warnings": warnings}
        entry["shipped"] = shipped
        entry["content_credentials"] = (
            f"{manifest.get('content_credentials')} The shipped file is a processed derivative of the raw output"
            " (raw sha256 above): re-encoding does not carry the raw file's embedded C2PA manifest, and the"
            " SynthID pixel watermark was not verified after resizing.")
        save_provenance(paths.provenance, provenance, manifest)
        done.append(aid)
        tc = processing.get("tile_check")
        extra = (f"  seam MAD col0 vs col{shipped['width'] - 1}: {tc['edge_mad_after']}"
                 f" (unseamed {tc['edge_mad_without_seaming']}, adjacent cols {tc['typical_adjacent_column_mad']})"
                 if tc else "")
        print(f"{aid}: {show_path(out_path)} {shipped['width']}x{shipped['height']} {shipped['mode']}"
              f" {shipped['bytes']} bytes{extra}" + "".join(f"\n    WARNING: {w}" for w in warnings))
    print()
    print(f"Processed {len(done)}, skipped {len(skipped)} (no complete raw), failed {len(failed)}.")
    for s in skipped:
        print(f"  skipped: {s}")
    print(f"  provenance: {show_path(paths.provenance)}")
    return EXIT_FAILED if failed else EXIT_OK


def cmd_provenance(args, paths) -> int:
    if not paths.provenance.exists():
        print(f"No provenance record yet at {show_path(paths.provenance)}", file=sys.stderr)
        return EXIT_FAILED
    pv = load_json(paths.provenance, {})
    ids = split_ids(args.only)
    if ids:
        pv = {**pv, "assets": {k: v for k, v in pv.get("assets", {}).items() if k in ids}}
    print(json.dumps(pv, indent=2, ensure_ascii=False))
    return EXIT_OK


# --------------------------------------------------------------------------- CLI

def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--manifest", default=str(DEFAULT_MANIFEST), help="asset manifest (default: next to this script)")
    common.add_argument("--raw-dir", default=str(DEFAULT_RAW_DIR), help="raw model outputs (default: ./raw, gitignored)")
    common.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help="shipped PNGs (default: Web/assets/night-run)")
    common.add_argument("--state", default=str(DEFAULT_STATE), help="resume state (default: ./state.json, gitignored)")
    common.add_argument("--provenance", default=None, help="provenance record (default: <out-dir>/PROVENANCE.json)")
    sel = argparse.ArgumentParser(add_help=False)
    g = sel.add_mutually_exclusive_group()
    g.add_argument("--only", action="append", metavar="ID[,ID]", help="only these asset ids")
    g.add_argument("--set", metavar="NAME", help="a set from the manifest (representative, selected)")

    p = argparse.ArgumentParser(prog="nightrun_assets.py", description=__doc__.split("\n\n")[0])
    sub = p.add_subparsers(dest="command", required=True)
    pp = sub.add_parser("preview", parents=[common, sel], help="print plan, prompts and cost; no key, no network")
    pp.add_argument("--cap", type=int, default=None, help="request cap to check against (default: manifest)")
    pg = sub.add_parser("generate", parents=[common, sel], help="call the model for pending assets")
    pg.add_argument("--cap", type=int, default=None, help="max model calls this run (default: manifest, 24)")
    pg.add_argument("--yes", action="store_true", help="skip the Proceed? prompt")
    pg.add_argument("--key-file", help="read the API key from this private (chmod 600) file instead of asking; never printed")
    pg.add_argument("--force", action="append", metavar="ID[,ID]", help="regenerate these even if done")
    sub.add_parser("process", parents=[common, sel], help="raw images -> shipped PNGs (Pillow)")
    pv = sub.add_parser("provenance", parents=[common], help="print the provenance record")
    pv.add_argument("--only", action="append", metavar="ID[,ID]")
    return p


def main(argv=None, *, client_factory=None, load_types=None, sleep=None, input_fn=None) -> int:
    args = build_parser().parse_args(argv)
    paths = Paths(args)
    try:
        if args.command == "preview":
            return cmd_preview(args, paths)
        if args.command == "generate":
            return cmd_generate(args, paths, client_factory=client_factory, load_types=load_types,
                                sleep=sleep, input_fn=input_fn)
        if args.command == "process":
            return cmd_process(args, paths)
        if args.command == "provenance":
            return cmd_provenance(args, paths)
    except UsageError as e:
        print(f"error: {e}", file=sys.stderr)
        return EXIT_USAGE
    except SDKError as e:
        print(f"SDK error: {e}", file=sys.stderr)
        return EXIT_SDK
    except KeyboardInterrupt:
        print("\nInterrupted.", file=sys.stderr)
        return EXIT_INTERRUPTED
    return EXIT_USAGE


if __name__ == "__main__":
    sys.exit(main())
