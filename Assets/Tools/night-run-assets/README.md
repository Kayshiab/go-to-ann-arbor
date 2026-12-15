# Kerrytown Night Run: image assets

Offline pipeline that makes the Night Run's 2D art (event board, barrier skin, turn and brake
boards, closed-road sign, finish banner, HUD pictograms, particle sprites, skid decal) with
Google's `gemini-nano-banana-3` image model, then turns the raw images into the PNGs the game
ships in `Web/assets/night-run/`.

- `manifest.json`: model, request cap, prices, sets and every asset (prompt, size, aspect,
  background, output file, target size, tiling, references).
- `nightrun_assets.py`: the CLI (`preview`, `generate`, `process`, `provenance`).
- `test_nightrun_assets.py`: offline tests with a fake client (no key, no network).

Art direction: night-market festival. Market-lantern amber `#FFB21E` on black, electric cyan
`#5FE6FF` reserved for the ghost car, white/black checker for the finish. Everything is
original: no real brands, businesses, logos, people or trademarks (the manifest's
`prompt_suffix` is appended to every prompt to say so).

## Commands (WSL, from the repo root)

1. Preview: no key, no network, no third-party packages. Prints the model, the cap, every
   asset with its exact prompt, which are already done, the request count and the cost.

   ```sh
   python3 Assets/Tools/night-run-assets/nightrun_assets.py preview
   python3 Assets/Tools/night-run-assets/nightrun_assets.py preview --set representative
   ```

2. Generate one representative asset (`logo-board`, about $0.05) to check the look:

   ```sh
   uv run --with "google-genai>=3.9" --with pillow python Assets/Tools/night-run-assets/nightrun_assets.py generate --set representative
   ```

3. Generate the full batch (18 assets; already-finished ones are skipped):

   ```sh
   uv run --with "google-genai>=3.9" --with pillow python Assets/Tools/night-run-assets/nightrun_assets.py generate --set selected
   ```

4. Process raw images into the shipped PNGs (no network):

   ```sh
   uv run --with pillow python Assets/Tools/night-run-assets/nightrun_assets.py process
   ```

5. Show the provenance record:

   ```sh
   python3 Assets/Tools/night-run-assets/nightrun_assets.py provenance
   ```

Other useful forms: `generate --only chevron,brake-200`, `generate --force chevron`
(regenerate one finished asset), `generate --cap 5`, `generate --yes` (skip the prompt),
`process --only barrier-wrap`.

### Key in a private file instead of the prompt (`--key-file`)

For a run you hand to someone else (or an agent) without the key passing through them: write the key once, yourself,
in your own terminal, into a file only you can read, then point `generate` at it. The file is read inside the script
process only, refused if group or others can read it, and never echoed, logged or copied.

```bash
touch ~/.config/nightrun-gemini.key
chmod 600 ~/.config/nightrun-gemini.key
read -rs -p "Gemini key: " k; printf '%s' "$k" > ~/.config/nightrun-gemini.key; unset k; echo; echo saved
uv run --with "google-genai>=3.9" --with pillow python Assets/Tools/night-run-assets/nightrun_assets.py \
  generate --set selected --key-file ~/.config/nightrun-gemini.key --yes
```

The 2026-12-11 batch that ships with the game was made this way: 18 images, 18 model calls, no failures, about $0.69
(2 at 2K, 16 at 1K), each served by `gemini-nano-banana-3` as the response's own `model_version` reports (see
`Web/assets/night-run/PROVENANCE.json`).

### Plain venv instead of uv

Keep the venv outside the repo:

```sh
python3 -m venv ~/.venvs/nightrun-assets
~/.venvs/nightrun-assets/bin/pip install "google-genai>=3.9" pillow
~/.venvs/nightrun-assets/bin/python Assets/Tools/night-run-assets/nightrun_assets.py generate --set representative
~/.venvs/nightrun-assets/bin/python Assets/Tools/night-run-assets/nightrun_assets.py process
```

`google-genai` 3.9 needs Python 3.11 or newer.

## How `generate` behaves

Order: print the plan, check the cap, ask `Proceed? [y/N]`, check the SDK accepts every request
field, then ask for the key. If any check fails, nothing is sent.

- **Key handling.** The key is asked for with a hidden prompt (`Gemini API key (hidden): `). It
  is never read from the command line or the environment and never written to env vars,
  files, logs or the state file. It is held in one local variable and passed straight to
  `genai.Client(api_key=...)`. Error text is scrubbed of the key before it is printed or
  stored, and tracebacks are never printed during `generate`.
- **Cap.** At most `request_cap` model calls per run (24 in the manifest, change it with
  `--cap N`). If the plan needs more requests than the cap, the run is refused before the key
  prompt. Retries count against the cap too.
