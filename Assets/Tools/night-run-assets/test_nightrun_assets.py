"""Offline tests for nightrun_assets.py. No network, no real key, no google-genai needed.

Run from this folder:  python3 -m unittest -v      (needs Pillow)
Test output goes to a temp dir under $NIGHTRUN_TEST_TMP if set, else the system temp dir.
"""
from __future__ import annotations

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import types as pytypes
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image, ImageDraw

TOOL_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOL_DIR))
import nightrun_assets as na  # noqa: E402

SENTINEL_KEY = "SENTINEL-KEY-7f3a9c-do-not-leak"
SCRATCH_BASE = os.environ.get("NIGHTRUN_TEST_TMP") or None
if SCRATCH_BASE:
    Path(SCRATCH_BASE).mkdir(parents=True, exist_ok=True)


# ----------------------------------------------------------------------------- fakes

class _Cfg(pytypes.SimpleNamespace):
    pass


class FakeTypes:
    """Stands in for google.genai.types: accepts any field."""
    ImageConfig = _Cfg
    GenerateContentConfig = _Cfg
    HttpOptions = _Cfg


class _RejectBackground(_Cfg):
    def __init__(self, **kw):
        if "background" in kw:
            raise TypeError("ImageConfig.__init__() got an unexpected keyword argument 'background'")
        super().__init__(**kw)


class _DropBackground(_Cfg):
    def __init__(self, **kw):
        kw.pop("background", None)
        super().__init__(**kw)


class FakeAPIError(Exception):
    def __init__(self, code, message):
        super().__init__(f"{code} {message}")
        self.code = code


