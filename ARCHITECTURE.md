# Architecture

Go To Ann Arbor is a static, browser-first 3D game. There is no JavaScript
bundling or application server: a static server exposes `Web/`, whose
`index.html` loads ES modules directly. The game draws Ann Arbor from checked-in
generated geographic data and runs on Three.js's WebGPU renderer (with WebGL 2
support). Lamp provides the surrounding runtime when the project is opened or
packaged in Lamp.

## At a glance

```text
Web/index.html + Web/css/style.css     page shell and HUD
                |
                v
Web/js/main.js                         startup, composition, frame loop, saved state
    |-------- gameplay/input ---------- controllers, cameras, vehicles, golf, fishing
    |-------- world rendering --------- terrain, buildings, roads, trees, water, props
    |-------- simulation -------------- traffic, pedestrians, animals, weather, audio
    |-------- UI ---------------------- city-map, touch/gamepad controls, recorder
    |
    +----> Web/js/*.js                 focused ES modules
    +----> Web/data/* and *.bin.gz     static/generated city data, loaded as needed
    +----> Web/three*                  vendored Three.js and local renderer fork

Assets/Tools/*                         fetch and build the geographic data above
Sources/ + build.sh                    optional native macOS/iOS/Android app wrapper
native/                                separate experiment to run the web game in native hosts
```

## Runtime code: `Web/`

- `index.html` is the browser entry point. It defines the HUD markup and import
  map, preloads expensive modules/data, and starts `js/main.js`.
- `css/style.css` styles the HTML HUD and menus; it does not style the 3D world.
- `js/main.js` is the composition root. It creates the renderer and scene,
  starts systems, coordinates loading and persistence through `lamp-game.js`,
  and advances the game once per frame. Add cross-system wiring or startup/frame
  ordering here, rather than scattering it across feature modules.
- `js/` contains the game proper. Modules are organized mostly by domain:
  `terrain`, `ground-*`, `yards`, and `river` construct the landscape;
  `buildings`, `houses`, and `street-*` construct the built environment;
  `controllers`, `cameras`, `vehicles`, `traffic`, and `pedestrian-*` implement
  movement and simulation; `city-map`, `touch-controls`, and
  `gamepad-controls` implement interaction. `tsl-materials.js`, `lighting.js`,
  `post-processing.js`, and `scene-culling.js` are the main rendering-quality
  and performance seams.
- `data/` holds generated JSON and compressed binary inputs. `data/yards/` is
  deliberately tiled and streamed by proximity. Runtime modules fetch these
  files; do not assume changing a data file requires a JS build step.
- `three/` is vendored Three.js plus addons. `three-fork/` supplies the local
  WebGPU/TSL imports selected by the import map. Avoid editing either unless the
  change is intentionally a renderer/vendor change.
- `lamp*.js` files (when present) are Lamp runtime support, not game features.

### City data contract

The world coordinate system is metres, with `x` east and `z` south, referenced
to Main Street and Liberty Street. `Web/js/city-geodata.js`,
`building-geodata.bin.gz`, and `tree-geodata.bin.gz` are foundational generated
inputs. `city-config.js` is the safer place for curated game-facing location,
road, and teleport configuration; do not hand-edit generated geography unless
you are making a short-lived local experiment.

`main.js` explicitly loads the core city, building, and tree datasets. Feature
modules generally load their own corresponding `Web/data/<feature>.json` files;
for example, a new mapped amenity normally needs both a renderer/simulation
module in `Web/js/` and a generated data file in `Web/data/`.

## Data pipeline: `Assets/Tools/`

These Python and JavaScript utilities fetch source data and convert it into the
runtime files in `Web/js/` and `Web/data/`. `fetch-annarbor.py` and related
`fetch-*` scripts obtain source material (normally under `.lamp/reference/`).
`build-annarbor.py` is the primary geography build and produces the core map,
building, and tree data. It invokes `split-geodata.py` to move large yard,
wood, and curb-cut layers into streamable data files.

The other `build-*.py` scripts each document their output near the top of the
file and usually map one public-data feature to one runtime module. Regenerate
data when changing its source, schema, coordinate conversion, or feature
coverage; change `Web/js/` when changing its appearance or behavior. The tools
are not part of normal browser startup.

## Native and research paths

- `Sources/Native.swift`, `Package.swift`, and `build.sh` package the same
  `Web/` page in Lamp's Swift-based native wrapper for macOS, iOS, and Android.
  The Swift layer also handles native capabilities such as recording and radio.
  Browser-only visual/gameplay changes normally belong in `Web/` and are picked
  up by this wrapper automatically.
- `native/` is an independent feasibility/performance project, not the shipping
  browser path. Its shims emulate browser APIs and its C/C++ hosts run the game
  under QuickJS/Hermes or investigate an Xbox GDK target. See `native/README.md`
  and `xbox-native-report.md` before changing it.
- Root metadata (`README.md`, `APP.md`, `credits.json`, `about.json`,
  `releases.json`, `lamp-app.json`, and icons) describes the app, provenance,
  and Lamp integration. `APP.md` is the detailed product and implementation
  reference; this file is the navigation map.

## Where to make a change

| Change | Start here | Usually also inspect |
| --- | --- | --- |
| HUD layout, labels, menus, visual styling | `Web/index.html`, `Web/css/style.css` | `Web/js/main.js`, `city-map.js`, touch/gamepad controls |
| Player controls, cameras, vehicle behavior | `Web/js/controllers.js`, `cameras.js`, relevant vehicle module | `gamepad-controls.js`, `touch-controls.js`, `vehicle-physics.js` |
| A visual world feature | its focused module in `Web/js/` | `main.js` for construction/update wiring; `tsl-materials.js` for shaders |
| Performance, tiers, culling, streamed content | `device-tier.js`, `scene-culling.js`, `gpu-only.js` | `terrain.js`, `yards.js`, `main.js` |
| Existing mapped data | matching `Assets/Tools/build-*.py` | matching `Web/data/` file and consuming `Web/js/` module |
| Core map/buildings/trees | `Assets/Tools/build-annarbor.py` | generated geodata consumers; do not casually hand-edit outputs |
| Packaged native behavior | `Sources/Native.swift`, `build.sh` | `Package.swift` and Lamp-generated build support |
| Native-host/Xbox experiment | `native/host/` or `native/measure/` | `native/README.md`; keep browser compatibility in mind |

## Validation and working conventions

- Serve `Web/` with a static server to exercise the browser app; the root
  `README.md` documents this as the normal run path.
- Run `Assets/Tools/check-js.sh` (optionally with file paths) for syntax checks
  of ES modules. There is no conventional package-manager test/build pipeline.
- Treat checked-in generated data as source-controlled artifacts: when a tool
  change affects output, review and commit both the tool and the resulting
  runtime files.
- Keep modules focused. `main.js` is intentionally the assembly point, not the
  implementation home for every feature.