- **Resume.** Each finished asset is recorded in `state.json` with its raw file's sha256.
  An asset counts as done only if its raw file exists and its hash still matches. A failure on
  one asset is recorded and the batch carries on. Running the same command again retries
  only the failed or missing assets. `--force ID` regenerates one asset that is already done.
- **Retries.** 429 and 5xx errors (and network timeouts) are retried with exponential backoff
  (about 4 s, then 8 s), at most 3 attempts per asset. Other errors, and a reply that has
  no image, are recorded as failures without a retry.
- **Request.** Model `gemini-nano-banana-3` on the `v1beta` API surface (needed for
  transparency) with a 300 s timeout. Each request sets `response_modalities=["TEXT","IMAGE"]`
  and `ImageConfig(aspect_ratio, image_size, background="TRANSPARENT")` for transparent assets.
  `max_output_tokens` is not set. Reference images listed in an asset's `references` (paths
  relative to the repo root) are opened with Pillow and sent after the prompt. Parts marked
  `thought` are skipped, and the first image part is saved as returned.
- **SDK fields.** The `background` field comes from the Dec 2026 docs and could not be tested
  against a live SDK. If the installed SDK rejects or silently drops any request field,
  `generate` stops before the key prompt, names the field (for example
  `types.ImageConfig.background`) and asks you to report it. It never quietly drops
  transparency.

## Cost

`preview` and `generate` print the estimate: the sum of per-output-image prices for the
requests in the plan (standard paid tier, prices as of Dec 2026,
https://aistudio.google.com/docs/pricing): 1K $0.0336, 2K $0.0504, 4K $0.113, 8K $0.3402.
Input tokens ($1.50 per 1M) are excluded. Retries and `--force` can add cost.

| selection | requests | estimate |
|---|---|---|
| `--set representative` | 1 (1 x 2K) | $0.0504 |
| `--set selected` | 18 (2 x 2K + 16 x 1K) | $0.6384 |

You need a paid-tier key. Every image the model returns carries a SynthID watermark and C2PA
content credentials. No attribution is required.

## How `process` behaves

For every asset with a finished raw image, `process`:

1. Converts it to RGBA (transparent assets, straight alpha, not premultiplied) or RGB (opaque
   assets, any alpha flattened over black).
2. Transparent assets are trimmed to their alpha bounding box (alpha > 8), resized with LANCZOS
   to fit the target with a small margin (`pad`, default 3%), and centred on a transparent
   canvas. If the raw image has no transparent pixels, the tool warns that the transparent
   background was not delivered.
3. Opaque assets are centre-cropped to the target aspect and resized with LANCZOS.
4. For `tile: "x"` (barrier-wrap), the image is resized to the target width plus a band of 8%
   of the width. The first band is cross-faded with the band past the last column, then that
   band is cut off, so column 0 continues the last column. The tool prints the mean absolute
   difference between column 0 and the last column, before and after, next to the typical
   difference between neighbouring columns.
5. For `alpha_vignette` (the fx sprites), alpha is faded radially to exactly 0 at the edges.
6. Saves an optimized PNG to `Web/assets/night-run/<id>.png` and records every step, with its
   parameters, in provenance.

## Where things live

| what | path | in git? |
|---|---|---|
| raw model outputs | `Assets/Tools/night-run-assets/raw/` | no (gitignored) |
| resume state | `Assets/Tools/night-run-assets/state.json` | no (gitignored) |
| shipped PNGs | `Web/assets/night-run/*.png` | yes |
| provenance | `Web/assets/night-run/PROVENANCE.json` | yes |

You can override these with `--raw-dir`, `--out-dir`, `--state`, `--provenance` and
`--manifest`. The provenance file defaults to `<out-dir>/PROVENANCE.json`.

Each provenance entry has:

- **Generation half** (written by `generate`): model, the model version if the response
  reports one, the response id, the SDK version, the HTTP options and request config, the
  full prompt, reference files with sha256, the generation time (UTC), and the raw file's
  sha256, size, dimensions, alpha, and whether a C2PA chunk was found. It also has token
  usage and the estimated cost.
- **Processing half** (added by `process`): every step with its parameters, the seam check
  for tiled assets, and warnings.
- **Shipped file**: sha256, bytes, size and mode.
- A note on SynthID and C2PA. Re-encoding does not carry the raw file's embedded C2PA
  manifest into the shipped PNG, so the raw sha256 is the link back to the original.

Regenerating an asset replaces its generation half and clears its stale processing half.
Run `process` again afterwards.

## Tests

```sh
cd Assets/Tools/night-run-assets
uv run --with pillow python -m unittest -v     # or: python3 -m unittest -v (Pillow installed)
```

The tests inject a fake client through `main(client_factory=..., load_types=...)` and patch
`getpass`. They never touch the network or a real key, and they write only to a temp
directory (under `$NIGHTRUN_TEST_TMP` if set).