def synth_png(aspect: str, transparent: bool) -> bytes:
    aw, ah = (int(x) for x in aspect.split(":"))
    w = 800
    h = round(w * ah / aw)
    if transparent:
        im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((w // 10, h // 10, w - w // 10, h - h // 10), radius=h // 10, fill=(255, 178, 30, 255))
        d.rectangle((w // 3, h // 3, w // 2, h // 2), fill=(0, 0, 0, 255))
    else:
        # Horizontal gradient + diagonal stripes: left and right edges differ a lot.
        im = Image.new("RGB", (w, h))
        px = im.load()
        for y in range(h):
            for x in range(w):
                g = round(255 * x / (w - 1))
                stripe = 40 if ((x + y) // 25) % 2 else 0
                px[x, y] = (min(255, g + stripe), g // 2, 255 - g)
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def _part(**kw):
    base = {"thought": False, "inline_data": None, "text": None}
    base.update(kw)
    return pytypes.SimpleNamespace(**base)


class FakeClient:
    def __init__(self, recorder, failures):
        self.models = self
        self.rec = recorder
        self.failures = failures  # {call_number: exception or list of exceptions}

    def generate_content(self, *, model, contents, config):
        self.rec.calls.append({"model": model, "contents": contents, "config": config})
        n = len(self.rec.calls)
        if n in self.failures:
            raise self.failures[n]
        ic = config.image_config
        transparent = getattr(ic, "background", None) == "TRANSPARENT"
        data = synth_png(ic.aspect_ratio, transparent)
        parts = [
            _part(thought=True, inline_data=pytypes.SimpleNamespace(data=b"not-an-image", mime_type="image/png")),
            _part(text="Here is your image."),
            _part(inline_data=pytypes.SimpleNamespace(data=data, mime_type="image/png")),
        ]
        return pytypes.SimpleNamespace(
            candidates=[pytypes.SimpleNamespace(content=pytypes.SimpleNamespace(parts=parts), finish_reason="STOP")],
            model_version="gemini-nano-banana-3-fake-001", response_id=f"resp-{n}",
            usage_metadata=pytypes.SimpleNamespace(prompt_token_count=100, candidates_token_count=1290,
                                                   total_token_count=1390))


class Recorder:
    def __init__(self, failures=None):
        self.calls = []
        self.keys = []
        self.failures = failures or {}

    def factory(self, api_key, http_options):
        self.keys.append(api_key)
        self.http_options = http_options
        return FakeClient(self, self.failures)

    def prompts(self):
        return [c["contents"][0] for c in self.calls]


# ----------------------------------------------------------------------------- harness

class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(dir=SCRATCH_BASE, prefix="nightrun-")
        self.tmp = Path(self._tmp.name)
        self.raw = self.tmp / "raw"
        self.out = self.tmp / "out"
        self.state = self.tmp / "state.json"
        self.prov = self.tmp / "out" / "PROVENANCE.json"
        self.manifest = na.load_manifest(na.DEFAULT_MANIFEST)
        self.prompt_of = {a["id"]: na.compose_prompt(self.manifest, a) for a in self.manifest["assets"]}

    def tearDown(self):
        self._tmp.cleanup()

    def paths_args(self):
        return ["--raw-dir", str(self.raw), "--out-dir", str(self.out), "--state", str(self.state),
                "--provenance", str(self.prov)]

    def run_cli(self, cmd, *extra, recorder=None, load_types=None, key=SENTINEL_KEY, answer="y"):
        out, err = io.StringIO(), io.StringIO()
        gp = mock.Mock(return_value=key)
        with mock.patch.object(na.getpass, "getpass", gp), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            rc = na.main([cmd, *self.paths_args(), *extra],
                         client_factory=recorder.factory if recorder else None,
                         load_types=load_types or (lambda: FakeTypes),
                         sleep=lambda s: None, input_fn=lambda prompt: answer)
        return rc, out.getvalue(), err.getvalue(), gp

    def state_json(self):
        return json.loads(self.state.read_text())

    def prov_json(self):
        return json.loads(self.prov.read_text())


# ----------------------------------------------------------------------------- tests

class TestPreview(Base):
    def test_preview_imports_no_third_party_and_no_network(self):
        code = f"""
import socket, sys
def _blocked(*a, **k): raise RuntimeError("network used")
socket.socket = _blocked; socket.create_connection = _blocked; socket.getaddrinfo = _blocked
sys.path.insert(0, {str(TOOL_DIR)!r})
import nightrun_assets as m
for sel in ([], ["--set", "representative"]):
    rc = m.main(["preview", "--state", {str(self.state)!r}, *sel])
    assert rc == 0, rc
bad = sorted(k for k in sys.modules if k.split('.')[0] in ('google', 'PIL', 'httpx', 'requests'))
print("THIRD_PARTY_MODULES=" + repr(bad))
"""
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60,
                           env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("THIRD_PARTY_MODULES=[]", r.stdout)
        self.assertIn("requests this run:        19", r.stdout)  # the whole manifest: the 18 selected and the key art
        self.assertIn("total: $0.6888 USD", r.stdout)       # 16 x 0.0336 + 3 x 0.0504
        self.assertIn("requests this run:        1", r.stdout)
        self.assertIn("total: $0.0504 USD", r.stdout)
        self.assertIn("https://aistudio.google.com/docs/pricing", r.stdout)
        self.assertIn("Input tokens", r.stdout)
        for p in self.prompt_of.values():
            self.assertIn(p, r.stdout)  # every exact prompt is printed

    def test_manifest_has_all_assets(self):
        ids = [a["id"] for a in self.manifest["assets"]]
        self.assertEqual(len(ids), 19)
        self.assertEqual([a["id"] for a in na.select_assets(self.manifest, None, "race")], ["key-art"])
        self.assertEqual([a["id"] for a in na.select_assets(self.manifest, None, "representative")], ["logo-board"])
        self.assertEqual(len(na.select_assets(self.manifest, None, "selected")), 18)
        for a in self.manifest["assets"]:
            if a["background"] == "TRANSPARENT":
                self.assertIn("isolated on a transparent background", a["prompt"])

    def test_defaults_point_at_repo_without_creating_files(self):
        web_dir = na.REPO_ROOT / "Web" / "assets" / "night-run"
        existed = web_dir.exists()
        args = na.build_parser().parse_args(["preview"])
        p = na.Paths(args)
        self.assertEqual(p.provenance, web_dir / "PROVENANCE.json")
        self.assertEqual(p.raw_dir, TOOL_DIR / "raw")
        self.assertEqual(p.state, TOOL_DIR / "state.json")
        self.assertEqual(web_dir.exists(), existed)


class TestGenerate(Base):
    def test_cap_enforced_before_key_prompt(self):
        rec = Recorder()
        rc, out, err, gp = self.run_cli("generate", "--set", "selected", "--cap", "3", "--yes", recorder=rec)
        self.assertEqual(rc, na.EXIT_USAGE)
        self.assertIn("REFUSED", err)
        self.assertIn("requests this run:        18", out)  # plan printed first
        gp.assert_not_called()
        self.assertEqual(rec.keys, [])
        self.assertEqual(rec.calls, [])
        self.assertFalse(self.state.exists())

    def test_declining_proceed_never_asks_for_key(self):
        rec = Recorder()
        rc, out, err, gp = self.run_cli("generate", "--set", "representative", recorder=rec, answer="n")
        self.assertEqual(rc, na.EXIT_FAILED)
        self.assertIn("Aborted", out)
        gp.assert_not_called()
        self.assertEqual(rec.calls, [])

    def test_resume_skips_completed_and_force_regenerates_one(self):
        rec = Recorder()
        rc, *_ = self.run_cli("generate", "--only", "chevron,brake-200", "--yes", recorder=rec)
        self.assertEqual(rc, 0)
        self.assertEqual(len(rec.calls), 2)

        rec2 = Recorder()
        rc, out, err, gp = self.run_cli("generate", "--only", "chevron,brake-200", "--yes", recorder=rec2)
        self.assertEqual(rc, 0)
        self.assertIn("Nothing to generate", out)
        self.assertEqual(rec2.calls, [])
        gp.assert_not_called()

        rec3 = Recorder()
        rc, *_ = self.run_cli("generate", "--force", "chevron", "--yes", recorder=rec3)
        self.assertEqual(rc, 0)
        self.assertEqual(rec3.prompts(), [self.prompt_of["chevron"]])

        # A raw file edited behind the tool's back no longer counts as done.
        raw = self.raw / self.state_json()["assets"]["brake-200"]["raw_file"]
        raw.write_bytes(raw.read_bytes() + b"tampered")
        rec4 = Recorder()
        rc, *_ = self.run_cli("generate", "--only", "chevron,brake-200", "--yes", recorder=rec4)
        self.assertEqual(rec4.prompts(), [self.prompt_of["brake-200"]])

    def test_failure_mid_batch_then_rerun_retries_only_the_failed_one(self):
        ids = ["chevron", "brake-200", "brake-150"]
        rec = Recorder(failures={2: FakeAPIError(400, "INVALID_ARGUMENT: simulated")})
        rc, out, err, gp = self.run_cli("generate", "--only", ",".join(ids), "--yes", recorder=rec)
        self.assertEqual(rc, na.EXIT_FAILED)
        self.assertEqual(rec.prompts(), [self.prompt_of[i] for i in ids])
        st = self.state_json()["assets"]
        self.assertEqual(st["chevron"]["status"], "complete")
        self.assertEqual(st["brake-200"]["status"], "failed")
        self.assertIn("simulated", st["brake-200"]["last_error"])
        self.assertEqual(st["brake-150"]["status"], "complete")
        self.assertTrue((self.raw / "chevron.png").exists())
        self.assertTrue((self.raw / "brake-150.png").exists())
        self.assertFalse((self.raw / "brake-200.png").exists())
        self.assertEqual(set(self.prov_json()["assets"]), {"chevron", "brake-150"})

        rec2 = Recorder()
        rc, *_ = self.run_cli("generate", "--only", ",".join(ids), "--yes", recorder=rec2)
        self.assertEqual(rc, 0)
        self.assertEqual(rec2.prompts(), [self.prompt_of["brake-200"]])
        self.assertTrue(all(v["status"] == "complete" for v in self.state_json()["assets"].values()))

    def test_transient_errors_retry_with_backoff_max_three(self):
        rec = Recorder(failures={1: FakeAPIError(429, "RESOURCE_EXHAUSTED")})
        rc, out, *_ = self.run_cli("generate", "--set", "representative", "--yes", recorder=rec)
        self.assertEqual(rc, 0)
        self.assertEqual(len(rec.calls), 2)
        self.assertEqual(self.state_json()["assets"]["logo-board"]["attempts"], 2)

        rec2 = Recorder(failures={i: FakeAPIError(503, "UNAVAILABLE") for i in (1, 2, 3, 4)})
        rc, *_ = self.run_cli("generate", "--only", "chevron", "--yes", recorder=rec2)
        self.assertEqual(rc, na.EXIT_FAILED)
        self.assertEqual(len(rec2.calls), 3)
        self.assertEqual(self.state_json()["assets"]["chevron"]["last_attempts"], 3)

    def test_key_never_leaks(self):
        leaky = FakeAPIError(403, f"PERMISSION_DENIED for key={SENTINEL_KEY} (api key {SENTINEL_KEY} invalid)")
        rec = Recorder(failures={2: leaky})
        rc, out, err, gp = self.run_cli("generate", "--only", "chevron,brake-200,brake-150", "--yes", recorder=rec)
        gp.assert_called_once_with("Gemini API key (hidden): ")
        self.assertEqual(rec.keys, [SENTINEL_KEY])  # the key did reach the client constructor
        self.assertIn("[REDACTED]", self.state.read_text())
        rc, out2, err2, _ = self.run_cli("process", recorder=rec)
        rc, out3, err3, _ = self.run_cli("provenance")
        for text in (out, err, out2, err2, out3, err3):
            self.assertNotIn(SENTINEL_KEY, text)
        for f in self.tmp.rglob("*"):
            if f.is_file():
                self.assertNotIn(SENTINEL_KEY.encode(), f.read_bytes(), f)
        self.assertNotIn(SENTINEL_KEY, "".join(os.environ.values()))
        self.assertNotIn(SENTINEL_KEY, " ".join(sys.argv))

    def test_sdk_rejecting_background_field_names_it_and_stops_before_key(self):
        for cls, phrase in ((_RejectBackground, "rejected field types.ImageConfig.background"),
                            (_DropBackground, "accepted but dropped field types.ImageConfig.background")):
            ft = type("T", (), {"ImageConfig": cls, "GenerateContentConfig": _Cfg, "HttpOptions": _Cfg})
            rec = Recorder()
            rc, out, err, gp = self.run_cli("generate", "--set", "representative", "--yes", recorder=rec,
                                            load_types=lambda ft=ft: ft)
            self.assertEqual(rc, na.EXIT_SDK)
            self.assertIn(phrase, err)
            self.assertIn("report", err)
            gp.assert_not_called()
            self.assertEqual(rec.calls, [])

    def test_request_config_and_references(self):
        ref = self.tmp / "ref.png"
        Image.new("RGB", (32, 32), (255, 178, 30)).save(ref)
        m = json.loads(na.DEFAULT_MANIFEST.read_text())
        for a in m["assets"]:
            if a["id"] == "chevron":
                a["references"] = [str(ref)]
        mpath = self.tmp / "manifest.json"
        mpath.write_text(json.dumps(m))
        rec = Recorder()
        rc, *_ = self.run_cli("generate", "--manifest", str(mpath), "--only", "chevron,barrier-wrap", "--yes",
                              recorder=rec)
        self.assertEqual(rc, 0)
        self.assertEqual(rec.http_options.api_version, "v1beta")
        self.assertEqual(rec.http_options.timeout, 300_000)
        by_prompt = {c["contents"][0]: c for c in rec.calls}
        chev = by_prompt[self.prompt_of["chevron"]]
        self.assertEqual(chev["model"], "gemini-nano-banana-3")
        self.assertEqual(len(chev["contents"]), 2)
        self.assertIsInstance(chev["contents"][1], Image.Image)
        ic = chev["config"].image_config
        self.assertEqual((ic.aspect_ratio, ic.image_size, ic.background), ("1:1", "1K", "TRANSPARENT"))
        self.assertEqual(chev["config"].response_modalities, ["TEXT", "IMAGE"])
        bw = by_prompt[self.prompt_of["barrier-wrap"]]["config"].image_config
        self.assertFalse(hasattr(bw, "background"))  # OPAQUE: field omitted
        refs = self.prov_json()["assets"]["chevron"]["generation"]["references"]
        self.assertEqual(refs[0]["sha256"], na.sha256_file(ref))


class TestProcessAndProvenance(Base):
    def test_process_targets_modes_tile_and_provenance(self):
        rec = Recorder()
        rc, *_ = self.run_cli("generate", "--set", "selected", "--yes", recorder=rec)
        self.assertEqual(rc, 0)
        self.assertEqual(len(rec.calls), 18)
        rc, out, err, gp = self.run_cli("process")
        self.assertEqual(rc, 0, out + err)
        gp.assert_not_called()
        self.assertIn("seam MAD", out)
        pv = self.prov_json()
        st = self.state_json()["assets"]
        for a in na.select_assets(self.manifest, None, "selected"):
            f = self.out / Path(a["out"]).name
            with Image.open(f) as im:
                self.assertEqual(list(im.size), a["target"], a["id"])
                self.assertEqual(im.mode, "RGBA" if a["background"] == "TRANSPARENT" else "RGB", a["id"])
                if a.get("alpha_vignette"):
                    a_ch = im.getchannel("A")
                    w, h = im.size
                    self.assertEqual(max(a_ch.crop((0, 0, w, 1)).getextrema()[1],
                                         a_ch.crop((0, 0, 1, h)).getextrema()[1]), 0, a["id"])
            e = pv["assets"][a["id"]]
            g = e["generation"]
            self.assertEqual(g["model"], "gemini-nano-banana-3")
            self.assertEqual(g["model_version"], "gemini-nano-banana-3-fake-001")
            self.assertEqual(g["prompt"], self.prompt_of[a["id"]])
            self.assertEqual(g["request_config"]["image_config"]["image_size"], a["size"])
            self.assertEqual(g["raw"]["sha256"], st[a["id"]]["raw_sha256"])
            self.assertTrue(g["generated_at"].endswith("Z"))
            p = e["processing"]
            self.assertEqual(p["raw_sha256"], g["raw"]["sha256"])
            self.assertEqual([s["step"] for s in p["steps"]][0], "load")
            self.assertEqual(p["steps"][-1]["step"], "save")
            self.assertEqual(e["shipped"]["sha256"], na.sha256_file(f))
            self.assertEqual(e["shipped"]["bytes"], f.stat().st_size)
            self.assertIn("SynthID", e["content_credentials"])
            self.assertIn("C2PA", e["content_credentials"])
        tc = pv["assets"]["barrier-wrap"]["processing"]["tile_check"]
        self.assertGreater(tc["edge_mad_without_seaming"], 50)  # synthetic raw: edges differ a lot
        self.assertLess(tc["edge_mad_after"], 5)
        with Image.open(self.out / "barrier-wrap.png") as im:
            self.assertLess(na._col_mad(__import__("PIL.ImageChops").ImageChops,
                                        __import__("PIL.ImageStat").ImageStat, im, 0, im.width - 1), 5)

        rc, out, err, _ = self.run_cli("provenance", "--only", "logo-board")
        self.assertEqual(rc, 0)
        shown = json.loads(out)
        self.assertEqual(list(shown["assets"]), ["logo-board"])

    def test_regenerate_clears_stale_processing_half(self):
        rec = Recorder()
        self.run_cli("generate", "--only", "fx-glow", "--yes", recorder=rec)
        self.run_cli("process", "--only", "fx-glow")
        self.assertIsNotNone(self.prov_json()["assets"]["fx-glow"]["processing"])
        self.run_cli("generate", "--force", "fx-glow", "--yes", recorder=Recorder())
        self.assertIsNone(self.prov_json()["assets"]["fx-glow"]["processing"])

    def test_process_skips_assets_without_raw(self):
        rc, out, err, _ = self.run_cli("process")
        self.assertEqual(rc, 0)
        self.assertIn("Processed 0, skipped 19", out)
        self.assertFalse(self.out.exists() and any(self.out.glob("*.png")))


if __name__ == "__main__":
    unittest.main()
