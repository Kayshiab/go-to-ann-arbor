import { CharacterEditor } from './character-editor.js';
import { CharacterStyle, loadLook } from './character-look.js';
// Lamp's game runtime first: in Lamp's preview it sets the clock and random numbers before anything reads them.
import { game, hot, save, load, log, asset, input, onInput, label, glyph, pendingRestore, random, rumble, BUTTON, STICK, TRIGGER } from '../lamp-game.js';
import { createItemHunt } from './item-hunt.js';
import { campusProgress, inTrainingRange } from './campus-progress.js';
import { createCampusUI } from './campus-ui.js';
import { activities as classes } from './campus-academics.js';
import { activities as nightlife } from './campus-social.js';
import { activities as workouts } from './campus-fitness.js';
import { BIKE_OFF_DV, bikeOnCar } from './car-bikes.js';
import { sunShadowPass } from './shadow-cadence.js';
import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, positionView, metalness, roughness, vec2, vec3, smoothstep } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fsr1 } from 'three/addons/tsl/display/FSR1Node.js';
import { createPostProcessing, createTrialSmokeView } from './post-processing.js';
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import { CarRadio } from './radio.js';
import { carRatios, newGearState, shiftGear, engineRPM } from './gearbox.js';
import { getLocationLabel, isTypingInField, ROADS, LANDMARKS, TELEPORT_LOCATIONS, TOWN_BOUNDS, inTown } from './city-config.js';
import { GEO } from './city-geodata.js';
import { FoodDelivery, deliveryRestaurants, loadDeliveryAddresses, deliveryHud } from './food-delivery.js';
import { FoodDeliveryHighlight } from './food-delivery-highlight.js';
import { setupFeatureGuide } from './feature-guide.js';
import { LandmarkWalk } from './landmark-walk.js';
import { ParachuteDarts } from './parachute-darts.js';
import { PostcardChallenge } from './postcard.js';
import { buildKayakLaunches } from './kayak-launches.js';
import { buildLivery } from './gallup-livery.js';
import { buildCityGrid, restoreCityGrid } from './city-grid.js';
import { buildOutskirts, paintTown } from './outskirts.js';
import { buildLandmarks } from './landmarks.js';
import { buildMurals } from './murals.js';
import { buildRailways } from './railways.js';
import { pumpSpots, canopyFootprints, insideCanopy } from './gas-stations.js';
import { buildParkedCars } from './parked-cars.js';
import { GARAGE_CARS } from './cars.js';
import { createRacetrack, lapTime } from './racetrack.js';
import { StreetRace } from './street-race.js';
import { buildCityBlocks } from './buildings.js';
import { setDistricts, setNeighborhoods } from './districts.js';
import { setRoofShapes, setBuildingLooks } from './houses.js';
import { buildStreetDetails } from './street-details.js';
import { createTrafficSystem, createHighwayTraffic, freewayLanes, VEHICLE_RADIUS } from './traffic.js';
import { booberBoardingDistance, nearestAvailableBoober } from './boober-fleet.js';
import { loadCityClosures } from './city-closures.js';
import { buildRoadPaint } from './road-paint.js';
import { buildTrafficControls } from './traffic-controls.js';
import { buildPedSignals } from './ped-signals.js';
import { buildMidblockBeacons } from './midblock-crossings.js';
import { buildShopSigns } from './shop-signs.js';
import { setShopTypes, signPlace, signType, SHOP_TYPES, shopBays } from './shop-types.js';
import { createBankLobbies, createShopInteriors } from './shop-interiors.js';
import { createMoney } from './money.js';
import { createGun } from './gun.js';
import { createRobPedestrian } from './rob-pedestrian.js';
import { createRobStore } from './rob-store.js';
import { createJobs } from './jobs.js';
import { createResume } from './resume.js';
import { createJobApplication } from './job-application.js';
import { createWorkShift } from './work-shift.js';
import { BANK_ROBBERY_RULES, createBankRobbery } from './bank-robbery.js';
import { ThirdPersonControllerManager, TRAIN_STEP_DOWN } from './controllers.js';
import { PERSON_STYLE } from './pedestrians.js';
import { TUMBLE_DV as TUMBLE_DV_OF_CAR, OTHER_TUMBLE_DV, tumbleBody, tumbleHooks } from './car-tumble.js';
import { createFlyingTrees, TREE_OFF_DV } from './holidays.js';
import { SoundCaptions } from './sound-captions.js';
import { TouchControls } from './touch-controls.js';
import { reportTriangles, showTriangles } from './triangle-report.js';
import { reportMemory, memoryCheckpoint, MEASURE_MEMORY } from './memory-report.js';
import { gpuOnly, releaseUploaded, useRenderer } from './gpu-only.js';
import { multiRange, setMultiRangeRenderer } from './multi-range.js';
import { TIER, XBOX, QUALITY_CHOOSABLE, qualityChoice, setQualityChoice } from './device-tier.js';
import { FILLS, fillWindow, stageSize, RENDER_SCALE } from './stage.js';
import { createDiagFeature, TALK, PICK_UP } from './diag-postcard.js';
import { BackpackQuest } from './backpack-quest.js';
import { buildBackpackScene } from './backpack-scene.js';
import { GolfPlay } from './golf-play.js';
import { QuestSystem as MissionQuests } from './quest-missions.js';
import { CampusTour } from './walking-tour.js';
import { TOUR_STOPS as WALK_TOUR_STOPS, TOUR_START as WALK_TOUR_START, DONE_CARD as WALK_DONE_CARD } from './tour-stops.js';
import { BuildMode } from './build-mode.js';
import { FishingPlay } from './fishing-play.js';
import { StreetTalk } from './street-talk.js';
import { PaintballPlay, FIELD as PAINTBALL_FIELD } from './paintball-play.js';
import { createUfo } from './ufo.js';
import { FoamBlaster } from './paintball.js';
import { SideQuests } from './side-quests.js';
import { RacingZones, RACE_COURSES } from './racing-zones.js';
import { BaseballPlay } from './baseball-play.js';
import { FieldGoalPlay } from './fieldgoal-play.js';
import { CricketPlay } from './cricket-play.js';
import { NightRun, RUN_CAR } from './night-run.js';
import { NIGHT_RUN as NIGHT_RUN_COURSE } from './night-run-course.js';
import { AcornPlay, DIAG_START } from './acorn-play.js';
import { BasketballPlay } from './basketball-play.js';
import { RockPaperScissor } from './rock-paper-scissor.js';
import { GamepadControls } from './gamepad-controls.js';
import { createBankHud, createSecondPlayer, createSplitView } from './split-screen.js';
import { createCombat } from './combat.js';
import { createCombatEffects } from './combat-effects.js';
import { DIAG_SHRINE_SITE, DIAG_SHRINE_RANGE, buildDiagShrine, createShrineTrial } from './diag-shrine.js';
import { createShrineTutorial } from './shrine-tutorial.js';
import { buildTrialStick } from './trial-stick.js';
import { buildTrialPotions } from './trial-potions.js';
import { buildTrialEffects } from './trial-effects.js';
import { TRIAL_WEAPONS } from './trial-weapons.js';
import { RUN_SPEED, SPRINT_SPEED, resetSprint } from './sprint.js';
import { CameraSystem, CAMERA_PRESETS } from './cameras.js';
import { LightingSystem, sunTimes } from './lighting.js';
import { createKnockdowns } from './knockdowns.js';
import { createHydrantSpray } from './hydrant-spray.js';
import { createFiretruckWater } from './firetruck-water.js';
import { nearReflectiveWater, waterGraphicsMode } from './water-graphics.js';
import { createWaterSplash } from './water-splash.js';
import { createSkidEffects } from './skid-effects.js';
import { createWireSparks } from './wire-sparks.js';
import { createWallDebris } from './wall-debris.js';
import { createLooseCargo } from './car-cargo.js';
import { CityMapSystem, findRoute } from './city-map.js';
import { createMuralQuest, QUEST_MURALS } from './mural-quest.js';
import { setupSceneCulling, updateSceneCulling, cullAlso, showShadowStandIns } from './scene-culling.js';
import { installNodeFrameIds } from './node-frame-ids.js';
import { createBlockMQuest } from './block-m-quest.js';
import { loadTerrain, setPools, setOnTerrain, groundHeight, waterLevel, nearestWater, riverDepth, streamGround, updateGroundStreaming, putStreamedGround, streamNear, groundStreamCenter } from './terrain.js';
import { loadYardData, allYards, squareYards } from './yards.js';
import { LIFT } from './ground-lifts.js';
import { buildCascades, CASCADE_START } from './cascades.js';
import { buildRiverPeople } from './river-people.js';
import { buildAnimals } from './animals.js';
import { createCrowFlocks, crowPopulation } from './crow-flocks.js';
import { buildBandShell } from './band-shell.js';
import { buildRestrooms } from './restrooms.js';
import { buildDraftedHouses } from './drafted-houses.js';
import { buildHelipads } from './helipads.js';
import { speedLimitAt } from './speed-limits.js';
import { townTime, crowdShares, trafficShare } from './town-clock.js';
import { createMichiganGameDay, MICHIGAN_CAR_LOOK, isMichiganRewardLook, defaultPaintAfterGameDayReset } from './michigan-game-day.js';
import { createSeats } from './seats.js';
import { BOOBER_HAIL_RANGE, createBooberRideState, hailBoober, cancelBooberHail, boardBoober, setBooberDestination, arriveBoober, finishBooberRide } from './boober-ride-state.js';
import { booberPlayerSnapshotPosition, resetBooberRideForRestore, performBooberSkip } from './boober-trip-lifecycle.js';
import { CityAudioSystem } from './audio-system.js';
import { fetchWeather, createPrecipitation } from './weather.js';
import { setRoadWeather } from './road-feel.js';
import { createFallingLeaves } from './falling-leaves.js';
import { createOutdoors } from './outdoors.js';
import { fetchRiverFlow } from './river-gauge.js';
import { fetchRiverPfas } from './river-pfas.js';
import { createPlanes } from './planes.js';
import { createAirport, onAirfield, PAVE, GROUND_KINDS } from './airport.js';
import { createScooters } from './scooters.js';
import { buildBikeRacks } from './bike-racks.js';
import { probe, gpuTimer } from './gpu-probe.js';
import { buildPools } from './pools.js';
import { buildOutdoorSeating } from './outdoor-seating.js';
import { setStreetLife } from './street-life.js';
import { setSitSpots } from './pedestrian-system.js';
import { buildBallDiamonds } from './ball-diamonds.js';
import { buildFootballFields } from './football-fields.js';
import { buildBleachers } from './bleachers.js';
import { buildRoundabouts } from './roundabouts.js';
import { buildFreewayBarriers } from './freeway-barriers.js';
import { buildBoatDocks } from './boat-docks.js';
import { buildTruckRigs } from './trailers.js';
import { buildSpecialVehicles, liftCar, lowerCar } from './special-vehicles.js';
import { buildSkatePark } from './skate-park.js';
import { buildParkingStructures } from './parking-structures.js';
import { buildMtbTrails } from './mtb-trails.js';
import { buildBikeRoutes } from './bike-routes.js';
import { buildB2BTrail } from './b2b-trail.js';
import { buildBrickStreets } from './brick-streets.js';
import { buildUtilityPoles } from './utility-poles.js';
import { B2B_NAME, onB2B } from './b2b-route.js';
import { dressForSnow, loadSnowCover } from './snow-cover.js';
import { createMoon } from './moon.js';
import { createStars } from './sky-stars.js';
import { waterDisturb, setShopHour } from './tsl-materials.js';
import { onSeason, refreshSeason, seasonChoice, seasonDate, setSeasonChoice } from './seasons.js';
import { buildRoadWork } from './road-work.js';
import { buildPotholes } from './potholes.js';
import { buildSpeedHumps } from './speed-humps.js';
import { buildCurbCarts, cartDay } from './curb-carts.js';
import { CHAMPION_TREES } from './champion-trees.js';
import { VideoRecorder } from './recorder.js';
import { createGroundShade } from './ground-shade.js';
import { buildFarCity } from './far-city.js';
import { createFarArterials } from './far-traffic.js';

// the code and its data in (index.html says so on the loading screen when they don't come)
window.cityCodeLoaded = true;

// In its own window on the Mac the top strip is the title bar, which takes the clicks: the top panels sit below it
if (window.webkit?.messageHandlers?.lampNative && /Mac/.test(navigator.platform) && navigator.maxTouchPoints === 0) document.documentElement.classList.add('mac-window');

// Application setup, shader warm-up and frame loop.
//
// Lamp: a change that can't be swapped into the running city runs this file's code again in place (lamp-game.js,
// "Running the game's code again"). What's slow to make is kept through that with live.keep: the renderer and its
// compiled shaders, the ground's heights (terrain.js) and each part of the city, which is built again only when its own
// code, the map data it's built from (its `from`: CITY_MAP and the rest below) or a part it's built from (its
// `inputs`) changed, the rest of the city kept as it is. The scene, the camera and the lights are kept too: three.js
// works out how to draw every object anew for a new one of them, which held the game still for a second at each change.
// Everything else here (the HUD, the controllers, the sound) is made again from the page as it is now.
const live = hot(import.meta);
// how many times the code has run in this page (more than once after a change while it's played: see watchWork)
const liveRuns = live.keep('liveRuns', () => ({ n: 0 }));
liveRuns.n++;

// The generated data each part of the city is built from (its keep's `from`): a change to one, a street's lanes added to
// the map or new tree points, builds those parts again in place.
const CITY_MAP = 'js/city-geodata.js';
const BUILDING_DATA = ['js/building-geodata.js', 'js/building-geodata.bin.gz'];
const TREE_DATA = ['js/tree-geodata.js', 'js/tree-geodata.bin.gz', 'js/tree-placements.js'];

async function initApp() {
  let racingZones = null;
  // where an uncaught error came from, for the log (Lamp's loop rethrows it, so the log's own line names only the loop)
  if (!window.__stackLogged) {
    window.__stackLogged = true;
    window.addEventListener('error', (e) => { if (e.error?.stack) console.error(`[stack] ${e.error.stack.split('\n').slice(0, 8).join(' | ')}`); });
  }
  const container = document.getElementById('canvas-container');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');
  const loadingTrack = loadingOverlay ? loadingOverlay.querySelector('.loader-track') : null;
  const loadingFill = document.getElementById('loading-progress');
  // (a passing error while the code came in may have hidden it: index.html)
  if (loadingTrack) loadingTrack.style.visibility = '';
  // the city's road closures asked for now, while the city builds, and waited for only where traffic is built
  const closuresReady = loadCityClosures().catch(() => null);
  // Only shader compilation has measurable progress; other stages use the sweeping bar.
  const setLoadingProgress = (p) => {
    if (!loadingFill) return;
    if (loadingTrack) loadingTrack.classList.remove('is-indeterminate');
    loadingFill.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
  };

  // The words over everything once the graphics are gone (see the renderer below)
  function graphicsGone(why) {
    log(`[device] graphics lost (${why})`);
    if (document.getElementById('graphics-gone')) return;
    const d = document.createElement('div');
    d.id = 'graphics-gone';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#0d1117;color:#fff;font:600 44px system-ui,sans-serif;text-align:center;padding:60px';
    d.innerHTML = '<div>The graphics stopped</div><div style="font-weight:400;font-size:30px;opacity:.75;max-width:1100px">Close Go To Ann Arbor and open it again. You\'ll be back where you were.</div>';
    document.body.appendChild(d);
  }

  // Lamp: a start with the renderer kept (see the top of this file) shows no loading screen and doesn't wait for it
  let warmStart = false;
  let paintedAt = -Infinity;
  const LAST_STAGE = 'Preparing shadows and the first frame...';
  async function showLoadingStage(message) {
    if (loadingStatus) loadingStatus.textContent = message;
    if (loadingTrack) loadingTrack.classList.add('is-indeterminate');
    if (document.hidden || warmStart) return;
    // (on a phone, a quarter second idle first: Safari's engine collects what the stage before let go only when the page
    // is idle that long, and without it the start's leftovers pile up to a peak the phone stops the page at: about
    // 2.8 GB to 2.45 GB at its worst, with the road markings cut a batch at a time (terrain.js), for three seconds more)
    // (and a second and a half before the last stage, with the city built: what the whole build let go is collected then,
    // not left in the page as it plays, about 110 MB on average there, and no start left holding 1.9 GB)
    if (TIER.name === 'phone') await new Promise((resolve) => setTimeout(resolve, message === LAST_STAGE ? 1500 : 250));
    // (a frame waited for only when the last label has been up a while: each wait is a frame and a timer, and a
    // label shown for less than that isn't read)
    if (performance.now() - paintedAt < 150) return;
    // Let the label paint before synchronous work. The timeout also lets hidden tabs keep loading.
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 100);
      requestAnimationFrame(() => {
        clearTimeout(timeout);
        setTimeout(resolve, 0);
      });
    });
    paintedAt = performance.now();
  }

  await showLoadingStage('Initializing graphics...');

  // 1. Initialize Three.js WebGPURenderer with 32-bit float reversedDepthBuffer
  // Lamp: what a Mac draws. WebKit compiles the WebGPU path's shaders for 20-50 s before the first frame, and the
  // WebGL 2 one in a few, so it draws with WebGL 2. The clustered street, shop and car lights and the reflections
  // add ~8 s more to the start and are left off. Lamp's runtime draws it at 1920x1080 wherever it's played.
  // On a phone or tablet (device-tier.js) it draws without shadows or the glow, smaller, and builds less of the city.
  const QUALITY = {
    tier: TIER.name,
    phone: TIER.name === 'phone',
    antialias: TIER.antialias,
    shadows: TIER.shadows,
    streetLights: false,
    bloom: TIER.bloom,
    ao: !!TIER.ao,
    outskirts: TIER.outskirts
  };
  // Kept through a change: a new one would compile every shader again.
  const renderer = await live.keep('renderer', async () => {
    const made = new THREE.WebGPURenderer({ antialias: QUALITY.antialias, powerPreference: 'high-performance', reversedDepthBuffer: true, forceWebGL: true });
    try {
      await made.init();
    } catch (e) {
      // no WebGL at all: the browser shuts the page out of 3D after its graphics were lost, until the app opens again
      graphicsGone('no WebGL: ' + e.message);
      throw e;
    }
    return made;
  });
  // The graphics lost (the Xbox drops the page's GPU context when it runs short, e.g. while a change builds most of
  // the city again beside the old one): three.js then draws nothing for good, a black screen at 60 fps. Opening the
  // page again doesn't help (its browser then refuses WebGL to the page until the app itself is opened again), so it
  // says so on screen.
  renderer.onDeviceLost = (info) => { renderer._isDeviceLost = true; graphicsGone(info?.message || 'no reason given'); };
  if (renderer._isDeviceLost) graphicsGone('lost before this change');
  useRenderer(renderer); setMultiRangeRenderer(renderer);
  installNodeFrameIds(renderer);
  // once a page: which GPU WebGL draws with and how fast its JavaScript runs (gpu-probe.js)
  probe(renderer);
  const gpuTime = gpuTimer(renderer);
  // Lamp's runtime draws it at 1920x1080 and fits that to the window (game() below).
  renderer.shadowMap.enabled = QUALITY.shadows;
  // A shadow is drawn from an opaque material's shape alone, but three.js reads its colour's alpha into the shadow
  // shader all the same, and so builds and compiles the whole colour (a building's facade: ~115 KB of shader for each
  // of its shadows). An opaque material's shadow is made as if it had no colour; one that's see-through or cut out by
  // its alpha keeps it, and so does one marked `userData.shadowFromColor`.
  if (typeof renderer._getShadowNodes === 'function' && !renderer._getShadowNodes.shapeOnly) {
    const ownShadowNodes = renderer._getShadowNodes.bind(renderer), shapeOnly = new WeakMap();
    renderer._getShadowNodes = (m) => {
      if (!m.colorNode || m.transparent || m.alphaTest > 0 || m.alphaTestNode || m.userData.shadowFromColor) return ownShadowNodes(m);
      let shape = shapeOnly.get(m);
      if (!shape) shapeOnly.set(m, (shape = Object.create(m, { colorNode: { value: null } })));
      return ownShadowNodes(shape);
    };
    renderer._getShadowNodes.shapeOnly = true;
  }
  // An instanced mesh with none of its places in use (a splash, the rigs not towing, the far ducks while none are far)
  // is a draw of nothing, in the view and both shadow cascades: about 70 a frame. Not drawn (three's own culling hook;
  // a render bundle's objects are left to it, recorded once for whatever they hold later)
  const drawing = renderer.drawingPipeline;
  if (drawing?.isCulled && !drawing.isCulled.skipsEmpty) {
    const culled = drawing.isCulled;
    drawing.isCulled = function (object, camera) {
      return (object.isInstancedMesh && object.count === 0 && !(this._bundleDepth > 0)) || culled.call(this, object, camera);
    };
    drawing.isCulled.skipsEmpty = true;
  }
  if (QUALITY.streetLights) renderer.lighting = new ClusteredLighting(256, 32, 28, 48);

  // Start-up phase timings (logged once as "[init] ...") to keep load-time regressions traceable
  // with ?memory in the address, each stage of the start logs what the city holds then (memory-report.js), to find the start's peak
  let scene = null;
  let initTimings = [];
  let initMark = performance.now();
  const markInit = (label) => {
    const now = performance.now();
    initTimings.push(`${label} ${Math.round(now - initMark)}ms`);
    if (MEASURE_MEMORY && scene) memoryCheckpoint(label, scene, renderer, log);
    initMark = performance.now();
  };

  // Whether this renderer has compiled the city's shaders already: kept with it, so the code running again for a change
  // starts without the loading screen, the shader pass or the warm-up frame (what's new compiles as it's first drawn).
  const warm = live.keep('warm', () => ({ compiled: false }), { inputs: [renderer] });
  warmStart = warm.compiled;
  if (warmStart && loadingOverlay) {
    loadingOverlay.style.transition = 'none';
    loadingOverlay.classList.add('hidden');
  }
  markInit('renderer');

  // 2. Scene, atmosphere and lighting
  await showLoadingStage('Creating sky and environment lighting...');
  scene = live.keep('scene', () => new THREE.Scene());
  // What the run before put in the scene goes first, so the lights built here own only what they add: each part of the
  // city comes back below, and the rest is made again.
  scene.clear();
  scene.matrixWorldAutoUpdate = true;
  const lighting = live.keep('lighting', () => {
    const made = new LightingSystem(scene, renderer);
    const own = [...scene.children];
    return { made, own, dispose() { made.release(); for (const object of own) object.removeFromParent(); } };
  }, { inputs: [scene, renderer] });
  scene.add(...lighting.own);
  const lightingSystem = lighting.made;
  const precipitation = createPrecipitation(); // rain & snow (weather.js)
  scene.add(precipitation.mesh);
  const fallingLeaves = createFallingLeaves(); // leaves coming down in the fall (falling-leaves.js)
  scene.add(fallingLeaves.mesh);
  markInit('lighting');

  // Lamp: the ground's real heights, which everything below is set on (terrain.js)
  await showLoadingStage('Reading the ground\'s heights...');
  const heights = await loadTerrain();
  markInit('terrain');
  // On a phone, or a Mac without much memory (device-tier.js), the ground is built only around where the player starts
  // and filled in as they go (the frame below): where the last play left them, else the car's start on Main St
  {
    const saved = load('player');
    const at = (saved?.version === 2 && saved.entities?.[saved.activeMode]) || { x: -23, z: 228 };
    streamGround(TIER.stream, Number.isFinite(at.x) ? at.x : -23, Number.isFinite(at.z) ? at.z : 228);
  }
  // 3. Build Ann Arbor's Geography, Landmarks, Blocks, Street Details & Traffic
  // Lamp: each part of the city is built into a group of its own, set on the ground and cut for culling there
  // (cityPart), and kept through a change that isn't its own (see the top of this file): `inputs` are what it's built
  // from, so a part built again builds again the parts made from it. Each part's time is in the "[init]" line.
  // `cull` is setupSceneCulling, named in each part's build so a change to the culling builds the culled parts again.
  // A `still` part never changes once built: its meshes keep their vertex data on the GPU only (gpu-only.js).
  function cityPart(build, { cull = null, still = false } = {}) {
    const group = new THREE.Group();
    const made = build(group);
    // A part that waits for its ground layers (terrain.js) is put together once they're in
    if (made instanceof Promise) return made.then((m) => finishPart(group, m, cull, still));
    return finishPart(group, made, cull, still);
  }
  function finishPart(group, made, cull, still) {
    // Island-wide static geometry: chunk & distance-cull the small props, shadow stand-ins for the big casters
    // (scene-culling.js)
    const culled = cull ? cull(group, [group], QUALITY.shadows) : []; // no stand-ins without shadows
    // (on a phone, its triangles' shared corners shared first: gpu-only.js compactVertices)
    // (its still meshes that share a material drawn as one, each still culled on its own: multi-range.js. Not on a
    // phone, where memory is short: the merge holds a second copy of the part's vertices while it's made, and comes
    // before the shared corners above could shrink them)
    const merged = still && TIER.name !== 'phone' ? multiRange(group, renderer) : [];
    if (still) gpuOnly(group, { compact: TIER.name === 'phone' });
    for (const m of merged) gpuOnly(m);
    return {
      group, made, culled,
      dispose() {
        group.removeFromParent();
        group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); });
        for (const m of merged) m.geometry.dispose();
      }
    };
  }
  await showLoadingStage('Building streets, parks and the Huron River...');
  // Lamp: the yards, woods and curb cuts, read from their own files (yards.js): where the city streams, the yards'
  // squares are read only as the player comes near; built whole, every square now
  await loadYardData();
  const grid = await live.keep('grid', () => cityPart(async (g) => {
    const made = buildCityGrid(g, TIER.stream ? null : await allYards());
    // Lamp: the street level built flat at y = 0, set on the ground (cut on several cores the first time, then read
    // back from what that start saved: terrain.js), and the yards near the player when they stream
    await Promise.all([setOnTerrain(g.getObjectByName('CityGrid')), streamNear(made.yardLayers)]);
    return made;
  }, { cull: setupSceneCulling, still: true }), { inputs: [heights], from: [CITY_MAP, 'js/cascades.js', 'js/river.js', 'js/water-graphics.js', 'js/golf.js', 'js/tsl-materials.js', 'js/playgrounds.js',
    'js/yards.js', 'data/yards/index.json', 'data/woods.bin.gz', 'data/curb-cuts.bin.gz'] });
  const cityGrid = grid.made;
  restoreCityGrid(cityGrid.shared);
  markInit('cityGrid');
  // Lamp: the Argo Cascades' rocks and white water, on the steps of their water (cascades.js)
  const cascadesPart = live.keep('cascades', () => cityPart((g) => buildCascades(g, waterLevel)), { inputs: [heights, grid] });
  // Lamp: kayakers and tubers on their way down the river from the cascades (river-people.js)
  const riverPeoplePart = live.keep('riverPeople', () => cityPart((g) => buildRiverPeople(g)), { inputs: [heights, grid], from: ['js/river-people.js'] });
  // the real aircraft overhead (planes.js)
  const planesPart = live.keep('planes', () => cityPart((g) => createPlanes(g)), { from: ['js/planes.js', 'js/live-feeds.js'] });
  // the rental scooters where they really stand (scooters.js)
  const scootersPart = live.keep('scooters', () => cityPart((g) => createScooters(g)), { inputs: [heights], from: ['js/scooters.js', 'js/live-feeds.js', 'data/scooters-sample.json'] });
  // the bike racks round town with bicycles locked to them, and the e-bike docks by the Diag, to borrow from (bike-racks.js)
  const racksPart = await live.keep('bikeRacks', () => cityPart((g) => buildBikeRacks(g), { cull: setupSceneCulling }), { inputs: [heights], from: ['js/bike-racks.js', 'data/bike-racks.json'] });
  // the town's outdoor swimming pools, to swim in, and to sink a car in (pools.js); their water is the river's kind
  const poolsPart = await live.keep('pools', () => cityPart((g) => buildPools(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/pools.js', 'data/pools.json'] });
  setPools(poolsPart.made);
  // the tables and chairs out on the patios and the sidewalks in front of the cafes, restaurants and bars (outdoor-seating.js)
  const seatingPart = await live.keep('outdoorSeating', () => cityPart((g) => buildOutdoorSeating(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/outdoor-seating.js', 'data/outdoor-seating.json'] });
  // the baseball and softball diamonds in the parks and at the schools (ball-diamonds.js)
  const diamondsPart = await live.keep('ballDiamonds', () => cityPart((g) => buildBallDiamonds(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/ball-diamonds.js', 'data/ball-diamonds.json'] });
  const footballPart = await live.keep('footballFields', () => cityPart((g) => buildFootballFields(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/football-fields.js'] });
  // the bleachers by the fields and tracks (bleachers.js)
  // the freeways' guardrails, cable and concrete median barriers (freeway-barriers.js)
  const barriersPart = await live.keep('freewayBarriers', () => cityPart((g) => buildFreewayBarriers(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: [CITY_MAP, 'js/freeway-barriers.js', 'js/overpass-data.js'] });
  // the roundabouts' central islands (roundabouts.js)
  const roundaboutsPart = await live.keep('roundabouts', () => cityPart((g) => buildRoundabouts(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/roundabouts.js', 'js/roundabout-data.js'] });
  const bleachersPart = await live.keep('bleachers', () => cityPart((g) => buildBleachers(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/bleachers.js', 'data/bleachers.json'] });
  // the docks and boat launches on the river and its ponds, with boats tied up (boat-docks.js)
  const docksPart = await live.keep('boatDocks', () => cityPart((g) => buildBoatDocks(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/boat-docks.js', 'data/boat-docks.json'] });
  // the Ann Arbor Skatepark in Veterans Memorial Park (skate-park.js)
  const skatePart = await live.keep('skatePark', () => cityPart((g) => buildSkatePark(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/skate-park.js', 'data/skate-park.json'] });
  // what's on the mountain bike trails: rocks, roots, logs, berms, tabletops and trail posts (mtb-trails.js)
  const mtbPart = await live.keep('mtbTrails', () => cityPart((g) => buildMtbTrails(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/mtb-trails.js', 'data/mtb-trails.json'] });
  // the Border to Border Trail's fresh asphalt and centre line, its wayfinding signs and markers (b2b-trail.js)
  const b2bPart = await live.keep('b2bTrail', () => cityPart((g) => buildB2BTrail(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/b2b-trail.js', 'js/b2b-route.js', 'js/b2b-data.js'] });
  // Ann Arbor's brick streets by Kerrytown and the Old Fourth Ward, paved over the asphalt (brick-streets.js)
  const brickPart = await live.keep('brickStreets', () => cityPart(async (g) => {
    const made = buildBrickStreets(g);
    await setOnTerrain(g); // cut along the road's own triangles, 3 mm over it (brick-streets.js)
    return made;
  }, { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/brick-streets.js', 'js/brick-streets-data.js'] });
  // the overhead wires of the older neighbourhoods and arterials: wooden poles, crossarms, sagging lines (utility-poles.js)
  const polesPart = live.keep('utilityPoles', () => cityPart((g) => buildUtilityPoles(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/utility-poles.js'] });
  // Ann Arbor Municipal Airport south of town, with helicopters parked by the FBO to fly (airport.js)
  const airportPart = live.keep('airport', () => cityPart((g) => createAirport(g)), { inputs: [heights], from: ['js/airport.js', 'js/airport-data.js'] });
  // Lamp: the moon in its real phase (moon.js)
  const moonPart = live.keep('moon', () => cityPart((g) => createMoon(g)), { from: ['js/moon.js'] });
  // the stars where they really are over Ann Arbor at the game's time (sky-stars.js)
  const starsPart = live.keep('stars', () => cityPart((g) => createStars(g)), { from: ['js/sky-stars.js', 'js/star-catalog.js'] });
  // how dark the sky is round a camera: the town's glow washes out the faint stars downtown, less out in the country
  // or high up (0 downtown, 1 dark)
  const starsAt = (cam) => {
    const p = cam.position, away = Math.hypot(p.x, p.z);
    const dark = Math.max(Math.min(1, Math.max(0, (away - 2500) / 4000)), Math.min(1, Math.max(0, (p.y - 150) / 600)));
    return { night: lightingSystem.uNightFactor.value, cover: lightingSystem.sky.cloudCoverage.value, dark, time: performance.now() / 1000 };
  };
  await showLoadingStage('Laying out the hills of Washtenaw County...');
  const outskirtsPart = live.keep('outskirts', () => cityPart((g) => buildOutskirts(g), { cull: setupSceneCulling, still: true }),
    { inputs: [heights, grid], from: ['js/outskirts.js'] });
  const outskirts = outskirtsPart.made;
  markInit('outskirts');
  await showLoadingStage('Building the Big House...');
  const landmarks = live.keep('landmarks', () => cityPart((g) => buildLandmarks(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: [CITY_MAP, 'js/stadium-geodata.js', 'js/campus-landmarks.js', 'js/more-landmarks.js', 'js/nickels-arcade-details.js', 'js/merge-static.js', 'js/landmarks.js'] });
  const muralsPart = live.keep('muralQuestArt', () => cityPart((g) => buildMurals(g, QUEST_MURALS), { still: true }),
    { inputs: [heights], from: ['js/art-places.js', 'js/murals.js', 'js/mural-quest.js'] });
  // the parking structures, to drive up floor by floor; they stand in for the survey's blocks (parking-structures.js)
  const parkingPart = await live.keep('parkingStructures', () => cityPart((g) => buildParkingStructures(g), { cull: setupSceneCulling, still: true }),
    { inputs: [heights], from: ['js/parking-structures.js', 'data/parking-structures.json'] });
  // the West Park Band Shell, closed and fenced in, in place of the survey's block (band-shell.js)
  const bandShellPart = live.keep('bandShell', () => cityPart((g) => buildBandShell(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/band-shell.js'] });
  // the town's public restrooms and portable toilets, where the map has them (restrooms.js)
  const restroomsPart = await live.keep('restrooms', () => cityPart((g) => buildRestrooms(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/restrooms.js', 'data/restrooms.json'] });
  // houses drafted from street photos by Open Facades, each in place of the survey's block where it really stands (drafted-houses.js)
  const draftedPart = await live.keep('draftedHouses', () => cityPart((g) => buildDraftedHouses(g), { cull: setupSceneCulling, still: true }), { inputs: [heights], from: ['js/drafted-houses.js', 'js/drafted/spec-render.js', 'js/drafted/generator.js', 'js/drafted-yards.js', 'data/drafted-houses.json'] });
  const landmarkColliders = [...landmarks.made.colliders, ...parkingPart.made.colliders, ...bandShellPart.made.colliders, ...restroomsPart.made.colliders, ...draftedPart.made.colliders];
  markInit('landmarks');
  await showLoadingStage('Generating building footprints and facades...');
  // house numbers by the front doors (build-addresses.py, the city's Address Points)
  // the city's land use and historic districts (build-districts.py): building looks and the location label ask them
  const districtBytes = await asset('data/districts.json');
  setDistricts(districtBytes ? JSON.parse(new TextDecoder().decode(districtBytes)) : null);
  const hoodBytes = await asset('data/neighborhoods.json'); // the city's neighbourhoods, for the label and the map
  setNeighborhoods(hoodBytes ? JSON.parse(new TextDecoder().decode(hoodBytes)) : null);
  const addressBytes = await asset('data/addresses.json');
  const addresses = addressBytes ? JSON.parse(new TextDecoder().decode(addressBytes)) : null;
  const gasBytes = await asset('data/gas-stations.json');
  const gasStations = gasBytes ? JSON.parse(new TextDecoder().decode(gasBytes)) : null;
  // (under one, a car's nitrous bottle is filled: below)
  const gasCanopies = canopyFootprints(gasStations, true);
  // the roof shapes OpenStreetMap's mappers tagged (build-roof-shapes.py), for the houses that have one
  const roofBytes = await asset('data/roof-shapes.json');
  setRoofShapes(roofBytes ? JSON.parse(new TextDecoder().decode(roofBytes)) : null);
  // how houses and shopfronts really look: the assessor's records and street photos (build-building-looks.py)
  const looksBytes = await asset('data/building-looks.json');
  setBuildingLooks(looksBytes ? JSON.parse(new TextDecoder().decode(looksBytes)) : null);
  // what kind of business each named storefront is (build-shop-types.py), before the shop walls are built
  const shopTypeBytes = await asset('data/shop-types.json');
  setShopTypes(shopTypeBytes ? JSON.parse(new TextDecoder().decode(shopTypeBytes)) : null);
  const blocks = live.keep('blocks', () => cityPart((g) => buildCityBlocks(g, landmarkColliders, addresses, gasStations), { cull: setupSceneCulling, still: true }),
    { inputs: [heights, landmarks, parkingPart, bandShellPart, restroomsPart, draftedPart], from: [CITY_MAP, ...BUILDING_DATA, 'data/addresses.json', 'data/districts.json', 'data/gas-stations.json', 'data/roof-shapes.json', 'data/building-looks.json', 'data/shop-types.json', 'js/shop-types.js', 'js/buildings.js', 'js/building-footprints.js', 'js/building-details.js', 'js/tsl-materials.js', 'js/houses.js', 'js/trees.js'] });
  const cityBlocks = blocks.made;
  markInit('blocks');
  // Lamp: the far city, every building and house past the detailed ones' reach as a plain block (far-city.js)
  const farCityPart = live.keep('farCity', () => cityPart((g) => buildFarCity(g, cityBlocks.farRecords,
    blocks.group.getObjectByName('AnnArborHouses')?.userData.stream), { still: true }),
  { inputs: [heights, blocks], from: ['js/far-city.js', 'js/houses.js'] });
  const allColliders = [...landmarkColliders, ...cityBlocks.colliders, ...outskirts.colliders, ...(cityGrid.colliders || [])];

  await showLoadingStage('Placing trees, streetlights and street furniture...');
  // Lamp: trees, lamps and street furniture were placed on the ground as they were built; the street level under them
  // is set on it here
  // the city's hydrants and park benches, tables, shelters and courts (build-street-furniture.py)
  const furnitureBytes = await asset('data/street-furniture.json');
  const streetFurniture = furnitureBytes ? JSON.parse(new TextDecoder().decode(furnitureBytes)) : null;
  const details = await live.keep('streetDetails', () => cityPart(async (g) => {
    const made = buildStreetDetails(g, allColliders, streetFurniture, parkingPart.made.inside, draftedPart.made.yard || [], bleachersPart.made.colliders || []);
    await setOnTerrain(g.getObjectByName('StreetDetails'));
    return made;
  }, { cull: setupSceneCulling, still: true }), { inputs: [heights, grid, outskirtsPart, landmarks, blocks, parkingPart, draftedPart, bleachersPart], from: [...TREE_DATA, 'data/street-furniture.json', 'js/street-details.js', 'js/basketball-courts.js', 'js/tree-placements.js', 'js/drafted-yards.js', 'js/trees.js', 'js/champion-trees.js'] });
  const streetDetails = details.made;
  markInit('streetDetails');
  await showLoadingStage('Creating traffic and pedestrian routes...');
  // Buildings turned along non-grid streets have oriented colliders whose world bounds reach past their lots: they stay
  // inside the property line anyway, so the road network (lanes & sidewalks) doesn't need them.
  // Elevated building sections that clear even a bus don't obstruct ground traffic (Lamp: measured from the ground
  // under them, as colliders' heights are the world's since the city stands on terrain.js's heights).
  const traffic = await live.keep('traffic', () => cityPart(async (g) => createTrafficSystem(g, grid.made.sidewalks, [
    ...grid.made.footprints,
    ...details.made.footprints,
    ...parkingPart.made.footprints,
    bandShellPart.made.footprint,
    ...restroomsPart.made.footprints,
    // the cafes' tables and chairs out on the sidewalks, walked round (never in the way of the cars' lanes)
    ...(seatingPart.made.obstacles || []).map((o) => ({ minX: o.x - o.r, maxX: o.x + o.r, minZ: o.z - o.r, maxZ: o.z + o.r, pedestrianOnly: true })),
    ...allColliders.filter((c) => !c.obb
      && (c.minY ?? 0) - groundHeight((c.minX + c.maxX) * 0.5, (c.minZ + c.maxZ) * 0.5) < 3.5)
  ], details.made.signalIntersections, await closuresReady)), { inputs: [heights, grid, outskirtsPart, landmarks, blocks, details, seatingPart], from: [CITY_MAP, 'data/city-closures.json', 'js/pedestrian-system.js', 'js/road-network.js', 'js/curb-parking.js'] });
  const trafficSystem = traffic.made;
  let combat = null;
  let shrineTrial = null, shrineTutorial = null, shrineRestartDialog = null;
  markInit('traffic');
  // Lamp: the far fleet on the freeways (US-23, I-94, M-14), beyond the near traffic's reach round the player: thinner
  // and not as far out on the lighter tiers
  const highway = live.keep('highwayTraffic', () => cityPart((g) => createHighwayTraffic(g, freewayLanes(traffic.made.network), {
    hideNear: VEHICLE_RADIUS - 20,
    gapScale: TIER.name === 'full' ? 1 : TIER.name === 'light' ? 1.25 : TIER.name === 'slow' ? 2 : 3,
    farCull: 1600 * Math.max(0.5, TIER.farCut)
  })), { inputs: [grid, traffic], from: [CITY_MAP, 'js/road-network.js'] });
  const highwayTraffic = highway.made;
  // Lamp: and the far fleet on the arterials, beyond the near traffic's reach (far-traffic.js)
  const arterial = live.keep('arterialTraffic', () => cityPart((g) => createFarArterials(g, traffic.made.network, {
    hideNear: VEHICLE_RADIUS - 20
  })), { inputs: [grid, traffic], from: [CITY_MAP, 'js/road-network.js', 'js/far-traffic.js'] });
  const arterialTraffic = arterial.made;
  await showLoadingStage('Adding road markings...');
  const roadPaint = await live.keep('roadPaint', () => cityPart(async (g) => {
    const made = buildRoadPaint(g, traffic.made.network);
    // (waited for: its strips are read for the cut, so they're handed to the GPU only once they're on the ground)
    await setOnTerrain(made, 0); // its strips come cut to length (road-paint.js)
    // in chunks, culled out of sight and far off (scene-culling.js); thin far strips are widened on screen
    made.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingSphere();
      o.geometry.boundingSphere.radius += 16;
    });
    return made;
  }, { cull: setupSceneCulling, still: true }), { inputs: [heights, traffic], from: [CITY_MAP, 'js/road-network.js', 'js/road-paint.js', 'js/curb-parking.js'] });
  markInit('roadPaint');
  // the protected bike lanes' flex posts and curbs, the boardwalks and steps, and the BIKE ROUTE signs (bike-routes.js)
  const bikeRoutesPart = await live.keep('bikeRoutes', () => cityPart((g) => buildBikeRoutes(g, traffic.made.network), { cull: setupSceneCulling, still: true }), { inputs: [heights, traffic], from: [CITY_MAP, 'js/bike-routes.js'] });
  // Traffic lights and stop & yield signs where the road network put them (traffic-controls.js)
  const controlsPart = live.keep('trafficControls', () => cityPart((g) => buildTrafficControls(g, traffic.made.network), { cull: setupSceneCulling, still: true }), { inputs: [heights, traffic, details], from: ['js/traffic-controls.js'] });
  // the crosswalks between junctions, with their flashing beacons and hybrid beacons where the map has them
  // (midblock-crossings.js, data/ped-beacons.json): found on the road network, then drawn
  const beaconBytes = await asset('data/ped-beacons.json');
  trafficSystem.setPedBeacons?.(beaconBytes ? JSON.parse(new TextDecoder().decode(beaconBytes)).beacons : []);
  const midblockPart = live.keep('midblockBeacons', () => cityPart((g) => buildMidblockBeacons(g, traffic.made.network.mids || [])), { inputs: [heights, traffic], from: ['js/midblock-crossings.js', 'data/ped-beacons.json'] });
  // the pedestrian signals at the lights' crosswalks, on the walkers' own timing (ped-signals.js)
  const pedSignalsPart = live.keep('pedSignals', () => cityPart((g) => buildPedSignals(g, traffic.made.network), { cull: setupSceneCulling, still: true }), { inputs: [heights, traffic], from: ['js/ped-signals.js', 'js/pedestrian-routes.js'] });
  // Signs over the real shops, restaurants and cafes (shop-signs.js, from OpenStreetMap)
  const signsPart = live.keep('shopSigns', () => cityPart((g) => buildShopSigns(g), { cull: setupSceneCulling, still: true }), { inputs: [heights, blocks], from: ['js/shop-signs.js', 'js/shop-types.js', 'data/shop-types.json'] });
  await showLoadingStage('Laying the railroads...');
  // The tracks and the trains on them, stood on the ground where they're built (railways.js)
  // where streets cross the tracks at grade, with gates (build-rail-crossings.py, OpenStreetMap)
  const crossingBytes = await asset('data/rail-crossings.json');
  const railCrossings = crossingBytes ? JSON.parse(new TextDecoder().decode(crossingBytes)) : [];
  // Amtrak's Wolverine stops at Ann Arbor on its timetable (build-wolverine.py, from Amtrak's GTFS feed)
  const wolverineBytes = await asset('data/wolverine.json');
  const wolverine = wolverineBytes ? JSON.parse(new TextDecoder().decode(wolverineBytes)) : null;
  // its tracks and ties culled by distance like the rest of the town (their own cull distances), not drawn whole from
  // anywhere: on their own, as the trains move and the crossing arms are posed by their place in one mesh
  const cullRails = (g, roots, shadow) => {
    const rails = new THREE.Group();
    rails.name = 'Rails';
    for (const o of [...g.children]) if (o.name === 'RailTrack' || o.name === 'RailTies') rails.add(o);
    g.add(rails);
    return setupSceneCulling(g, [rails], shadow);
  };
  const railPart = live.keep('railways', () => cityPart((g) => buildRailways(g, railCrossings, wolverine), { cull: cullRails, still: true }), { inputs: [heights], from: ['data/rail-crossings.json', 'data/wolverine.json'] });
  const railways = railPart.made;
  // traffic and walkers stop at the crossings' gates while their lamps flash (traffic.js); handed over again on each
  // run of this file, as either part may have been made again by a change
  trafficSystem.setRailCrossings?.(railways.crossings || []);
  // Semis backed up to the loading docks, and pickups with their boats or cargo trailers parked (trailers.js): before
  // the parked cars, which keep off them and park the pickups that tow the trailers
  // (kept off the posts along the curbs and the blocks shut for road work, whose boxes are added after them)
  const curbKeep = { closures: traffic.made.closures || [], posts: [...(details.made.obstacles || []), ...(controlsPart.made?.obstacles || []),
    ...(pedSignalsPart.made?.obstacles || []), ...(polesPart.made?.obstacles || [])] };
  const rigsPart = await live.keep('truckRigs', () => cityPart((g) => buildTruckRigs(g, railways.nearTrack, allColliders, curbKeep)), { inputs: [heights, railPart], from: ['js/trailers.js', 'data/truck-docks.json', 'data/boat-docks.json'] });
  const truckRigs = rigsPart.made;
  truckRigs.moving = () => traffic.made.rollbacks(); // (the rollbacks out on the road, their beds ramps too)
  // Snowplows and tow trucks at the curb, trail buggies at the trailheads (special-vehicles.js): before the parked cars,
  // which keep off them
  const specialsPart = await live.keep('specials', () => cityPart((g) => buildSpecialVehicles(g, railways.nearTrack, allColliders, truckRigs.rollbacks, curbKeep)),
    { inputs: [heights, railPart, rigsPart], from: ['js/special-vehicles.js', 'data/mtb-trails.json'] });
  const specials = specialsPart.made;
  // Cars parked in the lots and along the main streets downtown, solid to the player (parked-cars.js)
  const parkedPart = live.keep('parkedCars', () => cityPart((g) => buildParkedCars(g, railways.nearTrack, [...parkingPart.made.stalls, ...pumpSpots(gasStations)], (x, z) => truckRigs.keepOut(x, z) || specials.keepOut(x, z), truckRigs.pickupSpots,
    (x, z) => controllerManager.solidAt(x, groundHeight(x, z) + 1, z), traffic.made.booberStops || [])), { inputs: [heights, parkingPart, rigsPart, specialsPart, traffic], from: ['js/parked-cars.js', 'js/curb-parking.js', 'js/railways.js', 'js/gas-stations.js', 'data/curb-cuts.bin.gz'] });
  const parkedCars = parkedPart.made;
  // Kayaks pulled up on the river's banks at the parks, to get into there (kayak-launches.js)
  const launchesPart = live.keep('kayakLaunches', () => cityPart((g) => buildKayakLaunches(g), { cull: setupSceneCulling }), { inputs: [heights], from: ['js/kayak-launches.js'] });
  const kayakLaunches = launchesPart.made;
  log(`[kayaks] ${kayakLaunches.count} on the banks`);
  // The Gallup Park canoe livery: its docks, racks, rental kayaks and pedal boats, and people out on its pond (gallup-livery.js)
  const liveryPart = live.keep('gallupLivery', () => cityPart((g) => buildLivery(g)), { inputs: [heights], from: ['js/gallup-livery.js', 'js/river-people.js'] });
  for (const c of parkedCars.colliders) allColliders.push(c);
  // The boxes that come and go as the city streams (parked cars, trees) and the cars the player leaves, patched into
  // each player's 48 m cells in place (controllers.js nearColliders): dropping the cells rebuilt them over every collider
  // in the city on the next step, 5-9 ms on a Mac and tens on the Xbox, every few seconds of driving downtown. A box
  // taken out swaps places with the last in the list (the cells keep each box's order in `_order`, not its place),
  // and leaves the cells around it too (a parked car shoved since it was put in them). A box may come back later
  // (a parked car drawn again), so it's left as it is.
  const colliderManagers = []; // the first player's, and the second's once split screen has started
  let colliderOrder = 1e9; // after every place in the list, which a full rebuild of the cells numbers from 0
  function addColliders(list) {
    for (const c of list) {
      if (allColliders[c._at] === c) continue; // (in already)
      c._at = allColliders.length;
      allColliders.push(c);
      c._order = colliderOrder++;
      for (const cm of colliderManagers) cm.refreshCollider(c);
    }
  }
  function removeColliders(gone) {
    const CELL = 48, cellKey = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);
    for (const c of gone) {
      if (!c) continue;
      const i = allColliders[c._at] === c ? c._at : allColliders.indexOf(c);
      if (i >= 0) {
        const last = allColliders.pop();
        if (last !== c) { allColliders[i] = last; last._at = i; }
      }
      for (const cm of colliderManagers) {
        const cells = cm._colliderCells;
        if (!cells) continue;
        for (let ix = Math.floor((c.minX - 16) / CELL); ix <= Math.floor((c.maxX + 16) / CELL); ix++) {
          for (let iz = Math.floor((c.minZ - 16) / CELL); iz <= Math.floor((c.maxZ + 16) / CELL); iz++) {
            const list = cells.get(cellKey(ix, iz));
            const j = list ? list.indexOf(c) : -1;
            if (j >= 0) { list[j] = list[list.length - 1]; list.pop(); }
          }
        }
      }
    }
  }
  // what moved in a way only its own code knows (a road work machine taken or left, everything put back by a reset):
  // every player's cells built again on their next step
  function dropColliderCells() {
    for (const cm of colliderManagers) cm._colliderCells = null;
  }
  // streamed, the parked cars near the camera come and go, and their boxes with them (parked-cars.js)
  parkedCars.onColliders = (added, removed) => {
    removeColliders(removed);
    addColliders(added);
  };
  // Road work: the blocks traffic.js closed, barricaded, coned and dug up (road-work.js); the machines are solid
  const roadWorkPart = live.keep('roadWork', () => cityPart((g) => buildRoadWork(g, traffic.made.closures)), { inputs: [heights, traffic], from: ['js/road-work.js'] });
  const roadWork = roadWorkPart.made;
  // Potholes from the City's 311 reports (potholes.js, build-potholes.py), felt as a jolt through the car
  const potholeBytes = await asset('data/potholes.json');
  const potholeData = potholeBytes ? JSON.parse(new TextDecoder().decode(potholeBytes)) : null;
  const potholesPart = live.keep('potholes', () => cityPart((g) => buildPotholes(g, potholeData), { cull: setupSceneCulling }), { inputs: [heights, grid], from: ['js/potholes.js', 'data/potholes.json'] });
  const potholes = potholesPart.made;
  log(`[potholes] ${potholes.count} on the streets`);
  // the speed humps and tables the city's Traffic Calming program built (speed-humps.js): a jolt, or a jump taken fast
  const humpBytes = await asset('data/speed-humps.json');
  const humpData = humpBytes ? JSON.parse(new TextDecoder().decode(humpBytes)) : null;
  const humpsPart = live.keep('speed-humps', () => cityPart((g) => buildSpeedHumps(g, humpData), { cull: setupSceneCulling }), { inputs: [heights, grid], from: ['js/speed-humps.js', 'data/speed-humps.json'] });
  log(`[humps] ${humpsPart.made.count} speed humps and tables`);
  // trash, recycling and compost carts out at the curb on today's pickup route (curb-carts.js): they fly when hit
  const cartBytes = await asset('data/collection-days.json');
  const cartData = cartBytes ? JSON.parse(new TextDecoder().decode(cartBytes)) : null;
  const cartsPart = live.keep('curb-carts', () => cityPart((g) => buildCurbCarts(g, cartData, addresses), { cull: setupSceneCulling }), { inputs: [heights, grid], from: ['js/curb-carts.js', 'data/collection-days.json', 'data/addresses.json'] });
  log(`[carts] ${cartsPart.made.count} carts${cartsPart.made.bags ? ` and ${cartsPart.made.bags} bags of leaves` : ''} out for ${cartsPart.made.day || 'no pickup today'}`);
  allColliders.push(...roadWork.colliders);
  allColliders.push(...truckRigs.colliders);
  allColliders.push(...specials.colliders);
  allColliders.push(...airportPart.made.colliders);
  allColliders.push(...bleachersPart.made.colliders);
  allColliders.push(...barriersPart.made.colliders);
  allColliders.push(...roundaboutsPart.made.colliders);
  // the big pools' fences (pools.js)
  allColliders.push(...(poolsPart.made.colliders || []));
  // the drafted yards' fence panels (drafted-yards.js)
  allColliders.push(...(draftedPart.made.fences || []));
  // the diamonds' backstops, dugouts and fences (ball-diamonds.js)
  allColliders.push(...(diamondsPart.made.colliders || []));
  // the town's helipads, painted on the roofs (or ground) where the map has them (helipads.js)
  const helipadsPart = live.keep('helipads', () => cityPart((g) => buildHelipads(g, allColliders), { still: true }), { inputs: [heights, blocks, landmarks, parkingPart], from: ['js/helipads.js'] });
  // Tree trunks, lamp posts, signal poles and sign posts: thin and solid, so the car crashes into them and the bike
  // throws its rider (`thin`: the helicopter flies through them)
  // and each goes over when a car hits it hard enough (knockdowns.js)
  const obstacleBox = (o) => {
    const g = groundHeight(o.x, o.z);
    const knock = o.kind && !o.fixed && (o.pose || o.parts?.length) ? { ...o, g, down: false } : null;
    return { minX: o.x - o.r, maxX: o.x + o.r, minZ: o.z - o.r, maxZ: o.z + o.r, minY: g - 1, maxY: g + 6, thin: true, knock };
  };
  // (and the houses' curbside mailboxes, each on its post: houses.js)
  const knockBoxOf = new Map();
  for (const o of [...(details.made.obstacles || []), ...(controlsPart.made.obstacles || []), ...(pedSignalsPart.made.obstacles || []), ...(seatingPart.made.obstacles || [])]) {
    const b = obstacleBox(o);
    knockBoxOf.set(o, b);
    allColliders.push(b);
  }
  // where the player can sit (seats.js): the benches, cafe chairs, picnic benches and bleachers, each with what knocks it over
  const seatObstacles = seatingPart.made.obstacles || [];
  // (Lamp: and the parks' picnic tables (street-details.js), two places on each bench, either side, facing the table:
  // its benches 0.62 m out from its middle and 0.46 m up)
  const picnicSeats = [];
  for (const o of details.made.obstacles || []) {
    if (o.kind !== 'picnic' || o.yaw == null) continue;
    const c = Math.cos(o.yaw), sn = Math.sin(o.yaw);
    for (const lz of [0.62, -0.62]) for (const lx of [-0.45, 0.45]) {
      const x = o.x + lx * c + lz * sn, z = o.z - lx * sn + lz * c;
      picnicSeats.push({ x, z, y: groundHeight(x, z) + 0.47, yaw: o.yaw + (lz > 0 ? Math.PI : 0), kind: 'picnic table', ob: o });
    }
  }
  const seatSpots = createSeats({
    benches: (details.made.obstacles || []).filter((o) => o.kind === 'bench' && o.yaw != null),
    // (the ball diamonds' benches give their height over the ground: set on it here)
    seats: [...(seatingPart.made.seats || []), ...picnicSeats,
      ...(diamondsPart.made?.seats || []).map((s) => ({ ...s, y: groundHeight(s.x, s.z) + s.y }))],
    bleachers: bleachersPart.made.seats || [],
    boxOf: (s) => knockBoxOf.get(s.ob || (s.of != null ? seatObstacles[s.of] : s)) || null
  });
  log(`[seats] ${seatSpots.count} places to sit`);
  seatingPart.made.bindColliders?.((o) => knockBoxOf.get(o)); // put away out of season and overnight (street-life.js)
  setSitSpots(seatSpots); // the town's people sit at them too (pedestrian-system.js)
  // streamed, the trees near the camera come and go, and their trunks with them (trees.js)
  const treeField = details.made.treeField;
  if (TIER.stream && treeField?.obstacles) {
    const boxOf = new Map();
    const boxes = (list) => list.map((o) => { const b = obstacleBox(o); boxOf.set(o, b); return b; });
    for (const b of boxes(treeField.obstacles())) allColliders.push(b);
    treeField.onObstacles = (added, removed) => {
      if (removed.length) {
        const gone = [];
        for (const o of removed) { gone.push(boxOf.get(o)); boxOf.delete(o); }
        removeColliders(gone);
      }
      addColliders(boxes(added));
    };
  }
  // where the sun's shadows aren't drawn (an Xbox, split screen), soft shade on the ground under what stands there
  // and along the foot of the buildings (ground-shade.js)
  // (it looks round the view from the first player's collision cells, made below, rather than through every box in town)
  const groundShade = createGroundShade(new THREE.Group(), { colliders: allColliders, peds: trafficSystem.peds,
    near: (x, z, r) => controllerManager.nearColliders(x, z, r) });
  scene.add(groundShade.group);
  // the carts at the curb: knocked flying by the car (knockdowns.js), never shaded on the ground as the buildings are
  for (const o of cartsPart.made.obstacles || []) allColliders.push(obstacleBox(o));
  // the utility poles: solid, knocked over by a fast car (utility-poles.js), falling the way it was going, or the
  // nearest way to that clear of a building's wall, so it lies where it can be seen
  const FALL_TRIES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6];
  for (const o of polesPart.made.obstacles || []) {
    o.aim = (dx, dz) => {
      const g = groundHeight(o.x, o.z);
      for (const t of FALL_TRIES) {
        const c = Math.cos(t), s = Math.sin(t), fx = dx * c + dz * s, fz = dz * c - dx * s;
        let clear = true;
        for (let d = 2; d <= 10 && clear; d += 2) clear = !controllerManager.solidAt(o.x + fx * d, g + 1.5, o.z + fz * d);
        if (clear) return [fx, fz];
      }
      return [dx, dz];
    };
    allColliders.push(obstacleBox(o));
  }
  // a hydrant knocked off its main gushes water (hydrant-spray.js)
  const hydrantSpray = createHydrantSpray(scene);
  const firetruckNozzleOrigin = new THREE.Vector3();
  const firetruckNozzleDirection = new THREE.Vector3();
  const skidEffects = createSkidEffects(scene);
  // the sparks off a knocked-down utility pole's power lines, and off steel scraping the road (wire-sparks.js): a car
  // sliding on its side or roof (car-tumble.js), along a guardrail or bottoming out (controllers.js)
  const wireSparks = createWireSparks(scene, { cue: (kind, at, i) => audioSystem?.cue(kind, at, i) });
  tumbleHooks.scrape = wireSparks.scrape;
  // the car, sport bike or bicycle going into the river and out again (water-splash.js)
  const waterSplash = createWaterSplash(scene);
  const gushList = [];
  const FENCES = new Set(['yardfence', 'chainlink', 'poolfence']);
  const knockdowns = createKnockdowns({
    onFall: (it, speed) => {
      log(`[knock] a ${it.kind} went over at ${Math.round(speed * 3.6)} km/h`);
      if (it.kind === 'hydrant') hydrantSpray.start(it.x, it.z);
      // a gas pump sheared off its island: the vapour in its line hissing out (no fire)
      if (it.kind === 'pump' && !it.vented) { it.vented = true; audioSystem?.cue('vent', { x: it.x, y: it.g, z: it.z }, 1); }
      // a fence panel splitting off its posts (drafted-yards.js), chain link duller
      if (FENCES.has(it.kind)) audioSystem?.cue('fence', { x: it.x, y: it.g + 0.6, z: it.z }, it.kind === 'chainlink' || it.kind === 'poolfence' ? 0.3 : 1);
      if (it.kind === 'utility') {
        wireSparks.tear(it.x, it.g + 9.6, it.z);
        // the power off along its lines: their streetlights flicker and go dark a while (street-details.js)
        const dark = details.made.blackout?.(it.lines?.(), it);
        if (dark) log(`[knock] ${dark} streetlights out along its lines`);
      }
      // a shelter's other posts go with the one hit: out of the way as it sags (street-details.js)
      for (const o of it.together || []) {
        const b = knockBoxOf.get(o);
        if (b?.knock && !b.knock.down) { b.knock.down = true; b.maxY = -1e6; }
      }
    },
    onLand: (it, spin) => (it.kind === 'utility' && wireSparks.snap(it.x + it.dx * 9.6, it.z + it.dz * 9.6), audioSystem?.cue(it.kind === 'tree' || FENCES.has(it.kind) ? 'thud' : 'crash',
      { x: it.x + it.dx * it.height * 0.6, y: it.g, z: it.z + it.dz * it.height * 0.6 }, Math.min(1, 0.4 + spin * 0.2))),
    // a cart come to rest is solid where it lies: put its box in the collision cells there (controllers.js)
    onRest: (it, c) => {
      for (const cm of colliderManagers) cm.refreshCollider(c);
    },
    onLie: (it) => layDown(it)
  });
  // The water cannon sees a deliberately small, read-only view of the world.
  // Each record owns its force adapter, keeping traffic, pedestrians, parked
  // cars, and streamed tree colliders out of the renderer/controller module.
  const firetruckTargets = {
    query(origin, direction, range, radius) {
      const out = [], nearby = (x, z, r) => {
        const dx = x - origin.x, dz = z - origin.z;
        const along = dx * direction.x + dz * direction.z;
        const acrossX = dx - direction.x * along, acrossZ = dz - direction.z * along;
        return along >= -2 && along <= range + 2 && acrossX * acrossX + acrossZ * acrossZ <= (radius + r + 1.5) ** 2;
      };
      for (const v of trafficSystem.cars) if (v.edge && nearby(v.x, v.z, v.halfWidth || 1)) {
        out.push({ target: v, x: v.x, y: groundHeight(v.x, v.z) + 0.8, z: v.z, radius: Math.max(v.halfWidth || 0.9, 1), impulse: 8,
          applyWaterForce: (hit) => trafficSystem.applyWaterForce(v, hit) });
      }
      for (const p of trafficSystem.peds) if (p.placed && nearby(p.x, p.z, 0.4)) {
        out.push({ target: p, x: p.x, y: groundHeight(p.x, p.z) + 0.9, z: p.z, radius: 0.9, impulse: 12,
          applyWaterForce: (hit) => trafficSystem.applyWaterForceToPedestrian(p, hit) });
      }
      const seenParked = new Set();
      for (const c of controllerManager.nearColliders(origin.x, origin.z, range + 3)) {
        const p = c.parked;
        if (p && !seenParked.has(p) && nearby(p.x, p.z, p.halfW || 1)) {
          seenParked.add(p);
          out.push({ target: p, x: p.x, y: groundHeight(p.x, p.z) + 0.8, z: p.z, radius: Math.max(p.halfW || 0.9, 1), impulse: 8,
            applyWaterForce: (hit) => {
              const scale = Math.min(1, 1600 / Math.max(800, p.mass || 1600));
              p.vx += hit.direction.x * hit.impulse * scale;
              p.vz += hit.direction.z * hit.impulse * scale;
              p.w += (hit.direction.x * Math.cos(p.yaw) - hit.direction.z * Math.sin(p.yaw)) * hit.impulse * 0.12;
              parkedCars.wake(p);
            } });
        }
        const knock = c.knock;
        if (knock && !knock.down && nearby(knock.x, knock.z, knock.r || 0.3)) {
          const height = Math.max(1, knock.height || 1);
          // Aim at the lower trunk/fixture rather than treating an entire tall
          // canopy as a sphere; otherwise one jet can select an entire grove.
          const targetHeight = Math.min(2.4, height * 0.3);
          out.push({ target: c, impactClass: 'knockdown', x: knock.x, y: knock.g + targetHeight, z: knock.z,
            radius: Math.max(0.55, knock.trunk || knock.r || 0.2) + targetHeight * 0.35, impulse: 0,
            applyWaterForce: (hit) => knockdowns.applyWaterForce(c, hit) });
        }
      }
      return out;
    }
  };
  const firetruckWater = createFiretruckWater(scene, firetruckTargets);
  // What's been knocked down lies in the way where it fell: a box along it, from its foot the way it fell. A felled tree,
  // its trunk and crown, is a wall; a pole, a lamp post or a signal's mast is a log in the road, driven over with a
  // jolt and stepped over on foot. Traffic stops short of any of them across its lane (stillBodies, below).
  const LIE_KINDS = { tree: 'wall', utility: 'bump', lamp: 'bump', signal: 'bump', flagpole: 'bump' };
  const lying = [];
  function layDown(it) {
    const how = LIE_KINDS[it.kind];
    if (!how) return;
    const tree = how === 'wall';
    const L = it.height * (tree ? 0.95 : 1), hx = tree ? Math.max(0.7, it.height * 0.12) : 0.3, hz = L / 2;
    const cs = it.dz, sn = it.dx, cx = it.x + it.dx * hz, cz = it.z + it.dz * hz;
    const ex = Math.abs(cs) * hx + Math.abs(sn) * hz, ez = Math.abs(sn) * hx + Math.abs(cs) * hz;
    const c = { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: it.g - 1, maxY: it.g + (tree ? 1.8 : 0.4),
      obb: { cx, cz, hx, hz, cs, sn } };
    if (!tree) {
      // over it, not into it: a jolt as the car's wheels go over (once a crossing), nothing on foot
      const jolted = new WeakSet();
      c.stepOn = (x, z, y, mode) => {
        if (mode !== 'car') return true;
        const dx = x - cx, dz = z - cz, across = Math.abs(dx * cs - dz * sn), along = Math.abs(dx * sn + dz * cs);
        for (const cm of colliderManagers) {
          const car = cm.entities.car;
          if (!car?.position || Math.abs(car.position.x - x) + Math.abs(car.position.z - z) > 1.5) continue;
          if (along > hz + 1.2 || across > 2.2) jolted.delete(car);
          else if (across < 1.2 && !jolted.has(car)) {
            jolted.add(car);
            const hit = Math.min(1, Math.abs(car.speed || 0) / 15);
            car.heaveVel = (car.heaveVel || 0) + 0.8 + hit * 1.6;
            car.pitchVel = (car.pitchVel || 0) + (0.6 + hit * 1.2) * Math.sign(car.speed || 1);
            car.speed *= 0.94;
            audioSystem?.cue('thud', { x, y: it.g, z }, 0.3 + hit * 0.4);
          }
        }
        return true;
      };
    }
    for (const cm of colliderManagers) cm.refreshCollider(c);
    lying.push({ position: { x: cx, y: it.g, z: cz }, heading: Math.atan2(it.dx, it.dz), boxW: hx, boxL: hz });
    log(`[knock] a ${it.kind} lies across ${Math.round(L)} m, ${tree ? 'a wall' : 'a bump'}`);
  }
  // Lamp: Ann Arbor's animals, near the player only; never anyone's obstacle (animals.js)
  // (none on the Xbox, where they're never shown: an empty part, so their models and shaders aren't made there at all)
  const animalsPart = live.keep('animals', () => cityPart((g) => (XBOX ? { update() {} } : buildAnimals(g))), { inputs: [heights, details], from: ['js/animals.js', 'js/animal-models.js', 'js/animal-birds.js', 'js/river-birds.js', 'js/city-birds.js', 'js/deer.js'] });
  const crowLimit = crowPopulation(new URLSearchParams(location.search).get('crows'), TIER.crows);
  const crowsPart = live.keep('crowFlocks', () => cityPart((g) => createCrowFlocks(g, crowLimit, groundHeight)),
    { inputs: [heights, crowLimit], from: ['js/crow-flocks.js', 'js/crow-flock-motion.js'] });
  // the rooms behind the shopfronts' glass, near the player: furniture and people (shop-interiors.js)
  const shopRoomsPart = live.keep('shopRooms', () => cityPart((g) => createShopInteriors(g)), { inputs: [blocks], from: ['js/shop-interiors.js', 'js/shop-holiday.js', 'js/shop-kits.js', 'js/shop-kits-b.js', 'js/shop-kits-c.js', 'js/shop-kit-core.js', 'js/shop-types.js'] });
  const bankBytes = await asset('data/bank-locations.json');
  const bankBranches = bankBytes ? JSON.parse(new TextDecoder().decode(bankBytes)).branches : [];
  const bankLobbies = createBankLobbies(bankBranches, scene, groundHeight);
  const bankById = new Map(bankBranches.map(branch => [branch.id, branch]));
  const robbery = createBankRobbery();
  const bankInput = [0, 1].map(() => ({ pressed: false, held: false, exitRequested: false }));
  const bankFeedback = [null, null];
  const escapeRadius = BANK_ROBBERY_RULES.escapeRadius;
  const boundaryGeometry = new THREE.BufferGeometry();
  const boundaryMaterial = new THREE.LineBasicMaterial({ color: 0xffcf76 });
  const bankBoundary = new THREE.LineLoop(boundaryGeometry, boundaryMaterial);
  bankBoundary.visible = false;
  scene.add(bankBoundary);
  let boundaryBranch = null;
  const parts = [rigsPart, specialsPart, shopRoomsPart, grid, bandShellPart, restroomsPart, draftedPart, cascadesPart, riverPeoplePart, animalsPart, crowsPart, outskirtsPart, landmarks, muralsPart, blocks, details, traffic, highway, arterial, farCityPart, roadPaint, controlsPart, pedSignalsPart, midblockPart, signsPart, railPart, parkedPart, launchesPart, liveryPart, roadWorkPart, potholesPart, humpsPart, cartsPart, planesPart, scootersPart, racksPart, poolsPart, seatingPart, diamondsPart, footballPart, bleachersPart, roundaboutsPart, barriersPart, docksPart, skatePart, mtbPart, b2bPart, bikeRoutesPart, parkingPart, airportPart, moonPart, starsPart, helipadsPart, brickPart, polesPart];
  for (const part of parts) {
    scene.add(part.group);
    cullAlso(part.culled);
  }
  // On an Xbox the shadow passes draw the city's casters again for each cascade, on a CPU that pays far more for each
  // draw: only what's a person's height or more casts (houses, trees, cars, walls), not the bike racks, posts and signs
  if (XBOX && QUALITY.shadows) {
    let small = 0;
    for (const part of parts) part.group.traverse((o) => {
      if (!o.isMesh || !o.castShadow || o.userData.shadowProxy || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if ((o.geometry.boundingSphere?.radius ?? Infinity) < 0.9) { o.castShadow = false; small++; }
    });
    log(`[xbox] ${small} small kinds of thing no longer cast shadows`);
  }
  // What a part hooks on its scene's renders is on its group, which three.js never calls (the trees follow the view
  // camera for their level of detail, trees.js): the scene calls it for each part.
  // the houses near the player, on a phone (houses.js streamHouses)
  const houseStream = blocks.group.getObjectByName('AnnArborHouses')?.userData.stream;
  // the curbside mailboxes of the houses built near the player, solid and knocked over while their houses are here
  // (none where a street tree, a pole, a sign or a hydrant already stands on the tree lawn: that one's left out)
  const postsOf = new Map();
  let standing = null;
  const crowded = (x, z) => {
    if (!standing) {
      standing = new Map();
      for (const c of allColliders) {
        if (!c.thin || !c.knock || c.knock.kind === 'postbox') continue;
        const k = Math.floor(c.knock.x / 10) * 100000 + Math.floor(c.knock.z / 10);
        if (!standing.has(k)) standing.set(k, []);
        standing.get(k).push(c.knock);
      }
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const o of standing.get((Math.floor(x / 10) + a) * 100000 + Math.floor(z / 10) + b) || []) {
        if (Math.hypot(o.x - x, o.z - z) < (o.r || 0.2) + 1.1) return true;
      }
    }
    return false;
  };
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  // Lamp: and only where the map has a tree lawn, grass between the curb and the sidewalk (the yards' lawns, yards.js):
  // where the sidewalk runs to the curb, or the map doesn't say, there's none. Each yard square's lawns read once.
  const lawnSquares = new Map();
  const loadedLawnSquares = new Map();
  const lawnSquareKey = (x, z) => Math.floor(x / 500) * 100000 + Math.floor(z / 500);
  const lawnsOf = (key) => {
    if (!lawnSquares.has(key)) lawnSquares.set(key, squareYards(key).then(({ lawns, driveways }) => {
      const box = (rings) => {
        const o = rings[0];
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < o.length; i += 2) { x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); z0 = Math.min(z0, o[i + 1]); z1 = Math.max(z1, o[i + 1]); }
        return { rings, x0, x1, z0, z1 };
      };
      const square = { lawns: lawns.map(box), paved: driveways.map(box) };
      loadedLawnSquares.set(key, square);
      return square;
    }).catch(() => ({ lawns: [], paved: [] })));
    return lawnSquares.get(key);
  };
  const inRing = (r, x, z) => {
    let c = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
    }
    return c;
  };
  const inAny = (list, x, z) => list.some((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && inRing(p.rings[0], x, z) && !p.rings.slice(1).some((h) => inRing(h, x, z)));
  // where on the tree lawn it stands: from the curb in toward the house (yaw faces the street) to the grass's near
  // edge, if that's within a metre and a half (any further is a front yard's, behind the sidewalk), and a little in
  // from it, with a hand's breadth of grass all round its foot; or null, where there's no tree lawn
  const onTreeLawn = async (p) => {
    const { lawns, paved } = await lawnsOf(lawnSquareKey(p.x, p.z));
    const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
    const grass = (x, z) => inAny(lawns, x, z) && !inAny(paved, x, z);
    for (let d = -0.4; d <= 1.5; d += 0.1) {
      if (!grass(p.x - nx * d, p.z - nz * d)) continue;
      const x = p.x - nx * (d + 0.35), z = p.z - nz * (d + 0.35);
      const ok = [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => grass(x + nx * a + nz * b, z + nz * a - nx * b));
      return ok ? { x, z } : null;
    }
    return null;
  };
  // one instance's matrix set, where the scene's culling drew it if it moved it into a chunk (scene-culling.js)
  const setAt = (mesh, i, matrix) => {
    const [m, j] = mesh.userData.movedTo?.[i] || [mesh, i];
    m.setMatrixAt(j, matrix);
    m.instanceMatrix.needsUpdate = true;
  };
  const getAt = (mesh, i) => {
    const [m, j] = mesh.userData.movedTo?.[i] || [mesh, i];
    const out = new THREE.Matrix4();
    m.getMatrixAt(j, out);
    return out;
  };
  const housePosts = async (made, on) => {
    const mb = made.userData.mailboxes;
    if (!mb) return;
    if (!on) { removeColliders(postsOf.get(made) || []); postsOf.delete(made); return; }
    postsOf.set(made, []);
    // (none shown until it's known where they stand)
    const placed = mb.sites.map((p) => getAt(p.mesh, p.i));
    mb.sites.forEach((p) => setAt(p.mesh, p.i, hidden));
    // (where a street tree, a pole or a hydrant stands at its spot, a step or two along the curb either way, clear of it)
    const clearSpot = async (p) => {
      const ax = Math.cos(p.yaw), az = -Math.sin(p.yaw);
      for (const t of [0, 1.3, -1.3, 2.6, -2.6]) {
        const at = await onTreeLawn({ x: p.x + ax * t, z: p.z + az * t, yaw: p.yaw });
        if (at && !crowded(at.x, at.z)) return at;
      }
      return null;
    };
    const lawn = await Promise.all(mb.sites.map(clearSpot));
    if (!postsOf.has(made)) return; // (its houses let go meanwhile)
    const list = [];
    mb.sites.forEach((p, i) => {
      const at = lawn[i];
      if (!at) return;
      setAt(p.mesh, p.i, placed[i].setPosition(at.x, groundHeight(at.x, at.z) + LIFT.lawn, at.z));
      list.push(obstacleBox({ x: at.x, z: at.z, r: 0.14, kind: 'postbox', height: 1.2, parts: [p.mesh, p.i] }));
    });
    // (and the mailboxes' bounds found again where they now stand: taken while all were hidden, at the origin with no
    // size, the renderer would think them out of view and draw none. Their geometry keeps its arrays: houses.js)
    for (const mesh of mb.meshes) mesh.boundingSphere = mesh.boundingBox = null;
    postsOf.set(made, list);
    addColliders(list);
  };
  const houseGroup = blocks.group.getObjectByName('AnnArborHouses');
  if (houseStream) {
    for (const made of houseStream.built.values()) housePosts(made, true);
    houseStream.onPosts = housePosts;
  } else if (houseGroup) housePosts(houseGroup, true);
  // Lamp: snow lies where it really lies today (snow-cover.js), on what stands still: moving traffic, people, the
  // river and the sky stay as they are
  // (only once there is snow: on a bare day the materials keep their shaders as they are)
  // (a pool's coping, deck and chairs too, but not what's under its water or floats on it: the water's left open, as
  // nothing says which pools are covered)
  // (asked again when Ann Arbor's date turns over while it's played: watchDate below; a material's dressed once)
  const coverWithSnow = () => loadSnowCover().then((cover) => {
    if (cover <= 0) return;
    poolsPart.group.traverse((o) => { if (o.isMesh && /^(Pool floor|Pool walls|Lane ropes)/.test(o.name)) for (const m of [o.material].flat()) m.userData.snow = 0; });
    for (const part of [grid, bandShellPart, restroomsPart, outskirtsPart, landmarks, blocks, details, controlsPart, pedSignalsPart, signsPart, railPart, parkedPart, roadWorkPart, scootersPart, racksPart, seatingPart, poolsPart, diamondsPart, footballPart, bleachersPart, docksPart, skatePart, mtbPart, b2bPart, brickPart, parkingPart, airportPart]) dressForSnow(part.group);
  });
  coverWithSnow();
  onSeason(() => poolsPart.made.setSeason?.(seasonDate()));
  // Ann Arbor's date, checked about once a minute by the clock and as the page is shown again (a session left running
  // past midnight, or a Mac woken the next day): when it turns over, the moon takes tonight's phase and the snow
  // today's depth in place. The day's curb carts and road closures are built into the city (its traffic routes round
  // the closures), so when they'd be different now a notice says a reload brings today's.
  const annArborDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' });
  const dateWatch = { day: annArborDate(), checkedAt: performance.now(), toldStale: false };
  const closureKey = (list) => (list || []).map((c) => `${c.street}|${c.project}|${c.dates}|${c.point || ''}`).sort().join(';');
  const builtClosures = closuresReady.then(closureKey);
  function watchDate(force = false) {
    const now = performance.now();
    if (!force && now - dateWatch.checkedAt < 60e3) return;
    dateWatch.checkedAt = now;
    const day = annArborDate();
    if (day === dateWatch.day) return;
    log(`[date] ${dateWatch.day} → ${day} in Ann Arbor: the moon, the snow and the day's carts and closures looked at again`);
    dateWatch.day = day;
    moonPart.made.setPhase?.();
    refreshSeason();
    coverWithSnow().catch(() => {});
    const cartsStale = (cartsPart.made.day || null) !== cartDay(cartData);
    Promise.all([builtClosures, loadCityClosures().catch(() => null)]).then(([was, list]) => {
      const closuresStale = list != null && closureKey(list) !== was;
      if (!(cartsStale || closuresStale) || dateWatch.toldStale) return;
      dateWatch.toldStale = true;
      const what = cartsStale && closuresStale ? 'carts and road closures' : cartsStale ? 'curb carts' : 'road closures';
      // (only logged: the player isn't told; the next time the game opens has them)
      log(`[date] today's ${what} differ from the ones built: a reload brings them`);
    });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) watchDate(true); });
  const partHooks = parts.map((part) => part.group).filter((g) => g.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender);
  scene.onBeforeRender = (...args) => { for (const g of partHooks) g.onBeforeRender(...args); };
  markInit('ground');

  // 4. Initialize Third-Person Controllers (Person, Car, Cyclist, Helicopter) & Multi-Camera System
  await showLoadingStage('Preparing player, vehicles and controls...');
  // each box's place in the list, so one let go is found without a search (removeColliders)
  allColliders.forEach((c, i) => { c._at = i; });
  const characterStyle = new CharacterStyle(loadLook());
  const controllerManager = new ThirdPersonControllerManager(scene, allColliders, characterStyle);
  // (opened from the Character menu's Edit item, U; the menu closes as the editor opens)
  const characterEditor = new CharacterEditor(renderer, characterStyle, document.getElementById('btn-edit-look'));
  document.getElementById('btn-edit-look').addEventListener('click', () => document.getElementById('wardrobe-popover')?.hidePopover?.(), true);
  colliderManagers.push(controllerManager);
  controllerManager.knockdowns = knockdowns;
  controllerManager.wireSparks = wireSparks;
  // a wall the car's driven hard into: its pieces thrown back out (wall-debris.js), and the crack of it, a wood wall
  // splintering and a brick one crunching, over the crash itself (controllers.js smashWall)
  const wallDebris = createWallDebris(scene, { ground: (x, z, y) => controllerManager.getGroundHeight(x, z, 'car', y) });
  controllerManager.wallDebris = wallDebris;
  controllerManager.onWallSmash = (at, strength, brick) => {
    audioSystem.cue(brick ? 'thud' : 'fence', at, 0.6 + strength * 0.4);
    audioSystem.cue('crash', at, 0.7 + strength * 0.3);
  };
  controllerManager.parkedCars = parkedCars;
  // the cruisers chasing the player see what the player's car does: the things in their way off the road, and the ground
  // (ramps, kerbs, the stadium's stands) to drive up and fly off (traffic.js pursuit)
  trafficSystem.setColliderQuery?.((x, z, r) => controllerManager.nearColliders(x, z, r));
  trafficSystem.setCartCollisionQuery?.((x, y, z, yaw, halfW, halfL, height, details) =>
    controllerManager.boxBlockedByCollider(x, y, z, yaw, halfW, halfL, height, details));
  trafficSystem.setGroundQuery?.((x, z, y) => controllerManager.getGroundHeight(x, z, 'car', y));
  // the Christmas trees a hard hit throws off cars' roofs (holidays.js)
  const flyingTrees = controllerManager.flyingTrees = createFlyingTrees(scene, groundHeight, (x, y, z) => controllerManager.solidAt(x, y, z));
  controllerManager.kayakLaunches = kayakLaunches;
  // what parked cars carry thrown off them in a crash, to lie where it lands; a kayak afloat on the river is one more
  // to get into and paddle (car-cargo.js, kayak-launches.js adopt)
  // (one come down in a pool floats there as it is, not one of the river's)
  const inPool = (x, z) => { const P = poolsPart.made; return !!(P?.wet ? P.wet(x, z) : P?.at?.(x, z)); };
  const looseCargo = createLooseCargo(scene, { onFloat: (x, z, yaw, hex) => !inPool(x, z) && kayakLaunches.adopt?.(x, z, yaw, hex) });
  parkedCars.onCargo = (kind, cargo, hex, mat, vx, vy, vz) => looseCargo.toss(kind, cargo, hex, mat, vx, vy, vz);
  parkedCars.near = (x, z, r) => controllerManager.nearColliders(x, z, r);
  trafficSystem.setBooberCurbAvailability?.((x, z) => {
    for (const col of controllerManager.nearColliders(x, z, 6)) {
      const car = col?.parked, box = car?.collider?.obb;
      if (!car || car.gone || !box || Math.abs((car.g + car.y) - groundHeight(x, z)) > 2.2) continue;
      if (Math.hypot(box.cx - x, box.cz - z) < 4.8) return false;
    }
    return true;
  });
  controllerManager.livery = liveryPart.made;
  controllerManager.riverPeople = riverPeoplePart.made;
  controllerManager.docks = docksPart.made;
  controllerManager.truckRigs = truckRigs;
  const _slungAt = { x: 0, y: 0, z: 0 };
  // a trailer unhitched (trailers.js): its boxes among the city's
  Object.assign(truckRigs.hooks, { add: addColliders, remove: removeColliders, clear: (x, z, r, y) => controllerManager.clearSpot(x, z, r, y),
    // a trailer slung into a car: the bang of it
    hit: (x, y, z, closing) => { _slungAt.x = x; _slungAt.y = y; _slungAt.z = z; audioSystem.cue('crash', _slungAt, Math.min(1, 0.4 + closing * 0.08)); log(`[rigs] a slung trailer ran into a car at ${closing.toFixed(1)} m/s`); } });
  controllerManager.seats = seatSpots;
  controllerManager.skatePark = skatePart.made;
  controllerManager.bleachers = bleachersPart.made;
  controllerManager.mtbTrails = mtbPart.made;
  controllerManager.bikeRoutes = bikeRoutesPart.made;
  controllerManager.parking = parkingPart.made;
  controllerManager.bikeRacks = racksPart.made;
  controllerManager.pools = poolsPart.made;
  // the racetrack (racetrack.js): the Circuit de Monaco, far off past the countryside, built the first time it's driven,
  // from Activities. (The race mode, Y, is the street races in town: street-race.js, made below)
  const monaco = createRacetrack();
  monaco.title = 'Circuit de Monaco';
  scene.add(monaco.group);
  const racetrack = monaco;
  controllerManager.racetrack = racetrack;
  controllerManager.scooters = scootersPart.made;
  controllerManager.airport = airportPart.made;
  // (its fuel truck's and tugs' boxes among the town's, as they're driven off and left: airport.js placeGround)
  Object.assign(airportPart.made.hooks, { add: addColliders, remove: removeColliders });
  // the player's flying machine is a helicopter or the plane they took last (airport.js dress)
  airportPart.made.dress(controllerManager.entities.helicopter);
  controllerManager.roadWork = roadWork;
  specials.dress?.(roadWork.material); // (the parked snowplows' trucks in its material, as a driven one's is)
  controllerManager.specials = specials;
  specials.rigs = truckRigs; // (the rollbacks at the curb, taken as the specials are)
  // the playgrounds' wave slides and decks, driven up like ramps (playgrounds.js)
  controllerManager.playTop = cityGrid.playTop || null;
  // and their swings, sat on and pumped (playgrounds.js swings, controllers.js boardSwing)
  controllerManager.swings = cityGrid.swings || null;
  controllerManager.potholes = potholes;
  controllerManager.speedHumps = humpsPart.made;
  controllerManager.railways = railways;
  // the maize sports car, or the black Forester it was before (an older save's own car)
  const isOwnLook = (look) => (look.kind === 'sports' && look.hex === 0xffcb05) || (look.kind === 'wagon' && look.hex === 0x16181b);
  // The cars taken from parking spots and left in them in earlier plays (a part kept over a change has them still)
  // (a save that can't be played again, from a version that kept them otherwise, is forgotten rather than stopping the start)
  if (!parkedCars.history.length) {
    try {
      addColliders(parkedCars.replay(load('parkedSwaps')));
    } catch (error) {
      log(`[parked] the cars swapped in an earlier play couldn't be put back: ${error?.message || error}`);
      parkedCars.history.length = 0;
      parkedCars.reset?.();
      save('parkedSwaps', []);
    }
  }
  // Where each way of getting around starts, a view of the city at each (heading 0 faces south, PI north)
  const SCENIC_STARTS = {
    // on the Diag, looking up Ingalls Mall to Burton Tower and Hill Auditorium
    person: { x: 845, z: 242, heading: Math.atan2(797 - 845, 23 - 242) },
    // Main St at William, in the northbound lane, looking up downtown's shopfronts
    car: { x: -23, z: 228, heading: Math.atan2(14.8, -378) },
    // on the Border to Border Trail in Gallup Park, the Huron on the right and the trail's sign ahead (b2b-route.js),
    // 15 m back along it from the Teleport menu's "Border to Border Trail" arrival (on that very spot, the bike left
    // there pushed the next arrival off the path, onto the bench beside it)
    cyclist: { x: 3912.1, z: 520.3, heading: TELEPORT_LOCATIONS.b2b.heading },
    // in a helicopter on the airport's apron, in the row by the FBO (airport.js; `atAirport` takes the middle one)
    helicopter: { x: 130, z: 6075, heading: 0.15, atAirport: 1, face: { x: -29, z: 1529 } },
    // in the Argo Cascades' channel just above its first drop, facing down it (cascades.js)
    kayak: { ...CASCADE_START }
  };

  const diag = createDiagFeature(scene, controllerManager, SCENIC_STARTS.person);

  // Fly's start: the player's flying machine is that parked helicopter (its spot stands empty while it's theirs, and a
  // plane taken before goes back to its own spot), at rest on the apron
  // (at rest on the apron's pavement, laid over the lawn there: airport.js PAVE, as controllers.js helicopterFloor has it)
  const restingHeight = (x, z) => groundHeight(x, z) + (onAirfield(x, z) ? PAVE : 0) + 0.25;
  function startInHelicopter(s) {
    const h = controllerManager.entities.helicopter;
    const at = airportPart.made.take(s.atAirport);
    airportPart.made.dress(h, 'helicopter');
    controllerManager.teleportActiveTo(at.x, at.z, s.face ? Math.atan2(s.face.x - at.x, s.face.z - at.z) : at.heading, restingHeight(at.x, at.z));
    h.position.set(at.x, restingHeight(at.x, at.z), at.z);
    // turned to face the Big House, far off up State St
    h.heading = s.face ? Math.atan2(s.face.x - at.x, s.face.z - at.z) : at.heading;
    h.speed = h.verticalSpeed = h.pitchAngle = h.rollAngle = 0;
    h.mesh.position.copy(h.position);
    h.mesh.rotation.y = h.heading;
    log('[airport] Fly starts in the parked helicopter by the FBO');
  }
  // Reuse teleport placement so saved players return at rest, close to their last positions.
  // A kept place is where it was left: the others there (the person beside their car, or in it) don't push it aside
  // as they would a teleport's arrival (they're set out of the way, far below, while it's placed)
  function restorePlace(mode, p) {
    const cm = controllerManager;
    // (a train the player has is where its line has it, the car with it: controllers.js seatInTrain)
    if (mode === 'car' && cm.entities.car.train) return;
    const others = Object.values(cm.entities).filter((e) => e !== cm.entities[mode]);
    const ys = others.map((e) => e.position.y);
    for (const e of others) e.position.y = -1e6;
    cm.setMode(mode);
    cm.teleportActiveTo(p.x, p.z, p.heading, p.y);
    others.forEach((e, i) => { e.position.y = ys[i]; });
  }
  let savedEagle = null;
  try {
    // Kept with Lamp's save(), which the preview keeps to one play, so every preview starts in the same place.
    const saved = load('player');
    if (saved?.version !== 2) {
      // a first play: each of them waiting at its own start, the player in the car on Main St
      for (const [mode, s] of Object.entries(SCENIC_STARTS)) {
        if (!controllerManager.entities[mode]) continue;
        controllerManager.setMode(mode);
        if (s.atAirport != null) startInHelicopter(s); else controllerManager.teleportActiveTo(s.x, s.z, s.heading, s.above ? groundHeight(s.x, s.z) + s.above : null);
        // the kayak faces the cascades' channel, not the way the pond's water would turn it
        if (mode === 'kayak') { const k = controllerManager.entities.kayak; k.heading = s.heading; k.mesh.rotation.y = s.heading; }
      }
      controllerManager.setMode('car');
    }
    if (saved?.version === 2) {
      for (const mode of Object.keys(controllerManager.entities)) {
        const p = saved.entities?.[mode];
        if (!p || ![p.x, p.y, p.z, p.heading].every(Number.isFinite)) continue;
        restorePlace(mode, p);
      }
      controllerManager.setWardrobe(saved.wardrobe);
      const savedMode = saved.activeMode;
      controllerManager.setMode(savedMode === 'eagle' ? 'person' : Object.hasOwn(controllerManager.entities, savedMode) ? savedMode : 'car');
      if (savedMode === 'eagle') savedEagle = saved.eagle;
      // the car the player drives (one taken from a parking spot or traffic), and whether they're in something
      // (a train: the one they had, back where it stood on its line, theirs again; a line without it leaves them their
      // own car there)
      if (saved.carLook?.kind === 'train') { if (!controllerManager.resumeTrain(saved.carLook)) log('[rail] the train the player had is not on its line'); }
      else if (saved.carLook && !isOwnLook(saved.carLook)) controllerManager.restyleCar(saved.carLook);
      // the machine they drove off in is no longer at its dig
      const sc = saved.entities?.car;
      // airstairs, the fuel truck or a tug driven and left standing are the airport's, the player's car hidden; while
      // driven, the player's (and one still held with the player out of it stands where they got out)
      if (GROUND_KINDS.has(controllerManager.entities.car.machine)) {
        if (saved.activeMode === 'car') { if (!airportPart.made.groundHeld) retakeGround(); }
        else if (airportPart.made.groundHeld) parkGround();
      }
      // (a snowplow, a tow truck or a trail buggy: special-vehicles.js)
      else if (controllerManager.entities.car.special && sc) { specials.claim(saved.carLook, sc.x, sc.z); dropColliderCells(); }
      else if (controllerManager.entities.car.machine && sc && !roadWork.held) roadWork.claim(saved.carLook.kind, sc.x, sc.z);
      // and the semi they drove off a dock is no longer there
      else if (controllerManager.entities.car.rig === 'semi' && sc) truckRigs.claim(saved.carLook, sc.x, sc.z);
      if (saved.activeMode !== 'person' && Object.hasOwn(controllerManager.entities, saved.activeMode)) {
        controllerManager.entities.person.riding = saved.activeMode;
        controllerManager.entities[saved.activeMode].leftEmpty = false;
      }
      for (const mode of saved.leftEmpty || []) if (controllerManager.entities[mode]) controllerManager.entities[mode].leftEmpty = true;
      // a boat taken from the Gallup Park livery is still the player's, and its spot there still empty
      controllerManager.dressBoat(saved.boat, saved.boatHex);
      // (one beached is where it was left, not back in the water)
      const ks = saved.entities?.kayak;
      if (saved.boatAshore && saved.boat === 'motorboat' && ks) {
        const k = controllerManager.entities.kayak;
        k.position.set(ks.x, ks.y, ks.z);
        k.heading = ks.heading;
        k.beached = true;
        k.mesh.position.copy(k.position);
        k.mesh.rotation.y = k.heading;
        k.tiltPivot.rotation.z = -0.13;
      }
      if (saved.liveryTaken >= 0) liveryPart.made.take(saved.liveryTaken, true);
      if (saved.docksTaken >= 0) docksPart.made.take(saved.docksTaken);
      if (saved.launchesTaken >= 0) kayakLaunches.take(saved.launchesTaken);
      // (and a kayaker or tuber whose boat the player took over is still off the river)
      if (saved.riverTaken >= 0) riverPeoplePart.made.take?.(saved.riverTaken);
    }
  } catch { /* Missing or unavailable storage does not prevent playing. */ }

  const MDEN_OUTERWEAR_SPOT = { x: 145, z: 1688, interactRadius: 3, toggleRadius: 300 * 0.3048 };
  let mdenOuterwearEquipped = false;
  try {
    mdenOuterwearEquipped = !!load('mdenOuterwear');
    if (mdenOuterwearEquipped) controllerManager.entities.person.rig.setStyle(PERSON_STYLE.STRIPED);
  } catch { /* Missing or unavailable storage leaves the player in their default outfit. */ }

  function eagleSnapshot() {
    if (controllerManager.activeMode !== 'eagle') return undefined;
    const { position, heading, speed, verticalSpeed } = controllerManager.eagle;
    return { x: position.x, y: position.y, z: position.z, heading, speed, verticalSpeed,
      camera: cameraSystem.activePresetId, zoom: cameraSystem.zoomMultiplier, returnCamera: eagleReturnCamera };
  }

  function savePlayerState() {
    if (racetrack.active) return; // (on the racetrack, the town's place is the one kept)
    if (combat?.knockedOut) return;
    try {
      // A reload during a Boober pickup restores the player on foot at the safe curb beside the cart.
      const entities = Object.fromEntries(Object.entries(controllerManager.entities).map(([mode, entity]) => [mode,
        mode === 'person' ? (booberPlayerSnapshotPosition(entity) || { x: entity.position.x, y: entity.position.y, z: entity.position.z, heading: entity.heading })
          : entity.sitting || entity.swing ? { ...(entity.sitting || entity.swing).from, heading: entity.heading }
            : { x: entity.position.x, y: entity.position.y, z: entity.position.z, heading: entity.heading }]));
      const leftEmpty = Object.keys(controllerManager.entities).filter((mode) => controllerManager.entities[mode].leftEmpty);
      save('player', { version: 2, activeMode: controllerManager.activeMode, entities, eagle: eagleSnapshot(), wardrobe: controllerManager.wardrobe, carLook: controllerManager.carLook, leftEmpty,
        boat: controllerManager.entities.kayak.boat, boatHex: controllerManager.entities.kayak.boatHex,
        boatAshore: controllerManager.entities.kayak.beached || undefined, liveryTaken: liveryPart.made.taken, docksTaken: docksPart.made.taken,
        launchesTaken: kayakLaunches.taken, riverTaken: riverPeoplePart.made.taken });
      save('parkedSwaps', parkedCars.history);
    } catch { /* Storage may be disabled or full. */ }
  }

  const gameDay = createMichiganGameDay({ scene, groundHeight,
    getPlayer: () => controllerManager.getActiveEntity(),
    getPerson: () => {
      const p = controllerManager.entities.person;
      return controllerManager.activeMode === 'person' && !p.fallen && !p.chute && !p.sitting && !p.swing && !p.onBus ? p : null;
    },
    onReward: () => {
      const look = controllerManager.carLook;
      if (isMichiganRewardLook(look)) return false;
      controllerManager.restyleCar(MICHIGAN_CAR_LOOK);
      savePlayerState();
      return true;
    },
    onResetReward: () => {
      const defaultLook = defaultPaintAfterGameDayReset(controllerManager.carLook);
      if (!defaultLook) return false;
      controllerManager.restyleCar(defaultLook);
      savePlayerState();
      return true;
    },
    onNotice: (message, seconds) => showNotice(message, seconds)
  });
  controllerManager.interactOnE = (e) => gameDay.tryInteract(e);

  const keptCamera = live.keep('camera', () => CameraSystem.makeCamera());
  // a camera that once followed a broken position keeps it: start it again rather than draw nothing
  if (![keptCamera.position.x, keptCamera.position.y, keptCamera.position.z, keptCamera.quaternion.w].every(Number.isFinite)) {
    keptCamera.position.set(0, 50, 100); keptCamera.quaternion.identity(); keptCamera.updateMatrixWorld(true);
  }
  // a camera kept from an earlier run takes this tier's reach (the Xbox's is shorter: device-tier.js)
  if (keptCamera.far !== (TIER.far || 60000)) { keptCamera.far = TIER.far || 60000; keptCamera.updateProjectionMatrix(); }
  const cameraSystem = new CameraSystem(renderer.domElement, controllerManager, keptCamera);
  const quest = new BackpackQuest();
  const questScene = buildBackpackScene(scene);
  const offer = document.getElementById('backpack-offer');
  const answerOffer = () => {
    quest.answer(offer.returnValue === 'yes');
    questScene.pin.visible = quest.studentMarked;
    questScene.bag.visible = quest.stage === 'searching';
    controllerManager.keysSuspended = false;
  };
  const chooseAnswer = (event) => {
    if (event.key !== '1' && event.key !== '2') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) offer.close(event.key === '1' ? 'yes' : 'no');
  };
  offer.addEventListener('keydown', chooseAnswer);
  offer.addEventListener('close', answerOffer);
  function interactWithStudentOrBag(position) {
    quest.interact(position);
    questScene.pin.visible = quest.studentMarked;
    questScene.bag.visible = quest.stage === 'searching';
    if (quest.stage === 'choosing') {
      controllerManager.resetInput();
      controllerManager.keysSuspended = true;
      offer.returnValue = '';
      offer.showModal();
    } else if (quest.stage === 'carrying') {
      showNotice('You picked up the backpack.', 4);
    } else if (quest.stage === 'complete') {
      showNotice('That’s my backpack! Thank you.', 5);
    }
  }
  const mouseLookHint = document.getElementById('mouse-look-hint');
  cameraSystem.onMouseLookEnd = () => combat?.cancelInput();
  // golf on the courses: from a tee on foot, Play golf (golf-play.js)
  const golf = new GolfPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    soundOn: () => audioSystem.enabled, onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // the Missions (quest-missions.js), listed in the quest journal: made once the maps are, below; until then there are none
  let missions = null;
  // fishing at the town's fishing spots: from one on foot, Fish (fishing-play.js)
  const fishing = new FishingPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs), splash: waterSplash,
    soundOn: () => audioSystem.enabled, onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // the people on the street talk to the player on foot who comes near (street-talk.js)
  const talk = new StreetTalk({ cm: controllerManager, traffic: trafficSystem, camera: () => cameraSystem.camera,
    canvas: renderer.domElement, split: () => split.drawn, busy: () => golf.active || fishing.active || mapSystem.isFullMapOpen });
  const paintball = new PaintballPlay({ scene, notice: (t, secs) => showNotice(t, secs),
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  if (!LANDMARKS.some((l) => l.id === 'west-park-paintball')) LANDMARKS.push({ id: 'west-park-paintball', name: 'West Park Paintball', short: 'Paintball', x: PAINTBALL_FIELD.x, z: PAINTBALL_FIELD.z + PAINTBALL_FIELD.halfZ + 5 });
  let paintballPointer = { x: 0, y: 0 };
  function pointPaintballAim(e) {
    if (!paintball.players.has(controllerManager)) return false;
    const r = renderer.domElement.getBoundingClientRect();
    const splitHalf = Boolean(split?.drawn);
    if (splitHalf && e.clientX >= r.left + r.width / 2) return false;
    const width = splitHalf ? r.width / 2 : r.width, left = splitHalf ? r.left : r.left + (split?.drawn ? r.width / 2 : 0);
    paintballPointer.x = Math.max(-1, Math.min(1, ((e.clientX - left) / width) * 2 - 1));
    paintballPointer.y = Math.max(-1, Math.min(1, 1 - ((e.clientY - r.top) / r.height) * 2));
    const p = paintball.players.get(controllerManager); p.aim.set(paintballPointer.x, paintballPointer.y);
    return true;
  }
  renderer.domElement.addEventListener('pointermove', pointPaintballAim);
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !pointPaintballAim(e)) return;
    const p = paintball.players.get(controllerManager);
    paintball.fire(p, paintballPointer.x, paintballPointer.y);
  });
  // Lamp: the UFO (ufo.js): at night, after 30 s standing still, it follows the player, lifts the props around them,
  // then beams them up and drops them by parachute over a random spot in town. U summons it at once.
  const ufo = createUfo({
    scene, cm: controllerManager, knockdowns, lighting: lightingSystem,
    audio: () => audioSystem,
    view: () => cameraSystem.camera,
    busy: () => golf.active || fishing.active || (trafficSystem.wanted?.stars ?? 0) > 0,
    forceOnFoot: () => selectMode('person'),
    dropAt: () => {
      const spots = Object.values(TELEPORT_LOCATIONS).filter((l) => Number.isFinite(l.x) && Number.isFinite(l.z));
      const s = spots[Math.floor(Math.random() * spots.length)];
      const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 240;
      return teleportTo(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, Math.random() * Math.PI * 2);
    },
    placeName: (x, z) => getLocationLabel(x, z).split(' · ')[0]
  });
  window.ufo = ufo;
  // pickup baseball at Ray Fisher Stadium: from home plate on foot, Play ball (baseball-play.js)
  const baseball = new BaseballPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // field goals at Michigan Stadium: from outside its north wall (or the kick spot) on foot, Kick a field goal
  // (fieldgoal-play.js)
  const fieldGoal = new FieldGoalPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    soundOn: () => audioSystem.enabled, onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // pickup cricket at Fuller Park: from the batting crease on foot, Play cricket (cricket-play.js)
  const cricket = new CricketPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    soundOn: () => audioSystem.enabled, onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // Diag Squirrel, a mode on the mode bar (acorn-play.js, beSquirrel): the player as a squirrel on the Diag; the acorns
  // drop from the trees the town has planted there (the tree field's trunks)
  const acorns = new AcornPlay({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    soundOn: () => audioSystem.enabled, trees: () => details.made.treeField?.obstacles?.() || [],
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); },
    // a person again: the mode bar, the touch bar and the panel show how they travel now (teleported away on foot, the
    // mode itself never changed, so nothing else redraws them)
    onEnd: () => showMode(controllerManager.activeMode) });
  // (Lamp: the functional test, diag-squirrel/test-squirrel.mjs, reaches the game through this, only with ?squirreltest)
  if (new URLSearchParams(location.search).has('squirreltest')) window.__diagSquirrel = { acorns, cm: controllerManager, travelBy: (m) => travelBy(m), get touch() { return touchControls; }, get camera() { return cameraSystem.camera; } };
  const basketball = new BasketballPlay({ scene, cm: controllerManager, cameraSystem, furniture: streetFurniture,
    notice: (t, secs) => showNotice(t, secs), soundOn: () => audioSystem.enabled,
    unavailable: () => split.on || document.body.classList.contains('split'),
    blocked: () => controllerManager.keysSuspended || document.hidden ||
      !!document.querySelector('[popover]:popover-open') ||
      !!document.activeElement?.matches('input, select, textarea, [contenteditable="true"], .pad-focus'),
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); }
  });
  // Searchable destinations make the existing mapped courts easy to visit on foot.
  basketball.courts.forEach((c, i) => {
    if (!LANDMARKS.some(l => l.id === c.id)) LANDMARKS.push({ id: c.id, name: `Basketball court ${i + 1}`, short: 'Basketball', art: 'basketball', x: c.cx, z: c.cz });
  });
  // Build Mode (build-mode.js): Y on foot toggles it; a crosshair, tools and materials, the player free to walk
  const build = new BuildMode({ scene, cm: controllerManager, cameraSystem, addColliders, removeColliders, canScroll: () => !mapSystem.isFullMapOpen,
    benches: (details.made.obstacles || []).filter((o) => o.kind === 'bench' && o.yaw != null),
    cue: (kind, at, intensity, options) => audioSystem?.cue(kind, at, intensity, options),
    notice: (t, secs) => showNotice(t, secs),
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  // the fishing spots on the maps, each a blue fish sign, and found by the map's search (city-map.js); one gone to from
  // the map stands you on it on foot, facing the water (toFishingSpot)
  for (const s of fishing.spotsHere()) {
    const id = `fishing-${s.name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`;
    if (!LANDMARKS.some((l) => l.id === id)) LANDMARKS.push({ id, name: s.name, short: s.name, x: s.x, z: s.z, art: 'fish' });
  }
  // Kerrytown Night Run, a time trial round the Kerrytown block in the sports car: from the Teleport menu's Events (or
  // the map's search), launchNightRun (night-run.js). Its own placing of the car on the grid goes through teleportTo
  // like any teleport, but isn't taken as one leaving the run (`runPlacing`); the map is given it once it's made
  let runPlacing = false;
  const nightRun = new NightRun({ scene, cm: controllerManager, cameraSystem, notice: (t, secs) => showNotice(t, secs),
    soundOn: () => audioSystem.enabled, traffic: trafficSystem, parked: parkedCars, roadWork, mapSystem: null,
    // the sky for the race: night, and back to the player's own after (selectTime, the toolbar's buttons with it)
    setTime: (id, secs) => selectTime(id, secs), timeNow: () => lightingSystem.activePresetId,
    // the race's own grade over the night (post-processing.js LOOKS.race), and the sky's own look back after
    grade: (race, secs) => colorGrade.applyPreset(race ? 'race' : lightingSystem.lookId, race ? null : lightingSystem.lookBlend, secs),
    // what a race brings out for the first time (the rivals' cars), its shaders made in the background
    warm: (meshes) => compileLater([meshes], { detached: true, what: 'the Night Run rivals' }),
    place: (x, z, heading) => { runPlacing = true; try { return teleportTo(x, z, heading); } finally { runPlacing = false; } },
    onChange: () => renderControlHints(controllerManager.activeMode) });
  // (found by the map's search under its menu name, at its grid; its button starts it rather than going there)
  TELEPORT_LOCATIONS.nightrun = { x: NIGHT_RUN_COURSE.grid.x, z: NIGHT_RUN_COURSE.grid.z, heading: NIGHT_RUN_COURSE.grid.heading };
  TELEPORT_LOCATIONS['nightrun-sprint'] = { ...TELEPORT_LOCATIONS.nightrun };
  TELEPORT_LOCATIONS['nightrun-attack'] = { ...TELEPORT_LOCATIONS.nightrun };
  // the window's shape (stage.js): the camera as wide as the drawing, set again on each resize
  let stage = stageSize();
  cameraSystem.onResize(stage.w, stage.h, FILLS);
  const touchControls = new TouchControls(controllerManager);
  const soundButton = document.getElementById('btn-sound');
  const captionsButton = document.getElementById('btn-captions');
  const captions = new SoundCaptions(document.getElementById('sound-captions'), captionsButton, load('sound-captions') === true);
  function toggleCaptions() {
    captions.setEnabled(!captions.enabled);
    save('sound-captions', captions.enabled);
  }
  captionsButton?.addEventListener('click', toggleCaptions);
  const audioSystem = new CityAudioSystem({ controllerManager, trafficSystem, highwayTraffic, streetDetails }, {
    onStateChange: updateSoundButton, captions
  });
  // side quests and the inventory: J the journal, I the inventory, \\ to use what's in it (side-quests.js)
  // the game's one quest journal (J) and inventory (I): its own quests, and the Missions listed with them
  const sideQuests = new SideQuests({ scene, cm: controllerManager, camera: keptCamera, groundHeight, notice: (t, secs) => showNotice(t, secs),
    chime: (pos) => { if (pos) audioSystem.cue('buschime', pos, 0.8); },
    // (the map's made further on: until then, its keys aren't ours either; nor J and I in a mission's fight)
    blocked: (e) => { try { return isTypingInField(e) || mapSystem.isFullMapOpen || !!missions?.fighting || controllerManager.keysSuspended; } catch { return true; } },
    pay: (n, why) => money?.pay(n, why), missions: () => missions,
    route: (to) => { mapSystem.waypoint = { x: to.x, z: to.z, name: to.name }; } });
  document.getElementById('btn-quests')?.addEventListener('click', () => sideQuests.toggleJournal());
  // a cone, drum or barricade the player runs into: a knock, a bang (road-work.js)
  roadWork.onHit = (it, speed, who) => {
    audioSystem.cue(it.kind === 'cone' ? 'thud' : 'crash', { x: it.x, y: it.g, z: it.z }, Math.min(1, (it.kind === 'cone' ? 0.25 : 0.4) + speed * 0.02));
    if (who === 'player' && speed > 8 && it.kind !== 'cone') log(`[road work] hit a ${it.kind} at ${Math.round(speed * 2.237)} mph`);
  };
  // a parked bike the player runs into: a clatter as it goes, a thud where it lands (bike-racks.js)
  const rackCue = (kind, at, k) => audioSystem.cue(kind, at, k);
  function updateSoundButton() {
    if (!soundButton) return;
    soundButton.disabled = !audioSystem.supported;
    soundButton.setAttribute('aria-pressed', String(audioSystem.enabled));
    soundButton.setAttribute('aria-label', audioSystem.enabled ? 'Mute sound' : 'Enable sound');
    soundButton.title = audioSystem.supported ? `${audioSystem.enabled ? 'Mute' : 'Enable'} sound [N]` : 'Web Audio is unavailable';
    soundButton.querySelector('use').setAttribute('href', audioSystem.enabled ? '#i-sound' : '#i-sound-off');
  }
  soundButton?.addEventListener('click', () => audioSystem.setEnabled(!audioSystem.enabled));
  updateSoundButton();
  // storms, the live wind, fireflies and the sounds of outdoors (outdoors.js)
  const outdoors = createOutdoors({ scene, lightingSystem, audioSystem, controllerManager, hydrantSpray });

  // recording mode: the top bar's record button saves a video of the drive into Movies
  // (made here when the page was opened before the button was in it, so it shows without a reload)
  let recordButton = document.getElementById('btn-record');
  if (!recordButton && soundButton) {
    recordButton = document.createElement('button');
    recordButton.id = 'btn-record';
    recordButton.className = 'tool-btn icon-only';
    recordButton.type = 'button';
    recordButton.setAttribute('aria-pressed', 'false');
    recordButton.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/>'
      + '<circle cx="12" cy="12" r="4.4" fill="currentColor" stroke="none"/></svg><span class="rec-time" hidden></span>';
    soundButton.before(recordButton);
  }
  if (recordButton) { recordButton.title = 'Record a video'; recordButton.setAttribute('aria-label', 'Record a video'); }
  const recordLabel = recordButton?.querySelector('.rec-time');
  if (recordLabel) { recordLabel.classList.remove('tool-label'); recordLabel.textContent = ''; recordLabel.hidden = true; }
  recordButton?.classList.add('icon-only');
  let recordShown = -1;
  const videoRecorder = new VideoRecorder(renderer.domElement, audioSystem, (on, saved, secs) => {
    recordButton?.setAttribute('aria-pressed', String(on));
    recordButton?.setAttribute('aria-label', on ? 'Stop recording' : 'Record a video');
    if (recordButton) recordButton.title = on ? 'Stop recording' : 'Record a video';
    // just the icon; while it records, the time beside it
    if (recordLabel) { recordLabel.textContent = on ? '0:00' : ''; recordLabel.hidden = !on; }
    recordButton?.classList.toggle('icon-only', !on);
    recordShown = -1;
    if (on) showNotice('Recording');
    else if (saved) showNotice(window.LampNative?.available ? `Saved a ${secs} s video to Movies` : 'Video saved');
    else if (saved === null) showNotice('The video could not be saved');
  });
  if (recordButton && !videoRecorder.supported) { recordButton.hidden = true; log('[recording] this browser can not record video'); }
  recordButton?.addEventListener('click', () => videoRecorder.toggle());
  function tickRecording(dt) {
    videoRecorder.update(dt);
    const s = Math.floor(videoRecorder.seconds);
    if (videoRecorder.recording && s !== recordShown && recordLabel) {
      recordShown = s;
      recordLabel.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
  }
  // a wheel through a pothole: a thump under the car
  const _holeAt = { x: 0, y: 0, z: 0 };
  controllerManager.onPothole = (x, z, strength) => {
    _holeAt.x = x; _holeAt.z = z; _holeAt.y = groundHeight(x, z) + 0.3;
    audioSystem.cue('thud', _holeAt, Math.min(1, 0.25 + strength * 0.6));
    log(`[pothole] a wheel through one, ${strength.toFixed(2)} hard`);
  };
  // over a speed hump: a bump under the car, harder when it takes off
  controllerManager.onHump = (x, z, strength) => {
    _holeAt.x = x; _holeAt.z = z; _holeAt.y = groundHeight(x, z) + 0.3;
    audioSystem.cue('thud', _holeAt, Math.min(1, 0.2 + strength * 0.6));
  };
  // the police's lines (traffic.js): 'The police gave up', and the citation handed over at a stop, where the place label sits
  // (cited, the gun's taken, any shift ends, and the fine comes out of the player's cash: money.js busted)
  let money = null, gun = null, robPedestrian = null, robStore = null, jobs = null;
  trafficSystem.setNotice?.((text, secs, kind) => {
    if (kind === 'boober-fare') {
      showNotice(`BOOBER FARE · ANN ARBOR\nDestination: ${text}\nFare: ${BOOBER_FLAVOR_FARE} (no in-game charge)\nThanks for riding. Press F to get out.`, secs || 8, 'citation');
      return;
    }
    if (kind === 'citation') { gun?.holster(); jobs?.quit(); }
    const fine = kind === 'citation' ? money?.busted() : 0;
    showNotice(fine ? `${text}\nFine paid from your cash: $${fine.toLocaleString('en-US')}` : text, secs, kind);
  });
  // a big car jump's numbers as it lands, under the cinematic view (cameras.js updateJumpCam)
  // (and it goes on the player's driving record, as reckless driving: traffic.js offence)
  // the cruisers chasing the player, for the jump camera to keep one that follows them off a jump in the shot
  cameraSystem.pursuers = () => trafficSystem.pursuers ?? [];
  cameraSystem.onJumpStats = ({ air, distanceFt, heightFt }) => {
    showNotice(`${air.toFixed(1)} s airtime · ${Math.round(distanceFt)} ft · ${Math.round(heightFt)} ft high`, 3.5);
    trafficSystem.offence?.('airtime', `${air.toFixed(1)} s in the air`);
  };
  // something beside the road knocked down by the player's car, on their record too
  controllerManager.onFelled = (kind) => trafficSystem.offence?.('fixture', kind);
  // someone knocked down by the player's car or bike: a thump there and a jolt in the hands
  const _thudAt = { x: 0, y: 0, z: 0 };
  // (who: 0 the first player, 1 the second in split screen)
  trafficSystem.setPedestrianHitListener?.((x, z, speed, who = 0) => {
    _thudAt.x = x; _thudAt.z = z; _thudAt.y = groundHeight(x, z) + 0.6;
    audioSystem.cue('thud', _thudAt, Math.min(1, 0.4 + speed / 20));
    rumble(who, Math.min(1, 0.3 + speed / 25), Math.min(1, 0.2 + speed / 30), 0.25);
    log(`Knocked someone down at ${speed.toFixed(1)} m/s`);
  });
  // the player hit by a car, on foot or on the bike
  // a cyclist on the Border to Border Trail ringing to pass (traffic.js, b2b-riders.js)
  trafficSystem.setTrailBellListener?.((at) => audioSystem?.trailBell(at));
  // the player's car into one in traffic hard (traffic.js): each rides its share out as a rigid body (car-tumble.js),
  // the player's on (controllers.js), the other taken out of traffic and left a wreck where it comes to rest
  // the cars wrecked in traffic, cleared once the player's more than 250 m from them (checked every couple of seconds)
  const wrecks = [];
  let wreckCheck = 0;
  const clearWrecks = (dt) => {
    if (!wrecks.length || (wreckCheck -= dt) > 0) return;
    wreckCheck = 2;
    const at = controllerManager.getActiveEntity().position;
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const p = wrecks[i];
      if (p.gone || Math.hypot(p.x - at.x, p.z - at.z) > 250) { if (!p.gone) parkedCars.forget(p); wrecks.splice(i, 1); }
    }
  };
  trafficSystem.setBoatOffListener?.((hx, hz, yaw, thex, vx, vz) => truckRigs.dropBoat(hx, hz, yaw, thex, vx, vz));
  trafficSystem.setHardHitListener?.((v, pe, hit, dvPlayer, dvCar, body) => {
    if (pe !== controllerManager.entities.car) return;
    if (dvPlayer > TUMBLE_DV_OF_CAR && !pe.tumble) controllerManager.startTumble(pe, hit.nx, hit.nz, dvPlayer, hit.x, hit.z);
    // a tree on its roof goes on as the car was going before the hit, up off it
    if (v.deco === 1 && dvCar > TREE_OFF_DV) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(v.x, v._gy ?? groundHeight(v.x, v.z), v.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(v.pitch || 0, v.yaw + (v.yawOffset || 0), v.roll || 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      flyingTrees.throw(v.bodyType, m, body.vx + hit.nx * dvCar, 1.5 + dvCar * 0.12, body.vz + hit.nz * dvCar);
      v.deco = 0;
      log(`[crash] the tree flies off a ${v.bodyType}'s roof`);
    }
    // and a bike on its rack (car-bikes.js), thrown off the way the car's knocked, to lie there to be picked up
    if (v.rack && v.bike && dvCar > BIKE_OFF_DV) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(v.x, v._gy ?? groundHeight(v.x, v.z), v.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(v.pitch || 0, v.yaw + (v.yawOffset || 0), v.roll || 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      const b = bikeOnCar(v.bodyType, v.rack, m);
      if (b && controllerManager.bikeRacks?.toss) {
        controllerManager.bikeRacks.toss(b.x, b.y, b.z, b.yaw, v.bikeHex, body.vx + hit.nx * dvCar * 0.8, 1.2 + dvCar * 0.12, body.vz + hit.nz * dvCar * 0.8);
        v.bike = false;
        log(`[crash] the bike flies off a ${v.bodyType}'s rack`);
      }
    }
    if (dvCar < OTHER_TUMBLE_DV || v.bus || v.trailer || v.moto || v.riderRig || v.held || v.trap) return;
    const taken = trafficSystem.takeCar(v.x, v.z, 0.6);
    if (!taken) return;
    const done = parkedCars.take(null, { kind: taken.kind, hex: taken.hex, style: taken.style, deco: v.deco ?? taken.deco, ...(taken.rack ? { rack: taken.rack, bikeHex: taken.bikeHex, bike: v.bike } : {}), x: taken.x, z: taken.z, yaw: taken.yaw, y: 0, lit: true });
    const p = done?.collider?.parked;
    if (!p) return;
    addColliders([done.collider]);
    p.vx = body.vx; p.vz = body.vz; p.w = body.angularVel;
    parkedCars.tumble(p, -hit.nx, -hit.nz, dvCar, hit.x, hit.z, tumbleBody(controllerManager.carLook?.kind).b);
    // a wreck stays while the player's about, not for good (cleared once they're well away, and not kept for the next play)
    parkedCars.unsave(p);
    wrecks.push(p);
    log(`[crash] a ${taken.kind} in traffic wrecked at ${Math.round(dvCar * 2.237)} mph`);
  });
  // for the devil's fire (controllers.js scorch)
  controllerManager.knockPeople = trafficSystem.knockBy;
  trafficSystem.setPlayerStruckListener?.((vx, vz, speed, type, who = 0) => {
    const cm = who && split.second ? split.second.cm : controllerManager;
    const at = cm.getActiveEntity().position;
    // in the air over it, flying or on a high jump
    if (cm.activeMode === 'person' && (cm.entities.person.flying || cm.entities.person.jumping) && at.y - cm.personFloor(at.x, at.z) > 2.5) return;
    audioSystem.cue('thud', at, Math.min(1, 0.5 + speed / 20));
    rumble(who, Math.min(1, 0.5 + speed / 20), Math.min(1, 0.4 + speed / 25), 0.35);
    if (type === 'cyclist') cm.throwRider(speed, vx, vz);
    else if (type === 'motorbike') cm.throwMotoRider(speed, vx * 0.6, vz * 0.6);
    else cm.knockDown(vx * 1.1, 1.5 + speed * 0.2, vz * 1.1, 0, 0.6);
    log(`${who ? 'Player 2 hit' : 'Hit'} by a car at ${speed.toFixed(1)} m/s`);
  });
  // pagehide also covers navigation away on mobile; preserve the context across back-forward cache restores.
  window.addEventListener('pagehide', (event) => {
    combat?.cancelInput();
    savePlayerState();
    if (!event.persisted) audioSystem.dispose();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { combat?.cancelInput(); savePlayerState(); }
  });
  markInit('controllers');

  // The shadow stand-ins each part made (cityPart) draw in this run's sun shadow
  showShadowStandIns(lightingSystem.sunLight.shadow);

  // Initialize static world matrices once, including the chunks and shadow proxies created above.
  // Crowd, tree and building-detail animation changes instance/pose buffers, not Object3D transforms.
  const dynamicRoots = [
    basketball.group,
    trafficSystem.group,
    highwayTraffic.group,
    railways.group.getObjectByName('Trains'),
    scene.getObjectByName('StoreClusteredLights'),
    scene.getObjectByName('StreetClusteredLights'),
    ...Object.values(controllerManager.entities).map((entity) => entity.mesh),
    controllerManager.entities.cyclist.helmet
  ];
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false;
  markInit('culling');

  // Lamp: without the clustered lighting the many little street, shop and car lights go (the sun and sky stay)
  if (!QUALITY.streetLights) {
    const smallLights = [];
    scene.traverse((object) => { if (object.isPointLight || object.isSpotLight) smallLights.push(object); });
    for (const light of smallLights) light.removeFromParent();
    console.log(`[quality] removed ${smallLights.length} small lights`);
  }
  if (!QUALITY.outskirts) {
    const group = scene.getObjectByName('Outskirts');
    if (group) group.visible = false;
  }
  console.log(`[quality] ${JSON.stringify(QUALITY)}`);
  if (MEASURE_MEMORY) reportMemory(scene, renderer, log, TIER.name !== 'full');

  // On WebGPU, small InstancedMeshes (<= 1000 instances) keep their matrices in uniform buffers that three.js
  // re-uploads on every draw of every pass (~2.5 MB/frame with the shadow cascades, stalling the GPU queue).
  // Storage attributes only upload when needed; WebGL2 needs ordinary instanced attributes for correct transforms.
  if (renderer.backend.isWebGPUBackend) {
    scene.traverse((object) => {
      if (object.isInstancedMesh) {
        object.instanceMatrix = new THREE.StorageInstancedBufferAttribute(object.instanceMatrix.array, 16);
      }
    });
  }

  // 5. TSL RenderPipeline with Half-Res Screen Space Reflections (SSRNode), Bloom & Filmic Toning
  //    Fade out distant and matte surfaces so SSR spends its rays on visible glossy reflections.
  await showLoadingStage('Setting up visual effects, map and interface...');
  const smokeView = createTrialSmokeView();
  const upscaled = (color) => RENDER_SCALE < 1 ? fsr1(color).getTextureNode() : color;
  function createAmbientOcclusion(scenePass) {
    if (!QUALITY.ao) return null;
    const node = ao(scenePass.getTextureNode('depth'), null, cameraSystem.camera);
    node.resolutionScale = 0.5 * RENDER_SCALE;
    node.samples.value = 8;
    node.radius.value = 2;
    node.scale.value = 2.5;
    return node;
  }

  function createStandardView() {
    const scenePass = pass(scene, cameraSystem.camera);
    scenePass.renderTarget.storeMultisampledColorBuffer = false;
    scenePass.renderTarget.storeMultisampledDepthBuffer = false;
    if (RENDER_SCALE < 1) scenePass.setResolutionScale(RENDER_SCALE);
    scenePass.renderTarget.resolveDepthBuffer = QUALITY.ao;
    const aoPass = createAmbientOcclusion(scenePass);
    const colorGrade = createPostProcessing(renderer, upscaled(scenePass.getTextureNode('output')), vec3(0), { bloom: QUALITY.bloom, ao: aoPass, smoke: { view: smokeView, depth: scenePass.getTextureNode('depth') } });
    const renderPipeline = new THREE.RenderPipeline(renderer, colorGrade.outputNode);
    return { scenePass, colorGrade, renderPipeline, aoPass };
  }

  function createReflectionView() {
    const scenePass = pass(scene, cameraSystem.camera);
    // The multisampled colour attachments (output, normal, metalRough) only need resolving, never storing: discarding
    // them spares the GPU writing 3 x 4 samples per pixel to memory every frame (transient, memoryless attachments where
    // the browser supports them). The multisampled depth stays stored: SSR reads it.
    scenePass.renderTarget.storeMultisampledColorBuffer = false;
    const ssrFade = smoothstep(360.0, 180.0, positionView.z.negate());
    const maxSSRRoughness = 0.75;
    const sceneMRT = mrt({
      output: output,
      normal: normalView,
      metalRough: vec2(roughness.lessThan(maxSSRRoughness).select(metalness.mul(ssrFade), 0), roughness)
    });
    sceneMRT.setBlendMode('normal', new THREE.BlendMode(THREE.MaterialBlending));
    sceneMRT.setBlendMode('metalRough', new THREE.BlendMode(THREE.MaterialBlending));
    scenePass.setMRT(sceneMRT);
    if (RENDER_SCALE < 1) scenePass.setResolutionScale(RENDER_SCALE);

    const scenePassColor = scenePass.getTextureNode('output');
    const scenePassDepth = scenePass.getTextureNode('depth');
    const scenePassNormal = scenePass.getTextureNode('normal');
    const scenePassMetalRough = scenePass.getTextureNode('metalRough');

    const ssrPass = ssr(scenePassColor, scenePassDepth, scenePassNormal, {
      metalnessNode: scenePassMetalRough.r,
      roughnessNode: scenePassMetalRough.g,
      camera: cameraSystem.camera
    });
    ssrPass.resolutionScale = 0.5;
    ssrPass.blurQuality = 1;
    ssrPass.maxDistance.value = 42;
    ssrPass.thickness.value = 0.85;
    // Fewer coarse steps, then refine detected hits to keep reflection edges precise.
    ssrPass.quality.value = 0.25;
    ssrPass.binaryRefine = true;
    ssrPass.intensity.value = 0.50;
    ssrPass.screenEdgeFadeBlack = true;

    // Roughness mip blur must not spread reflections back onto matte or nonreflective surfaces.
    const reflectionMask = scenePassMetalRough.r.greaterThan(0).select(smoothstep(maxSSRRoughness, 0.55, scenePassMetalRough.g), 0);
    const reflections = ssrPass.mul(reflectionMask);
    const aoPass = createAmbientOcclusion(scenePass);
    const colorGrade = createPostProcessing(renderer, upscaled(scenePassColor), reflections, { bloom: QUALITY.bloom, ao: aoPass, smoke: { view: smokeView, depth: scenePassDepth } });
    const renderPipeline = new THREE.RenderPipeline(renderer, colorGrade.outputNode);
    colorGrade.applyPreset(lightingSystem.lookId, lightingSystem.lookBlend, 0);
    return {
      colorGrade, renderPipeline,
      dispose() { renderPipeline.dispose(); colorGrade.dispose(); ssrPass.dispose(); aoPass?.dispose(); scenePass.dispose(); }
    };
  }

  const { scenePass, colorGrade, renderPipeline, aoPass } = createStandardView();
  const waterReflections = waterGraphicsMode !== 'off' && (TIER.name === 'full' || TIER.name === 'light');
  let reflectionView = null, reflectWater = false, waterCheckAt = 0, checkedDuringGolf = false;
  function waterView(elapsed) {
    if (!waterReflections) return renderPipeline;
    if (waterGraphicsMode === 'golf' && !golf.active) {
      reflectWater = checkedDuringGolf = false;
      return renderPipeline;
    }
    if (elapsed >= waterCheckAt || checkedDuringGolf !== golf.active) {
      waterCheckAt = elapsed + 0.25;
      checkedDuringGolf = golf.active;
      const camera = cameraSystem.camera.position;
      reflectWater = nearReflectiveWater(camera.x, camera.z, reflectWater ? 90 : 75, waterGraphicsMode === 'golf' || checkedDuringGolf);
    }
    if (!reflectWater) return renderPipeline;
    reflectionView ??= createReflectionView();
    reflectionView.colorGrade.update();
    return reflectionView.renderPipeline;
  }

  // 6. Wire UI Controls (Strictly using safe DOM APIs: textContent, classList, addEventListener)
  const modeButtons = document.querySelectorAll('[data-mode]');
  const cameraButtons = document.querySelectorAll('[data-camera]');
  const timeButtons = document.querySelectorAll('[data-time]');
  const teleportButtons = document.querySelectorAll('[data-teleport]');
  const hudToggleBtn = document.getElementById('btn-toggle-hud');
  const modeSwitch = document.getElementById('mode-switch');
  // On a touch screen the game opens in clean view (the eye closed); the player's own choice, or a kept one, stands.
  let hudChosen = false;
  // (once the eye's button works: run once below, where it's wired up, and again whenever a touch screen turns up)
  const cleanViewOnTouch = () => {
    if (touchControls.available && !hudChosen && hudToggleBtn && !document.body.classList.contains('hud-minimized')) {
      hudToggleBtn.click();
      document.body.classList.add('touch-quest-hud');
    }
  };
  touchControls.onAvailabilityChange = () => {
    placeModeIndicator();
    cleanViewOnTouch();
  };
  touchControls.onGetInOut = () => getInOrOut();
  touchControls.onBankAction = phase => handleBankAction(0, phase);
  // the touch horn (shown while driving a car), as B on the keyboard
  touchControls.onHorn = () => { if (!mapSystem.isFullMapOpen) audioSystem.honk(controllerManager.getActiveEntity()); };
  // and the siren's (shown in a cruiser or the ambulance), as L
  // and the trailer's, as G
  // the Diag squirrel's acorn buttons (shown by renderControlHints, as the key hints are)
  touchControls.onEat = () => { if (!mapSystem.isFullMapOpen) acorns.eat(); };
  touchControls.onBury = () => { if (!mapSystem.isFullMapOpen) acorns.buryOrDig(); };
  touchControls.onTow = () => { if (!mapSystem.isFullMapOpen && detachBoat()) towHold.done = true; };
  touchControls.onTowHold = (on) => { towHold.touch = on; };
  touchControls.onSiren = () => { if (!mapSystem.isFullMapOpen) toggleSiren(); };

  // the frame rate, between the name and the GitHub link (made here too, for a page opened before it was in index.html)
  if (!document.getElementById('hud-fps')) {
    const fps = document.createElement('span');
    fps.className = 'brand-fps';
    fps.setAttribute('aria-label', 'Frames a second');
    fps.innerHTML = '<span id="hud-fps">--</span> fps';
    document.querySelector('.brand-heading .repo-link')?.before(fps);
  }
  const elFps = document.getElementById('hud-fps');
  const elMode = document.getElementById('hud-active-mode');
  const elCamera = document.getElementById('hud-active-camera');
  const elSpeed = document.getElementById('hud-speed');
  const elSpeedMeter = document.getElementById('hud-speed-meter');
  const elLimit = document.getElementById('hud-limit'), elLimitMph = document.getElementById('hud-limit-mph');
  const elAltitude = document.getElementById('hud-altitude');
  const elEagleClimb = document.getElementById('hud-eagle-climb');
  const elEagleLift = document.getElementById('hud-eagle-lift');
  const climbFormat = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' });
  const elGear = document.getElementById('hud-gear');
  const elNos = document.getElementById('hud-nos'), elNosFill = document.getElementById('hud-nos-fill');
  const elSprint = document.getElementById('hud-sprint'), elSprintMeter = elSprint?.querySelector('progress');
  const elRpm = document.getElementById('hud-rpm');
  const elLocation = document.getElementById('hud-location');
  const elControlsHint = document.getElementById('hud-controls-hint');
  const mdenGearToggle = document.getElementById('mden-gear-toggle');
  const gamepadControls = new GamepadControls(controllerManager, cameraSystem, {
    onCampusInput: edges => campusUI.pad(edges),
    onCycleMode: (step) => {
      const modes = ['person', 'car', 'scooter', 'cyclist', 'helicopter', 'kayak', 'track', 'squirrel', 'eagle'];
      const now = acorns.active ? 'squirrel' : racetrack.active ? 'track' : shownMode();
      travelBy(modes[(modes.indexOf(now) + step + modes.length) % modes.length]);
    },
    onCycleCamera: () => { if (!golf.active && !golf.dialog.open) cycleCamera(); },
    onGetInOut: getInOrOut,
    onInventory: () => paintball.toggleInventory(undefined, controllerManager),
    inventoryOpen: () => paintball.inventoryOpen,
    onBack: () => { if (!paintball.inventoryOpen) return false; paintball.toggleInventory(false); return true; },
    onBankAction: phase => handleBankAction(0, phase),
    onToggleMap: () => mapSystem.toggleFullMap(!mapSystem.isFullMapOpen),
    onCloseMap: () => mapSystem.toggleFullMap(false),
    onMapInput: (input, dt) => mapSystem.gamepad(input, dt),
    // the pad's right and left: the music; as the Diag's squirrel, left buries an acorn or digs one up (U)
    onRadio: (dir) => {
      if (acorns.active && dir < 0) { if (!mapSystem.isFullMapOpen) acorns.buryOrDig(); return; }
      carRadio.tune(dir);
    },
    // the pad's down, as Y: a Night Run from the grid again
    onRetry: () => { if (!mapSystem.isFullMapOpen && nightRun.active && !nightRun.skipReveal()) nightRun.retry(); },
    // B, as B on the keyboard (not over the map): the horn, or the bicycle's bell; as the squirrel, eat an acorn (Y)
    // (in a quest's fight B is the parry, not the horn: quest-missions.js)
    onHorn: () => {
      if (mapSystem.isFullMapOpen || missions?.parry()) return;
      if (acorns.active) { acorns.eat(); return; }
      audioSystem.honk(controllerManager.getActiveEntity());
    },
    // the pad's up, as L: a cruiser's or the ambulance's lights and siren
    // (towing, the strobes wait for the pad's up to be let go of before it's held long enough to sling: a sling never
    // flips them too)
    onSiren: () => {
      if (mapSystem.isFullMapOpen) return;
      if (detachBoat()) towHold.done = true;
      else if (towingNow()) towHold.padSiren = true;
      else toggleSiren();
    },
    // the pad's up held down (the sling: tickTowHold)
    onTowHold: (on) => {
      if (!on && towHold.pad && towHold.padSiren && !towHold.done) toggleSiren();
      if (!on) towHold.padSiren = false;
      towHold.pad = on;
    }
  });
  const carRadio = new CarRadio();
  // split screen's state (see showSplit), here before anything that reads it
  const split = { on: false, second: null, view: null, offered: false, kept: null, drawn: false };
  // the campus walking tour (walking-tour.js), made once the map and teleporting are (below)
  let tour = null;
  const swingFoci = [null, null];
  // a swing's chain creaking on its hook at the end of its arc (audio-events.js creak)
  const swingCreak = (at, loud) => audioSystem?.cue('creak', at, loud);
  // each camera as wide as what it draws into: the whole drawing, or a half of it side by side
  function fitCameras() {
    const two = split.drawn;
    cameraSystem.onResize(two ? stage.w / 2 : stage.w, stage.h, FILLS && !two);
    split.second?.cs.onResize(stage.w / 2, stage.h);
  }

  // The guide to each mode's controls, written once: the keys the city reads (by their codes, as controllers.js and the
  // keydown handler below have them) and the controller's buttons, sticks and triggers (as gamepad-controls.js reads
  // Lamp's pad). It shows the half for what the player is holding, named and drawn by Lamp's runtime.
  const orbit = { keys: ['Drag'], pad: [STICK.RIGHT], does: 'Orbit' };
  const controlHints = {
    person: [{ keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], does: 'Move' }, { keys: ['ShiftLeft'], does: 'Sprint' },
      { pad: [STICK.LEFT], does: 'Walk' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Jump', booberSkip: true },
      { keys: ['Mouse'], pad: [STICK.RIGHT], does: 'Look' }, { keys: ['Comma'], does: 'Character' }, { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Music' },
      { keys: ['KeyI'], pad: [BUTTON.DOWN], does: 'Inventory' },
      { keys: ['KeyQ'], does: 'Gun' }, { keys: ['KeyE'], does: 'Shoot / Work' },
      { keys: ['KeyO'], does: 'Fight' }, { keys: ['LMB'], does: 'Punch' }, { keys: ['RMB'], does: 'Kick' }, { keys: ['KeyB'], does: 'Block', unarmed: true },
      // Diag Squirrel's acorns (acorn-play.js hintFor): shown only when there's one to eat, bury or dig up
      { keys: ['KeyY'], does: 'Eat acorn', acorn: 'eat' }, { keys: ['KeyU'], does: 'Bury acorn', acorn: 'bury' }],
    car: [{ keys: ['KeyW', 'KeyS'], pad: [TRIGGER.RT, TRIGGER.LT], does: 'Drive' },
      { keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Steer' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Handbrake' },
      { keys: ['KeyZ'], pad: [TRIGGER.LT], does: 'Water', water: true },
      { keys: ['KeyG'], pad: [BUTTON.UP], does: 'Launch boat', boat: true },
      { keys: ['KeyB'], pad: [BUTTON.B], does: 'Horn' }, { keys: ['KeyL'], pad: [BUTTON.UP], does: 'Siren', siren: true },
      { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Radio' }, { pad: [STICK.RIGHT], does: 'Orbit' },
      { keys: ['KeyX'], pad: [BUTTON.LSTICK], does: 'Look back' }],
    cyclist: [{ keys: ['KeyW', 'KeyS'], pad: [TRIGGER.RT, TRIGGER.LT], does: 'Pedal' },
      { keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Steer' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Brake' },
      { keys: ['KeyB'], pad: [BUTTON.B], does: 'Bell' }, orbit, { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Music' },
      { keys: ['KeyX'], pad: [BUTTON.LSTICK], does: 'Look back' }],
    helicopter: [{ keys: ['KeyW', 'KeyS'], does: 'Pitch' }, { keys: ['KeyA', 'KeyD'], does: 'Yaw' },
      { pad: [STICK.LEFT], does: 'Fly' }, { keys: ['Space', 'KeyE'], pad: [TRIGGER.RT], does: 'Ascend' },
      { keys: ['KeyQ', 'KeyC'], pad: [TRIGGER.LT], does: 'Descend' }],
    eagle: [{ keys: ['KeyA', 'KeyD'], does: 'Bank' },
      { keys: ['KeyW', 'KeyS'], does: 'Flap / glide' }, { pad: [STICK.LEFT], does: 'Fly' },
      { keys: ['Space'], pad: [TRIGGER.RT], does: 'Climb' },
      { keys: ['ShiftLeft', 'KeyQ'], pad: [TRIGGER.LT], does: 'Descend' },
      { keys: ['KeyV'], does: 'Switch view' }],
    plane: [{ keys: ['KeyW', 'KeyS'], does: 'Throttle' }, { keys: ['KeyA', 'KeyD'], does: 'Turn' },
      { pad: [STICK.LEFT], does: 'Fly' }, { keys: ['Space', 'KeyE'], pad: [TRIGGER.RT], does: 'Pull up' },
      { keys: ['KeyQ', 'KeyC'], pad: [TRIGGER.LT], does: 'Nose down' }],
    kayak: [{ keys: ['KeyW', 'KeyS'], does: 'Paddle' }, { keys: ['KeyA', 'KeyD'], does: 'Turn' },
      { pad: [STICK.LEFT], does: 'Paddle' }, orbit, { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Music' }]
  };
  // The Diag's squirrel (acorn-play.js): its own list, as golf's and fishing's are. Eat and bury have buttons on the
  // pad too (B, the pad's left: gamepad callbacks below), shown only when they'd do something. Up a trunk the stick
  // and W/S climb, the turn keys go round it
  const acornHints = [{ keys: ['KeyY'], pad: [BUTTON.B], does: 'Eat acorn', acorn: 'eat' },
    { keys: ['KeyU'], pad: [BUTTON.LEFT], does: 'Bury acorn', acorn: 'bury' }];
  controlHints.squirrel = [{ keys: ['KeyW', 'KeyS'], does: 'Run' }, { keys: ['KeyA', 'KeyD'], does: 'Turn' },
    { pad: [STICK.LEFT], does: 'Run' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Jump' }, ...acornHints, orbit,
    { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Music' }];
  controlHints.squirrelClimbing = [{ keys: ['KeyW', 'KeyS'], does: 'Climb up · down' }, { keys: ['KeyA', 'KeyD'], does: 'Round the trunk' },
    { pad: [STICK.LEFT], does: 'Climb' }, acornHints[0], orbit]; // (Space jumps off too: F's hint says it)
  controlHints.motorboat = [{ keys: ['KeyW', 'KeyS'], does: 'Throttle' }, { keys: ['KeyA', 'KeyD'], does: 'Steer' },
    { pad: [STICK.LEFT], does: 'Drive' }, orbit, { keys: ['KeyR'], pad: [BUTTON.RIGHT], does: 'Music' }];
  // In a train's cab (controllers.js driveTrain): no steering, its line does that
  controlHints.train = [{ keys: ['KeyW'], pad: [TRIGGER.RT], does: 'Throttle' }, { keys: ['KeyS'], pad: [TRIGGER.LT], does: 'Brake · Back up' },
    { keys: ['Space'], pad: [BUTTON.A], does: 'Emergency brake' }, { keys: ['KeyB'], pad: [BUTTON.B], does: 'Horn' }, orbit,
    { keys: ['KeyX'], pad: [BUTTON.LSTICK], does: 'Look back' }];
  // On the racetrack: the car's, and back onto the track
  controlHints.track = [...controlHints.car.filter((h) => !h.boat && !h.siren), { keys: ['KeyT'], does: 'Back on track' }];
  // Getting in and out, in every mode
  for (const [mode, hints] of Object.entries(controlHints)) {
    const onFoot = mode === 'person' || mode.startsWith('squirrel'); // (a squirrel's F: Climb or Jump off, getInNow)
    hints.push({ keys: ['KeyF'], pad: [BUTTON.X], does: onFoot ? '' : mode === 'eagle' ? 'Return to departure point' : 'Get out', getOut: !onFoot, getIn: onFoot });
    // View: into the toolbar (gamepad-controls.js)
    hints.push({ pad: [BUTTON.VIEW], does: 'Toolbar' });
  }
  controlHints.aimWalk = [{ keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], pad: [STICK.LEFT], does: 'Move' },
    { keys: ['Drag'], pad: [STICK.RIGHT], does: 'Aim' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Jump' }];
  // Golf uses a fresh swing press for each meter stage.
  controlHints.golf = [{ keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Aim' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Swing' }, { pad: [BUTTON.Y], does: 'Yardage book / Fast-forward shot' }, { keys: ['KeyG'], pad: [BUTTON.X], does: 'Stop golfing' }];
  // Fishing (fishing-play.js): aim, hold to load the cast and let go; hold to reel, a fresh press sets the hook;
  // forward and back change the bait
  controlHints.fishing = [{ keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Aim' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Cast · Reel' }, { keys: ['KeyW', 'KeyS'], pad: [STICK.LEFT], does: 'Bait' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Stop fishing' }];
  controlHints.paintball = [{ keys: ['Mouse'], pad: [TRIGGER.RT], does: 'Aim · Fire' }, { keys: ['KeyW', 'KeyS'], pad: [STICK.LEFT], does: 'Move' },
    { keys: ['KeyA', 'KeyD'], does: 'Turn' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Jump' },
    { keys: ['Drag'], pad: [STICK.RIGHT], does: 'Aim · Camera' }, { keys: ['KeyI'], pad: [BUTTON.DOWN], does: 'Inventory' },
    { keys: ['KeyF'], pad: [BUTTON.X], does: 'Leave paintball' }, { pad: [BUTTON.VIEW], does: 'Toolbar' }];
  // Batting (baseball-play.js): one press of swing a pitch, the stick or the turn keys nudge where it goes
  controlHints.baseball = [{ keys: ['Space'], pad: [BUTTON.A], does: 'Swing' }, { keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Aim' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Stop playing' }];
  // Kicking field goals (fieldgoal-play.js): one button snaps, sets the power and stops the aim needle
  controlHints.fieldgoal = [{ keys: ['Space'], pad: [BUTTON.A], does: 'Snap · Power · Aim' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Stop kicking' }];
  // Batting at cricket (cricket-play.js): as at baseball, one press of swing a ball
  controlHints.cricket = [{ keys: ['Space'], pad: [BUTTON.A], does: 'Swing' }, { keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Aim' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Stop playing' }];
  // Kerrytown Night Run (night-run.js): the car's own driving, Y (the pad's down) from the grid again, F ends it in the car
  controlHints.nightrun = [{ keys: ['KeyW', 'KeyS'], pad: [TRIGGER.RT, TRIGGER.LT], does: 'Drive' },
    { keys: ['KeyA', 'KeyD'], pad: [STICK.LEFT], does: 'Steer' }, { keys: ['Space'], pad: [BUTTON.A], does: 'Handbrake' },
    { keys: ['KeyY'], pad: [BUTTON.DOWN], does: 'Retry' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'End run' }];
  // In a quest's fight (quest-fight.js): punch and parry
  controlHints.fight = [{ keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], pad: [STICK.LEFT], does: 'Move' }, { keys: ['KeyJ'], pad: [BUTTON.X], does: 'Punch' }, { keys: ['KeyK'], pad: [BUTTON.B], does: 'Parry' }];
  // Court actions replace jump and other reserved buttons only during shootaround.
  controlHints.basketball = [{ keys: ['Space'], pad: [BUTTON.A], does: 'Hold · release shot' }, { keys: ['KeyQ'], pad: [BUTTON.B], does: 'Crossover' }, { keys: ['KeyE'], pad: [BUTTON.Y], does: 'Spin' }, { keys: ['ShiftLeft'], pad: [TRIGGER.LT], does: 'Step-back' }, { keys: ['KeyR'], pad: [BUTTON.LB], does: 'Recall' }, { keys: ['Tab'], pad: [BUTTON.RB], does: 'Target' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Stop' }];
  // Build Mode (build-mode.js): the mouse aims (the crosshair is the middle of the screen), the wheel changes the tool
  controlHints.build = [{ keys: ['Mouse'], does: 'Aim' }, { keys: ['Click'], does: 'Fire' }, { keys: ['Wheel'], does: 'Tool' }, { keys: ['KeyZ'], does: 'Piece' }, { keys: ['Right click'], does: 'Turn' }, { keys: ['[', ']'], does: 'Gun · Material' }, { keys: ['KeyY'], does: 'Leave Build Mode' },
    { keys: ['KeyF'], pad: [BUTTON.X], does: '', getIn: true }];
  // On a playground swing: forward and back pump it, F jumps off
  controlHints.swing = [{ keys: ['KeyW', 'KeyS'], pad: [STICK.LEFT], does: 'Pump' }, { keys: ['KeyF'], pad: [BUTTON.X], does: 'Jump off' }];
  // Getting out of a car on the move or the helicopter in the air is a jump, and its hint says so
  let jumpOut = false;
  // On foot, what F would do now (what's in reach, looked for each quarter second below): '' with nothing near hides it
  let getInWords = '';
  let booberRideState = createBooberRideState();
  let booberBookedVehicle = null;
  let booberReboardUntil = 0;
  const BOOBER_FLAVOR_FARE = '$5.00';
  let booberUpWasDown = false;
  let booberSkipWords = '';
  // what G does to what's towed ('' nothing), and whether the motorboat is over an empty trailer (watchBoat)
  let towWords = '', boatLoad = false;
  // the tee a round starts from with G, or -1: not while a car, bike or boat is in reach to get into (a car left by the
  // tee is got back into, not a round started)
  function teeToPlay(p) {
    const tee = golf.teeNear(p.position.x, p.position.z);
    if (tee < 0) return -1;
    const c = controllerManager.enterOrExit(parkedCars, trafficSystem, true);
    return c && !c.sit ? -1 : tee;
  }
  // the fishing spot F starts at, or -1, as the tee: not while something to get into is in reach
  function spotToFish(p) {
    const spot = fishing.spotNear(p.position.x, p.position.z);
    if (spot < 0) return -1;
    const c = controllerManager.enterOrExit(parkedCars, trafficSystem, true);
    return c && !c.sit ? -1 : spot;
  }
  // whether F starts kicking field goals here, as the tee: not while something to get into is in reach
  function kickHere(p) {
    if (!fieldGoal.spotNear(p.position.x, p.position.z)) return false;
    const c = controllerManager.enterOrExit(parkedCars, trafficSystem, true);
    return !c || !!c.sit;
  }
  // at Ray Fisher's home plate F plays ball, as the tee: not while something to get into is in reach
  function homeToPlay(p) {
    if (!baseball.homeNear(p.position.x, p.position.z)) return false;
    const c = controllerManager.enterOrExit(parkedCars, trafficSystem, true);
    return !(c && !c.sit);
  }
  // whether F starts a game of cricket, as the tee: at the crease, and nothing to get into in reach
  function creaseToPlay(p) {
    if (!cricket.spotNear(p.position.x, p.position.z)) return false;
    const c = controllerManager.enterOrExit(parkedCars, trafficSystem, true);
    return !c || c.sit;
  }
  function booberInReach(p) {
    return nearestAvailableBoober(trafficSystem.cars, p, BOOBER_HAIL_RANGE);
  }
  function expireBooberReboarding() {
    if (!booberReboardUntil || performance.now() < booberReboardUntil) return;
    if (booberRideState.phase === 'hailed' && booberRideState.playerId === controllerManager.entities.person) {
      if (booberBookedVehicle) trafficSystem.releaseBooberPickup(booberBookedVehicle);
      booberBookedVehicle = null;
      booberRideState = createBooberRideState();
    }
    booberReboardUntil = 0;
  }
  function canHailBoober(p) {
    return controllerManager.activeMode === 'person' && !p.fallen && !p.chute && !p.sitting && !p.swing
      && !p.onBus && !p.riding && !p.booberRide && !golf.active && !fishing.active;
  }
  function boardBooberNow(p, boober) {
    if (booberBookedVehicle && booberBookedVehicle !== boober) {
      showNotice('Your Boober request is already assigned');
      return false;
    }
    if (!trafficSystem.booberPickupReady(boober)) {
      showNotice('The Boober is still pulling over');
      return false;
    }
    // Recover if a refresh or input race left the ride state available even though this player has the live stop.
    if (booberRideState.phase === 'available') {
      const hailed = hailBoober(booberRideState, {
        inRange: true,
        playerAvailable: canHailBoober(p),
        booberAvailable: !boober.riderOff && !boober.held,
        playerId: p,
        now: performance.now()
      });
      if (!hailed.accepted) {
        showNotice('The Boober request is no longer active');
        return false;
      }
      booberRideState = hailed.state;
      booberBookedVehicle = boober;
    }
    if (booberRideState.phase !== 'hailed' || booberRideState.playerId !== p) {
      showNotice('This Boober was hailed by someone else');
      return false;
    }
    if (!booberBookedVehicle) booberBookedVehicle = boober;
    if (booberBookedVehicle !== boober) return false;
    const pickup = trafficSystem.requestBooberPickup(boober);
    if (!pickup.accepted) { showNotice('The Boober cannot stop safely right now'); return false; }
    const exit = trafficSystem.booberExitPosition(boober);
    if (!exit) { showNotice('The Boober is not ready for boarding'); return false; }
    const result = boardBoober(booberRideState, p, performance.now());
    if (!result.boarded) {
      log(`[boober] boarding state rejected: ${booberRideState.phase}`);
      showNotice('The Boober request is no longer active');
      return false;
    }
    if (!controllerManager.boardBoober(boober, exit)) {
      log('[boober] controller refused the seated cart pose');
      showNotice('The Boober is not ready for boarding');
      return false;
    }
    booberRideState = result.state;
    booberReboardUntil = 0;
    mapSystem.setBooberDestinationMode(true);
    mapSystem.toggleFullMap(true);
    showNotice('Choose a destination inside Downtown');
    log('[boober] player boarded the passenger cart');
    savePlayerState();
    return true;
  }
  function attemptBooberBoard(p, boober) {
    try {
      return boardBooberNow(p, boober);
    } catch (error) {
      console.error('[boober] boarding failed', error);
      log(`[boober] boarding threw: ${error?.message || error}`);
      const detail = String(error?.message || error || 'unknown error').replace(/\s+/g, ' ').slice(0, 120);
      showNotice(`Boarding failed: ${detail}`);
      return false;
    }
  }
  function exitBooberNow(p = controllerManager.entities.person) {
    const cm = controllerManager, boober = p.booberRide;
    if (!boober) return false;
    const moving = !trafficSystem.booberPickupReady(boober);
    if (moving) {
      if (!cm.jumpOutBoober()) return false;
    } else {
      const exit = trafficSystem.booberExitPosition(boober);
      if (!exit || !cm.leaveBoober(exit)) return false;
    }
    mapSystem.setBooberDestinationMode(false);
    if (mapSystem.isFullMapOpen) mapSystem.toggleFullMap(false);
    const holdMs = moving ? 0 : 8000;
    trafficSystem.releaseBooberPickup(boober, holdMs);
    const finished = finishBooberRide(booberRideState, p);
    booberRideState = finished.finished ? finished.state : createBooberRideState();
    booberReboardUntil = 0;
    let reboardReserved = false;
    if (holdMs > 0) {
      const reboard = hailBoober(booberRideState, {
        inRange: true,
        playerAvailable: true,
        booberAvailable: !boober.riderOff && !boober.held,
        playerId: p,
        now: performance.now()
      });
      if (reboard.accepted) {
        booberRideState = reboard.state;
        booberReboardUntil = performance.now() + holdMs;
        reboardReserved = true;
      }
    }
    if (!reboardReserved) booberBookedVehicle = null;
    showNotice(moving ? 'You jumped out of the moving Boober' : 'You got out of the Boober');
    log(moving ? '[boober] player jumped from the moving cart' : '[boober] player left the cart at a curb stop');
    savePlayerState();
    return true;
  }
  function skipBooberRide(p = controllerManager.entities.person) {
    if (!p?.booberRide) return false;
    const trip = trafficSystem.booberTripStatus(p.booberRide);
    const result = performBooberSkip({
      rideState: booberRideState,
      playerId: p,
      tripPhase: trip?.phase,
      now: performance.now(),
      skip: () => trafficSystem.skipBooberToDestination(p.booberRide)
    });
    if (!result.accepted) {
      if (trip?.phase === 'en-route') showNotice(result.reason || 'The Boober cannot skip to that destination yet');
      return false;
    }
    booberRideState = result.state;
    savePlayerState();
    return true;
  }
  // Build Mode may be on only while the player is free on foot: not in a vehicle, seated, swinging, on a bus, falling,
  // under a parachute, golfing or fishing
  function canBuildNow() {
    const cm = controllerManager, p = cm.entities.person;
    return cm.activeMode === 'person' && !p.sitting && !p.swing && !p.fallen && !p.chute && !p.onBus
      && !golf.active && !fishing.active;
  }
  function toggleBuild() {
    if (build.active) build.quit();
    else if (canBuildNow() && !mapSystem.isFullMapOpen) build.start();
  }
  function getInNow() {
    const cm = controllerManager, p = cm.entities.person;
    const bank = bankPrompt(0, cm);
    if (bank) return bank;
    expireBooberReboarding();
    if (cm.activeMode !== 'person' || p.fallen || p.chute) return '';
    if (p.booberRide) {
      const trip = trafficSystem.booberTripStatus(p.booberRide);
      if (trip?.phase === 'arrived' && booberRideState.phase === 'en-route') {
        booberRideState = arriveBoober(booberRideState, p, performance.now()).state;
      }
      return trafficSystem.booberPickupReady(p.booberRide) ? 'Get out of Boober' : 'Jump out of Boober';
    }
    if (p.onBus) return 'Get off';
    if (paintball.players.has(cm)) return paintball.phase === 'result' ? 'Return to free roam' : 'Leave paintball';
    if (paintball.isAtStage(cm)) return 'Join paintball';
    if (basketball.active) return 'Stop basketball';
    if (golf.active) return 'Stop golfing';
    if (fishing.active) return 'Stop fishing';
    if (baseball.active || cricket.active) return 'Stop playing';
    if (fieldGoal.active) return 'Stop kicking';
    if (acorns.active) return acorns.fWord(); // a squirrel climbs trees, and gets into nothing (it leaves by the mode bar)
    if (build.chestAim) return 'Open chest';
    if (p.swing) return 'Jump off';
    if (canUseMdenToggle(p) && isNearMden(p, MDEN_OUTERWEAR_SPOT.interactRadius)) {
      return mdenOuterwearEquipped ? 'Return to normal outfit' : 'Get Michigan gear';
    }
    const deliveryAction = foodDelivery.interactionLabel();
    if (deliveryAction) return deliveryAction;
    const questWords = missions?.hintWords();
    if (questWords) return questWords;
    if (booberRideState.phase === 'hailed' && booberRideState.playerId === p) {
      const boober = trafficSystem.booberVehicle(booberBookedVehicle);
      if (!boober) return 'Cancel Boober request';
      if (trafficSystem.booberPickupReady(boober)) return 'Board the Boober';
      return 'Boober is pulling over';
    }
    if (!p.sitting && teeToPlay(p) >= 0) return 'Play golf';
    if (!p.sitting && spotToFish(p) >= 0) return 'Fish';
    if (!p.sitting && quest.actionNear(p.position)) return quest.actionNear(p.position);
    if (!p.sitting && homeToPlay(p)) return 'Play ball';
    if (!p.sitting && kickHere(p)) return 'Kick a field goal';
    if (!p.sitting && creaseToPlay(p)) return 'Play cricket';
    if (!p.sitting) {
      const boober = booberInReach(p);
      if (boober && booberRideState.phase === 'available') {
        if (boober.riderOff || boober.held) return 'Boober unavailable';
        return trafficSystem.booberPickupReady(boober) && booberBoardingDistance(boober, p) <= BOOBER_HAIL_RANGE
          ? 'Board the Boober' : 'Hail the Boober';
      }
    }
    if (trafficSystem.driveBus(p.position.x, p.position.z, 2.5, true)) return 'Drive the bus';
    if (trafficSystem.boardBus(p.position.x, p.position.z, 5, true)) return 'Board the bus';
    const action = diag.actionAt(p);
    if (action) return action;
    const c = cm.enterOrExit(parkedCars, trafficSystem, true);
    if (!c) return campusStop()?.name || '';
    if (c.sit) return 'Sit';
    if (c.swing) return 'Swing';
    if (c.rack || c.mode === 'cyclist') return 'Ride';
    return 'Get in';
  }
  function isNearMden(p, radius) {
    return Math.hypot(p.position.x - MDEN_OUTERWEAR_SPOT.x, p.position.z - MDEN_OUTERWEAR_SPOT.z) <= radius;
  }
  function canUseMdenToggle(p) {
    return controllerManager.activeMode === 'person' && !p.fallen && !p.chute && !p.sitting && !p.swing && !p.onBus
      && !golf.active && !fishing.active;
  }
  function toggleMdenOuterwear() {
    const p = controllerManager.entities.person;
    if (mapSystem.isFullMapOpen || !canUseMdenToggle(p) || !isNearMden(p, MDEN_OUTERWEAR_SPOT.toggleRadius)) return;
    mdenOuterwearEquipped = !mdenOuterwearEquipped;
    p.rig.setStyle(mdenOuterwearEquipped ? PERSON_STYLE.STRIPED : 0);
    try { save('mdenOuterwear', mdenOuterwearEquipped); } catch { /* The selected outfit remains for this session. */ }
    const notice = mdenOuterwearEquipped ? 'Michigan gear on' : 'Back to your normal outfit';
    showNotice(notice);
    log(`[M-Den] ${mdenOuterwearEquipped ? 'striped sweatshirt equipped' : 'normal outfit restored'}`);
    if (mdenGearToggle) {
      mdenGearToggle.textContent = mdenOuterwearEquipped ? 'Return to normal outfit' : 'Wear Michigan gear';
      mdenGearToggle.setAttribute('aria-label', mdenGearToggle.textContent);
    }
    getInWords = getInNow();
    renderControlHints(controllerManager.activeMode);
    touchControls.setGetOutWords(getInWords || 'Get in');
  }
  function updateMdenGearToggle() {
    if (!mdenGearToggle) return;
    const p = controllerManager.entities.person;
    const visible = !mapSystem.isFullMapOpen && canUseMdenToggle(p) && isNearMden(p, MDEN_OUTERWEAR_SPOT.toggleRadius);
    mdenGearToggle.hidden = !visible;
    if (visible) {
      const labelText = mdenOuterwearEquipped ? 'Return to normal outfit' : 'Wear Michigan gear';
      if (mdenGearToggle.textContent !== labelText) mdenGearToggle.textContent = labelText;
      if (mdenGearToggle.getAttribute('aria-label') !== labelText) mdenGearToggle.setAttribute('aria-label', labelText);
    }
  }
  mdenGearToggle?.addEventListener('click', toggleMdenOuterwear);
  // Lamp: a police cruiser's or the ambulance's lights and siren (controllers.js setSiren), L, the pad's up or the
  // touch siren button: on and off while the player drives one, off as they get out or take another (syncSiren, each
  // frame), never saved. Traffic ahead pulls over for it and the police leave a speeding siren be (traffic.js)
  const sirenCan = () => {
    const cm = controllerManager;
    return cm.activeMode === 'car' && !!cm.entities.car.sirenKind && !cm.entities.person.onBus;
  };
  const firetruckCan = () => controllerManager.activeMode === 'car' && controllerManager.entities.car.special === 'firetruck';
  let firetruckHintShown = null;
  function syncFiretruckControls() {
    const car = controllerManager.entities.car, can = firetruckCan();
    car.firetruckAction = can && !mapSystem.isFullMapOpen && !isTypingInField({ target: document.activeElement }) && Boolean(controllerManager.keys.water);
    touchControls.setWater(can);
    if (can !== firetruckHintShown) { firetruckHintShown = can; renderControlHints(controllerManager.activeMode); }
  }
  let sirenShown = null;
  function toggleSiren() {
    if (!sirenCan()) return;
    const car = controllerManager.entities.car;
    const on = controllerManager.setSiren(!car.siren);
    log(`[siren] ${car.sirenKind === 'beacon' ? 'the strobes' : `${car.sirenKind === 'ambulance' ? 'the ambulance' : 'the cruiser'}'s lights and siren`} ${on ? 'on' : 'off'}`);
    syncSiren();
  }
  function syncSiren() {
    const car = controllerManager.entities.car, can = sirenCan();
    if (car.siren && !can) { controllerManager.setSiren(false); log('[siren] off: out of the car'); }
    if (sirenShown && sirenShown.can === can && sirenShown.on === car.siren && sirenShown.kind === car.sirenKind) return;
    const canChanged = sirenShown?.can !== can || sirenShown?.kind !== car.sirenKind;
    sirenShown = { can, on: car.siren, kind: car.sirenKind };
    touchControls.setSiren(can, car.siren, car.sirenKind === 'beacon' ? 'Strobes' : 'Siren');
    // (the hint bar shows L Siren only in such a car; L Strobes in a plow's or a tow truck's)
    if (canChanged) renderControlHints(controllerManager.activeMode);
  }

  // Top speeds in mph (controllers.js and sprint.js): full scale of the speed meter
  const topSpeedMph = { person: SPRINT_SPEED * 2.237, car: 160, cyclist: 28, helicopter: 167, kayak: 12, eagle: 67 };

  // The gear and revs on the dial in a car come from the same gearbox as the engine sound (gearbox.js), fed the
  // road speed and a throttle worked out from how fast the speed is changing: R in reverse, N at rest
  const hudBox = newGearState();
  const hud = { shownMph: -1, shownGear: '', shownRpm: -1, clock: 0, lastClock: 0, lastSpeed: 0, load: 0, first: true };
  function gearReadout(speedMps, forward) {
    const dt = Math.max(0.05, hud.clock - hud.lastClock);
    const accel = (speedMps - hud.lastSpeed) / dt;
    hud.lastClock = hud.clock;
    hud.lastSpeed = speedMps;
    // as audio-sources.js roadLoad: acceleration over a car's best (about 5 m/s²) plus what holding speed takes
    const want = Math.min(1, Math.max(0, accel / 5 + Math.min(1, speedMps / 2) * (0.12 + 0.28 * Math.min(1, speedMps / 30) ** 2)));
    hud.load += (want - hud.load) * 0.6;
    // (the gears of the car the player's in, as its engine sound has them)
    const ratios = carRatios(controllerManager.carLook?.kind);
    shiftGear(hudBox, speedMps, hud.load, hud.clock, hud.first, ratios);
    hud.first = false;
    const rpm = engineRPM(hudBox, speedMps, hud.load, ratios, 780);
    const gear = speedMps < 0.5 ? 'N' : !forward ? 'R' : 'D' + (hudBox.gear + 1);
    return { gear, rpm: Math.round(rpm / 50) * 50 };
  }

  // The speedometer: the speed in large digits over a bar filled to its share of the mode's top speed
  const dialScale = { max: 0 };
  function buildDial(mode, drive = null) {
    // a car whose top speed is past the usual scale (the sports car, the performance EV) gets a bar that reaches it
    // (a scooter's bar to 20 mph: it's governed to 15)
    if (onScooter()) { dialScale.max = 20; return; }
    dialScale.max = Math.max((mode === 'kayak' && controllerManager.entities.kayak.boat === 'motorboat' ? 50 : topSpeedMph[mode]) || 80, mode === 'car' && drive?.speed ? drive.speed * 2.237 : 0);
  }

  // Keys in the city's own keycaps; a controller's buttons as the runtime draws them for that controller.
  function renderControlHints(mode, on = input()) {
    if (!elControlsHint) return;
    const passenger = controllerManager.entities.person.booberRide;
    const passengerTrip = passenger ? trafficSystem.booberTripStatus(passenger) : null;
    const skippingBoober = !!passenger && passengerTrip?.phase === 'en-route';
    const booberPrompt = on.kind !== 'touch' && ['Hail the Boober', 'Cancel Boober request', 'Boober unavailable', 'Board the Boober', 'Get out of Boober', 'Jump out of Boober'].includes(getInWords);
    elControlsHint.classList.toggle('boober-action', booberPrompt || (on.kind !== 'touch' && skippingBoober));
    if (mode === 'helicopter' && controllerManager.entities.helicopter.craft === 'plane') mode = 'plane';
    if (mode === 'kayak' && controllerManager.entities.kayak.boat === 'motorboat') mode = 'motorboat';
    if (mode === 'car' && controllerManager.entities.car.train) mode = 'train';
    if (mode === 'car' && racetrack.active) mode = 'track';
    if (mode === 'car' && nightRun.active) mode = 'nightrun';
    if (mode === 'person' && basketball.active) mode = 'basketball';
    if (mode === 'person' && golf.active) mode = 'golf';
    if (mode === 'person' && fishing.active) mode = 'fishing';
    if (mode === 'person' && paintball.players.has(controllerManager)) mode = 'paintball';
    if (mode === 'person' && baseball.active) mode = 'baseball';
    if (mode === 'person' && fieldGoal.active) mode = 'fieldgoal';
    if (mode === 'person' && cricket.active) mode = 'cricket';
    if (mode === 'person' && missions?.fighting) mode = 'fight';
    if (mode === 'person' && build.active) mode = 'build';
    if (mode === 'person' && controllerManager.entities.person.swing) mode = 'swing';
    if (mode === 'person' && controllerManager.aimWalkVelocity) mode = 'aimWalk';
    const trialWeapon = mode === 'person' && TRIAL_WEAPONS[shrineTrial?.weapon];
    if (mode === 'person' && acorns.active) mode = controllerManager.entities.person.climbing ? 'squirrelClimbing' : 'squirrel';
    // the touch buttons for eating and burying: as a squirrel, when there's one to eat or bury
    touchControls.setAcorns(acorns.active ? acorns.hintFor('eat') : '', acorns.active ? acorns.hintFor('bury') : '');
    const pad = on.kind === 'controller';
    const items = (controlHints[mode] || []).filter((hint) => (pad ? hint.pad : hint.keys)
      && !(hint.booberSkip && passenger && !skippingBoober)
      && !(hint.getIn && (!getInWords || ['Boober is pulling over', 'Approach the Boober'].includes(getInWords)))
      && !(hint.siren && !sirenCan()) && !(hint.boat && !towWords) && !(hint.water && !firetruckCan())
      && !(hint.acorn && !acorns.hintFor(hint.acorn)) && !(hint.unarmed && trialWeapon)).map((hint) => {
      const item = document.createElement('span');
      item.className = 'hint';
      if (hint.getIn) item.classList.add('hint-get-in');
      if (hint.booberSkip && skippingBoober) item.classList.add('hint-boober-skip');
      for (const what of pad ? hint.pad : hint.getIn && getInWords === 'Play golf' ? ['KeyG'] : hint.keys) {
        if (pad) {
          const badge = glyph(what, on);
          if (badge) item.appendChild(badge);
          continue;
        }
        const kbd = document.createElement('kbd');
        kbd.textContent = label(what, on);
        item.appendChild(kbd);
      }
      const words = document.createElement('span');
      words.className = 'hint-label';
      words.textContent = hint.acorn ? acorns.hintFor(hint.acorn) : hint.getIn ? getInWords : hint.booberSkip && skippingBoober ? 'Skip to destination' : hint.getOut && jumpOut ? 'Jump out' : hint.boat ? towWords : hint.getOut && boatLoad ? 'Load the boat'
        : hint.siren && controllerManager.entities.car.sirenKind === 'beacon' ? 'Strobes'
        : trialWeapon && hint.keys?.[0] === 'LMB' ? trialWeapon.action
        : trialWeapon && hint.keys?.[0] === 'RMB' ? 'Block' : hint.does;
      item.appendChild(words);
      return item;
    });
    elControlsHint.replaceChildren(...items);
    fitHints();
  }
  // the key hints stay on one row: hidden where that row would reach the place signs and map or the speed panel
  function fitHints() {
    if (!elControlsHint) return;
    elControlsHint.classList.remove('hints-off');
    if (elControlsHint.classList.contains('boober-action')) return;
    const r = elControlsHint.getBoundingClientRect();
    if (!r.width) return;
    const hits = (sel) => {
      const b = document.querySelector(sel)?.getBoundingClientRect();
      return b && b.width > 0 && b.right > r.left - 12 && b.left < r.right + 12 && b.bottom > r.top && b.top < r.bottom;
    };
    // (a column over the gauge on the right: off where it would reach the mode bar or run off the top)
    elControlsHint.classList.toggle('hints-off', hits('.hud-bottom-left') || hits('.hud-bottom-center') || r.top < 70 || r.left < 0);
  }

  // The keys named on the HUD's buttons (data-key, a key's code) and, with a controller, the button that does the same
  // (data-pad); a key with no button on the controller is hidden then (style.css, by body[data-input]).
  function relabelKeys(on) {
    document.body.dataset.input = on.kind;
    for (const kbd of document.querySelectorAll('kbd[data-key], kbd[data-pad]')) {
      const badge = on.kind === 'controller' && kbd.dataset.pad ? glyph(BUTTON[kbd.dataset.pad] ?? TRIGGER[kbd.dataset.pad], on) : null;
      if (badge) kbd.replaceChildren(badge);
      else if (kbd.dataset.key) kbd.textContent = label(kbd.dataset.key, on);
    }
  }

  // The taxi-yellow pill under the selected mode glides from button to button
  function placeModeIndicator() {
    const active = modeSwitch ? modeSwitch.querySelector('.mode-btn.active') : null;
    if (!active) return;
    modeSwitch.style.setProperty('--ind-x', `${active.offsetLeft}px`);
    modeSwitch.style.setProperty('--ind-w', `${active.offsetWidth}px`);
  }

  let eagleReturnCamera = null;

  function startEagle(saved = null) {
    const cm = controllerManager;
    const p = cm.entities.person;
    if (!saved && cm.activeMode !== 'person') {
      if (cm.exitJump() || Math.abs(cm.getActiveEntity().speed) > 1.5) {
        showNotice('Stop and get out before taking flight');
        return;
      }
      getInOrOut();
      if (cm.activeMode !== 'person') return;
    }
    if (!saved && (p.onBus || p.chute || p.fallen || p.jumping || p.swimming || p.swing ||
      Math.abs(p.verticalVel || 0) > 1)) {
      showNotice('Find solid ground before taking flight');
      return;
    }
    if (p.sitting) cm.standUp();
    const previous = { preset: cameraSystem.activePresetId, zoom: cameraSystem.zoomMultiplier };
    if (!cm.beginEagleFlight(saved)) {
      if (!saved) showNotice('Find an open spot to take flight');
      return;
    }
    golf.quit();
    fishing.quit();
    touchControls.setGetOutWords('Return to departure point');
    endChampionFlyover();
    cameraSystem.resetForTeleport();
    const stored = saved?.returnCamera;
    eagleReturnCamera = CAMERA_PRESETS.some(preset => preset.id === stored?.preset && !preset.eagleOnly)
      ? { preset: stored.preset, zoom: Number.isFinite(stored.zoom) ? Math.max(0.45, Math.min(2.4, stored.zoom)) : 1 }
      : previous;
    cameraSystem.zoomMultiplier = Number.isFinite(saved?.zoom) ? Math.max(0.45, Math.min(2.4, saved.zoom)) : 1;
    selectCamera(saved?.camera ?? 'chase', true);
    if (!saved) {
      showNotice('Circle in a thermal to climb. Look for teal rings on the map.', 4);
      savePlayerState();
    }
  }

  function selectMode(mode) {
    if (paintball.players.has(controllerManager) && mode !== 'person') { showNotice('Leave paintball before changing modes', 2); return; }
    // (held in the UFO's beam, the player stays on foot)
    if (controllerManager.entities.person.beamed) return;
    if (racingZones && ['countdown', 'racing'].includes(racingZones.state) && mode !== controllerManager.activeMode) {
      showNotice('Finish or forfeit the race before changing mode', 2.2);
      return;
    }
    if (basketball.active) basketball.quit();
    // (a landmark's flyover doesn't follow the player into another vehicle)
    endChampionFlyover();
    selectingMode = true;
    try { controllerManager.setMode(mode); } finally { selectingMode = false; }
    showMode(mode);
    if (eagleReturnCamera) {
      const previous = eagleReturnCamera;
      eagleReturnCamera = null;
      cameraSystem.resetForTeleport();
      cameraSystem.zoomMultiplier = previous.zoom;
      selectCamera(previous.preset, true);
      return;
    }

    // If currently on a static scenic camera, switch to 3rd-Person Chase so user sees their selected character/vehicle
    const currentCam = cameraSystem.getActivePreset();
    if (currentCam.category !== 'follow') {
      selectCamera('chase', false);
    }
  }
  // the page's half of a change of mode (buttons, hints, touch and pad controls), also for the changes the controller
  // makes on its own: thrown off a bike, knocked off by a car (controllers.js setMode)
  let hunt;
  let selectingMode = false;
  controllerManager.onModeChange = (mode) => {
    if (basketball.active && mode !== 'person') basketball.quit();
    hunt?.switched(mode);
    if (mode !== 'person' && booberRideState.phase === 'hailed') {
      if (booberBookedVehicle) trafficSystem.releaseBooberPickup(booberBookedVehicle);
      booberBookedVehicle = null;
      booberRideState = createBooberRideState();
      booberReboardUntil = 0;
    }
    if (!selectingMode) showMode(mode);
  };
  function showMode(mode) {
    if (mode !== 'person') cameraSystem.releaseMouseLook();
    touchControls.setMode(controllerManager.activeMode);
    gamepadControls.reset();
    // (on the racetrack, its button's lit, whatever the player's in; a scooter rides as a car, but lights its own button: shownMode)
    const shown = mode === 'person' && acorns.active ? 'squirrel' : racetrack.active ? 'track' : shownMode(mode);
    // (on foot as the Diag's squirrel, the mode bar shows Squirrel: acorn-play.js)
    modeButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === shown);
    });
    document.body.dataset.mode = mode;
    document.body.classList.toggle('on-track', racetrack.active);
    placeModeIndicator();
    // the touch bar's first button shows how the player travels now, its list which one
    const modeIcon = document.querySelector(`#mode-switch [data-mode="${shown}"] use`)?.getAttribute('href');
    if (modeIcon) document.querySelector('#cb-mode use')?.setAttribute('href', modeIcon);
    document.querySelectorAll('.pop-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === shown));
    const ent = controllerManager.getActiveEntity();
    if (elMode) setDialName(ent.label);
    jumpOut = false;
    renderControlHints(mode);
  }

  // 1 to 5 (the mode buttons, the bumpers): another way of getting around starts at its own view of the city, unless
  // it's already close by (the car the player just stepped out of), when the player simply takes it
  // Diag Squirrel on the mode bar: straight to the middle of the Diag on foot, facing up the walk to the library, and
  // a squirrel there (acorn-play.js); any other mode turns them back into a person first (travelBy)
  function beSquirrel() {
    const cm = controllerManager;
    if (acorns.active) return;
    if (golf.active) golf.quit();
    if (fishing.active) fishing.quit();
    endChampionFlyover();
    if (cm.activeMode !== 'person') selectMode('person');
    const p = cm.entities.person;
    if (p.sitting) cm.standUp();
    if (p.swing) cm.leaveSwing();
    cm.dropChute();
    p.fallen = null;
    p.riding = null;
    cm.teleportActiveTo(DIAG_START.x, DIAG_START.z, DIAG_START.heading, null);
    touchControls.reset();
    gamepadControls.reset();
    cameraSystem.resetForTeleport();
    selectCamera('chase', true);
    acorns.start();
    showMode('person');
  }
  function travelBy(mode) {
    if (bankLobbies.get(0)) return;
    if (combat?.knockedOut || controllerManager.entities.person.fallen?.combat) return;
    const cm = controllerManager;
    if (mode === 'scooter') { rideScooter(); return; }
    if (mode === 'car' && onScooter()) { scooterToCar(); return; }
    if (paintball.players.has(cm) && mode !== 'person') { showNotice('Leave paintball before changing modes', 2); return; }
    if (cm.entities.person.beamed) return;
    if (racingZones && ['countdown', 'racing'].includes(racingZones.state) && mode !== cm.activeMode) {
      showNotice('Finish or forfeit the race before changing mode', 2.2);
      return;
    }
    // Race (Y): a street race from here (street-race.js); Monaco's racetrack is a mode of its own, from Activities
    if (mode === 'track') { if (racetrack.active) goToTrack(); else raceHere(); return; }
    if (racetrack.active) { leaveTrack(mode); return; }
    if (mode === 'squirrel') { beSquirrel(); return; }
    // (from the squirrel, any other way of getting around: a person again first, where they are)
    if (acorns.active) { acorns.quit(); if (mode === 'person') { showMode('person'); return; } }
    if (mode === 'eagle') {
      if (cm.activeMode === 'eagle') { selectMode('person'); savePlayerState(); }
      else startEagle();
      return;
    }
    if (cm.activeMode === 'eagle') {
      selectMode('person');
      if (mode === 'person') { savePlayerState(); return; }
    }
    if (mode === 'car' && GROUND_KINDS.has(cm.entities.car.machine) && !airportPart.made.groundHeld) retakeGround();
    // Car (2) is the player's own car, not whatever they drove last (the fire truck, a car taken off the street)
    if (mode === 'car' && !isMyCar(cm.carLook)) { backToMyCar(); return; }
    if (mode === 'person' && cm.activeMode === 'person' && cm.entities.person.booberRide) {
      exitBooberNow(cm.entities.person);
      return;
    }
    if (mode === cm.activeMode || !cm.entities[mode]) { selectMode(mode); return; }
    // out of a car on the move or the helicopter in the air: on foot as F does it (thrown out, or a jump); into
    // something else, what was left goes on without them rather than stopping dead where it was
    const was = cm.activeMode, left = cm.getActiveEntity();
    const jump = was !== 'person' ? cm.exitJump() : null;
    if (jump && mode === 'person') { getInOrOut(); return; }
    const here = left.position, there = cm.entities[mode].position;
    const close = Math.hypot(there.x - here.x, there.z - here.z) < 40;
    let launch;
    if (hunt?.active && !close && mode === 'kayak') {
      launch = nearestWater(here.x, here.z, 20);
      if (!launch || Math.hypot(launch.x - here.x, launch.z - here.z) > 20) {
        showNotice('Move closer to water to paddle');
        return;
      }
    }
    // (Drive far from a scooter left standing: it stays there, and the player's own car comes back at its start)
    if (mode === 'car' && !close && cm.carLook?.kind === 'escooter') {
      const drop = leaveCar();
      if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
      cm.restyleCar({ kind: 'sports', hex: 0xffcb05, style: 0 });
    }
    if (!close && !foodDelivery.confirmTeleport()) return;
    selectMode(mode);
    if (jump) { left.leftEmpty = true; left.coasting = true; }
    if (!close) {
      robbery.abandon(0);
      if (hunt?.active) {
        const at = launch || here;
        cm.teleportActiveTo(at.x, at.z, left.heading, here.y);
      } else goToStart(mode, true);
      return;
    }
    // taken close by, as F takes it: the person rides in it, and what they were in stands empty
    if (mode !== 'person') {
      cm.entities.person.riding = mode;
      cm.entities[mode].leftEmpty = false;
      if (was !== 'person') left.leftEmpty = true;
    }
  }

  // The player's own car: the Garage's last pick (saved as 'myCar'), or the maize car they start in. The game has one car
  // entity, which becomes whatever the player drives (a parked car taken, the fire truck from 6, a work machine), so 2
  // used to bring back that last vehicle; now 2 swaps their own back in (student-features). Driving the other vehicle,
  // it's swapped under them where they are; otherwise the other one's left standing where it is (an ordinary car as a
  // parked car, a special vehicle, machine, semi or train as leaveCar leaves it) and their own car is brought to them
  function myCarPick() {
    return GARAGE_CARS.find((c) => c.id === load('myCar')) || GARAGE_CARS.find((c) => c.id === 'own');
  }
  function isMyCar(look) {
    const mine = myCarPick();
    return look?.kind === mine.kind && look.hex === mine.hex && (look.style ?? 0) === (mine.style ?? 0);
  }
  function backToMyCar() {
    const cm = controllerManager, car = cm.entities.car, mine = myCarPick();
    const driving = cm.activeMode === 'car', onFoot = cm.activeMode === 'person';
    const unusual = car.machine || car.special || car.rig === 'semi' || car.train || car.trailer || car.lifted;
    if (unusual || !driving) {
      const drop = leaveCar();
      // (an ordinary car left on foot stays parked where it is, as their own is brought to them; from a bike, the
      // helicopter or the water it goes, as their own is put back in its place; the fire truck isn't left behind)
      if (drop && onFoot && cm.carLook.kind !== 'firetruck') { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
    }
    cm.restyleCar({ kind: mine.kind, hex: mine.hex, style: mine.style, nos: true });
    cm.stopCar(car);
    // brought round to the player: beside them on foot, or a car's length to the side of what they leave standing
    const from = onFoot ? cm.entities.person : driving && unusual ? car : null;
    if (from) {
      const side = driving && unusual ? 4.5 : 0;
      const x = from.position.x + Math.cos(from.heading) * side, z = from.position.z - Math.sin(from.heading) * side;
      car.position.set(x, cm.getGroundHeight(x, z, 'car'), z);
      car.heading = from.heading;
      car.prevX = x; car.prevZ = z;
      car.mesh.position.copy(car.position);
      car.mesh.rotation.y = car.heading;
    }
    showNotice(`Your ${mine.name.replace(/^Your /, '')}`, 2);
    log(`[car] back to the player's own car (${mine.id}) from ${driving ? 'driving' : cm.activeMode}`);
    if (!driving) travelBy('car');
    else { showMode('car'); savePlayerState(); }
  }

  // 6 turns the single persistent player car into the engine at the player's current place.  It intentionally does
  // not add a second special vehicle: F can therefore leave it as the usual reclaimable parked car, and carLook is
  // saved through the normal vehicle path.
  function spawnFiretruck() {
    const cm = controllerManager, was = cm.activeMode, from = cm.getActiveEntity();
    const x = from.position.x, z = from.position.z, heading = from.heading;
    const car = cm.entities.car;
    cm.restyleCar({ kind: 'firetruck' });
    cm.stopCar(car);
    car.position.set(x, cm.getGroundHeight(x, z, 'car', from.position.y), z);
    car.heading = heading;
    car.prevX = x;
    car.prevZ = z;
    car.mesh.position.copy(car.position);
    car.mesh.rotation.y = heading;
    selectMode('car');
    showNotice('Firetruck ready');
    log(`[firetruck] deployed from ${was}`);
  }
  // The garage (index.html #garage-popover): the car picked is swapped in for the one the player has, where the player
  // is: driving, it's the car under them; on foot, it's brought round to them and they get in; on the bike, in the
  // helicopter or the kayak, they go to the car as 2 does. A machine, a special vehicle, a semi, a train or a car on a
  // trailer or the tow truck's lift isn't swapped: those are left as the game leaves them, by taking another car first
  function pickCar(id) {
    const cm = controllerManager, car = cm.entities.car;
    const pick = GARAGE_CARS.find((c) => c.id === id);
    if (!pick) return;
    if (car.machine || car.special || car.rig === 'semi' || car.train || car.trailer || car.lifted) {
      showNotice(`Take an ordinary car first: the ${car.label} stays as it is`, 3);
      return;
    }
    cm.restyleCar({ kind: pick.kind, hex: pick.hex, style: pick.style, nos: true });
    // (the car picked is the player's own from now on: Car, 2, brings it back)
    save('myCar', pick.id);
    cm.stopCar(car);
    if (cm.activeMode === 'person') {
      const p = cm.entities.person;
      car.position.set(p.position.x, cm.getGroundHeight(p.position.x, p.position.z, 'car'), p.position.z);
      car.heading = p.heading;
      car.prevX = car.position.x;
      car.prevZ = car.position.z;
      car.mesh.position.copy(car.position);
      car.mesh.rotation.y = car.heading;
    }
    if (cm.activeMode !== 'car') { if (racetrack.active) goToTrack(); else travelBy('car'); }
    showMode(cm.activeMode);
    savePlayerState();
    log(`[garage] picked the ${pick.name}`);
  }

  // The racetrack (racetrack.js): the player's car on the grid at Monaco, the clock waiting for the line; taken again
  // there, it's a fresh start. A machine, special vehicle, semi, train or car on a trailer or lift is left in town for
  // the player's own car. Leaving for another mode, the car goes back where it was taken from (2) or that mode's start
  let trackReturn = null, trackLoading = false;
  // the street races (street-race.js), made once the map is, below
  let streetRace = null;
  // Race (Y, the mode bar's Race, Activities): a street race from where the player is, in their car. On foot, their own
  // car's brought to them first (backToMyCar); in anything else, they're put in a car first (travelBy) and then race
  function raceHere() {
    const cm = controllerManager;
    if (!streetRace) return;
    if (nightRun.active || racingZones?.state === 'racing' || golf.active) { showNotice('Finish what you are doing first', 2); return; }
    if (cm.activeMode !== 'car') {
      if (isMyCar(cm.carLook)) travelBy('car'); else backToMyCar();
      if (cm.activeMode !== 'car') return;
    }
    if (streetRace.key()) placeLapClock();
  }
  async function goToTrack() {
    const cm = controllerManager;
    if (trackLoading) return;
    if (streetRace?.active) streetRace.stop();
    if (!racetrack.built) {
      trackLoading = true;
      showNotice('Laying out Monaco…', 5);
      try {
        const bytes = await asset('data/monaco.json');
        if (!bytes) { showNotice('The racetrack could not be loaded', 3); return; }
        racetrack.build(JSON.parse(new TextDecoder().decode(bytes)), groundHeight(90000, 0) + 1);
      } finally { trackLoading = false; }
    }
    const car = cm.entities.car;
    if (!racetrack.active) {
      trackReturn = cm.activeMode === 'car' ? { x: car.position.x, z: car.position.z, heading: car.heading } : null;
      savePlayerState();
    }
    if (car.machine || car.special || car.rig === 'semi' || car.train || car.trailer || car.lifted) {
      const own = GARAGE_CARS.find((c) => c.id === 'own');
      cm.restyleCar({ kind: own.kind, hex: own.hex, style: own.style, nos: true });
    }
    endChampionFlyover();
    racetrack.active = true;
    racetrack.group.visible = true;
    if (cm.activeMode !== 'car') selectMode('car'); else showMode('car');
    const s = racetrack.start();
    cm.teleportActiveTo(s.x, s.z, s.heading);
    cm.stopCar(car);
    racetrack.restart();
    touchControls.reset();
    gamepadControls.reset();
    cameraSystem.resetForTeleport();
    selectCamera('chase', true);
    showNotice(`${racetrack.title}: cross the line to start the clock`, 3);
    placeLapClock();
    log(`[track] on the grid, ${racetrack.title}: car ${car.position.x.toFixed(1)}, ${car.position.y.toFixed(2)}, ${car.position.z.toFixed(1)}; road ${racetrack.top(car.position.x, car.position.z)?.toFixed(2)}; base ${groundHeight(90000, 0)}`);
  }
  function leaveTrack(mode) {
    const cm = controllerManager, back = trackReturn;
    racetrack.active = false;
    racetrack.group.visible = false;
    trackReturn = null;
    elLap.hidden = true;
    selectMode(mode);
    if (mode === 'car' && back) {
      cm.teleportActiveTo(back.x, back.z, back.heading);
      touchControls.reset();
      gamepadControls.reset();
      cameraSystem.resetForTeleport();
      selectCamera('chase', true);
      savePlayerState();
    } else goToStart(mode);
  }
  // T on the racetrack: back on it where it's nearest, facing along it
  function backOnTrack() {
    const cm = controllerManager, ent = cm.getActiveEntity();
    const at = racetrack.nearest(ent.position.x, ent.position.z, ent);
    cm.teleportActiveTo(at.x, at.z, at.heading);
    if (cm.activeMode === 'car') cm.stopCar(ent);
    cameraSystem.resetForTeleport();
  }
  // the lap's clock over the view (index.html #hud-lap)
  const elLap = document.getElementById('hud-lap');
  const elLapN = document.getElementById('lap-n'), elLapTime = document.getElementById('lap-time');
  const elLapLast = document.getElementById('lap-last'), elLapBest = document.getElementById('lap-best'), elLapDelta = document.getElementById('lap-delta');
  let lapDeltaFor = 0;
  // (the clock sits under the toolbar, however many rows that has wrapped to: student-features)
  const lapHolder = elLap.parentElement;
  function placeLapClock() {
    const bar = document.getElementById('hud-toolbar')?.getBoundingClientRect();
    if (bar && lapHolder) lapHolder.style.top = `${Math.round(bar.bottom + 10)}px`;
  }
  window.addEventListener('resize', () => { if (racetrack.active) placeLapClock(); });
  const signed = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}`;
  function updateTrack(dt) {
    const cm = controllerManager, car = cm.entities.car, driving = cm.activeMode === 'car';
    const kind = cm.carLook?.kind;
    const ev = racetrack.update(dt, car, kind, driving);
    elLap.hidden = !driving;
    if (!driving) return;
    const lap = racetrack.lap, best = racetrack.best(kind);
    if (ev?.type === 'start') showNotice('Go!', 1.2);
    if (ev?.type === 'lap') {
      showNotice(`Lap ${lap.n}: ${lapTime(ev.time)}${ev.best ? ' · best!' : ''}`, 3);
      log(`[track] lap ${lap.n} ${lapTime(ev.time)}${ev.best ? ' (best)' : ''}`);
    }
    if ((ev?.type === 'lap' || ev?.type === 'sector') && ev.delta != null) {
      elLapDelta.textContent = `${ev.type === 'sector' ? `S${ev.n} ` : 'Lap '}${signed(ev.delta)}`;
      elLapDelta.className = 'lap-delta ' + (ev.delta <= 0 ? 'faster' : 'slower');
      lapDeltaFor = 4;
    }
    lapDeltaFor -= dt;
    if (lapDeltaFor <= 0 && elLapDelta.textContent) { elLapDelta.textContent = ''; elLapDelta.className = 'lap-delta'; }
    elLapN.textContent = lap.armed ? String(lap.n + 1) : '–';
    elLapTime.textContent = lap.armed ? lapTime(lap.t) : 'To the line';
    elLapLast.textContent = lapTime(lap.last);
    elLapBest.textContent = lapTime(best?.time);
  }
  document.querySelectorAll('[data-garage]').forEach((btn) => btn.addEventListener('click', () => {
    pickCar(btn.dataset.garage);
    document.getElementById('garage-popover')?.hidePopover?.();
  }));

  const blockMQuest = createBlockMQuest(document.getElementById('block-m-quest'));

  // Reset game: every way of getting around back at its own start, the player in their own car on Main St, the time
  // back to now and what earlier plays left behind (parked cars swapped) forgotten
  function resetGame() {
    hunt?.stop();
    foamBlaster.reset();
    racingZones?.forfeit('Resetting the game forfeited the race.');
    robbery.reset();
    trafficSystem.updateRobbery(0, null);
    bankFeedback.fill(null);
    for (const player of [0, 1]) clearBankAction(player);
    leaveBank(0, controllerManager, cameraSystem);
    if (split.second) leaveBank(1, split.second.cm, split.second.cs);
    closeShrineRestart();
    shrineTutorial?.cancel();
    shrineTrial?.reset();
    combat?.reset();
    combatEffects.clear();
    combatDamage.classList.remove('flash');
    blockMQuest.reset();
    clearRockPaperScissor();
    const cm = controllerManager;
    const p = cm.entities.person;
    paintball.quitAll();
    darts.close();
    resetSprint(p);
    // a round of golf or a line in the water ended now, not left to end on its own a frame later (and its saved round
    // with it)
    if (basketball.active) basketball.quit();
    if (golf.active) golf.quit();
    if (fishing.active) fishing.quit();
    talk.stop();
    muralQuest.reset();
    jobs?.quit();
    if (baseball.active) baseball.quit();
    if (fieldGoal.active) fieldGoal.quit();
    if (cricket.active) cricket.quit();
    // (and a Night Run, its gates and clock gone with it)
    if (nightRun.active) nightRun.quit();
    foodDelivery.endShift();
    if (acorns.active) acorns.quit();
    // (a campus tour stops, keeping how far it got)
    tour?.onReset();
    build.quit();
    p.fallen = null;
    // (and the computer judged afresh: see watchWork)
    save('slowWork', null);
    cm.dropChute();
    if (p.rig) p.rig.ragdolling = false;
    p.riding = null;
    cm.setMode('person');
    if (GROUND_KINDS.has(cm.entities.car.machine)) { const c = cm.entities.car; airportPart.made.leaveGround(c.position.x, c.position.z, c.heading, cartYaws(c)); }
    if (!isOwnLook(cm.carLook)) cm.restyleCar({ kind: 'sports', hex: 0xffcb05, style: 0 });
    // (and a train they drove or left standing back on its timetable: railways.js)
    railways.home?.();
    roadWork.home();
    // (the airport's fuel truck and tugs back where they're parked at the start)
    airportPart.made.homeGround();
    truckRigs.home();
    specials.home();
    cm.dressBoat('kayak');
    liveryPart.made.release();
    docksPart.made.release();
    kayakLaunches.release();
    riverPeoplePart.made.release?.();
    // what's been thrown off parked cars cleared away, the kayaks gone into the river with it (car-cargo.js)
    looseCargo.reset();
    kayakLaunches.clearAdrift?.();
    dropColliderCells();
    for (const [mode, s] of Object.entries(SCENIC_STARTS)) {
      const e = cm.entities[mode];
      if (!e) continue;
      // (setMode leaves the one before it standing empty, as it should be once the player is back in their car)
      cm.setMode(mode);
      if (s.atAirport != null) startInHelicopter(s); else cm.teleportActiveTo(s.x, s.z, s.heading, s.above ? groundHeight(s.x, s.z) + s.above : null);
      if (mode === 'kayak') { e.heading = s.heading; e.mesh.rotation.y = s.heading; }
      if (mode === 'car') cm.stopCar(e);
    }
    p.riding = 'car';
    selectMode('car');
    // (and the police with it: no stars, no pursuit, no helicopter overhead, traffic.js resetPolice)
    trafficSystem.resetPolice?.();
    parkedCars.history.length = 0;
    // the parked cars taken and left in this play put back as they were (parked-cars.js), their boxes with them
    // (onColliders above)
    parkedCars.reset?.();
    selectTime('now');
    touchControls.reset();
    gamepadControls.reset();
    cameraSystem.resetForTeleport();
    selectCamera('chase', true);
    savePlayerState();
    log('[reset] game reset to its start');
    showNotice('Back to the start');
  }
  document.getElementById('reset-confirm')?.addEventListener('click', () => {
    closePopovers();
    resetGame();
  });

  const seasonBtn = document.getElementById('btn-season');
  const seasonButtons = document.querySelectorAll('#season-popover [data-season]');
  function paintSeasonChoice() {
    let label = 'Season';
    for (const button of seasonButtons) {
      const selected = button.dataset.season === seasonChoice();
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
      if (selected) label = `Season · ${button.querySelector('.pop-name').textContent}`;
    }
    if (seasonBtn) {
      seasonBtn.title = label;
      seasonBtn.setAttribute('aria-label', label);
    }
  }
  paintSeasonChoice();
  for (const button of seasonButtons) button.addEventListener('click', () => {
    closePopovers();
    if (setSeasonChoice(button.dataset.season)) paintSeasonChoice();
    seasonBtn?.focus();
  });

  // Quality (the toolbar's gauge): Automatic (device-tier.js's own choice, by this computer and how its frames ran),
  // Full or Lighter, kept in this browser and read as the city's built, so a change reloads the page. Not on a phone
  // or the Xbox, whose city is what they can hold.
  const qualityBtn = document.getElementById('btn-quality');
  const QUALITY_WORDS = { auto: 'Automatic', full: 'Full', lighter: 'Lighter' };
  if (qualityBtn && QUALITY_CHOOSABLE) {
    qualityBtn.hidden = false;
    const chosen = qualityChoice();
    qualityBtn.title = `Quality: ${QUALITY_WORDS[chosen]}`;
    const auto = document.querySelector('#quality-popover [data-quality="auto"] .pop-sub');
    if (auto && chosen === 'auto') auto.textContent = `Chosen for this computer: ${{ full: 'the full city', light: 'the full look, a nearer city', slow: 'the lighter city' }[TIER.name] || TIER.name} now`;
    document.querySelectorAll('#quality-popover [data-quality]').forEach((btn) => {
      const v = btn.dataset.quality;
      btn.classList.toggle('active', v === chosen);
      btn.setAttribute('aria-pressed', String(v === chosen));
      btn.addEventListener('click', () => {
        closePopovers();
        if (v === qualityChoice()) return;
        if (!setQualityChoice(v)) { showNotice('The quality could not be saved in this browser', 3); return; }
        log(`[tier] quality set to ${v}: reloading`);
        showNotice(`Quality: ${QUALITY_WORDS[v]}. Reloading to apply it…`, 3);
        savePlayerState();
        setTimeout(() => location.reload(), 1200);
      });
    });
  }

  function goToStart(mode, confirmed = false) {
    const s = SCENIC_STARTS[mode];
    if (!s) return;
    if (!confirmed && !foodDelivery.confirmTeleport()) return;
    foodDelivery.failForTeleport();
    clearRockPaperScissor();
    endChampionFlyover();
    // (the kayak's own start is in the cascades, where the motorboat can't go: it's left floating where it was)
    if (mode === 'kayak' && controllerManager.entities.kayak.boat === 'motorboat') { stowBoat(); controllerManager.dressBoat('kayak'); }
    if (s.atAirport != null) startInHelicopter(s); else controllerManager.teleportActiveTo(s.x, s.z, s.heading, s.above ? groundHeight(s.x, s.z) + s.above : null);
    touchControls.reset();
    gamepadControls.reset();
    cameraSystem.resetForTeleport();
    selectCamera('chase', true);
    savePlayerState();
  }

  // F (or the controller's X, or the touch button): out of what the player is in, or into the nearest thing: their car,
  // the bike, the kayak, the helicopter on the ground, a parked car or one going by (which the player's car becomes)
  // A short line in the middle of the screen that fades by itself (CSS .notice)
  let noticeEl = null, noticeTimer = 0;
  // a green-brown wash over the view while the camera is under the river, darker toward the edges
  let lastUnder = '0';
  // the camera under the river's surface (the river's level runs on over the land beside it, so only where the river
  // really is: not in the stadium's bowl)
  const underAt = (cp) => {
    const level = waterLevel(cp.x, cp.z);
    return level != null && riverDepth(cp.x, cp.z) > 0.08 && cp.y < level - 0.05 && groundHeight(cp.x, cp.z) < level ? 1 : 0;
  };
  const underwaterEl = document.createElement('div');
  underwaterEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .25s;' +
    'background:radial-gradient(ellipse at 50% 35%, rgba(40,90,70,0), rgba(8,28,22,.18) 95%)';
  document.body.appendChild(underwaterEl);
  // (`kind`: 'citation' for the police's list, set out as one)
  function showNotice(text, secs = 1.6, kind = null) {
    if (!noticeEl) { noticeEl = document.createElement('div'); noticeEl.className = 'notice'; document.body.appendChild(noticeEl); }
    noticeEl.classList.toggle('citation', kind === 'citation');
    noticeEl.classList.toggle('mission', kind === 'mission');
    noticeEl.classList.toggle('shrine-notice', kind === 'shrine');
    // (just above the controls at the bottom: their hint line and the mode switch, wherever this layout puts them)
    const controls = kind !== 'mission' && document.querySelector('.hud-bottom-center')?.getBoundingClientRect();
    noticeEl.style.bottom = controls?.height ? `${Math.max(16, window.innerHeight - controls.top + 14)}px` : '';
    noticeEl.textContent = text;
    noticeEl.classList.add('show');
    noticeTimer = secs;
  }
  function tickNotice(dt) {
    // (Lamp: the police's citation is up long enough to read it through, but goes 3 s after the player drives off)
    if (noticeTimer > 3 && noticeEl?.classList.contains('citation') && Math.abs(controllerManager.getActiveEntity()?.speed ?? 0) > 4) noticeTimer = 3;
    if (noticeTimer > 0 && (noticeTimer -= dt) <= 0) noticeEl?.classList.remove('show');
  }

  // Airstairs the player got out of stand where they left them (airport.js leaveGround), to climb and jump off, and so
  // do the fuel truck and a tug with its carts as they were towed; the car they drove it as is hidden until they drive
  // it again (retakeGround, from the one of its kind nearest it)
  // (what each is called in the log, and a tug's carts' headings: called before this part of the start has run)
  function groundName(kind) { return { stairtruck: 'the airstairs', fueltruck: 'the fuel truck', tug: 'a baggage tug' }[kind]; }
  function cartYaws(c) { return (c.carts || []).map((t) => t.yaw); }
  function parkGround() {
    const c = controllerManager.entities.car;
    airportPart.made.leaveGround(c.position.x, c.position.z, c.heading, cartYaws(c));
    c.mesh.visible = false;
    log(`[airport] left ${groundName(c.machine)}`);
  }
  function retakeGround() {
    const c = controllerManager.entities.car, st = airportPart.made.nearestGround?.(c.position.x, c.position.z, 3, c.machine);
    if (!st) return;
    airportPart.made.takeGround(st.i);
    c.cartsFrom = st.yaws;
    c.position.set(st.x, controllerManager.getGroundHeight(st.x, st.z, 'car'), st.z);
    c.heading = st.yaw;
    c.prevX = c.position.x;
    c.prevZ = c.position.z;
    c.mesh.position.copy(c.position);
    c.mesh.rotation.y = c.heading;
  }

  // The motorboat the player had, left floating where it is, when they take another boat
  function stowBoat() {
    const k = controllerManager.entities.kayak;
    if (k.boat === 'motorboat') truckRigs.floatBoat(k.position.x, k.position.z, k.heading, k.boatHex,
      k.beached || k.ashore ? { y: k.position.y, pitch: k.trim || 0, roll: k.lean || 0 } : null);
  }
  // Getting out of it over an empty boat trailer in the water: back up on its bunks, the player beside it
  function loadBoat(on) {
    const cm = controllerManager, k = cm.entities.kayak;
    if (on === 'own') cm.setTrailerBoat(true, k.boatHex); else truckRigs.setBoat(on, true);
    homeKayak();
    log('[boat] loaded back on its trailer');
  }
  // the player's boat a kayak again, back at its start
  function homeKayak() {
    const cm = controllerManager, k = cm.entities.kayak;
    cm.dressBoat('kayak');
    const home = SCENIC_STARTS.kayak;
    k.position.set(home.x, waterLevel(home.x, home.z) ?? k.position.y, home.z);
    k.heading = home.heading;
    k.mesh.position.copy(k.position);
    k.mesh.rotation.y = k.heading;
    k.leftEmpty = true;
  }
  // G (the pad's up, the touch button): what's towed let go from the driver's seat, or taken on again (controllers.js
  // towAction). The boat first, afloat or on land, then the trailer, which is then a ramp (trailers.js); backed up to
  // one left, it's hitched; an empty boat trailer backed up to a boat takes it on
  function detachBoat() {
    const cm = controllerManager, t = cm.entities.car.trailer, act = cm.towAction();
    if (!act) return false;
    const at = cm.entities.car.position;
    if (act.does === 'lift') liftCar(cm.entities.car, cm, act);
    else if (act.does === 'lower') { const down = lowerCar(cm.entities.car, cm); if (down?.collider) addColliders([down.collider]); }
    else if (act.does === 'haul') {
      cm.setTrailerBoat(true, act.haul.hex);
      if (act.haul.own) homeKayak(); else truckRigs.liftBoat(act.haul.b);
      log('[boat] hauled onto the trailer');
    } else if (act.does === 'launch') {
      const off = cm.ownBoatAfloat();
      truckRigs.floatBoat(off.x, off.z, off.yaw, t.thex);
      cm.setTrailerBoat(false);
      log('[boat] let go off its trailer');
    } else if (act.does === 'unload') {
      cm.unloadBoat(act.x, act.z);
      log('[boat] let down off its trailer');
    } else if (act.does === 'unhitch') {
      cm.unhitchTrailer();
      log(`[rigs] unhitched the ${t.kind} trailer`);
    } else {
      cm.hitchTrailer(act.l);
      log(`[rigs] hitched the ${act.l.trailer} trailer`);
    }
    if (act.does === 'launch') audioSystem.cue('splash', { x: at.x, y: at.y, z: at.z }, 0.5);
    else audioSystem.cue('door', at, 0.7);
    rumble(0, 0.3, 0.4, 0.15);
    savePlayerState();
    watchBoat();
    return true;
  }
  // G, the pad's up or the tow button held SLING_HOLD seconds: the trailer let go at any speed, still rolling, so a
  // trailer (and its boat) can be slung; a tap still does only what it does stopped or creeping (towAction), so the pad's
  // up zooming the camera at speed never drops it. `done`: what this press did is done (a tap's action, or the sling)
  const SLING_HOLD = 0.4;
  const towHold = { key: false, pad: false, touch: false, t: 0, done: false, padSiren: false };
  const towingNow = () => { const c = controllerManager.entities.car; return controllerManager.activeMode === 'car' && !!(c.trailer?.placed || c.lifted); };
  function tickTowHold(dt) {
    if (!(towHold.key || towHold.pad || towHold.touch)) { towHold.t = 0; towHold.done = false; return; }
    towHold.t += dt;
    if (towHold.done || towHold.t < SLING_HOLD) return;
    towHold.done = true;
    const cm = controllerManager, c = cm.entities.car, t = c.trailer;
    // (the tow truck lets go of the car on its lift)
    if (cm.activeMode === 'car' && c.lifted && !mapSystem.isFullMapOpen) {
      const down = lowerCar(c, cm, true);
      if (down?.collider) addColliders([down.collider]);
      audioSystem.cue('door', c.position, 0.7);
      rumble(0, 0.5, 0.6, 0.2);
      savePlayerState();
      watchBoat();
      return;
    }
    if (cm.activeMode !== 'car' || !t?.placed || mapSystem.isFullMapOpen) return;
    cm.unhitchTrailer();
    log(`[rigs] slung the ${t.kind} trailer at ${Math.abs(c.speed).toFixed(1)} m/s`);
    audioSystem.cue('door', c.position, 0.7);
    rumble(0, 0.5, 0.6, 0.2);
    savePlayerState();
    watchBoat();
  }
  // each quarter second: whether the key hints offer to launch or load the boat
  function watchBoat() {
    const cm = controllerManager, load = cm.activeMode === 'kayak' && !!cm.trailerToLoad(), car = cm.entities.car;
    const words = { haul: 'Load the boat', launch: 'Launch boat', unload: 'Unload boat', unhitch: 'Unhitch trailer', hitch: 'Hitch trailer', lift: 'Lift the car', lower: 'Set it down' }[cm.towAction()?.does]
      || (cm.activeMode === 'car' && (car.trailer?.placed || car.lifted) ? 'Hold to unhitch' : '');
    const changed = words !== towWords || load !== boatLoad;
    if (words !== towWords) touchControls.setTow(words);
    towWords = words; boatLoad = load;
    if (changed) renderControlHints(cm.activeMode);
  }

  // The car the player had, left where it stands as they take something else in its place (the car entity becomes
  // that): a machine from the road work back on the ground there, a train on its line, a semi whole; anything else
  // comes back as the look to park there (parkedCars.take(null, look)), else null
  function leaveCar() {
    const cm = controllerManager, car = cm.entities.car;
    // (a car on the tow truck's lift set down where it is first)
    if (car.lifted) { const down = lowerCar(car, cm); if (down?.collider) addColliders([down.collider]); }
    let drop = { ...cm.carLook, x: car.position.x, z: car.position.z, yaw: car.heading,
      y: Math.max(0, car.position.y - cm.getGroundHeight(car.position.x, car.position.z, 'car', -Infinity)) };
    // (a train they had stands on its line where they left it: railways.js)
    if (car.train) { cm.leaveTrain(); drop = null; }
    else if (GROUND_KINDS.has(car.machine)) { airportPart.made.leaveGround(drop.x, drop.z, drop.yaw, cartYaws(car)); drop = null; }
    else if (car.special) { addColliders(specials.leave(cm.carLook, drop.x, drop.z, drop.yaw)); dropColliderCells(); drop = null; }
    else if (car.machine) { roadWork.leave(drop.x, drop.z, drop.yaw); dropColliderCells(); drop = null; }
    // a semi left parked whole, trailer and all; a pickup left parked with its trailer behind it (trailers.js)
    else if (car.rig === 'semi') { addColliders(truckRigs.leave(cm.carLook, drop.x, drop.z, drop.yaw, car.trailer?.yaw ?? drop.yaw)); dropColliderCells(); drop = null; }
    else if (car.trailer) {
      addColliders(truckRigs.leaveTrailer(cm.carLook, drop.x, drop.z, drop.yaw, car.trailer.yaw ?? drop.yaw));
      dropColliderCells();
      delete drop.trailer; delete drop.thex;
    }
    return drop;
  }

  // The Scooter button (the mode bar, the touch list, the pad's bumpers): a rental e-scooter right where the player
  // is, ridden off at once, as one standing on the sidewalk is with F (scooters.js). The car entity becomes it, so the
  // car the player had is left parked where it stands (leaveCar), and the bike stands where it was. Up in the
  // helicopter or out on the water, on foot at the Diag first (SCENIC_STARTS.person), and the scooter there. Drive
  // from a scooter leaves it standing and goes back to the player's own car, at its start.
  const SCOOTER_LOOK = { kind: 'escooter', hex: 0x24272b, style: 0 };
  // (declared, not const: showMode asks before this line runs)
  function onScooter() { return controllerManager.activeMode === 'car' && controllerManager.carLook?.kind === 'escooter'; }
  // the mode bar's name for how the player travels: a scooter rides as a car (the car entity) but has its own button
  function shownMode(mode = controllerManager.activeMode) { return mode === 'car' && controllerManager.carLook?.kind === 'escooter' ? 'scooter' : mode; }
  function rideScooter() {
    const cm = controllerManager, p = cm.entities.person, car = cm.entities.car;
    if (onScooter()) { showMode('car'); return; }
    if (p.onBus) { showNotice('Get off the bus first'); return; }
    if (cm.activeMode === 'person' && (p.fallen || p.chute)) return;
    if (cm.activeMode === 'person' && p.swimming) { showNotice('Get out of the water first'); return; }
    if (cm.activeMode === 'car' && car.train && Math.abs(car.train.v) > TRAIN_STEP_DOWN) { showNotice('Stop the train to climb down'); return; }
    if (golf.active) golf.quit();
    if (fishing.active) fishing.quit();
    if (cm.activeMode === 'person' && p.sitting) cm.standUp();
    if (cm.activeMode === 'person' && p.swing) cm.leaveSwing();
    if (cm.activeMode === 'helicopter' || cm.activeMode === 'kayak') {
      // (what they were in goes on without them, as travelBy leaves it)
      const left = cm.getActiveEntity(), jump = cm.exitJump();
      selectMode('person');
      if (jump) { left.leftEmpty = true; left.coasting = true; }
      goToStart('person');
    }
    const was = cm.activeMode, from = cm.getActiveEntity();
    // beside the car or bike stepped off (to its right), else where the player stands
    const side = was === 'car' ? 2.2 : was === 'cyclist' ? 1.2 : 0;
    const x = from.position.x + Math.cos(from.heading) * side, z = from.position.z - Math.sin(from.heading) * side;
    const drop = leaveCar();
    if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
    if (was === 'cyclist') from.leftEmpty = true;
    cm.restyleCar(SCOOTER_LOOK);
    cm.stopCar(car);
    car.position.set(x, cm.getGroundHeight(x, z, 'car'), z);
    car.heading = from.heading;
    car.prevX = car.position.x;
    car.prevZ = car.position.z;
    car.mesh.position.copy(car.position);
    car.mesh.rotation.y = car.heading;
    p.riding = 'car';
    car.leftEmpty = false;
    selectMode('car');
    log(`[scooter] rode off from ${was === 'person' ? 'the sidewalk' : `the ${was === 'car' ? 'car' : 'bike'}`}`);
    savePlayerState();
  }
  // Drive from a scooter: it's left standing where it is, and the player is back in their own car at its start
  function scooterToCar() {
    const cm = controllerManager;
    const drop = leaveCar();
    if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
    cm.restyleCar({ kind: 'sports', hex: 0xffcb05, style: 0 });
    cm.stopCar(cm.entities.car);
    goToStart('car');
    showMode('car');
  }

  function getInOrOut(allowGolf = true) {
    if (combat?.knockedOut || controllerManager.entities.person.fallen?.combat) return;
    if (mapSystem.isFullMapOpen || diagDialog.open || golf.dialog.open) return;
    if (offer.open || useBankDoor(0, controllerManager, cameraSystem)) return;
    expireBooberReboarding();
    const cm = controllerManager;
    const was = cm.activeMode;
    if (was === 'eagle') { selectMode('person'); savePlayerState(); return; }
    cm.traffic = trafficSystem;
    // a bus: on at a stop, where its driver waits for the player, and off at the next one
    const p = cm.entities.person;
    // a Night Run: F ends it, the player left in the car (a second F gets out)
    if (was === 'car' && nightRun.active) { nightRun.quit('Night Run ended'); return; }
    // Honor the action currently printed in the F hint before other nearby activities can claim the same key.
    if (was === 'person' && !p.booberRide && getInWords === 'Board the Boober') {
      const boober = booberBookedVehicle
        ? trafficSystem.booberVehicle(booberBookedVehicle)
        : booberInReach(p);
      if (boober) {
        log('[boober] F selected the visible board prompt');
        attemptBooberBoard(p, boober);
        return;
      }
    }
    // golf: from a tee, a round; while playing, stopped
    if (paintball.interact(cm, cameraSystem)) return;
    if (was === 'person' && basketball.active) { basketball.quit(); return; }
    if (was === 'person' && golf.active) { if (allowGolf) golf.quit(); return; }
    if (was === 'person' && fishing.active) { fishing.quit(); return; }
    if (was === 'person' && baseball.active) { baseball.quit(); return; }
    if (was === 'person' && fieldGoal.active) { fieldGoal.quit(); return; }
    if (was === 'person' && cricket.active) { cricket.quit(); return; }
    if (foodDelivery.interact()) return;
    // Diag Squirrel: a squirrel gets into nothing (it climbs trees: design §2b); it leaves by the mode bar
    if (was === 'person' && acorns.active) { acorns.pressF(); return; }
    // a quest's step at its spot (order, grab), or its card closed
    if ((was === 'person' || was === 'car') && missions?.interact()) return;
    if (was === 'person' && p.booberRide) {
      exitBooberNow(p);
      return;
    }
    if (was === 'person' && booberRideState.phase === 'hailed' && booberRideState.playerId === p) {
      const boober = trafficSystem.booberVehicle(booberBookedVehicle);
      if (!boober) {
        const cancelled = cancelBooberHail(booberRideState, p);
        booberRideState = cancelled.state;
        booberReboardUntil = 0;
        if (booberBookedVehicle) trafficSystem.releaseBooberPickup(booberBookedVehicle);
        booberBookedVehicle = null;
        showNotice('Boober request cancelled');
        log('[boober] player cancelled the hail');
        return;
      }
      if (!trafficSystem.booberPickupReady(boober)) {
        showNotice('The Boober is still pulling over');
        return;
      }
      attemptBooberBoard(p, boober);
      return;
    }
    if (was === 'person' && build.openChest()) return;
    if (was === 'person' && !p.sitting && !p.swing && !p.fallen && !p.chute && !p.onBus) {
      if (canUseMdenToggle(p) && isNearMden(p, MDEN_OUTERWEAR_SPOT.interactRadius)) { toggleMdenOuterwear(); return; }
      const tee = allowGolf ? teeToPlay(p) : -1;
      if (tee >= 0) { golf.teeMenu(tee); return; }
      const spot = spotToFish(p);
      if (spot >= 0) { fishing.start(spot); return; }
      if (quest.actionNear(p.position)) { interactWithStudentOrBag(p.position); return; }
      if (homeToPlay(p)) { baseball.start(); return; }
      if (kickHere(p)) { fieldGoal.start(); return; }
      if (creaseToPlay(p)) { cricket.start(); return; }
    }
    if (was === 'person' && canHailBoober(p)) {
      const boober = booberInReach(p);
      if (boober) {
        const pickup = trafficSystem.requestBooberPickup(boober);
        if (!pickup.accepted) {
          showNotice('The Boober cannot stop safely right now');
          return;
        }
        const result = hailBoober(booberRideState, {
          inRange: true,
          playerAvailable: canHailBoober(p),
          booberAvailable: !!boober.edge && !boober.riderOff && !boober.held,
          playerId: p,
          now: performance.now()
        });
        if (result.accepted) {
          booberRideState = result.state;
          booberBookedVehicle = boober;
          booberReboardUntil = 0;
          if (trafficSystem.booberPickupReady(boober)
            && booberBoardingDistance(boober, p) <= BOOBER_HAIL_RANGE) {
            attemptBooberBoard(p, boober);
            return;
          }
          showNotice('Boober hailed');
          log('[boober] player hailed the Boober');
        } else {
          trafficSystem.releaseBooberPickup(boober);
          booberBookedVehicle = null;
          booberReboardUntil = 0;
          showNotice(result.reason === 'already-booked' ? 'The Boober is already hailed' : 'The Boober is unavailable');
        }
        return;
      }
    }
    // on a bench, a chair or the bleachers: up again; on a swing, a jump off it
    if (was === 'person' && p.sitting) { cm.standUp(); return; }
    if (was === 'person' && p.swing) { cm.leaveSwing(); return; }
    if (was === 'person' && p.onBus) {
      const ride = trafficSystem.busRide();
      if (ride && !ride.stopped && !ride.gone) { showNotice('The bus will stop at the next stop'); return; }
      cm.getOffBus(trafficSystem.leaveBus());
      audioSystem.cue('door', p.position, 0.7);
      log('[bus] got off');
      savePlayerState();
      return;
    }
    // beside a bus's driver's door, at the front on its left: its wheel taken, the bus off its route (traffic.js
    // driveBus); its passengers' door is the other side
    const atWheel = was === 'person' && !p.fallen && !p.chute && trafficSystem.driveBus(p.position.x, p.position.z, 2.5, true);
    if (was === 'person' && !p.fallen && !atWheel) {
      const ride = trafficSystem.boardBus(p.position.x, p.position.z, 5);
      if (ride) {
        cm.getOnBus(ride);
        audioSystem.cue('door', p.position, 0.7);
        showNotice(ride.route ? `Route ${ride.route} to ${ride.headsign}` : 'On the bus');
        log(`[bus] got on${ride.route ? ` route ${ride.route}` : ''}`);
        return;
      }
    }
    // (a train's driver climbs down only once it's stopped or all but: controllers.js TRAIN_STEP_DOWN)
    if (was === 'car' && cm.entities.car.train && Math.abs(cm.entities.car.train.v) > TRAIN_STEP_DOWN) {
      showNotice('Stop the train to climb down');
      return;
    }
    if (!atWheel) {
      const action = diag.interact(p);
      if (action === TALK) { openDiagDialog(); return; }
      if (action === PICK_UP) {
        updateDiagPrompt('');
        sideQuests.give('postcard');
        showNotice('Postcard collected · in your inventory (I)');
        return;
      }
    }
    const onto = was === 'kayak' ? cm.trailerToLoad() : null;
    const choice = atWheel ? { mode: 'car', bus: true } : cm.enterOrExit(parkedCars, trafficSystem);
    if (!choice) {
      const stop = campusStop();
      if (stop) campusUI.activity(stop);
      return;
    }
    if (choice.bus) { p.riding = 'car'; cm.entities.car.leftEmpty = false; }
    if (choice.sit) { cm.sitDown(choice.sit); return; }
    if (choice.swing) { cm.boardSwing(choice.swing); return; }
    const car = cm.entities.car;
    let drop = null;
    if (choice.parked || choice.moving || choice.machine || choice.rack || choice.ground || choice.semi || choice.special || choice.bus || choice.train) {
      drop = leaveCar();
      if (choice.semi) {
        // a semi off a loading dock (trailers.js); the car the player had is left parked
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        const got = truckRigs.take(choice.semi.rig);
        cm.restyleCar({ ...got.look, tyaw: got.tyaw });
        cm.stopCar(car);
        car.position.set(got.x, cm.getGroundHeight(got.x, got.z, 'car'), got.z);
        car.heading = got.yaw;
        car.prevX = car.position.x;
        car.prevZ = car.position.z;
        car.mesh.position.copy(car.position);
        car.mesh.rotation.y = car.heading;
        log(`[rigs] climbed into a ${got.look.trailer === 'flatbed' ? 'flatbed' : 'box trailer'} semi at a loading dock`);
      }
      if (choice.ground) {
        // the airport's airstairs, fuel truck or a baggage tug, driven off its spot; the car the player had is left parked
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        const st = choice.ground;
        cm.restyleCar(airportPart.made.takeGround(st.i));
        car.cartsFrom = st.yaws; // (a tug's carts as they stood)
        cm.stopCar(car);
        car.position.set(st.x, cm.getGroundHeight(st.x, st.z, 'car'), st.z);
        car.heading = st.yaw;
        car.prevX = car.position.x;
        car.prevZ = car.position.z;
        car.mesh.position.copy(car.position);
        car.mesh.rotation.y = car.heading;
        log(`[airport] drove off in ${groundName(st.kind)}`);
      }
      if (choice.special) {
        // a snowplow, a tow truck or a trail buggy (special-vehicles.js); the car the player had is left parked
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        const sp = choice.special, look = specials.take(sp.v);
        dropColliderCells();
        cm.restyleCar(look);
        cm.stopCar(car);
        car.position.set(sp.x, cm.getGroundHeight(sp.x, sp.z, 'car'), sp.z);
        car.heading = sp.yaw;
        car.prevX = car.position.x;
        car.prevZ = car.position.z;
        car.mesh.position.copy(car.position);
        car.mesh.rotation.y = car.heading;
        log(`[specials] climbed into a ${look.kind}`);
      }
      if (choice.bus) {
        // a city bus or a Blue Bus out of traffic, as it was going (special-vehicles.js draws it); the car the player
        // had is left parked
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        const got = trafficSystem.driveBus(p.position.x, p.position.z, 2.5);
        cm.restyleCar({ kind: 'bus', hex: got.hex });
        cm.stopCar(car);
        car.position.set(got.x, cm.getGroundHeight(got.x, got.z, 'car'), got.z);
        car.heading = got.yaw;
        car.prevX = car.position.x;
        car.prevZ = car.position.z;
        car.speed = got.speed;
        car.mesh.position.copy(car.position);
        car.mesh.rotation.y = car.heading;
        log(`[bus] took the wheel of a ${car.label === 'Blue Bus' ? 'Blue Bus' : 'city bus'}`);
      }
      if (choice.train) {
        // a train's locomotive, from beside its cab (railways.js): it's the player's to drive along its line, off its
        // timetable; the car the player had is left parked
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        cm.boardTrain(choice.train.t, choice.train.back);
        log(`[rail] climbed into the ${choice.train.t.label}'s ${choice.train.back ? 'rear ' : ''}cab`);
      }
      if (choice.machine) {
        if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
        const m = choice.machine;
        const look = roadWork.take(m.machine);
        dropColliderCells();
        cm.restyleCar(look);
        cm.stopCar(car);
        car.position.set(m.x, cm.getGroundHeight(m.x, m.z, 'car'), m.z);
        car.heading = m.yaw;
        car.prevX = car.position.x;
        car.prevZ = car.position.z;
        car.mesh.position.copy(car.position);
        car.mesh.rotation.y = car.heading;
        log(`[car] climbed into ${look.kind === 'dumptruck' ? 'a dump truck' : 'an excavator'} at the road work`);
      }
    }
    if (choice.rack) {
      // a bike borrowed off a rack or an e-bike dock (bike-racks.js); the car the player had is left parked
      if (drop) { const done = parkedCars.take(null, drop); if (done?.collider) addColliders([done.collider]); }
      const look = (choice.rack.from || racksPart.made).take(choice.rack.slot);
      cm.restyleCar(look);
      cm.stopCar(car);
      car.position.set(choice.rack.x, cm.getGroundHeight(choice.rack.x, choice.rack.z, 'car'), choice.rack.z);
      car.heading = choice.rack.yaw;
      car.prevX = car.position.x;
      car.prevZ = car.position.z;
      car.mesh.position.copy(car.position);
      car.mesh.rotation.y = car.heading;
      log(`[bike racks] borrowed a ${look.kind}`);
    }
    if (choice.parked || choice.moving) {
      const taken = choice.moving ? trafficSystem.takeCar(cm.entities.person.position.x, cm.entities.person.position.z, 5, () => cm.carLook) : null;
      if (choice.moving && !taken) { cm.entities.person.riding = null; return; }
      // (a parked pickup with a trailer hitched takes it along: trailers.js)
      const tow = choice.parked && choice.parked.kind === 'pickup' ? truckRigs.trailerAt(choice.parked.x, choice.parked.z) : null;
      const done = parkedCars.take(choice.parked || null, drop);
      if (done?.collider) addColliders([done.collider]);
      const look = choice.moving ? taken : done.look;
      if (tow && look) Object.assign(look, truckRigs.takeTrailer(tow));
      const at = choice.moving ? taken : choice.parked;
      cm.restyleCar(look);
      cm.stopCar(car);
      // (a parked car up on a parking structure's deck or roof: at the deck under it within a step of where the player
      // stood to get in, as well as the height it was parked at, so it stays up there with them)
      const parkedY = cm.getGroundHeight(at.x, at.z, 'car', choice.parked ? -Infinity : undefined) + (choice.parked?.y || 0);
      const stoodY = choice.parked ? cm.getGroundHeight(at.x, at.z, 'car', cm.entities.person.position.y) : -Infinity;
      car.position.set(at.x, Math.max(parkedY, stoodY), at.z);
      car.heading = choice.moving ? taken.yaw : choice.parked.yaw;
      car.prevX = car.position.x;
      car.prevZ = car.position.z;
      if (choice.moving) car.speed = taken.speed;
      car.mesh.position.copy(car.position);
      car.mesh.rotation.y = car.heading;
      log(choice.moving ? `[car] took a ${look.kind} out of traffic` : `[car] took a parked ${look.kind}`);
    }
    if (choice.launch || choice.runabout) {
      // a boat floated off its trailer, or one left floating: the player's boat becomes it (trailers.js)
      const k = cm.entities.kayak, b = choice.runabout;
      const thex = b ? b.thex : choice.launch.thex, at = b || choice.launch.at, heading = b ? b.yaw : at.yaw;
      const { x, z } = at;
      stowBoat();
      if (b) truckRigs.liftBoat(b);
      else if (choice.launch.own) cm.setTrailerBoat(false);
      else truckRigs.setBoat(choice.launch.t, false);
      cm.dressBoat('motorboat', thex);
      liveryPart.made.release();
      docksPart.made.release();
      kayakLaunches.release();
      riverPeoplePart.made.release?.();
      k.position.set(x, b?.dry ? b.y : waterLevel(x, z) ?? k.position.y, z);
      k.beached = !!b?.dry;
      k.heading = heading;
      k.speed = k.driftX = k.driftZ = k.turnVel = 0;
      k.mesh.position.copy(k.position);
      k.mesh.rotation.y = k.heading;
      log('[boat] took a motorboat');
    }
    if (choice.beach || choice.boat || choice.tied) { stowBoat(); riverPeoplePart.made.release?.(); }
    if (choice.beach) {
      // a kayak off the bank: the player's own goes in the water beside it, facing downstream
      const k = cm.entities.kayak, put = kayakLaunches.take(choice.beach.i);
      cm.dressBoat('kayak', put.hex);
      liveryPart.made.release();
      docksPart.made.release();
      k.position.set(put.x, put.y ?? k.position.y, put.z);
      k.heading = cm.downstreamHeading(put.x, put.z, k.heading);
      k.speed = k.driftX = k.driftZ = k.turnVel = 0;
      k.mesh.position.copy(k.position);
      k.mesh.rotation.y = k.heading;
      log(`[kayak] put in at ${choice.beach.name}`);
    }
    if (choice.boat) {
      // a kayak or pedal boat from the Gallup Park livery: the player's boat becomes it, there (gallup-livery.js)
      const k = cm.entities.kayak, put = liveryPart.made.take(choice.boat.i);
      cm.dressBoat(put.kind);
      docksPart.made.release();
      kayakLaunches.release();
      k.position.set(put.x, put.y, put.z);
      k.heading = put.heading ?? cm.downstreamHeading(put.x, put.z, k.heading);
      k.speed = k.driftX = k.driftZ = k.turnVel = 0;
      k.mesh.position.copy(k.position);
      k.mesh.rotation.y = k.heading;
      log(`[livery] took a ${put.kind === 'paddleboat' ? 'pedal boat' : 'kayak'}`);
    }
    if (choice.tied) {
      // a boat tied up at a dock: the player's boat becomes it, there, and its spot stands empty (boat-docks.js)
      // (a canoe, a kayak or a rowboat, in its own colour: player-boats.js)
      const k = cm.entities.kayak, put = docksPart.made.take(choice.tied.i);
      cm.dressBoat(put.kind, put.hex);
      liveryPart.made.release();
      kayakLaunches.release();
      k.position.set(put.x, put.y, put.z);
      k.heading = put.heading;
      k.speed = k.driftX = k.driftZ = k.turnVel = 0;
      k.mesh.position.copy(k.position);
      k.mesh.rotation.y = k.heading;
      log(`[docks] took a ${put.kind} off a dock`);
    }
    if (choice.river) {
      // a kayaker or a tuber on the river, reached from the bank or come alongside: they climb out, and the player has
      // their kayak or tube, there (river-people.js); the boat the player had goes back where it came from
      const k = cm.entities.kayak, put = riverPeoplePart.made.take(choice.river.i);
      if (put) {
        stowBoat();
        cm.dressBoat(put.kind, put.hex);
        liveryPart.made.release();
        docksPart.made.release();
        kayakLaunches.release();
        k.position.set(put.x, waterLevel(put.x, put.z) ?? put.y, put.z);
        k.heading = put.heading;
        k.speed = k.driftX = k.driftZ = k.turnVel = 0;
        k.mesh.position.copy(k.position);
        k.mesh.rotation.y = k.heading;
        log(`[river] took over a ${put.kind === 'tube' ? 'tuber\'s tube' : 'kayaker\'s kayak'}`);
      }
    }
    if (choice.pad) {
      // a helicopter or plane off the airport's apron (airport.js): it's the player's now, and its spot stands empty;
      // or the police helicopter off its spot there (police-heli.js), the one taken before back in its own
      const h = cm.entities.helicopter;
      const cop = choice.pad.police;
      if (cop) { airportPart.made.release(); save('playerCraft', 'police'); }
      const was = cop ? { ...choice.pad, kind: 'police' } : airportPart.made.take(choice.pad.i);
      airportPart.made.dress(h, was.kind, was.paint);
      h.position.set(was.x, restingHeight(was.x, was.z), was.z);
      h.heading = was.heading;
      h.speed = h.verticalSpeed = h.pitchAngle = h.rollAngle = 0;
      h.mesh.position.copy(h.position);
      h.mesh.rotation.y = h.heading;
      log(`[airport] took ${cop ? 'the police helicopter' : choice.pad.i === 'circuit' ? 'the plane waiting on the runway' : `a parked ${was.kind}`}`);
      // (the police helicopter's spot stands empty at once, not a frame later: policeHeliHome)
      if (cop) policeHeliHome();
    }
    if (choice.mode === 'car' && !choice.ground && !choice.parked && !choice.moving && !choice.rack && !choice.machine &&
      GROUND_KINDS.has(car.machine) && !airportPart.made.groundHeld) airportPart.made.claimGround?.(car.position.x, car.position.z, car.machine);
    selectMode(choice.mode);
    const stairsLeft = choice.mode === 'person' && was === 'car' && GROUND_KINDS.has(car.machine) && airportPart.made.groundHeld;
    if (stairsLeft) parkGround();
    if (onto && choice.mode === 'person') loadBoat(onto);
    if (choice.jump) cm.bailOut(choice.jump);
    // (airstairs or a ground truck jumped out of on the move stand where they were left: the truck they're driven as
    // doesn't roll on without them, which left a second one to drive away from the first)
    if (stairsLeft && car.coasting) { car.coasting = false; cm.stopCar(car); }
    if (choice.jump === 'chute') {
      const on = input(), key = on.kind === 'keyboard' ? label('Space', on) : label(BUTTON.A, on);
      showNotice(key ? `${key} to open your parachute` : 'Jump to open your parachute', 3);
    }
    const at = cm.getActiveEntity().position;
    if (choice.mode === 'car' || was === 'car') audioSystem.cue('door', at, 0.9);
    savePlayerState();
  }

  function selectCamera(camId, snap = false) {
    const presetIsForEagle = CAMERA_PRESETS.some(p => p.id === camId && p.eagleOnly);
    const eagle = controllerManager.activeMode === 'eagle';
    if ((eagle && camId !== 'chase' && !presetIsForEagle) || (!eagle && presetIsForEagle)) camId = 'chase';
    cameraSystem.setCameraPreset(camId, snap);
    cameraButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-camera') === camId);
    });
    const preset = cameraSystem.getActivePreset();
    if (elCamera) elCamera.textContent = preset.name;
    const short = { chase: 'Chase', action: 'Low angle', pov: 'First person', drone: 'Aerial', eagleOverhead: 'Overhead', eagleEyes: 'Eagle’s eye' }[preset.id] || preset.name;
    const cbName = document.getElementById('cb-camera-name');
    if (cbName) cbName.textContent = short;
  }

  // Steps through CAMERA_PRESETS (V / Shift+V, and the arrows either side of the camera name)
  function cycleCamera(step) {
    const eagle = controllerManager.activeMode === 'eagle';
    const presets = CAMERA_PRESETS.filter(p => eagle ? p.id === 'chase' || p.eagleOnly : !p.eagleOnly);
    const n = presets.length;
    const idx = presets.findIndex((p) => p.id === cameraSystem.activePresetId);
    selectCamera(presets[(idx + step + n) % n].id, true);
  }

  // What stands in the road that traffic stops for rather than drives through (traffic.js setStillBodies): the vehicles
  // the players aren't in (the car stepped out of, the bike or bicycle left, the helicopter set down), the second
  // player's, and the cars the player left or a crash set rolling (parked-cars.js loose). Each with its position,
  // heading and half sizes; traffic.js passes over the one the first player is in and those off the ground or far off.
  const stillList = [], looseList = [];
  const parkedStillBodies = new WeakMap(), parkedSeen = new Set();
  const bicycleBody = { position: null, heading: 0, boxW: 0.35, boxL: 0.95 };
  const heliBody = { position: null, heading: 0, boxW: 1.3, boxL: 4.2 };
  const bicycle2 = { ...bicycleBody }, heli2 = { ...heliBody };
  const bodyOf = (e, box) => { box.position = e.position; box.heading = e.heading; return box; };
  function stillBodies() {
    stillList.length = 0;
    parkedSeen.clear();
    const add = (cm, bike, heli) => {
      const active = cm.getActiveEntity();
      for (const [mode, e] of Object.entries(cm.entities)) {
        if (e === active || mode === 'person' || mode === 'kayak' || !e?.position) continue;
        stillList.push(mode === 'cyclist' ? bodyOf(e, bike) : mode === 'helicopter' ? bodyOf(e, heli) : e);
      }
    };
    add(controllerManager, bicycleBody, heliBody);
    // the trailer behind the player's semi or pickup, driven or left (controllers.js makeTrailer)
    if (controllerManager.entities.car.trailer?.placed) stillList.push(controllerManager.entities.car.trailer.body);
    // and the car on the tow truck's lift (special-vehicles.js)
    if (controllerManager.entities.car.lifted) stillList.push(controllerManager.entities.car.lifted.body);
    for (const l of truckRigs.loose) stillList.push(truckRigs.bodyOf(l));
    if (split.drawn) {
      // (what the second player is in or on now traffic sees as it does the first player: trafficSystem.update)
      add(split.second.cm, bicycle2, heli2);
    }
    // what's been knocked down and lies there (layDown)
    for (const b of lying) stillList.push(b);
    for (const c of parkedCars.loose?.(looseList) || []) {
      const o = c.collider.obb;
      stillList.push({ position: { x: o.cx, y: c.g + c.y, z: o.cz }, heading: c.yaw, boxW: c.halfW, boxL: c.halfL });
    }
    const addNearbyParked = (at) => {
      if (!at || !parkedCars.near) return;
      for (const col of parkedCars.near(at.x, at.z, 160)) {
        const car = col?.parked, o = car?.collider?.obb;
        if (!car || car.gone || !o || parkedSeen.has(car)) continue;
        parkedSeen.add(car);
        let body = parkedStillBodies.get(car);
        if (!body) {
          body = { position: { x: 0, y: 0, z: 0 }, heading: 0, boxW: 0.95, boxL: 2.2 };
          parkedStillBodies.set(car, body);
        }
        body.position.x = o.cx; body.position.y = car.g + car.y; body.position.z = o.cz;
        body.heading = car.yaw; body.boxW = o.hx; body.boxL = o.hz;
        stillList.push(body);
      }
    };
    addNearbyParked(controllerManager.getActiveEntity()?.position);
    if (split.drawn) addNearbyParked(split.second.cm.getActiveEntity()?.position);
    return stillList;
  }

  // How many people and cars are out: by Ann Arbor's hour, weekday and U-M's term (town-clock.js, for the hour shown:
  // the real one under Now, a look's own), and fewer people in rain, snow or hard cold
  function crowdBusy(timeId) {
    const t = townTime(timeId);
    const w = timeId === 'now' ? lightingSystem.weather : null;
    // (by the kind weather.js made of the report, as the rain and snow that fall are)
    const wet = w && (w.amount > 0 || w.kind === 'rain' || w.kind === 'storm' || w.kind === 'snow') ? 0.6 : 1;
    const cold = w && w.tempF != null && w.tempF < 25 ? 0.75 : 1;
    trafficSystem.setTrafficShare?.(trafficShare(t));
    highwayTraffic.setShare?.(Math.min(1, trafficShare(t) * 1.1));
    arterialTraffic.setShare?.(trafficShare(t));
    return [wet * cold, crowdShares(t)];
  }

  // (`seconds`: the player's own change of time of day, blended over a couple of seconds)
  function selectTime(timeId, seconds = 0) {
    lightingSystem.applyPreset(timeId, timeId === 'now', seconds);
    setStreetLife(timeId, lightingSystem.weather); // the hour, date and weather the people go by (street-life.js)
    setShopHour(townTime(timeId).hour); // which kinds of business are open (shop-types.js)
    trafficSystem.setCrowdBusy?.(...crowdBusy(timeId));
    // rain or snow falls only under the real sky, and only then are the roads wet or slippery (road-feel.js)
    precipitation.set(timeId === 'now' ? lightingSystem.weather : null);
    setRoadWeather(timeId === 'now' ? lightingSystem.weather : null);
    fallingLeaves.set(timeId === 'now' ? lightingSystem.weather : null);
    colorGrade.applyPreset(lightingSystem.lookId, lightingSystem.lookBlend, seconds);
    reflectionView?.colorGrade.applyPreset(lightingSystem.lookId, lightingSystem.lookBlend, seconds);
    split.view?.grade.applyPreset(lightingSystem.lookId, lightingSystem.lookBlend, seconds);
    timeButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-time') === timeId);
    });
    if (timeId === 'now') {
      const now = Date.now();
      const daylight = sunTimes(now);
      crowsPart.made.setTime(timeId, now, daylight);
      describeNow(now, daylight);
    } else {
      crowsPart.made.setTime(timeId);
    }
  }
  // "Now": Ann Arbor's real sky, its sunrise and sunset worked out here, put on again every minute
  let nowCheckedAt = Date.now();
  let releaseFrame = 0, freedSinceReport = 0, reportedAt = 0;
  function describeNow(now, { rise, set }) {
    const btn = document.getElementById('time-now');
    if (!btn) return;
    const at = (t) => (t ? new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Detroit', hour: 'numeric', minute: '2-digit' }) : '-');
    btn.title = `Now in Ann Arbor · sunrise ${at(rise)}, sunset ${at(set)}`;
    const label = btn.querySelector('.seg-label');
    const w = lightingSystem.weather;
    const temp = w && w.tempF != null ? ` · ${w.tempF}°` : '';
    if (label) label.textContent = `Now · ${at(now)}${temp}`;
    if (w && w.live) btn.title += ` · ${w.text}${w.tempF != null ? `, ${w.tempF}°F` : ''}`;
  }

  // Popovers (native [popover]: light dismiss & Esc for free) open against the control that toggles them: data-anchor
  // names the element they sit above / below, data-align the one whose right edge they line up with
  const wardrobeButtons = document.querySelectorAll('#wardrobe-popover [data-outfit], #wardrobe-popover [data-hat]');
  function syncWardrobe() {
    const { outfit, hat } = controllerManager.wardrobe;
    for (const button of wardrobeButtons) {
      const active = button.dataset.outfit === outfit || button.dataset.hat === hat;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  }
  syncWardrobe();
  // who the player plays (characters.js): picked here or cycled with the comma key
  const characterButtons = document.querySelectorAll('#wardrobe-popover [data-character]');
  function syncCharacter() {
    const id = controllerManager.character?.current?.id;
    for (const button of characterButtons) {
      button.classList.toggle('active', button.dataset.character === id);
      button.setAttribute('aria-pressed', String(button.dataset.character === id));
    }
  }
  syncCharacter();
  for (const button of characterButtons) {
    button.addEventListener('click', () => {
      const c = controllerManager.nextCharacter(button.dataset.character);
      showNotice(`${c.name}: ${c.help}`, 4);
      syncCharacter();
    });
  }
  for (const button of wardrobeButtons) {
    button.addEventListener('click', () => {
      const { outfit, hat } = controllerManager.wardrobe;
      controllerManager.setWardrobe({ outfit: button.dataset.outfit ?? outfit, hat: button.dataset.hat ?? hat });
      syncWardrobe();
      savePlayerState();
    });
  }
  const popovers = document.querySelectorAll('.popover[popover]');
  const supportsPopover = typeof HTMLElement.prototype.togglePopover === 'function';
  function closePopovers() {
    if (!supportsPopover) return;
    popovers.forEach((pop) => {
      if (pop.matches(':popover-open')) pop.hidePopover();
    });
  }
  popovers.forEach((pop) => {
    const invoker = document.querySelector(`[popovertarget="${pop.id}"]:not(.compact-btn)`);
    pop.addEventListener('beforetoggle', (e) => {
      const open = e.newState === 'open';
      if (invoker) invoker.classList.toggle('is-open', open);
      if (!open) document.querySelectorAll(`#compact-bar [popovertarget="${pop.id}"]`).forEach((b) => b.classList.remove('is-open'));
      if (!open) return;
      // on a touch screen or in a narrow window every list opens from the one bar at the bottom, lined up under its own button
      const shown = document.getElementById('compact-bar');
      const bar = shown && getComputedStyle(shown).display !== 'none' ? shown : null;
      const barBtn = bar && bar.querySelector(`[popovertarget="${pop.id}"]`);
      const anchor = barBtn ? bar : document.getElementById(pop.dataset.anchor) || invoker;
      const align = barBtn || document.getElementById(pop.dataset.align) || invoker;
      if (barBtn) barBtn.classList.add('is-open');
      if (!anchor || !align) return;
      const r = anchor.getBoundingClientRect();
      const spaceAbove = Math.max(0, r.top - 20);
      const spaceBelow = Math.max(0, window.innerHeight - r.bottom - 20);
      let above = pop.dataset.side === 'above';
      // The camera control moves to the top on touch screens; open toward the available space.
      if ((above ? spaceAbove : spaceBelow) < 160) above = spaceAbove > spaceBelow;
      if (barBtn && barBtn.id === 'cb-mode') {
        pop.style.right = 'auto';
        pop.style.left = `${Math.max(8, r.left)}px`;
      } else {
        pop.style.left = 'auto';
        pop.style.right = `${Math.max(8, window.innerWidth - (barBtn ? r.right : align.getBoundingClientRect().right))}px`;
      }
      if (above) {
        pop.style.top = 'auto';
        pop.style.bottom = `${window.innerHeight - r.top + 8}px`;
        pop.style.maxHeight = `${spaceAbove}px`;
      } else {
        pop.style.bottom = 'auto';
        pop.style.top = `${r.bottom + 8}px`;
        pop.style.maxHeight = `${spaceBelow}px`;
      }
    });
  });

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      travelBy(btn.getAttribute('data-mode'));
    });
  });
  document.querySelectorAll('[data-firetruck]').forEach((btn) => {
    btn.addEventListener('click', () => {
      spawnFiretruck();
      closePopovers();
    });
  });
  document.querySelectorAll('.pop-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      travelBy(btn.dataset.mode);
      closePopovers();
    });
  });

  cameraButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectCamera(btn.getAttribute('data-camera'), true);
      closePopovers();
    });
  });

  const camPrevBtn = document.getElementById('cam-prev');
  const camNextBtn = document.getElementById('cam-next');
  if (camPrevBtn) camPrevBtn.addEventListener('click', () => cycleCamera(-1));
  if (camNextBtn) camNextBtn.addEventListener('click', () => cycleCamera(1));

  timeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectTime(btn.getAttribute('data-time'), 2);
    });
  });

  // The GitHub link: the app around the page opens it in the browser (a link alone goes nowhere in its window)
  document.querySelector('.repo-link')?.addEventListener('click', (e) => {
    if (!window.LampNative?.available) return;
    e.preventDefault();
    window.LampNative.call('openRepo').catch(() => log('[github] the app could not open the link'));
  });

  // A mouse click mustn't leave the focus on a HUD button, or Space (jump / ascend) and Enter would press it again
  document.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('button') : null;
    if (btn && e.detail > 0) btn.blur();
  });

  // A champion tree near: within 40 m of one, its name, its kind in Latin and how big it is are ready for the caption
  // over its crown while the camera circles it (no tally of the ones found, and no pop-up: the place label names it).
  // The pad's FLYOVER button or T circles the camera slowly round the tree; moving, Back or the caption again ends it.
  const CHAMPION_CONTROLS = { flyover: BUTTON.UP, back: BUTTON.B };
  document.querySelector('.champion-card')?.remove();
  const elChampion = document.createElement('div');
  elChampion.className = 'champion-card';
  elChampion.setAttribute('aria-live', 'polite');
  elChampion.setAttribute('role', 'button');
  elChampion.setAttribute('aria-label', 'Fly around the champion tree');
  document.body.appendChild(elChampion);
  const elChampionAction = document.createElement('div');
  elChampionAction.className = 'champion-action';
  let championNear = null, championShown = null, championCheckAt = 0, lastNow = 0, championFlying = false, signH = 160;
  // the landmark the place label names (renderLocation), to fly round with the view button
  let viewLandmark = null;
  const ft = (m) => Math.round(m * 3.28084);
  // the line under the tree's name: how to fly round it, or, while circling, how to come back (quietly)
  function drawChampionAction(on = input()) {
    const keys = on.kind === 'keyboard';
    const g = glyph(championFlying ? (keys ? 'Escape' : CHAMPION_CONTROLS.back) : (keys ? 'KeyT' : CHAMPION_CONTROLS.flyover));
    const words = championFlying ? ' to go back' : ' to fly around it';
    elChampionAction.replaceChildren(...(g ? [g, document.createTextNode(words)] : [document.createTextNode(championFlying ? 'Tap to go back' : 'Tap to fly around it')]));
  }
  onInput((on) => drawChampionAction(on));
  function showChampion(t) {
    championShown = t;
    const el = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };
    elChampion.replaceChildren(
      el('champion-kicker', 'Champion tree'),
      el('champion-title', t.name),
      el('champion-latin', t.latin),
      el('champion-detail', `${ft(t.height)} ft tall · ${ft(t.spread)} ft across · ${Math.round(t.trunk * 39.37)} in trunk`),
      elChampionAction
    );
    drawChampionAction();
  }
  // how tall and wide each landmark is, for the flyover's circle (a mural or sculpture is small; the rest a building)
  const VIEW_SIZE = { stadium: [45, 260], arb: [30, 220], gallup: [20, 160], westpark: [20, 140], fuller: [20, 160],
    burnspark: [20, 130], burton: [65, 40], diag: [30, 120], crisler: [30, 120], yost: [25, 90], huron: [25, 160], cascades: [10, 120] };
  function startChampionFlyover() {
    if (controllerManager.activeMode === 'eagle') return;
    if (championFlying) return;
    const t = championShown;
    if (t) {
      cameraSystem.startFlyover(t.x, t.z, t.height, t.spread);
      elChampion.classList.add('flying', 'show');
      signH = elChampion.offsetHeight;
    } else if (viewLandmark) {
      const l = viewLandmark, [h, w] = VIEW_SIZE[l.id] || (l.art === 'golf' ? [15, 120] : l.art ? [6, 18] : [30, 80]);
      cameraSystem.startFlyover(l.x, l.z, h, w);
    } else return;
    championFlying = true;
    drawChampionAction();
    drawViewHint();
  }
  // the green sign hangs over the tree's crown in the world like a hologram, facing the camera, smaller farther off,
  // from when you reach the tree until you leave it
  const signAt = new THREE.Vector3();
  function placeChampionSign() {
    const t = championShown;
    if (!t || !championFlying) return;
    const cam = cameraSystem.camera;
    signAt.set(t.x, groundHeight(t.x, t.z) + t.height * 1.02 + 2, t.z);
    const dist = signAt.distanceTo(cam.position);
    signAt.project(cam);
    const box = renderer.domElement.getBoundingClientRect();
    const behind = signAt.z > 1;
    const x = box.left + (signAt.x * 0.5 + 0.5) * box.width;
    const y = box.top + (0.5 - signAt.y * 0.5) * box.height;
    const k = Math.max(0.6, Math.min(0.9, 45 / dist)) * Math.min(1, box.height / 1080 * 1.4);
    elChampion.style.left = `${x.toFixed(1)}px`;
    // kept below the toolbar when the crown is above the top of the screen
    elChampion.style.top = `${Math.max(box.top + 110 + signH * k, y).toFixed(1)}px`;
    elChampion.style.transform = `translate(-50%, -100%) scale(${k.toFixed(3)})`;
    elChampion.style.visibility = behind ? 'hidden' : '';
  }

  const rockPaperScissor = new RockPaperScissor(random, pedestrian =>
    rpsCanInvite() && pedestrian.placed && pedestrian.rpsPaused && !pedestrian.seat
    && !pedestrian.node && !pedestrian.ragdoll && rpsInRange(pedestrian));
  const rpsPromptTemplate = document.getElementById('rps-start-template');
  const rpsPrompts = new Map();
  const rpsMoves = document.getElementById('rps-moves');
  const rpsCountdown = document.getElementById('rps-countdown');
  const rpsResult = document.getElementById('rps-result');
  const rpsButtons = rpsMoves.querySelectorAll('[data-rps-move]');
  const rpsMoveLabels = Object.fromEntries(Array.from(rpsButtons, button => [button.dataset.rpsMove, button.textContent]));
  const rpsListeners = new AbortController();
  const rpsHead = new THREE.Vector3(), rpsHeadRotation = new THREE.Quaternion();
  function rpsInRange(pedestrian) {
    const { x, z } = controllerManager.entities.person.position;
    return (x - pedestrian.x) ** 2 + (z - pedestrian.z) ** 2 <= 1;
  }

  function rpsCanInvite() {
    const person = controllerManager.entities.person;
    return controllerManager.activeMode === 'person' && person.grounded && !person.riding && !person.onBus
      && !person.fallen && !person.sitting && !person.swing && !person.golf && !person.fishing
      && !person.swimming && !person.chute && !split.drawn && !mapSystem.isFullMapOpen
      && !document.body.classList.contains('hud-minimized');
  }

  function clearRockPaperScissor() {
    rockPaperScissor.cancel();
    rpsMoves.hidden = true;
    rpsResult.hidden = true;
    for (const { button } of rpsPrompts.values()) button.remove();
    rpsPrompts.clear();
  }

  for (const button of rpsButtons) {
    button.addEventListener('click', () => rockPaperScissor.select(button.dataset.rpsMove, performance.now()),
      { signal: rpsListeners.signal });
  }
  document.getElementById('rps-exit').addEventListener('click', () => {
    if (rockPaperScissor.round?.phase === 'playing') clearRockPaperScissor();
  }, { signal: rpsListeners.signal });

  function renderRockPaperScissor(round, now) {
    const playing = round?.phase === 'playing';
    rpsMoves.hidden = !playing;
    rpsResult.hidden = round?.phase !== 'result';
    if (playing) {
      const seconds = String(Math.ceil((round.deadline - now) / 1000));
      if (rpsCountdown.textContent !== seconds) rpsCountdown.textContent = seconds;
      for (const button of rpsButtons) {
        button.setAttribute('aria-pressed', String(round.choice === button.dataset.rpsMove));
      }
    } else if (round) {
      const resultText = `${round.result} · NPC chose ${rpsMoveLabels[round.npcMove]}`;
      if (rpsResult.textContent !== resultText) rpsResult.textContent = resultText;
    }

    const visiblePrompts = new Set();
    if (rpsCanInvite()) {
      const box = renderer.domElement.getBoundingClientRect();
      const placed = [];
      for (const pedestrian of trafficSystem.peds) {
        if (!pedestrian.rpsPaused || !pedestrian.rig.placed || !rpsInRange(pedestrian)) continue;
        pedestrian.rig.headTransform(rpsHead, rpsHeadRotation);
        rpsHead.y += 0.3;
        rpsHead.project(cameraSystem.camera);
        const clipDistance = Math.max(Math.abs(rpsHead.x), Math.abs(rpsHead.y), Math.abs(rpsHead.z));
        if (!Number.isFinite(clipDistance) || clipDistance > 1) continue;

        let prompt = rpsPrompts.get(pedestrian);
        if (!prompt || prompt.placement !== pedestrian.placement) {
          prompt?.button.remove();
          const placement = pedestrian.placement;
          const button = rpsPromptTemplate.content.firstElementChild.cloneNode(true);
          button.addEventListener('click', () => {
            if (rpsPrompts.get(pedestrian)?.button === button) {
              rockPaperScissor.start(pedestrian, performance.now(), placement);
            }
          });
          document.body.appendChild(button);
          prompt = { button, placement };
          rpsPrompts.set(pedestrian, prompt);
        }
        const { button } = prompt;
        button.disabled = Boolean(round);
        const width = button.offsetWidth;
        const height = button.offsetHeight;
        const headX = box.left + (rpsHead.x * 0.5 + 0.5) * box.width;
        const x = Math.max(box.left + width / 2, Math.min(box.right - width / 2, headX));
        let y = box.top + (0.5 - rpsHead.y * 0.5) * box.height;
        for (const other of placed) {
          if (Math.abs(x - other.x) < (width + other.width) / 2 && y > other.y - other.height && y - height < other.y) {
            y = other.y - other.height - 4;
          }
        }
        placed.push({ x, y, width, height });
        placed.sort((a, b) => b.y - a.y);
        button.style.left = `${x}px`;
        button.style.top = `${y}px`;
        visiblePrompts.add(pedestrian);
      }
    }
    for (const [pedestrian, { button }] of rpsPrompts) {
      if (visiblePrompts.has(pedestrian)) continue;
      button.remove();
      rpsPrompts.delete(pedestrian);
    }
  }

  function endChampionFlyover() {
    if (!championFlying) return;
    championFlying = false;
    cameraSystem.endFlyover();
    elChampion.classList.remove('flying', 'show');
    drawChampionAction();
    drawViewHint();
  }
  elChampion.addEventListener('click', () => (championFlying ? endChampionFlyover() : startChampionFlyover()));
  // the keys (the page reads them itself): T flies round the tree whose card is up; Escape or a driving key comes back
  window.addEventListener('keydown', (e) => {
    if (shrineTutorial?.active || shrineRestartDialog?.hidden === false || isTypingInField(e) || e.repeat || e.metaKey || e.ctrlKey || e.altKey || mapSystem.isFullMapOpen) return;
    if (championFlying && /^(Escape|Key[WASDT]|Arrow)/.test(e.code)) endChampionFlyover();
    else if (!golf.active && !championFlying && (championShown || viewLandmark) && e.code === 'KeyT') startChampionFlyover();
  });
  function updateChampion(now, pos) {
    lastNow = now;
    if (now < championCheckAt) return;
    championCheckAt = now + 400;
    // the nearest within 40 m (two champions can stand a few metres apart), its card shown as it becomes the nearest
    let near = null, nearest = 40 * 40;
    for (const t of CHAMPION_TREES) {
      const dx = t.x - pos.x, dz = t.z - pos.z, d = dx * dx + dz * dz;
      if (d < nearest) { near = t; nearest = d; }
    }
    if (near && near !== championShown && !championFlying) showChampion(near);
    // gone well away from it: the next visit shows its card again
    if (championNear && !near) {
      const dx = championNear.x - pos.x, dz = championNear.z - pos.z;
      if (dx * dx + dz * dz < 60 * 60) return;
      endChampionFlyover();
      elChampion.classList.remove('show');
      championShown = null;
    }
    championNear = near;
  }
  // the pad, each frame: the flyover button while the card is up; Back or moving ends the flyover
  function championPad(pad) {
    if (!pad) return;
    if (championFlying) {
      if ((pad.pressed & (CHAMPION_CONTROLS.back | CHAMPION_CONTROLS.flyover)) || Math.hypot(pad.lx, pad.ly) > 0.4 || pad.rt > 0.2 || pad.lt > 0.2) endChampionFlyover();
    } else if ((championShown || viewLandmark) && (pad.pressed & CHAMPION_CONTROLS.flyover)) startChampionFlyover();
  }

  // Lamp: buses where the player stands (theride.js departures, traffic.js busesDue/busRide), four times a second. On
  // foot within 6 m of a stop's sign: its next buses by the timetable and the live delay, "4 · Ypsilanti · 6 min".
  // On a bus: "Next: Washtenaw & Stadium", the stop it makes next, and a soft chime as it pulls in there.
  let chimedStop = -2;
  const clock12 = (sec) => { const h = Math.floor(sec / 3600) % 24, m = Math.floor(sec / 60) % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  function busLine() {
    const cm = controllerManager, p = cm.entities.person;
    if (cm.activeMode !== 'person') { chimedStop = -2; return null; }
    if (p.onBus) {
      const ride = trafficSystem.busRide();
      if (!ride?.nextStop) return null;
      // (not for the stop the player got on at)
      if (chimedStop === -2) chimedStop = ride.stopped ? ride.nextStopIx : -1;
      else if (ride.stopped && chimedStop !== ride.nextStopIx) { chimedStop = ride.nextStopIx; audioSystem.cue('buschime', p.position, 0.8, ride.nextStop); }
      return { place: ride.stopped ? ride.nextStop : `Next: ${ride.nextStop}` };
    }
    chimedStop = -2;
    const due = trafficSystem.busesDue(p.position.x, p.position.z, 6);
    if (!due) return null;
    if (!due.length) return { lines: ['No more buses today'] };
    return { lines: due.map((d) => `${d.um ? d.name : d.short} · ${d.headsign} · ${d.secs < 30 ? 'Now' : d.secs < 3600 ? `${Math.max(1, Math.round(d.secs / 60))} min` : clock12(d.clock)}`) };
  }

  // Where you are: the place's name over its street corner, drawn as a pair of green street-name signs
  const roadNames = new Set(ROADS.map((r) => r.name));
  const placeNames = new Set(LANDMARKS.flatMap((l) => (l.art ? [l.name, l.short] : [l.name])));
  let locationText = '';
  const elViewHint = document.createElement('span');
  elViewHint.className = 'location-view';
  // (on a touch screen, with no button to name, the hint itself is pressed: "Tap to view")
  elViewHint.style.pointerEvents = 'auto';
  elViewHint.addEventListener('click', () => (championFlying ? endChampionFlyover() : startChampionFlyover()));
  function drawViewHint(on = input()) {
    const keys = on.kind === 'keyboard';
    const g = glyph(championFlying ? (keys ? 'Escape' : CHAMPION_CONTROLS.back) : (keys ? 'KeyT' : CHAMPION_CONTROLS.flyover));
    elViewHint.replaceChildren(g ? g : '', document.createTextNode(g ? (championFlying ? ' to go back' : ' to view') : (championFlying ? 'Tap to go back' : 'Tap to view')));
  }
  onInput((on) => drawViewHint(on));
  // `bus`: on a bus, the stop it makes next in place of the place's name ({ place }); at a stop's sign, the next buses
  // from it, a plain line each under the name ({ lines }: busLine)
  // A new place or corner shows once it has held for a moment (0.7 s), so passing a side street or the edge of a
  // park doesn't flick the signs back and forth; the first label, a teleport's arrival and the bus lines show at once
  let locationPending = null, locationPendingAt = 0;
  function renderLocation(label, bus = null) {
    const key = bus ? `${label}\n${bus.place || ''}\n${(bus.lines || []).join('\n')}` : label;
    if (!elLocation || key === locationText) { locationPending = null; return; }
    if (locationText && !bus && !arrival) {
      const now = performance.now();
      if (key !== locationPending) { locationPending = key; locationPendingAt = now; return; }
      if (now - locationPendingAt < 700) return;
    }
    locationPending = null;
    locationText = key;
    // what's shown already stays as it is; only what's new fades in (`fresh`)
    const shownPlace = elLocation.querySelector('.location-place')?.firstChild?.textContent || '';
    const shownSigns = new Set([...elLocation.querySelectorAll('.street-sign')].map((s) => s.textContent));
    let place = '';
    let streets = label;
    const split = label.indexOf(' · ');
    if (split >= 0) {
      place = label.slice(0, split);
      streets = label.slice(split + 3);
    } else if (placeNames.has(label) || (!label.includes(' & ') && !roadNames.has(label))) {
      place = label;
      streets = '';
    }
    if (bus?.place) place = bus.place;
    const nodes = [];
    // a landmark (a building, park, mural, sculpture or champion tree) can be flown round: "T to view" beside its name
    viewLandmark = null;
    if (place) {
      const at = controllerManager.getActiveEntity()?.position || cameraSystem.currentPos;
      let best = Infinity;
      for (const l of LANDMARKS) {
        if (l.name !== place && l.short !== place) continue;
        const d = (l.x - at.x) ** 2 + (l.z - at.z) ** 2;
        if (d < best) { best = d; viewLandmark = l; }
      }
    }
    if (place) {
      const el = document.createElement('div');
      el.className = 'location-place' + (place === shownPlace ? ' kept' : '');
      el.textContent = place;
      if (viewLandmark) { el.appendChild(elViewHint); drawViewHint(); }
      nodes.push(el);
    }
    for (const line of bus?.lines || []) {
      const el = document.createElement('div');
      el.className = 'location-bus';
      el.textContent = line;
      nodes.push(el);
    }
    if (streets) {
      const row = document.createElement('div');
      row.className = 'location-signs kept';
      if (streets.startsWith('near ')) {
        streets = streets.slice(5);
        const near = document.createElement('span');
        near.className = 'location-near';
        near.textContent = 'near';
        row.appendChild(near);
      }
      for (const name of streets.split(' & ')) {
        const sign = document.createElement('span');
        // (the Border to Border Trail's in a park sign's brown)
        sign.className = 'street-sign' + (name === B2B_NAME ? ' trail-sign' : '') + (shownSigns.has(name) ? '' : ' fresh');
        sign.textContent = name;
        row.appendChild(sign);
      }
      nodes.push(row);
    }
    elLocation.replaceChildren(...nodes);
  }

  // The vehicle's name over the speed
  function setDialName(label) {
    elMode.dataset.label = label;
    elMode.textContent = String(label || '');
    elMode.title = elMode.textContent;
  }

  // the landmark last teleported to, and where the player landed for it (the teleport buttons, below)
  let arrival = null;
  function teleportTo(x, z, heading = Math.PI, lookUp, confirmed = false) {
    clearRockPaperScissor();
    if (combat?.knockedOut) return controllerManager.getActiveEntity().position;
    combat?.cancelInput();
    if (basketball.active) basketball.quit();
    if (bankLobbies.get(0)) return null;
    if (!confirmed && !foodDelivery.confirmTeleport()) return null;
    const failedDeliveryRound = foodDelivery.failForTeleport();
    robbery.abandon(0);
    darts.close();
    racingZones?.forfeit('Teleporting forfeited the race.');
    // (the game's teleport, from the map, the menu or the search: a Night Run ends; its own start on the grid doesn't)
    if (!runPlacing && nightRun.active) nightRun.quit('Night Run ended · teleported');
    arrival = null;
    build.quit(); // (Build Mode ends with a teleport)
    endChampionFlyover();
    const destination = controllerManager.teleportActiveTo(x, z, heading);
    log(`[teleport] asked ${x.toFixed(1)}, ${z.toFixed(1)} → landed ${destination.x.toFixed(1)}, ${destination.z.toFixed(1)} as ${controllerManager.activeMode}`);
    touchControls.reset();
    gamepadControls.reset();
    const eagle = controllerManager.activeMode === 'eagle';
    const camera = eagle ? cameraSystem.activePresetId : 'chase';
    const zoom = cameraSystem.zoomMultiplier;
    cameraSystem.resetForTeleport();
    if (eagle) cameraSystem.zoomMultiplier = zoom;
    selectCamera(camera, true);
    // a tall landmark's viewpoint looks up at it, until the player moves off
    if (Number.isFinite(lookUp)) cameraSystem.lookUp = lookUp;
    // arrived: no GPS route left to follow
    if (!failedDeliveryRound) mapSystem.waypoint = null;
    return destination;
  }

  function suspendTravel(suspended) {
    controllerManager.resetInput();
    controllerManager.keysSuspended = suspended;
    touchControls.setEnabled(!suspended);
    gamepadControls.setEnabled(!suspended);
  }

  characterEditor.dialog.addEventListener('close', () => {
    controllerManager.keysSuspended = mapSystem.isFullMapOpen;
    touchControls.setEnabled(!mapSystem.isFullMapOpen);
    gamepadControls.reset();
  });
  characterEditor.onOpen = () => {
    golf.clearFastForwardHold();
    golf.clearLandingPreview();
    controllerManager.resetInput();
    controllerManager.keysSuspended = true;
    touchControls.setEnabled(false);
  };

  let mapOpenedAt = null; // when the full map last opened (the frame stops drawing the city under it)
  const mapSystem = new CityMapSystem({
    controllerManager,
    cameraSystem,
    trafficSystem,
    canOpen: () => !shrineTutorial?.active && shrineRestartDialog?.hidden !== false,
    allBlocks: cityBlocks.allBlocks,
    onToggle: (open) => {
      if (!open && hunt?.picking) hunt.stop();
      document.body.classList.toggle('delivery-map-open', open);
      if (open) for (const player of [0, 1]) clearBankAction(player);
      if (open && rockPaperScissor.round?.phase === 'playing') clearRockPaperScissor();
      mapOpenedAt = open ? performance.now() : null;
      basketball.cancelInput();
      suspendTravel(open);
      if (open) {
        cameraSystem.releaseMouseLook();
        combat?.cancelInput();
        updateDiagPrompt('');
        golf.clearFastForwardHold();
        golf.clearLandingPreview();
        document.getElementById('fullmap-search')?.focus();
      }
      const mapHint = document.getElementById('fullmap-hover-info');
      if (open && touchControls.available && mapHint) {
        mapHint.textContent = mapSystem.booberDestinationMode
          ? 'Tap a Downtown point to choose the Boober destination · Drag to pan · Use + / − to zoom'
          : 'Tap to teleport · Drag to pan · Use + / − to zoom';
      }
    },
    onTeleport: (x, z) => {
      if (hunt?.active || bankLobbies.get(0)) return false;
      const landmark = LANDMARKS.find((l) => l.art === 'golf' && l.x === x && l.z === z);
      const golfDestination = toGolfCourse(landmark);
      if (golfDestination) return golfDestination;
      const court = toBasketballCourt(x, z);
      if (court) return court;
      const fishingDestination = toFishingSpot(x, z);
      return fishingDestination === undefined ? teleportTo(x, z) : fishingDestination;
    },
    onBooberDestination: (destination) => {
      const p = controllerManager.entities.person;
      if (!p.booberRide) return { accepted: false, reason: 'Board the Boober before choosing a destination.' };
      const result = trafficSystem.setBooberDestination(p.booberRide, destination);
      if (!result.accepted) return result;
      const update = setBooberDestination(booberRideState, p, destination, performance.now());
      if (update.accepted) booberRideState = update.state;
      showNotice(`The Boober is heading to ${destination.name}`);
      return result;
    }
  });
  streetRace = new StreetRace({ scene, cm: controllerManager, findRoute, landmarks: LANDMARKS,
    // (a route's ends by their street, not the building beside it)
    placeName: (x, z) => getLocationLabel(x, z).split(' · ').pop(), groundHeight,
    notice: (t, secs) => showNotice(t, secs), chime: (pos) => { if (pos) audioSystem.cue('buschime', pos, 0.8); },
    map: mapSystem, traffic: trafficSystem, hud: document.querySelector('.hud-top-center'),
    onChange: () => renderControlHints(controllerManager.activeMode) });
  window.streetRace = streetRace; // (for a look from the console, as window.ufo)
  hunt = createItemHunt({ scene, roads: ROADS, groundHeight, map: mapSystem, cm: controllerManager,
    spawn(x, z) { selectMode('person'); teleportTo(x, z); } });
  mapSystem.hunt = hunt;
  const foamBlaster = new FoamBlaster({
    scene, controller: controllerManager, cameraSystem, canvas: renderer.domElement,
    selectCamera, notice: showNotice, blocked: () => mapSystem.isFullMapOpen || split.drawn,
    playingActivity: () => golf.active || fishing.active,
    onWalkChange: () => renderControlHints(controllerManager.activeMode),
    loadSurfaces: (x, z, reach) => {
      for (const dx of [-reach, reach]) for (const dz of [-reach, reach]) lawnsOf(lawnSquareKey(x + dx, z + dz));
    },
    ground: (x, z, y) => {
      const walk = controllerManager.getGroundHeight(x, z, 'person', y);
      const base = groundHeight(x, z);
      const square = loadedLawnSquares.get(lawnSquareKey(x, z));
      // Movement uses a slightly taller curb and treats some park lawns as bare ground.
      // Keep higher surfaces such as steps and ramps, and decks the ray is already below.
      if (walk < base - 0.01 || walk > base + TOWN_BOUNDS.sidewalkHeight + 0.01) return walk;
      if (square && inAny(square.paved, x, z)) return base + LIFT.yardPaving;
      if (square && inAny(square.lawns, x, z)) return base + LIFT.lawn;
      if (Math.abs(walk - base - TOWN_BOUNDS.sidewalkHeight) < 0.01) return base + LIFT.slab;
      return walk;
    },
  });

  const muralQuest = createMuralQuest({ controller: controllerManager, map: mapSystem, previews: muralsPart.made.previews });
  racingZones = new RacingZones({
    scene,
    controllerManager,
    ground: (x, z) => groundHeight(x, z),
    notice: showNotice,
    audio: audioSystem,
    roadNetwork: trafficSystem.network,
    resetCamera: () => cameraSystem.resetForTeleport(),
    modeChanged: (active) => trafficSystem.setRaceExclusion(active ? (x, z) => racingZones?.isOnTrack(x, z) : null)
  });
  mapSystem.raceRoute = null;
  mapSystem.raceRival = null;
  // the player's cash, the gun, and the ways of earning it (DESIGN.md)
  {
    const notice = (t, secs) => showNotice(t, secs);
    const cm = controllerManager, traffic = trafficSystem;
    money = createMoney({ scene, cm, camera: () => cameraSystem.camera });
    const resume = createResume();
    gun = createGun({ scene, cm, traffic, audio: audioSystem, notice });
    robPedestrian = createRobPedestrian({ cm, traffic, gun, money, resume, notice });
    robStore = createRobStore({ cm, traffic, gun, money, resume, notice });
    jobs = createJobs({ cm, traffic, gun, money, resume, notice,
      application: createJobApplication({ cm }), workShift: createWorkShift({ cm, cameraSystem }) });  }
  nightRun.mapSystem = mapSystem;

  function playerOnFoot() {
    const person = controllerManager.entities.person;
    return controllerManager.activeMode === 'person' && !person.onBus && !person.chute;
  }

  const featureGuide = setupFeatureGuide();
  // the Activities list closes as one of its items is picked (each item's own module starts it; one that opens a
  // card of its own, Item Hunt's or Mural Detective's, opens it on its own rather than nested in this list)
  const activitiesPopover = document.getElementById('activities-popover');
  activitiesPopover?.addEventListener('click', (e) => { if (e.target.closest('button')) activitiesPopover.hidePopover(); });
  // (the races with no button of their own elsewhere: the racetrack, and the campus time trials, whose start zone opens
  // their card as the player arrives in it on foot: racing-zones.js)
  activitiesPopover?.addEventListener('click', (e) => {
    const what = e.target.closest('[data-activity]')?.dataset.activity;
    if (what === 'track') { raceHere(); return; }
    if (what === 'monaco') { goToTrack(); return; }
    if (what === 'build') { if (controllerManager.activeMode !== 'person') travelBy('person'); toggleBuild(); return; }
    const course = what?.startsWith('trial-') && RACE_COURSES.find((c) => c.id === what.slice(6));
    if (!course || !foodDelivery.confirmTeleport()) return;
    selectMode('person');
    teleportTo(course.zone.x, course.zone.z, Math.PI, 0, true);
  });
  const landmarkWalk = new LandmarkWalk(LANDMARKS, TELEPORT_LOCATIONS);
  const darts = new ParachuteDarts(scene, controllerManager, (x, z, altitude, heading) => {
    const cm = controllerManager;
    if (golf.active) golf.quit();
    if (fishing.active) fishing.quit();
    selectMode('person');
    cm.standUp();
    cm.leaveSwing(false);
    cm.teleportActiveTo(x, z, heading);
    const person = cm.entities.person;
    person.position.set(x, altitude, z);
    person.chaseHeight = 19;
    touchControls.reset();
    gamepadControls.reset();
    cameraSystem.resetForTeleport();
    selectCamera('chase', true);
    const on = input();
    return { chute: cm.startChute(), jump: (on.kind === 'keyboard' ? label('Space', on) : label(BUTTON.A, on)) || 'Jump' };
  });
  const postcard = new PostcardChallenge(() => {
    selectMode('person');
    const { x, z, heading } = TELEPORT_LOCATIONS.graffiti;
    teleportTo(x, z, heading);
    selectCamera('pov', true);
  });
  const walkProgress = document.getElementById('hud-landmark-walk');
  const walkButton = document.getElementById('map-landmark-walk');
  const startHuntButton = document.getElementById('start-clue-hunt');
  const mapHuntButton = document.getElementById('map-clue-hunt');
  const clueActions = document.getElementById('clue-actions');
  function updateWalkHud() {
    const stop = landmarkWalk.target;
    walkProgress.hidden = !stop;
    startHuntButton.disabled = mapHuntButton.hidden = !!stop;
    clueActions.hidden = !landmarkWalk.searching;
    const instruction = landmarkWalk.searching ? stop.clue : stop && `${stop.instruction} on foot`;
    walkProgress.textContent = stop
      ? `${landmarkWalk.completed}/${landmarkWalk.stops.length} · ${instruction}` : '';
    // (the Clue Hunt is this walk's one mode now: the Walking tour is the game's tour)
    walkButton.hidden = !stop;
    mapHuntButton.hidden = !!stop;
    if (stop) walkButton.textContent = landmarkWalk.searching ? 'Show clue hint' : 'Route to next stop';
    else {
      const huntLabel = landmarkWalk.completed ? 'Replay clue hunt' : 'Start clue hunt';
      startHuntButton.querySelector('.pop-name').textContent = huntLabel;
      mapHuntButton.textContent = huntLabel;
    }
  }
  updateWalkHud();
  let walkWaypoint = null;
  function routeToWalkTarget() {
    const { x, z, name } = landmarkWalk.target;
    walkWaypoint = { x, z, name };
    mapSystem.waypoint = walkWaypoint;
    if (mapSystem.isFullMapOpen) mapSystem.renderFullMap();
  }
  function startLandmarkWalk(mode) {
    landmarkWalk.start(mode);
    updateWalkHud();
    routeToWalkTarget();
    // Touch and clean view hide the radar. Show the starting route on the full map there.
    if (!mapSystem.isFullMapOpen && (!mapSystem.miniCanvas?.clientWidth || document.body.classList.contains('hud-minimized'))) {
      mapSystem.toggleFullMap(true);
    }
  }
  startHuntButton.onclick = mapHuntButton.onclick = () => startLandmarkWalk('hunt');
  function showClueHint() {
    const { answer, name } = landmarkWalk.target;
    walkWaypoint = { x: answer.x, z: answer.z, name: `Clue at ${name}`, clueHint: true };
    mapSystem.waypoint = walkWaypoint;
    if (!mapSystem.isFullMapOpen) mapSystem.toggleFullMap(true);
    mapSystem.viewCenterX = answer.x;
    mapSystem.viewCenterZ = answer.z;
    mapSystem.viewZoom = 3;
    mapSystem.renderFullMap();
  }
  document.getElementById('hint-clue').onclick = showClueHint;
  walkButton.onclick = () => {
    if (landmarkWalk.searching) showClueHint();
    else if (landmarkWalk.active) routeToWalkTarget();
    else startLandmarkWalk('hunt');
  };
  function showQuestProgress(notice) {
    updateWalkHud();
    if (!mapSystem.waypoint || mapSystem.waypoint === walkWaypoint) {
      if (landmarkWalk.active && !landmarkWalk.searching) routeToWalkTarget();
      else mapSystem.waypoint = null;
    }
    showNotice(notice, landmarkWalk.searching ? 1.6 : 4, 'mission');
  }
  document.getElementById('check-clue').onclick = () => {
    if (!landmarkWalk.searching) return;
    const player = controllerManager.getActiveEntity();
    const onFoot = playerOnFoot();
    const notice = landmarkWalk.checkClue(player.position, onFoot);
    if (notice) showQuestProgress(notice);
    else showNotice(onFoot ? 'Keep looking. Try Hint to mark the spot.' : 'Check the clue on foot.');
  };
  missions = new MissionQuests({ scene, cm: controllerManager, mapSystem, notice: (t, secs) => showNotice(t, secs),
    // the interact key as the input in use draws it (a keyboard's F, a controller's X), and a tap on the prompt
    keyGlyph: () => {
      const on = input();
      if (on.kind === 'controller') return glyph(BUTTON.X, on);
      const k = document.createElement('kbd');
      k.textContent = label('KeyF', on);
      return k;
    },
    press: () => getInOrOut(),
    camera: () => cameraSystem.camera,
    audio: () => audioSystem,
    // a race (quest-race.js): into a car of its look on the grid, the car the player had before kept to give back
    takeCar: (look, x, z, heading) => {
      const was = { ...controllerManager.carLook };
      if (controllerManager.activeMode !== 'car') selectMode('car');
      controllerManager.restyleCar(look);
      teleportTo(x, z, heading);
      return was;
    },
    giveCar: (look) => controllerManager.restyleCar(look),
    policeHold: (on) => trafficSystem.setPoliceHold?.(on),
    wanted: () => trafficSystem.wantedStars ?? 0,
    onChange: () => { getInWords = getInNow(); renderControlHints(controllerManager.activeMode); touchControls.setGetOutWords(getInWords || 'Get in'); } });
  const combatHud = document.getElementById('combat-hud');
  const combatDamage = document.getElementById('combat-damage');
  const combatRating = document.getElementById('combat-rating');
  const combatCombo = document.getElementById('combat-combo');
  const combatKnockout = document.getElementById('combat-knockout');
  const combatHealth = document.getElementById('combat-health');
  const combatRegen = document.getElementById('combat-regen');
  const combatPending = document.getElementById('combat-pending');
  const combatTrial = document.getElementById('combat-trial');
  const combatStick = document.getElementById('combat-stick');
  const combatWeapon = document.getElementById('combat-weapon');
  const combatWeaponHint = document.getElementById('combat-weapon-hint');
  const shrinePrompt = document.getElementById('diag-shrine-prompt');
  const shrinePromptLabel = shrinePrompt.querySelector('span');
  const shrineStart = document.getElementById('shrine-trial-start');
  const shrineTint = document.getElementById('shrine-trial-tint');
  shrineRestartDialog = document.getElementById('shrine-restart-dialog');
  const shrineRestartOpen = document.getElementById('shrine-restart-open');
  const shrineRestartCancel = document.getElementById('shrine-restart-cancel');
  const shrineRestartConfirm = document.getElementById('shrine-restart-confirm');
  const combatCharge = document.getElementById('combat-charge');
  const combatChargeLabel = combatCharge.querySelector('span');
  const combatChargeMeter = combatCharge.querySelector('progress');
  const chargeHand = new THREE.Vector3();
  const combatPlayer = controllerManager.entities.person;
  const onFoot = () => controllerManager.activeMode === 'person' && !combatPlayer.onBus && !combatPlayer.chute && !combatPlayer.swimming;
  const canBeHit = () => onFoot() && !combatPlayer.fallen;
  const canFight = () => canBeHit() && !mapSystem.isFullMapOpen && !combatPlayer.sitting
    && !combatPlayer.swing && !combatPlayer.golf && !combatPlayer.fishing;
  const trialEffects = buildTrialEffects(scene);
  const combatEffects = createCombatEffects(scene, renderer.domElement, (npc) => combat.isOpponent(npc));
  let lowHealthOpacity = 0, shownWeapon = null;
  combat = createCombat({ player: () => combatPlayer, canFight, canBeHit, traffic: trafficSystem, trialEffects,
    onRating(value, level) {
      combatRating.textContent = value;
      combatRating.dataset.level = level;
      combatRating.classList.remove('flash');
      void combatRating.offsetWidth;
      combatRating.classList.add('flash');
    },
    onHit(x, y, z, damage) { audioSystem.cue('thud', { x, y: y + 0.9, z }, damage > 0 ? Math.min(0.65, 0.21 + damage / 80) : 0.18); },
    onEnemyDamage: combatEffects.damage,
    onSlamImpact(x, y, z, weapon, charge) {
      const floor = weapon === 'bat' ? y : controllerManager.getGroundHeight(x, z, 'person', y);
      combatEffects.slam(x, floor, z, weapon, charge);
      audioSystem.cue('thud', { x, y: floor, z }, 0.4 + charge * 0.2);
    },
    onGroundPound(x, y, z, radius) {
      combatEffects.groundImpact(x, y, z, radius, 0xff834f);
      audioSystem.cue('thud', { x, y, z }, radius > 3 ? 0.8 : 0.55);
    },
    onPlayerDamage(damage) {
      combatDamage.style.setProperty('--impact-opacity', Math.min(0.79, 0.37 + damage * 0.014));
      combatDamage.classList.remove('flash');
      void combatDamage.offsetWidth;
      combatDamage.classList.add('flash');
    },
    onTackleWindup() { showNotice('Guardian charging!', 1.35); },
    onPlayerDown(vx, vy, vz, knockedOut, getUpAfter, riseTime) {
      if (combatPlayer.sitting) controllerManager.standUp();
      if (combatPlayer.swing) controllerManager.leaveSwing(false);
      controllerManager.resetInput();
      controllerManager.knockDown(vx, vy, vz, 0.28, 1.3, trafficSystem.combatFallClear);
      combatPlayer.fallen.combat = true;
      combatPlayer.fallen.combatGetUpAfter = getUpAfter;
      combatPlayer.fallen.combatRiseTime = riseTime;
      combatPlayer.fallen.wait = knockedOut ? 3 : getUpAfter ? 0 : 0.12;
    },
    onRespawn() {
      const p = combatPlayer.position, heading = combatPlayer.heading;
      const cm = controllerManager;
      resetSprint(combatPlayer);
      let point = null;
      for (let radius = 16; radius <= 40 && !point; radius += 8) {
        for (let i = 0; i < 12 && !point; i++) {
          const angle = heading + Math.PI + i * Math.PI / 6;
          const x = p.x + Math.sin(angle) * radius, z = p.z + Math.cos(angle) * radius;
          if (cm.isPointOnSidewalk(x, z) && riverDepth(x, z) < 0.1) point = { x, z };
        }
      }
      const destination = point ?? TELEPORT_LOCATIONS.diag;
      if (mapSystem.isFullMapOpen) mapSystem.toggleFullMap(false);
      combatPlayer.swimming = false;
      teleportTo(destination.x, destination.z, heading);
      combatRating.classList.remove('flash');
      combatDamage.classList.remove('flash');
    },
    onHud({ hp, max, opponents, pending, knockout, regenBoosted, chargeKind, charge, swordComboHits }) {
      const tint = knockout ? 0 : Math.max(0, 1 - hp / (max * 0.3)) * 0.32;
      if (tint !== lowHealthOpacity) {
        lowHealthOpacity = tint;
        combatDamage.style.setProperty('--low-health-opacity', tint);
      }
      if (combatKnockout.hidden === knockout) combatKnockout.hidden = !knockout;
      const comboText = swordComboHits > 1 && !knockout && !mapSystem.isFullMapOpen ? `Combo x${swordComboHits}` : '';
      if (combatCombo.textContent !== comboText) {
        combatCombo.textContent = comboText;
        combatCombo.classList.remove('pop');
        if (comboText) {
          void combatCombo.offsetWidth;
          combatCombo.classList.add('pop');
        }
      }
      const trialStatus = shrineTrial?.status ?? '';
      combatTrial.hidden = !trialStatus;
      const weapon = shrineTrial?.weapon ?? null;
      if (shownWeapon !== weapon) {
        shownWeapon = weapon;
        combatStick.hidden = !weapon;
        if (weapon) {
          combatWeapon.textContent = TRIAL_WEAPONS[weapon].name;
          combatWeaponHint.textContent = TRIAL_WEAPONS[weapon].hint;
        }
        renderControlHints(controllerManager.activeMode);
      }
      const show = shrineTutorial?.active ? !!chargeKind
        : !knockout && !mapSystem.isFullMapOpen && (opponents.size > 0 || pending > 0 || hp < max || regenBoosted || !!chargeKind || !!trialStatus);
      if (combatHud.hidden === show) combatHud.hidden = !show;
      if (Number(combatHealth.max) !== max) combatHealth.max = max;
      if (!show) return;
      const health = Math.ceil(hp);
      if (combatHealth.value !== health) combatHealth.value = health;
      if (combatRegen.hidden === regenBoosted) combatRegen.hidden = !regenBoosted;
      if (combatTrial.textContent !== trialStatus) combatTrial.textContent = trialStatus;
      combatPending.hidden = !pending;
      combatCharge.hidden = !chargeKind;
      if (chargeKind) {
        const percent = Math.floor(charge * 100);
        const chargeName = TRIAL_WEAPONS[chargeKind]?.name ?? (chargeKind === 'punch' ? 'Punch' : 'Kick');
        const label = percent === 100 ? 'Release!' : `${chargeName} charge`;
        if (combatChargeMeter.value !== percent) combatChargeMeter.value = percent;
        if (combatChargeLabel.textContent !== label) combatChargeLabel.textContent = label;
      }
    } });
  const shrineGround = (x, z) => controllerManager.getGroundHeight(x, z, 'person');
  const shrineAt = { ...DIAG_SHRINE_SITE, y: shrineGround(DIAG_SHRINE_SITE.x, DIAG_SHRINE_SITE.z) };
  const shrine = buildDiagShrine(scene, shrineAt, shrineGround);
  const trialStick = buildTrialStick(scene);
  const trialPotions = buildTrialPotions(scene);
  dynamicRoots.push(shrine.root, trialStick.root, trialPotions.root, trialEffects.root, combatEffects.root);
  addColliders([shrine.collider]);
  const oldCheckpoint = load('diagShrineCheckpoint');
  const shrineProgress = load('diagShrineProgress') ?? {
    nextWave: load('diagShrineNextWave') ?? (oldCheckpoint === 3 || oldCheckpoint === 6 ? oldCheckpoint + 1 : 1),
    bestCleared: load('diagShrineBestCleared')
  };
  shrineTrial = createShrineTrial({ at: shrineAt, player: () => combatPlayer.position, combat,
    findGround: shrineGround, spawnClear: trafficSystem.trialSpawnClear, potions: trialPotions,
    notice: (text, seconds) => showNotice(text, seconds, 'shrine'),
    savedNextWave: shrineProgress.nextWave, savedBestCleared: shrineProgress.bestCleared,
    saveProgress: (progress) => save('diagShrineProgress', progress) });
  mapSystem.shrine = { ...shrineAt, radius: DIAG_SHRINE_RANGE, trial: shrineTrial };
  const completedPractice = load('diagShrineTutorialComplete') === true;
  if (!completedPractice && shrineTrial.bestCleared > 0) save('diagShrineTutorialComplete', true);
  shrineTutorial = createShrineTutorial({
    completed: completedPractice || shrineTrial.bestCleared > 0,
    view: document.getElementById('shrine-tutorial'), combat,
    onComplete() {
      save('diagShrineTutorialComplete', true);
      controllerManager.resetInput();
      shrineTrial.start();
    }
  });
  const canUseShrine = () => !shrineTutorial.active && canFight() && shrineTrial.near();
  const canRestartShrine = () => canUseShrine() && (shrineTrial.active || shrineTrial.bestCleared > 0);
  function enterShrineTrial() {
    if (!canUseShrine() || shrineTrial.active) return;
    if (shrineTutorial.start()) {
      closePopovers();
      endChampionFlyover();
      if (!cameraSystem.canAimOnFoot()) selectCamera('chase', true);
      controllerManager.resetInput();
      shrinePrompt.hidden = true;
    } else shrineTrial.start();
  }

  function openShrineRestart() {
    if (!canRestartShrine()) return;
    closePopovers();
    endChampionFlyover();
    cameraSystem.releaseMouseLook();
    controllerManager.resetInput();
    combat.cancelInput();
    shrinePrompt.hidden = true;
    shrineRestartDialog.hidden = false;
    shrineRestartCancel.focus();
  }

  function closeShrineRestart() {
    if (!shrineRestartDialog || shrineRestartDialog.hidden) return;
    if (shrineRestartDialog.contains(document.activeElement)) document.activeElement.blur();
    shrineRestartDialog.hidden = true;
    controllerManager.resetInput();
  }

  shrineRestartOpen.addEventListener('click', openShrineRestart);
  shrineRestartCancel.addEventListener('click', closeShrineRestart);
  shrineRestartConfirm.addEventListener('click', () => {
    if (shrineRestartDialog.hidden) return;
    closeShrineRestart();
    if (canRestartShrine()) shrineTrial.restart();
  });
  shrineRestartDialog.addEventListener('click', (e) => {
    if (e.target === shrineRestartDialog) closeShrineRestart();
  });
  // the road work on the maps: the middle of each closed block
  // bike racks and bus stops, as small dots once zoomed in (city-map.js drawSpots)
  mapSystem.backpackQuest = quest;
  mapSystem.workSites = (roadWork?.closures || []).map((e) => ({ x: e.sx + e.dx * e.len / 2, z: e.sz + e.dz * e.len / 2 }));

  // Kerrytown Night Run from the Teleport menu: into the car (the player's own sports car: whatever plain car they had is
  // left as Reset leaves it), then the run puts it on the grid and counts down. Not with two players, on a bus, or in
  // something that has its own way of being left (a train, a work machine, a special vehicle, a semi, a trailer)
  function launchNightRun(id = 'full', mode = 'race') {
    const cm = controllerManager, car = cm.entities.car;
    if (split.on) { showNotice('Kerrytown Night Run is for one player', 3); return; }
    if (cm.entities.person.onBus) { showNotice('Get off the bus first', 2.5); return; }
    if (car.train || car.machine || car.special || car.rig === 'semi' || car.trailer || car.lifted) {
      showNotice('Night Run is in your own car: leave this one first', 3);
      return;
    }
    if (cm.activeMode !== 'car') travelBy('car');
    if (cm.activeMode !== 'car') return;
    if (cm.carLook.kind !== RUN_CAR.kind || cm.carLook.hex !== RUN_CAR.hex) { cm.restyleCar({ ...RUN_CAR }); log('[nightrun] into the sports car'); }
    nightRun.launch(id, mode);
  }

  const foodDeliveryHighlight = new FoodDeliveryHighlight({ scene,
    colliders: [...cityBlocks.colliders, ...landmarkColliders], shopBays: shopBays(), groundHeight });
  const foodDelivery = new FoodDelivery({
    restaurants: deliveryRestaurants(GEO.signs, (i) => SHOP_TYPES[signType(i)], signPlace, inTown),
    loadAddresses: () => loadDeliveryAddresses(asset, inTown),
    deliveryArea: (address) => foodDeliveryHighlight.deliveryArea(address),
    confirmTeleport: (message) => window.confirm(message),
    position: () => controllerManager.getActiveEntity().position,
    canInteract: () => {
      const p = controllerManager.entities.person;
      return controllerManager.activeMode === 'person' && !p.fallen && !p.chute && !p.sitting
        && !p.swing && !p.onBus && !p.riding && !golf.active && !fishing.active;
    },
    map: mapSystem,
    notice: (t, secs) => showNotice(t, secs),
    pay: (n, why) => money?.pay(n, why),
    onChange: () => {
      foodDeliveryHighlight.update(foodDelivery.targetStatus());
      getInWords = getInNow();
      renderControlHints(controllerManager.activeMode);
      touchControls.setGetOutWords(controllerManager.activeMode === 'person' ? getInWords || 'Get in' : 'Get out');
    }
  });
  const foodDeliveryHud = deliveryHud(foodDelivery, document.getElementById('food-delivery'));
  // The phone (P, or the A2 Eats chip at the bottom right) holds A2 Eats, the one delivery job: open while a shift
  // runs (after a reload too), put away otherwise until asked for
  const phoneCard = document.getElementById('food-delivery');
  const phoneChip = document.getElementById('delivery-toggle');
  let phoneOpen = false;
  function togglePhone(open = !phoneOpen) {
    phoneOpen = open;
    phoneCard.hidden = !open;
    phoneChip?.setAttribute('aria-expanded', String(open));
  }
  phoneChip?.addEventListener('click', () => togglePhone());
  togglePhone(foodDelivery.state !== 'idle');

  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', '3D Interactive Go To Ann Arbor Viewport');

  controllerManager.campusProgress = campusProgress;
  const skillStops = [...workouts, ...classes, ...nightlife].map(stop => ({
    ...stop, y: controllerManager.getGroundHeight(stop.x, stop.z, 'person', -Infinity)
  }));
  const campusUI = createCampusUI({
    progress: campusProgress, activities: skillStops,
    hour: () => townTime(lightingSystem.activePresetId).hour,
    soundOn: () => audioSystem.enabled,
    setModal(open) {
      controllerManager.resetInput();
      controllerManager.keysSuspended = open;
      touchControls.setEnabled(!open);
      gamepadControls.setEnabled(!open);
    },
    route(stop) {
      mapSystem.waypoint = { x: stop.x, z: stop.z, name: stop.name };
      mapSystem.toggleFullMap(true);
    },
    visit(stop) {
      if (controllerManager.activeMode !== 'person') selectMode('person');
      teleportTo(stop.x, stop.z);
    },
    syncPins(stops) {
      for (const stop of stops) {
        const id = 'campus-' + stop.id;
        if (LANDMARKS.some(pin => pin.id === id)) continue;
        LANDMARKS.push({ id, x: stop.x, z: stop.z, name: stop.name, short: stop.name });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 32),
          new THREE.MeshBasicMaterial({ color: 0xffcb39, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(stop.x, stop.y + 0.04, stop.z);
        scene.add(ring);
      }
      mapSystem.placeList = null;
      mapSystem.fullStaticKey = '';
    }
  });
  function campusStop() {
    const cm = controllerManager;
    return skillStops.find(stop => (!stop.requires || campusProgress.has(stop.requires)) &&
      inTrainingRange(cm.activeMode, cm.entities.person, stop, stop.y));
  }
  document.getElementById('btn-campus').onclick = () => campusUI.tree();
  // a fishing spot gone to from the map (its sign, or found by name): on foot, on the spot, facing its water
  function toBasketballCourt(x, z) {
    const c = basketball.courts.find(c => Math.hypot(c.cx - x, c.cz - z) < 1);
    if (!c) return null;
    selectMode('person');
    return teleportTo(c.cx, c.cz, Math.atan2(c.hoops[0].x - c.cx, c.hoops[0].z - c.cz), 0);
  }

  function toFishingSpot(x, z) {
    const s = fishing.spotsHere().find((o) => Math.hypot(o.x - x, o.z - z) < 1);
    if (!s || controllerManager.activeMode === 'eagle') return undefined;
    if (!foodDelivery.confirmTeleport()) return null;
    if (controllerManager.activeMode !== 'person') selectMode('person');
    return teleportTo(s.x, s.z, Math.atan2(Math.cos(s.faceA), Math.sin(s.faceA)), 0, true);
  }

  // The campus walking tour (walking-tour.js, its stops in tour-stops.js): the Tour button starts it, the player walks
  // the stops in order on foot, and a card at each tells its story. While a card's open the player's held still the way
  // the full map holds them (and the map's toolbar popovers close)
  {
    const backdrop = document.getElementById('tour-backdrop');
    const cardStep = backdrop.querySelector('.tour-card-step');
    const cardTitle = document.getElementById('tour-card-title');
    const cardText = backdrop.querySelector('.tour-card-text');
    const cardButton = document.getElementById('tour-card-continue');
    const skipButton = document.getElementById('tour-card-skip');
    const tourLine = document.getElementById('hud-tour-line');
    const tourButton = document.getElementById('btn-walk-tour');
    let lineShown = null;
    tour = new CampusTour({
      stops: WALK_TOUR_STOPS, start: WALK_TOUR_START, doneCard: WALK_DONE_CARD, cm: controllerManager,
      teleport: (x, z, heading) => teleportTo(x, z, heading, 0),
      // on foot as the Teleport menu does it for its on-foot places; a bus rider gets off first
      toFoot: () => {
        if (controllerManager.entities.person.onBus) { showNotice('Get off the bus first'); return false; }
        if (golf.active) golf.quit();
        if (fishing.active) fishing.quit();
        if (controllerManager.activeMode !== 'person') selectMode('person');
        return true;
      },
      waypoint: { get: () => mapSystem.waypoint, set: (w) => { mapSystem.waypoint = w; } },
      // (the same four as the full map's onToggle)
      freezeInput: (on) => {
        if (on) closePopovers();
        controllerManager.resetInput();
        controllerManager.keysSuspended = on;
        touchControls.setEnabled(!on);
        gamepadControls.setEnabled(!on);
      },
      ui: {
        showCard: (step, title, text, buttonText, secondText) => {
          cardStep.textContent = step;
          cardTitle.textContent = title;
          cardText.textContent = text;
          cardButton.textContent = buttonText;
          skipButton.textContent = secondText || '';
          skipButton.hidden = !secondText;
          backdrop.hidden = false;
          cardButton.focus({ preventScroll: true });
        },
        hideCard: () => { backdrop.hidden = true; cardButton.blur(); },
        // (written only when it changes: it's set each frame)
        line: (text) => {
          if (text === lineShown) return;
          lineShown = text;
          tourLine.textContent = text;
          tourLine.hidden = !text;
        },
        button: (label, done) => {
          tourButton.querySelector('.act-label').textContent = label;
          const name = done ? `${label} (walked)` : label;
          tourButton.title = name;
          tourButton.setAttribute('aria-label', name);
          tourButton.querySelector('.tour-done').hidden = !done;
        }
      },
      save, load
    });
    tour.restore();
    tourButton.addEventListener('click', () => tour.toggle());
    cardButton.addEventListener('click', () => tour.continue());
    skipButton.addEventListener('click', () => tour.dismiss());
  }

  function toGolfCourse(landmark) {
    if (!landmark) return null;
    const hole = golf.firstTee(landmark.name);
    if (!hole) return null;
    if (golf.active) golf.quit();
    if (fishing.active) fishing.quit();
    if (controllerManager.activeMode !== 'person') selectMode('person');
    const [x, z, nextX, nextZ] = hole.line;
    const at = teleportTo(x, z, Math.atan2(nextX - x, nextZ - z), 0);
    arrival = { id: landmark.id, x: at.x, z: at.z };
    return at;
  }

  teleportButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      if (hunt.active || hunt.picking) return;
      if (bankLobbies.get(0)) return;
      const key = btn.getAttribute('data-teleport');
      // (the event's three: the race with rivals, the time attack against the ghost, the sprint)
      const nightEvent = { nightrun: ['full', 'race'], 'nightrun-attack': ['full', 'attack'], 'nightrun-sprint': ['sprint', 'attack'] }[key];
      if (nightEvent) { closePopovers(); launchNightRun(...nightEvent); return; }
      const loc = key === 'diag-guide' ? { ...SCENIC_STARTS.person, foot: true } : TELEPORT_LOCATIONS[key];
      if (loc && !toGolfCourse(LANDMARKS.find((l) => l.id === key && l.art === 'golf'))) {
        if (!foodDelivery.confirmTeleport()) { event.preventDefault(); return; }
        // a place to arrive at on foot (the Cube, to push it)
        if (loc.foot && !['person', 'eagle'].includes(controllerManager.activeMode)) selectMode('person');
        // a trail to ride (the Border to Border Trail): on the bike
        if (loc.bike && !['cyclist', 'eagle'].includes(controllerManager.activeMode)) selectMode('cyclist');
        const at = teleportTo(loc.x, loc.z, loc.heading, loc.lookUp, true);
        // the place label names the landmark arrived at while the player stays at its viewpoint (city-config.js)
        if (LANDMARKS.some((l) => l.id === key)) arrival = { id: key, x: at.x, z: at.z };
      }
      closePopovers();
    });
  });


  const openMapBtn = document.getElementById('btn-open-map');
  if (openMapBtn) openMapBtn.addEventListener('click', () => mapSystem.toggleFullMap(true));

  if (hudToggleBtn) {
    hudToggleBtn.addEventListener('click', () => {
      document.body.classList.remove('touch-quest-hud');
      document.body.classList.toggle('hud-minimized');
      const isMin = document.body.classList.contains('hud-minimized');
      hudToggleBtn.setAttribute('aria-pressed', String(isMin));
      hudToggleBtn.setAttribute('aria-label', isMin ? 'Show HUD' : 'Hide HUD');
      hudToggleBtn.title = isMin ? 'Show the HUD [H]' : 'Clean view: hide the HUD [H]';
      if (isMin) {
        closePopovers();
        renderer.domElement.focus();
      }
      // closed or opened, by the player or for a touch screen: it stays as it is now
      hudChosen = true;
    });
    cleanViewOnTouch();
  }

  const diagDialog = document.getElementById('diag-dialog');
  const diagTitle = document.getElementById('diag-dialog-title');
  const diagCopy = document.getElementById('diag-dialog-copy');
  const diagPrompt = document.getElementById('diag-prompt');
  const diagPromptKey = document.getElementById('diag-prompt-key');
  const diagPromptLabel = document.getElementById('diag-prompt-label');
  // the Diag guide's word (diag-postcard.js); what the player carries is in the one inventory (side-quests.js, I)
  function openDiagDialog() {
    if (diagDialog.open || mapSystem.isFullMapOpen) return;
    diagTitle.textContent = 'Diag guide';
    diagCopy.hidden = false;
    diagCopy.textContent = 'Follow Ingalls Mall north from the Diag to see Burton Memorial Tower and Hill Auditorium.';
    closePopovers();
    updateDiagPrompt('');
    suspendTravel(true);
    diagDialog.showModal();
  }

  function updateDiagPrompt(action) {
    const show = (action === TALK || action === PICK_UP) && !diagDialog.open && !mapSystem.isFullMapOpen;
    diagPrompt.hidden = !show;
    if (!show) return;
    const keyboard = input().kind !== 'controller';
    const key = keyboard ? 'F' : label(BUTTON.X, input());
    if (diagPromptKey.textContent !== key) diagPromptKey.textContent = key;
    if (diagPromptLabel.textContent !== action) diagPromptLabel.textContent = action;
  }

  document.getElementById('btn-diag-inventory').addEventListener('click', () => sideQuests.toggleBag());
  diagPrompt.addEventListener('click', () => {
    if (diag.actionAt(controllerManager.entities.person)) getInOrOut();
  });
  diagDialog.addEventListener('close', () => suspendTravel(mapSystem.isFullMapOpen));
  window.addEventListener('keydown', (e) => {
    if (!diagDialog.open) return;
    e.stopImmediatePropagation();
  }, true);

  // Global keyboard shortcuts for modes (1-5), firetruck (6), getting in and out (F), cameras (V / 7-0), and HUD (H)
  window.addEventListener('keydown', (e) => {
    // (with the full map over the city its keys are the map's; a held key's repeats and Cmd, Ctrl or Option with a key
    // are left alone, so holding V doesn't race through the cameras or Cmd+1 change vehicle)
    if ((characterEditor.dialog.open || golf.active) && !e.isTrusted && e.key === 'Enter') {
      e.preventDefault();
      return;
    }
      // (nor while a card is up over the city that has the keys: the job application, job-application.js)
      if (characterEditor.dialog.open || golf.dialog.open || isTypingInField(e) || controllerManager.keysSuspended || e.repeat || e.metaKey || e.ctrlKey || e.altKey || combat.knockedOut) return;
    if (!shrineRestartDialog.hidden) {
      if (e.code === 'Escape' || e.code === 'KeyO') closeShrineRestart();
      else if (e.code === 'Tab') {
        (document.activeElement === shrineRestartCancel ? shrineRestartConfirm : shrineRestartCancel).focus();
      } else return;
      e.preventDefault();
      return;
    }
    if (shrineTutorial.active) {
      if (e.code === 'KeyU') shrineTutorial.switchWeapon();
      if (e.code === 'Escape') shrineTutorial.cancel();
      if (e.code === 'Space') e.preventDefault();
      return;
    }
      if (e.code === 'KeyK' && !missions?.fighting) {
        toggleCaptions();
        return;
      }
      if (mapSystem.isFullMapOpen) return;
    if (golf.active && ['Space', 'KeyE'].includes(e.code) &&
        !(e.code === 'Space' && e.target.closest?.('button, summary'))) {
      e.preventDefault();
      if (e.isTrusted) golf.activateSwing(e.timeStamp);
      return;
    }
    if (golf.keyboardShortcut(e.code)) { e.preventDefault(); return; }
      // (a Night Run's reveal: any key goes straight to the grid; Y does only that)
      if (nightRun.phase === 'reveal' && e.code !== 'KeyF' && nightRun.skipReveal() && e.code === 'KeyY') return;
    // One key, one job. The merged student features (student-features) each brought their own keys and many collided;
    // where two still share a key it is by context: Y and U are the squirrel's while one is out, U is the shrine's
    // near the Diag shrine, E works the bank door before the gun.
    const onFoot = controllerManager.activeMode === 'person';
    switch (e.code) {
      case 'KeyP':
        if (!offer.open) togglePhone();
        break;
      case 'Digit1':
        travelBy('person');
        break;
      case 'Digit2':
        travelBy('car');
        break;
      case 'Digit3':
        travelBy('cyclist');
        break;
      case 'Digit4':
        travelBy('helicopter');
        break;
      case 'Digit5':
        travelBy('kayak');
        break;
      case 'Digit6':
        spawnFiretruck();
        break;
      case 'Backquote':
        travelBy('eagle');
        break;
      // Y: the squirrel eats an acorn; in a Night Run, run it again; otherwise the racetrack
      case 'KeyY':
        if (acorns.active) acorns.eat();
        // (Build Mode is started from Activities; Y leaves it, as its hints say)
        else if (build.active) toggleBuild();
        else if (nightRun.active) { if (!nightRun.skipReveal()) nightRun.retry(); }
        else travelBy('track');
        break;
      case 'KeyT':
        if (racetrack.active) backOnTrack();
        break;
      // U: the squirrel buries or digs up an acorn; at the Diag shrine, its trial; otherwise the Character menu
      case 'KeyU':
        if (acorns.active) acorns.buryOrDig();
        else if (onFoot && (shrineTrial.active || canUseShrine())) { if (!shrineTrial.cycleWeapon()) enterShrineTrial(); }
        else document.getElementById('btn-character')?.click();
        break;
      case 'Digit7':
        selectCamera('chase', true);
        break;
      case 'Digit8':
        selectCamera('action', true);
        break;
      case 'Digit9':
        selectCamera(controllerManager.activeMode === 'eagle' ? 'eagleEyes' : 'pov', true);
        break;
      case 'Digit0':
        selectCamera('mainStreet', true);
        break;
      // E: the bank's door and safe first (bank-robbery.js), else on foot the gun (gun.js), or a shift's work (jobs.js)
      case 'KeyE':
        if (handleBankAction(0, 'press')) { e.preventDefault(); break; }
        if (onFoot && !gun?.fire()) jobs?.toggle();
        break;
      case 'KeyF':
        getInOrOut(false);
        break;
      case 'Comma':
        if (onFoot) {
          const c = controllerManager.nextCharacter();
          showNotice(`${c.name}: ${c.help}`, 4);
          syncCharacter();
        }
        break;
      case 'KeyZ':
        controllerManager.shootTongue();
        break;
      case 'Period':
        ufo.summon();
        break;
      case 'KeyV':
        cycleCamera(e.shiftKey ? -1 : 1);
        break;
      case 'KeyH':
        if (hudToggleBtn) hudToggleBtn.click();
        break;
      case 'KeyN':
        audioSystem.setEnabled(!audioSystem.enabled);
        break;
      case 'KeyC':
        if (onFoot && !controllerManager.entities.person.flying) foamBlaster.toggle();
        break;
      case 'Slash':
        foamBlaster.fire();
        break;
      case 'KeyR':
        if (paintball.phase === 'result' && paintball.players.has(controllerManager)) paintball.rematch();
        else if (foamBlaster.reload()) break;
        carRadio.tune(e.shiftKey ? -1 : 1);
        break;
      case 'KeyB':
        if (onFoot) {
          if (!combatPlayer.rig.trialWeapon) combat.block(true);
        } else audioSystem.honk(controllerManager.getActiveEntity());
        break;
      case 'KeyG': {
        if (golf.active) { golf.quit(); break; }
        const p = controllerManager.entities.person;
        if (onFoot && !p.sitting && !p.swing && !p.fallen && !p.chute &&
            !p.onBus && !fishing.active) {
          const tee = teeToPlay(p);
          if (tee >= 0) { golf.teeMenu(tee); break; }
        }
        towHold.key = true;
        if (detachBoat()) towHold.done = true;
        break;
      }
      case 'KeyL':
        toggleSiren();
        break;
      case 'KeyQ':
        if (onFoot && !controllerManager.entities.person.flying) gun?.toggle();
        break;
      // O: a fight (combat.js), or at the shrine the trial's restart
      case 'KeyO':
        if (canRestartShrine()) openShrineRestart();
        else combat.instigate();
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyG') towHold.key = false;
    if (e.code === 'KeyB' && !combatPlayer.rig.trialWeapon) combat.block(false);
    if (e.code === 'KeyE') handleBankAction(0, 'release');
    if (e.code === 'KeyF') golf.clearFastForwardHold();
    if (e.code === 'KeyP') golf.clearLandingPreviewKey();
  });
  function releaseGolfControls() {
    golf.clearFastForwardHold();
    golf.clearLandingPreview();
    golf.cancelSwing();
  }
  const cancelBankActions = () => { for (const player of [0, 1]) clearBankAction(player); };
  window.addEventListener('blur', () => { cancelBankActions(); releaseGolfControls(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelBankActions(); releaseGolfControls(); } });
  cameraSystem.onMouseButton = (e, down) => {
    if (e.button !== 0 && e.button !== 2) return;
    if (e.metaKey || e.ctrlKey || e.altKey) {
      if (!down) combat.cancelInput();
      return;
    }
    if (down && !canFight()) return;
    if (down) e.preventDefault();
    if (e.button === 2 && combatPlayer.rig.trialWeapon) {
      combat.block(down);
      return;
    }
    const kind = e.button === 0 ? 'punch' : 'kick';
    if (down) combat.pressAttack(kind);
    else combat.releaseAttack(kind);
  };
  window.addEventListener('blur', () => { towHold.key = towHold.pad = towHold.touch = false; combat.cancelInput(); });
  window.addEventListener('resize', () => {
    placeModeIndicator();
    fitHints();
    if (mapSystem.isFullMapOpen) {
      mapSystem.resizeFullCanvas();
      mapSystem.renderFullMap();
    }
  });

  // Initialize the UI and chase camera around the restored player, or the default taxi on a first visit.
  selectMode(controllerManager.activeMode);
  // The HUD names what the player is holding, and changes as soon as they pick up something else.
  onInput((on) => {
    if (on.kind !== 'keyboard') cameraSystem.releaseMouseLook();
    relabelKeys(on);
    renderControlHints(controllerManager.activeMode, on);
    touchControls.updateAvailability();
    placeModeIndicator();
  });
  selectCamera('chase', true);
  if (savedEagle) startEagle(savedEagle);
  // Lamp: Ann Arbor's weather now (weather.js), on the "Now" sky and falling around the camera; asked for again every
  // 15 minutes by the clock (not of play: after the lid's been shut or the page hidden, at once on its first frame back)
  let weatherAskedAt = -Infinity;
  const askWeather = () => {
    weatherAskedAt = Date.now();
    fetchWeather().then((w) => {
      lightingSystem.weather = w;
      log(`[weather] ${w.live ? 'Ann Arbor now' : 'offline, so'}: ${w.text}${w.tempF != null ? `, ${w.tempF}°F` : ''}`);
      if (lightingSystem.activePresetId === 'now') selectTime('now');
    });
    // the Huron's flow at the USGS gauge, which the kayak's current follows
    // PFAS in the Huron by town, from the state's sampling: how much foam drifts on it
    fetchRiverPfas().then((r) => {
      waterDisturb.pfas.value = r.foam;
      log(`[pfas] ${r.live ? 'state data' : 'offline, so the last known reading'}: PFOS ${r.detected ? r.ppt : `under ${r.ppt * 2}`} ppt at ${r.site} (${r.date}), foam ${r.foam.toFixed(2)}`);
    });
    fetchRiverFlow().then((r) => {
      controllerManager.riverScale = r.scale;
      log(`[river] ${r.live ? `Huron at Ann Arbor now: ${Math.round(r.cfs)} cubic feet a second` : 'offline, so its usual flow'}, current ×${r.scale.toFixed(2)}`);
    });
  };
  selectTime('now');
  // the web fonts change the buttons' widths once they arrive
  if (document.fonts) document.fonts.ready.then(placeModeIndicator);
  markInit('ui');

  // Compile shaders behind the loading screen. Overlapping compileAsync() jobs keep compilation moving
  // while individual jobs yield to the browser.
  const COMPILE_POOL = 16;
  const nextTask = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((resolve) => setTimeout(resolve, 0)));
  async function precompileShaders() {
    await showLoadingStage('Preparing reflections and bloom...');
    // An empty frame first: it sets up the post-processing chain, which configures the scene pass's render target
    // (MSAA samples, depth format), so the pipelines compiled below are the very ones the scene pass asks for
    scene.visible = false;
    renderPipeline.render();
    scene.visible = true;
    markInit('postFX');

    // Every visible object with frustum culling off (like the warm-up frame, see the loop). Plain meshes that share
    // a material share its shader, so one job compiles them in turn (the first build serves the rest); every
    // instanced mesh gets a build of its own unless its chunks share a pipeline
    const culled = [];
    const jobs = [];
    const jobByMaterial = new Map();
    const pipelines = new Set();
    scene.traverseVisible((o) => {
      if (o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
      if (!o.isMesh && !o.isLine && !o.isPoints && !o.isSprite) return;
      // Use the first visible chunk: the original representative may be in an inactive tree cell. Shadow stand-ins
      // only draw in the shadow maps (the warm-up frame compiles those).
      if (o.userData.shadowProxy) return;
      const pipeline = o.userData.sharesPipelineWith || o;
      if (pipelines.has(pipeline)) return;
      pipelines.add(pipeline);
      if (o.isInstancedMesh || Array.isArray(o.material)) {
        jobs.push([o]);
        return;
      }
      let job = jobByMaterial.get(o.material);
      if (!job) {
        job = [];
        jobByMaterial.set(o.material, job);
        jobs.push(job);
      }
      job.push(o);
    });

    // On an Xbox, or without shadows (a phone), and with no warm-up frame there, only what's within
    // LATER_BEYOND of where the player starts is compiled behind the loading screen; the rest compiles while they play,
    // a few at a time, well before they get there. ANGLE on the Xbox makes each shader slowly, and most are far off.
    const later = [];
    if (!QUALITY.shadows || XBOX) {
      const { x, z } = groundStreamCenter();
      const near = (o) => {
        if (!o.geometry) return true;
        let sphere = o.isInstancedMesh ? (o.boundingSphere ?? (o.computeBoundingSphere?.(), o.boundingSphere)) : null;
        if (!sphere) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sphere = o.geometry.boundingSphere; }
        if (!sphere) return true;
        compileSphere.copy(sphere).applyMatrix4(o.matrixWorld);
        return Math.hypot(compileSphere.center.x - x, compileSphere.center.z - z) - compileSphere.radius < LATER_BEYOND;
      };
      for (let i = jobs.length - 1; i >= 0; i--) if (!jobs[i].some(near)) later.push(...jobs.splice(i, 1));
    }

    await showLoadingStage(`Compiling scene shaders... 0 / ${jobs.length} batches`);
    setLoadingProgress(0);
    renderer.setRenderTarget(scenePass.renderTarget);
    renderer.setMRT(null);
    // one of each shader (warmKey: its materials, attributes, instancing and shadows), as compileLater and warmAhead
    // do: each compileAsync walks the whole scene, and the meshes that share a shader with one already done need none
    const compiledKeys = new Set();
    const compile = async (object) => {
      if (object.isMesh && object.geometry?.attributes) {
        const key = object.userData.warmKey ??= warmKey(object);
        if (compiledKeys.has(key)) return;
        compiledKeys.add(key);
      }
      // Each compile starts in a task of its own: compileAsync() keeps one precompilation state on the renderer,
      // which must not be mid-step for two of them in the same microtask checkpoint
      await nextTask();
      try {
        await compileWhole(object, scene);
      } catch (e) {
        console.warn('[compile]', e); // the warm-up frame compiles it instead
      }
    };
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        for (const object of job) await compile(object);
        done++;
        if (loadingStatus) {
          loadingStatus.textContent = `Compiling scene shaders... ${done} / ${jobs.length} batches (${Math.round((done / jobs.length) * 100)}%)`;
        }
        setLoadingProgress(done / jobs.length);
      }
    };
    await Promise.all(Array.from({ length: COMPILE_POOL }, worker));
    renderer.setMRT(null);
    renderer.setRenderTarget(null);
    for (const o of culled) o.frustumCulled = true;
    if (later.length) compileLater(later);
  }
  const LATER_BEYOND = 450, compileSphere = new THREE.Sphere();
  // The shaders left for later, one at a time between frames: each takes the scene pass's target and every object
  // drawn unculled only while it's taken (compileAsync reads them at once, then waits for the GPU's compile)
  // (`detached`: objects made only to compile, in no scene: the cars a player might take, controllers.js)
  // (`unshadowed`: the shaders as split screen draws them, without the sun's shadows: see warmSplit)
  // (one compileLater at a time: the student features add their own background compiles, and two of them at once
  // could each finish the renderer's one precompilation state while the other was still inside it)
  let compileQueue = Promise.resolve();
  function compileLater(jobs, options) {
    const run = compileQueue.then(() => compileLaterNow(jobs, options));
    compileQueue = run.catch(() => {});
    return run;
  }
  async function compileLaterNow(jobs, { detached = false, what = 'far parts', unshadowed = false } = {}) {
    const began = performance.now();
    let count = 0;
    // one of each material and geometry layout (as warmAhead does): the objects that share one share its shader
    const seen = new Set();
    for (const job of jobs) for (const object of job) {
      if (!object.parent && !detached) continue;
      if (object.isMesh && object.geometry?.attributes) {
        const key = object.userData.warmKey ??= warmKey(object);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!detached && !unshadowed) warmSeen.add(key);
      }
      await nextTask();
      if (!object.parent && !detached) continue;
      const wasCulled = [];
      object.traverse((o) => { if (o.frustumCulled) { wasCulled.push(o); o.frustumCulled = false; } });
      renderer.setRenderTarget(scenePass.renderTarget);
      renderer.setMRT(null);
      // (the shadows' setting is part of each shader's key, read as compileAsync sets the object up)
      const shadowsWere = renderer.shadowMap.enabled;
      if (unshadowed) renderer.shadowMap.enabled = false;
      let done;
      try { done = compileWhole(object, scene); } catch (e) { console.warn('[compile]', e); }
      renderer.shadowMap.enabled = shadowsWere;
      renderer.setMRT(null);
      renderer.setRenderTarget(null);
      let shadowDone;
      if (!unshadowed) try { shadowDone = compileShadow(object); } catch (e) { console.warn('[compile]', e); }
      for (const o of wasCulled) o.frustumCulled = true;
      await Promise.resolve(shadowDone).catch(() => {});
      await Promise.resolve(done).catch(() => {});
      if (detached) object.traverse((o) => o.geometry?.dispose());
      count++;
    }
    log(`[compile] ${count} shaders of ${what} compiled during play, in ${Math.round((performance.now() - began) / 1000)} s`);
  }

  // Lamp: on the Xbox, where ANGLE makes each shader slowly, the shaders of what's within `warmReach` of the player are
  // made ahead of them, nearest first, one between frames: the hidden too (a tree cell, a street square, a house just
  // streamed in), which would otherwise be made on the frame each first shows (arriving somewhere new stuttered for
  // ~10 s). One of each material and geometry layout is enough; the scene's looked over every two seconds.
  const warmSeen = new Set(), warmChecked = new WeakSet(), warmQueue = [], warmSphere = new THREE.Sphere();
  // (looked over again sooner when the last look found something, later, up to every 16 s, when it found nothing,
  // and at once after the camera has gone 150 m: a walk of the whole scene costs a frame a millisecond or more there)
  let warmScanAt = 3, warming = false, warmEvery = 2;
  const warmFrom = { x: Infinity, z: Infinity };
  // An instanced mesh with none of its instances yet (skid marks, a hydrant's spray, the cargo a train hasn't loaded)
  // is left out of a compile as out of a frame, its shader made on the frame its first instance shows (30-60 ms):
  // each is given one for the moment compileAsync takes the scene's objects (at once, before it waits on the GPU)
  const compileWhole = (object, target, camera = cameraSystem.camera) => {
    const empty = [];
    object.traverse((o) => { if (o.count === 0 && (o.isInstancedMesh || o.multiRange?.instanced)) { empty.push(o); o.count = 1; } });
    try { return renderer.compileAsync(object, camera, target); } finally { for (const o of empty) o.count = 0; }
  };
  // and its shader in the sun's shadow map (each material's own there, its shape and any movement of its vertices;
  // the warm-up frame makes those of what's in the scene at the start), as shadow-cadence.js last drew it
  const compileShadow = (object) => {
    const pass = sunShadowPass();
    let casts = false;
    object.traverse((o) => { casts ||= o.castShadow; });
    if (!casts || !pass || !renderer.shadowMap.enabled) return;
    const was = scene.overrideMaterial;
    renderer.setRenderTarget(pass.target);
    renderer.setMRT(null);
    scene.overrideMaterial = pass.material;
    try { return compileWhole(object, scene, pass.camera); } finally { scene.overrideMaterial = was; renderer.setRenderTarget(null); }
  };
  const warmKey = (o) => `${[o.material].flat().map((m) => m.id).join(',')}|${Object.keys(o.geometry.attributes).sort().join(',')}|${o.geometry.index ? 'i' : 'p'}|${o.isInstancedMesh ? 'n' : ''}${o.isBatchedMesh ? 'b' : ''}${o.castShadow ? 's' : ''}${o.receiveShadow ? 'r' : ''}${o.instanceColor ? 'c' : ''}${o.morphTexture ? 'm' : ''}`;
  const warmDistance = (o, x, z) => {
    // (one drawn wherever it is, never culled: skid marks, spray, leashes, their bounds wherever they were made)
    if (!o.frustumCulled) return 0;
    const s = (o.isInstancedMesh && o.boundingSphere) || o.geometry.boundingSphere;
    if (!s) return 0;
    warmSphere.copy(s).applyMatrix4(o.matrixWorld);
    return Math.max(0, Math.hypot(warmSphere.center.x - x, warmSphere.center.z - z) - warmSphere.radius);
  };
  function warmAhead(now) {
    const { x, z } = cameraSystem.camera.position;
    if (now < warmScanAt && Math.hypot(x - warmFrom.x, z - warmFrom.z) < 150) return;
    warmFrom.x = x; warmFrom.z = z;
    const queued = warmQueue.length;
    scene.traverse((o) => {
      if (warmChecked.has(o) || !(o.isMesh || o.isLine || o.isPoints) || !o.geometry?.attributes.position || o.userData.shadowProxy || !o.layers.test(cameraSystem.camera.layers)) return;
      const key = o.userData.warmKey ??= warmKey(o);
      if (warmSeen.has(key)) { warmChecked.add(o); return; }
      if (warmDistance(o, x, z) > TIER.warmReach) return;
      warmSeen.add(key);
      warmChecked.add(o);
      warmQueue.push(o);
    });
    warmEvery = warmQueue.length > queued ? 2 : Math.min(16, warmEvery * 2);
    warmScanAt = now + warmEvery;
    if (!warming && warmQueue.length) warmQueued();
  }
  async function warmQueued() {
    warming = true;
    let count = 0;
    while (warmQueue.length) {
      await nextTask();
      // the nearest to where the player is now
      const { x, z } = cameraSystem.camera.position;
      let best = 0;
      for (let i = 1; i < warmQueue.length; i++) if (warmDistance(warmQueue[i], x, z) < warmDistance(warmQueue[best], x, z)) best = i;
      const object = warmQueue.splice(best, 1)[0];
      if (!object.parent) { warmSeen.delete(object.userData.warmKey); continue; }
      const wasVisible = object.visible, wasCulled = object.frustumCulled;
      object.visible = true; object.frustumCulled = false;
      renderer.setRenderTarget(scenePass.renderTarget);
      renderer.setMRT(null);
      let done;
      try { done = compileWhole(object, scene); } catch (e) { console.warn('[compile]', e); }
      renderer.setMRT(null);
      renderer.setRenderTarget(null);
      let shadowDone;
      try { shadowDone = compileShadow(object); } catch (e) { console.warn('[compile]', e); }
      object.visible = wasVisible; object.frustumCulled = wasCulled;
      await Promise.resolve(shadowDone).catch(() => {});
      await Promise.resolve(done).catch(() => {});
      count++;
    }
    warming = false;
    if (count > 2) log(`[compile] ${count} shaders of what's near made ahead of the player`);
  }

  // Lamp's preview plays out of sight, frame by frame, with no screen to wait for: the warm-up frame compiles there.
  if (!window.lampPreview && !warmStart) await precompileShaders();
  markInit('compile');
  await showLoadingStage(LAST_STAGE);

  // 6. The frame, which Lamp's runtime calls about 60 times a second (and its preview at exactly 1/60 s)
  // (the game's clock goes on from where it was when the code runs again for a change: traffic and what it keeps —
  // the police's record and pursuit, the cruisers' calls — is kept from the run before and times itself by it)
  let elapsed = trafficSystem.clock ?? 0;
  let frameCount = 0;
  let checkTick = 0, wasSplit = false;
  const lastChecked = new THREE.Vector3(1e9, 0, 1e9);
  let fpsTimer = 0;
  let nextPlayerSave = 0;
  let heardStrokes = 0;
  const animalCtx = { camera: cameraSystem.camera, player: null, mode: 'car', look: 'midday', cars: trafficSystem.cars, buses: trafficSystem.buses, paddlers: riverPeoplePart.made.people || [], trains: railways.trains, colliders: allColliders, cue: (k, at, i) => audioSystem?.cue(k, at, i) };
  let warmedUp = false; // see the first frame below

  if (elFps) elFps.textContent = '60';

  // Lamp: what each frame's work costs on this machine, logged every ten seconds (milliseconds a frame on average, and
  // the draws and triangles a frame), to see what slows it down
  // (and the slowest frame's own parts, to see what a stutter is made of)
  const frameSamples = new URLSearchParams(location.search).get('renderProfile') === '1' ? [] : null;
  const prof = { t: 0, n: 0, parts: new Map(), cur: new Map(), worst: 0, worstLine: '', draws: 0, tris: 0, next: 10 };
  let profAt = 0;
  const mark = (name) => {
    const t = performance.now();
    prof.parts.set(name, (prof.parts.get(name) || 0) + (t - profAt));
    prof.cur.set(name, (prof.cur.get(name) || 0) + (t - profAt));
    profAt = t;
  };
  renderer.info.autoReset = false;

  // A computer whose own work on a frame is too much starts lighter from then on (device-tier.js `slow`): the city's
  // logic and the drawing it hands the graphics (the profile above) over 50 ms, so it couldn't make 20 frames a second
  // however fast the screen. Judged by that work, never by frames a second, which a screen that refreshes 30 times a
  // second holds at 30 however little each frame takes. Only when it holds: most frames of two half-minutes running,
  // once the city's in, with one view drawn and no map over it or recording. A phone, an Xbox and the slow city
  // itself are left as they are.
  // The mark is a measurement, not a verdict: it lapses after a week (device-tier.js), Reset game clears it, it steps
  // down one tier at a time (full to light, then light to slow), and a lighter city started by it that runs with
  // plenty to spare (under 10 ms of work in most frames of two half-minutes running) clears it for the next start.
  // Nothing's judged in a page whose code was changed while it ran, which slows it until it's loaded again.
  const SLOW_WORK_MS = 50, EASY_WORK_MS = 10;
  const slowWatch = { t: 0, n: 0, over: 0, easy: 0, work: 0, windows: 0, easyWindows: 0, told: false, marked: !!load('slowWork') };
  function watchWork(ms, rawDt) {
    if (slowWatch.told || qualityChoice() !== 'auto' || (TIER.name !== 'full' && TIER.name !== 'light' && !(TIER.name === 'slow' && slowWatch.marked))) return;
    if (liveRuns.n > 1 || elapsed < 45 || rawDt > 0.5 || document.hidden || split.drawn || mapSystem.isFullMapOpen || videoRecorder.recording) return;
    slowWatch.t += rawDt; slowWatch.n++; slowWatch.work += ms;
    if (ms > SLOW_WORK_MS) slowWatch.over++;
    if (ms < EASY_WORK_MS) slowWatch.easy++;
    if (slowWatch.t < 30) return;
    // (two half-minutes running, so a burst of building after a teleport doesn't count)
    const share = slowWatch.over / slowWatch.n, average = slowWatch.work / slowWatch.n;
    slowWatch.windows = TIER.name !== 'slow' && share > 0.75 ? slowWatch.windows + 1 : 0;
    slowWatch.easyWindows = slowWatch.marked && slowWatch.easy / slowWatch.n > 0.9 ? slowWatch.easyWindows + 1 : 0;
    if (slowWatch.windows >= 2) {
      slowWatch.told = true;
      save('slowWork', { ms: Math.round(average), at: Date.now(), from: TIER.name });
      log(`[tier] ${average.toFixed(0)} ms of work a frame (${Math.round(share * 100)}% of frames over ${SLOW_WORK_MS} ms, slowest ${prof.worstLine || '?'}): ${TIER.name === 'full' ? 'light' : 'slow'} from the next start`);
    } else if (slowWatch.easyWindows >= 2) {
      slowWatch.told = true;
      save('slowWork', null);
      log(`[tier] ${average.toFixed(1)} ms of work a frame on ${TIER.name}: the fuller city again from the next start`);
    }
    slowWatch.t = slowWatch.n = slowWatch.over = slowWatch.easy = slowWatch.work = 0;
  }

  // Split screen (split-screen.js): with a second controller connected, View on either controller puts that player in
  // the right half and the first in the left, and back to one view again. It steps aside while only one controller is
  // connected and comes back with the second. Kept through a change of the code (snapshot below).
  const asController = () => { const on = input(); return on.kind === 'controller' ? on : { ...on, kind: 'controller' }; };
  function splitNotice(lead) {
    const key = label(BUTTON.VIEW, asController());
    if (key) showNotice(`${lead}: press ${key} for split screen`, 3.5);
  }
  function bankAtFeet(cm, player) {
    const attempt = robbery.getAttempt();
    if (attempt?.owner === player && attempt.phase === 'getaway') return null;
    const p = cm.entities.person;
    if (cm.activeMode !== 'person' || p.onBus || p.riding || p.sitting || p.swing || p.fallen ||
        p.chute || p.swimming || p.jumping || (player === 0 && (golf.active || fishing.active))) return null;
    return bankLobbies.nearby(p.position);
  }

  function bankPrompt(player, cm) {
    const visitor = bankLobbies.get(player);
    if (!visitor) return bankAtFeet(cm, player) ? 'Enter bank' : '';
    if (bankLobbies.atExit(player)) return 'Exit bank';
    if (!bankLobbies.safeReach(player)) return '';
    const attempt = robbery.getAttempt();
    const state = robbery.getBranch(visitor.branch.id);
    if (attempt && attempt.owner !== player) return '';
    if (state.cooldownRemaining || state.safe === 'empty') return '';
    return state.safe === 'open' ? 'Take cash' : 'Hold to open safe';
  }

  function clearBankAction(player) {
    Object.assign(bankInput[player], { pressed: false, held: false, exitRequested: false });
  }

  function handleBankAction(player, phase) {
    const action = bankInput[player];
    if (phase !== 'press') {
      action.held = false;
      if (phase === 'cancel') clearBankAction(player);
      return false;
    }
    const cm = player ? split.second?.cm : controllerManager;
    const camera = player ? split.second?.cs : cameraSystem;
    if (!cm || mapSystem.isFullMapOpen) return false;
    if (bankLobbies.get(player)) {
      if (bankLobbies.atExit(player)) action.exitRequested = true;
      else if (bankLobbies.safeReach(player)) {
        action.pressed = true;
        action.held = true;
      }
      return true;
    }
    return useBankDoor(player, cm, camera);
  }

  function bankReturn(cm, branch) {
    const { x, z } = branch.returnPoint;
    cm.teleportActiveTo(x, z, THREE.MathUtils.degToRad(branch.entrance.heading));
  }

  function leaveBank(player, cm, camera) {
    const branch = bankLobbies.leave(player);
    if (!branch) return;
    bankReturn(cm, branch);
    camera.resetForTeleport();
  }

  function useBankDoor(player, cm, camera) {
    if (bankLobbies.get(player)) {
      if (bankLobbies.atExit(player)) bankInput[player].exitRequested = true;
      return true;
    }
    const branch = bankAtFeet(cm, player);
    if (!branch) return false;
    // Keep the outdoor entity at a valid street position for saves and local joins.
    // Only the room-local pose moves while the player is inside.
    bankReturn(cm, branch);
    const person = cm.entities.person;
    person.mesh.visible = false;
    person.earbuds.visible = false;
    person.crowd.begin();
    person.crowd.end();
    bankLobbies.enter(player, branch);
    return true;
  }

  const bankHud = [createBankHud(0), createBankHud(1)];
  const bankOutcome = {
    escaped: 'Escaped with the cash',
    'escaped-empty': 'Got away without cash',
    'left-empty': 'Left without cash',
    captured: 'Captured',
    abandoned: 'Robbery abandoned'
  };

  function bankView(player, aspect) {
    const branch = bankLobbies.get(player)?.branch;
    return branch ? bankLobbies.view(player, aspect, robbery.getBranch(branch.id)) : null;
  }

  function bankTravel(cm) {
    const entity = cm.getActiveEntity();
    if (cm.activeMode === 'car' && !entity.train && !entity.bike && !entity.machine && !entity.bus &&
        !entity.special) return 'car';
    if (cm.activeMode === 'person' && !entity.onBus && !entity.riding && !entity.swimming && !entity.chute) return 'foot';
    return null;
  }

  function setBankBoundary(branch) {
    bankBoundary.visible = !!branch;
    if (!branch || branch === boundaryBranch) return;
    boundaryBranch = branch;
    boundaryGeometry.setFromPoints(Array.from({ length: 96 }, (_, index) => {
      const angle = index * Math.PI / 48;
      const x = branch.entrance.x + escapeRadius * Math.cos(angle);
      const z = branch.entrance.z + escapeRadius * Math.sin(angle);
      return new THREE.Vector3(x, groundHeight(x, z) + 0.32, z);
    }));
    boundaryGeometry.computeBoundingSphere();
  }

  function showBankHud(player, cm, attempt, response, outsideBoundary) {
    const hud = bankHud[player];
    if (!cm || mapSystem.isFullMapOpen) { hud.update({}); return; }
    const visitor = bankLobbies.get(player);
    const own = attempt?.owner === player ? attempt : null;
    const action = bankPrompt(player, cm);
    const device = player ? asController() : input();
    const binding = device.kind === 'controller' ? label(BUTTON.X, device) || 'X' : device.kind === 'touch' ? '' : 'E';
    const prompt = action && binding ? `${binding} · ${action}` : action;
    const balance = robbery.balance(player);
    let status = bankFeedback[player]?.text ?? '';
    let progress, progressLabel, wanted;
    if (own?.phase === 'getaway') {
      status = outsideBoundary ? own.alerted ? 'Outside the boundary. Lose the police' : 'Outside the boundary' :
        'Get beyond the marked boundary';
      if (response?.captureProgress > 0) {
        status = 'Police closing in. Move the car';
        progress = response.captureProgress;
        progressLabel = 'Police capture';
      } else if (own.alerted && outsideBoundary) {
        progress = own.escapeProgress;
        progressLabel = 'Losing the police';
      }
    } else if (visitor) {
      const state = robbery.getBranch(visitor.branch.id);
      if (state.cooldownRemaining > 0) status = `Safe resets in ${Math.ceil(state.cooldownRemaining)}s`;
      else if (attempt && !own && bankLobbies.safeReach(player)) status = 'Another player is robbing a bank';
      else if (own?.phase === 'collected') status = bankFeedback[player]?.text || 'Leave the bank with the cash';
      else if (state.guardState === 'warning') status = 'Guard warning';
      if (own?.phase === 'opening' && own.openProgress > 0) {
        progress = own.openProgress;
        progressLabel = 'Opening safe';
      } else if (own?.guardState === 'warning') {
        progress = own.warningProgress;
        progressLabel = 'Guard warning';
      }
    }
    if (own?.alerted) wanted = visitor ? 'Police alerted. Exit the bank' : 'Police pursuit';
    hud.update({ prompt, status, balance: visitor || own || balance ? balance : undefined, progress, progressLabel,
      stars: player ? response?.stars : undefined, wanted });
  }

  function updateBankRobbery(dt) {
    const paused = document.hidden || mapSystem.isFullMapOpen;
    const managers = [controllerManager, split.drawn ? split.second.cm : null];
    if (paused) {
      for (const player of [0, 1]) {
        clearBankAction(player);
        bankHud[player].update({});
      }
      robbery.cancelOpening();
      return;
    }
    const previous = robbery.getAttempt();
    const branch = bankById.get(previous?.branchId);
    const owner = managers[previous?.owner];
    const entity = owner?.getActiveEntity();
    const indoor = !!bankLobbies.get(previous?.owner);
    const travel = owner && bankTravel(owner);
    const incident = previous?.alerted && branch && entity && (indoor || travel) ? {
      owner: previous.owner, branchId: branch.id, entrance: branch.entrance, position: entity.position,
      alerted: true, indoor, inCar: travel === 'car', speed: entity.speed || 0
    } : null;
    const response = trafficSystem.updateRobbery(dt, incident);
    const outsideBoundary = !indoor && !!branch && !!entity &&
      Math.hypot(entity.position.x - branch.entrance.x, entity.position.z - branch.entrance.z) >= escapeRadius;
    robbery.update(dt, managers.map((cm, player) => {
      if (!cm) return null;
      const visitor = bankLobbies.get(player);
      const ownsPrevious = previous?.owner === player;
      return { ...bankInput[player], branchId: visitor?.branch.id,
        inReach: bankLobbies.safeReach(player), inWarningZone: bankLobbies.warningZone(player),
        outsideBoundary: ownsPrevious && outsideBoundary,
        responderInRange: ownsPrevious && response.responderNear,
        captured: ownsPrevious && response.captured,
        abandoned: ownsPrevious && !visitor && !travel };
    }));
    for (const player of [0, 1]) {
      if (bankInput[player].exitRequested && managers[player]) {
        leaveBank(player, managers[player], player ? split.second.cs : cameraSystem);
        clearBankAction(player);
      }
      bankInput[player].pressed = false;
      if (bankFeedback[player]) {
        bankFeedback[player].remaining -= dt;
        if (bankFeedback[player].remaining <= 0) bankFeedback[player] = null;
      }
    }
    for (const event of robbery.takeEvents()) {
      if (!managers[event.player]) continue;
      // (the first player's take goes into the one wallet, money.js, and comes out again if they're caught)
      if (event.type === 'cash') {
        bankFeedback[event.player] = { text: `Cash collected +$${event.amount}`, remaining: 3 };
        if (event.player === 0) money?.pay(event.amount, 'bank');
      } else if (event.type === 'outcome') {
        bankFeedback[event.player] = {
          text: bankOutcome[event.outcome] + (event.amount ? ` · Cash deducted $${event.amount}` : ''), remaining: 4
        };
        if (event.player === 0 && event.amount) money?.pay(-event.amount, 'bank');
      }
    }
    const attempt = robbery.getAttempt();
    if (!attempt && incident) trafficSystem.updateRobbery(0, null);
    setBankBoundary(attempt?.phase === 'getaway' ? bankById.get(attempt.branchId) : null);
    for (const player of [0, 1]) {
      showBankHud(player, managers[player], attempt, attempt?.owner === player ? response : null, outsideBoundary);
    }
  }

  function joinSecondPlayer() {
    if (split.second) return;
    const cm = controllerManager;
    split.second = createSecondPlayer({ scene, colliders: allColliders, beside: cm, map: mapSystem, kept: split.kept,
      activity: { onInteract: (other, cs) => paintball.interact(other, cs),
        onInventory: (other) => paintball.toggleInventory(undefined, other),
        inventoryOpen: () => paintball.inventoryOpen,
        onBack: () => { if (!paintball.inventoryOpen) return false; paintball.toggleInventory(false); return true; },
        canChangeMode: (other, next) => { if (!paintball.players.has(other) || next === 'person') return true; showNotice('Leave paintball before changing modes', 2); return false; } },
      onBankAction: phase => handleBankAction(1, phase),
      onBankTravel: ({ relocated }) => {
        if (bankLobbies.get(1)) return false;
        if (relocated) robbery.abandon(1);
      },
      share: { knockdowns: cm.knockdowns, wireSparks: cm.wireSparks, parkedCars: cm.parkedCars, railways: cm.railways, potholes: cm.potholes, parking: cm.parking,
        playTop: cm.playTop, buildRamps: cm.buildRamps, swings: cm.swings, skatePark: cm.skatePark, bleachers: cm.bleachers, mtbTrails: cm.mtbTrails, bikeRoutes: cm.bikeRoutes, pools: cm.pools, riverScale: cm.riverScale,
        // the humps' jolts and the road work's dirt pile to drive up (its machines are the first player's to take)
        speedHumps: cm.speedHumps, roadWork: { pileTop: (x, z) => roadWork.pileTop(x, z), nearestMachine: () => null },
        // the trailers' ramps and the rollbacks' beds to drive up (the rigs themselves are the first player's to take)
        truckRigs: { rampTop: (x, z, y, wide) => truckRigs.rampTop(x, z, y, wide), nearest: () => null, emptyTrailer: () => null },
        // (and the pieces a wall they hit throws, and its sound: wall-debris.js)
        wallDebris: cm.wallDebris, onWallSmash: cm.onWallSmash } });
    // the boxes that come and go as the city streams are patched into their cells too (addColliders)
    colliderManagers.push(split.second.cm);
    if (!split.kept && bankLobbies.get(0)) {
      bankReturn(split.second.cm, bankLobbies.get(0).branch);
      split.second.cs.resetForTeleport();
    }
    split.kept = null;
    dynamicRoots.push(...Object.values(split.second.cm.entities).flatMap((e) => [e.mesh, e.helmet]).filter(Boolean));
  }
  // Split screen draws without the sun's shadows, which makes every shader in view anew: made in the background once a
  // second controller connects, one of each between frames, so pressing View doesn't hold the game still while they
  // compile in its first frame
  function warmSplit() {
    const meshes = [];
    scene.traverseVisible((o) => { if (o.isMesh && o.geometry?.attributes.position && !o.userData.shadowProxy) meshes.push(o); });
    compileLater([meshes], { what: 'split screen', unshadowed: true });
  }
  // Each half's camera as wide as its half; one view again, the first camera as wide as the screen
  function showSplit(on) {
    if (on === split.drawn) return;
    if (!on && split.second && paintball.players.has(split.second.cm)) paintball.quit(split.second.cm);
    split.drawn = on;
    // the campus tour is the first player's alone: it stops (keeping how far it got) while the screen's split
    if (on && tour?.running) tour.stop();
    const tourButton = document.getElementById('btn-walk-tour');
    if (tourButton) tourButton.hidden = on;
    if (on) {
      joinSecondPlayer();
      split.view ??= createSplitView(renderer, { samples: QUALITY.antialias ? 4 : 0, smokeView });
      split.view.grade.applyPreset(lightingSystem.lookId, lightingSystem.lookBlend);
    }
    if (!on && split.second) {
      leaveBank(1, split.second.cm, split.second.cs);
      split.second.pad.reset();
      robbery.depart(1);
      clearBankAction(1);
      bankFeedback[1] = null;
    }
    fitCameras();
    // each half draws everything again: no sun shadows while there are two (soft shade on the ground instead)
    renderer.shadowMap.enabled = QUALITY.shadows && !on;
    document.body.classList.toggle('split', on);
    log(`[split] ${on ? 'two views side by side' : 'one view'}`);
  }

  let frameAt = 0; // (when the last frame began, by the clock: see rawDt)
  let radarTick = false;
  // (the police helicopter's roofs: the tallest building within 15 m of a point, so it flies low but over them)
  const heliRoofAt = (x, z) => {
    let top = -Infinity;
    for (const c of controllerManager.nearColliders(x, z, 15)) {
      if (c.knock || !(c.maxY > top) || c.maxY > 400) continue;
      if (x < c.minX - 15 || x > c.maxX + 15 || z < c.minZ - 15 || z > c.maxZ + 15) continue;
      top = c.maxY;
    }
    return top;
  };
  // (and its spot at the airport, where it stands when it isn't up, and whether the player has it: their own helicopter
  // dressed as it, airport.js dress; each frame, as traffic's or the airport's part may be made again after a change)
  function policeHeliHome() {
    const ph = trafficSystem.policeHeli;
    if (!ph) return;
    ph.home = airportPart.made.policeSpot ?? null;
    ph.taken = controllerManager.entities.helicopter.craft === 'police';
    ph.rest?.();
    ph.camera = cameraSystem.camera; // (its searchlight's glare, blinding looking up the beam)
    controllerManager.policeHeli = ph;
  }
  function updateMouseLookHint() {
    const showMouseLookHint = document.body.dataset.input === 'keyboard' && cameraSystem.canAimOnFoot()
      && !cameraSystem.mouseLookActive && !combatPlayer.fallen;
    if (mouseLookHint.hidden === showMouseLookHint) mouseLookHint.hidden = !showMouseLookHint;
  }

  function stepWorld(f, dt, rawDt, now) {
    elapsed += dt;
    tickNotice(dt);
    gun?.update(dt);
    robPedestrian?.update(dt);
    robStore?.update(dt);
    jobs?.update(dt);
    money?.update(dt);
    tickTowHold(dt);
    watchDate();
    knockdowns.update(dt);
    wireSparks.update(dt);
    wallDebris.update(dt);
    looseCargo.update(dt);
    flyingTrees.update(dt);
    clearWrecks(dt);
    // a cart, can or bench sent flying knocks down whoever it reaches: a walker goes limp, a rider comes off
    for (const it of knockdowns.flying) {
      const fl = it.fly;
      if (fl.vx * fl.vx + fl.vz * fl.vz < 6 || !trafficSystem.knockBy) continue;
      if (trafficSystem.knockBy(fl.x, fl.y, fl.z, 0.85, fl.vx, fl.vz)) {
        fl.vx *= 0.45; fl.vz *= 0.45;
        audioSystem?.cue('thud', { x: fl.x, y: fl.y, z: fl.z }, 0.6);
        log(`[knock] a flying ${it.kind} knocked someone down`);
      }
    }
    hydrantSpray.update(dt, cameraSystem.camera);
    audioSystem?.gush?.(hydrantSpray.gushes(gushList));
    skidEffects.update(dt, controllerManager.entities.car, controllerManager.activeMode === 'car', cameraSystem.camera);

    // Update 3rd-person controllers, camera, signals, traffic & vehicle collisions, building LODs, and dynamic shadow focus
      const editingCharacter = characterEditor.dialog.open;
      gamepadControls.supply(f.pads[0]);
      if (editingCharacter) characterEditor.handlePad(f.pads[0]);
      else {
        if (!mapSystem.isFullMapOpen && !diagDialog.open && !tour?.cardOpen) championPad(f.pads[0]);
        gamepadControls.update(dt);
        if (!mapSystem.isFullMapOpen && !document.hidden) {
          const pad = f.pads[0];
          if (golf.dialog.open) golf.dialogPad(pad, dt);
          else if (golf.active && pad?.pressed) {
            if (pad.pressed & BUTTON.DOWN) golf.tapIn();
            else if (pad.pressed & BUTTON.Y) golf.controllerY();
            else if (pad.pressed & BUTTON.A) golf.activateSwing();
          }
        }
      }
    {
      const cm = controllerManager;
      const up = !!cm.keys.up;
      if (up && !booberUpWasDown && !mapSystem.isFullMapOpen && cm.activeMode === 'person' && cm.entities.person.booberRide) {
        skipBooberRide(cm.entities.person);
      }
      booberUpWasDown = up;
    }
    const golfBlocked = editingCharacter || mapSystem.isFullMapOpen || document.hidden;
    golf.controllerPreview(f.pads[0]?.lt, golfBlocked || golf.dialog.open);
    golf.update(dt, golfBlocked);
    fishing.update(dt);
    talk.update(dt);
    ufo.update(dt);
    sideQuests.update(dt, now);
    baseball.update(dt);
    fieldGoal.update(dt);
    cricket.update(dt);
    foodDelivery.update(dt);
    foodDeliveryHud.update(dt);
    acorns.update(dt);
    missions?.update(dt);
    // the campus tour: the pad's A presses a stop card's button, and the walk's checked (the first player's alone)
    if (tour.cardOpen && f.pads[0] && (f.pads[0].pressed & BUTTON.A)) tour.continue();
    else if (tour.cardOpen && f.pads[0] && (f.pads[0].pressed & BUTTON.B)) tour.dismiss();
    if (!split.drawn) tour.tick();
    basketball.update(dt);
    combat.update(dt);
    shrineTrial.update(dt, { onFoot: onFoot(), knockedOut: combat.knockedOut, canCollect: canFight() });
    trialPotions.update(elapsed);
    shrine.update(dt, shrineTrial.active, shrineTrial.cleared, shrineTrial.runId);
    const shrineAvailable = !shrineTrial.active && canUseShrine();
    const restartAvailable = canRestartShrine();
    shrinePrompt.hidden = !shrineAvailable && !restartAvailable;
    shrineStart.hidden = !shrineAvailable;
    shrineRestartOpen.hidden = !restartAvailable;
    if (shrineAvailable) {
      const label = shrineTrial.checkpoint > 1 ? `Resume Shrine Trial · Wave ${shrineTrial.checkpoint}` : 'Start Diag Shrine Trial';
      if (shrinePromptLabel.textContent !== label) shrinePromptLabel.textContent = label;
    }
    build.update(dt, !canBuildNow());
    // the playground swings: those ridden or still swinging, and the empty ones near a player swaying in the wind
    if (controllerManager.swings) {
      swingFoci[0] = controllerManager.entities.person.position;
      swingFoci[1] = split.drawn ? split.second?.cm.entities.person.position : null;
      controllerManager.swings.update(dt, swingFoci, swingCreak);
    }
    // (a round of Rock, Paper, Scissor holds the player still while it's played: rock-paper-scissor.js)
    const rpsNow = performance.now();
    const rpsRound = rockPaperScissor.update(rpsNow);
    const rpsMovementLocked = rpsRound?.phase === 'playing';
    foamBlaster.prepareMovement();
    const playerDt = mapSystem.isFullMapOpen && controllerManager.activeMode === 'eagle' ? 0 : dt;
    if (bankLobbies.get(0)) {
      const keys = controllerManager.keys;
      if (!mapSystem.isFullMapOpen) bankLobbies.move(0, dt, keys.forward - keys.backward, keys.left - keys.right);
    } else {
      controllerManager.update(playerDt, elapsed, cameraSystem.initialized ? cameraSystem.currentPos : null, rpsMovementLocked);
    }
    blockMQuest.update(controllerManager);
    // Resolve the bat slam using ground or enemy contact after this frame's movement.
    combat.resolveBatSlam();
    const combatRig = combatPlayer.rig;
    const chargePose = combatRig.combatPose;
    const chargedTip = trialStick.update(combatRig, shrineTrial.active && canFight());
    if (chargedTip) wireSparks.charge(chargedTip, chargePose.charge);
    else if (chargePose?.charging && chargePose.kind === 'punch' && combatRig.placed) {
      wireSparks.charge(combatRig.handAt(1, chargeHand), chargePose.charge);
    }
    syncFiretruckControls();
    {
      const car = controllerManager.entities.car, mount = firetruckCan() ? car.nozzleMount : null;
      if (mount) {
        car.mesh.updateMatrixWorld(true);
        mount.getWorldPosition(firetruckNozzleOrigin);
        mount.getWorldDirection(firetruckNozzleDirection);
        const recoil = firetruckWater.update(dt, { origin: firetruckNozzleOrigin, direction: firetruckNozzleDirection }, car.firetruckAction);
        controllerManager.applyFiretruckRecoil(car, recoil, dt);
      } else firetruckWater.reset();
    }
    racingZones?.update(dt, cameraSystem.camera);
    if (!streetRace?.active) mapSystem.raceRoute = racingZones?.raceRoute || null;
    mapSystem.raceRival = racingZones?.npc ? { x: racingZones.npc.position.x, z: racingZones.npc.position.z } : null;
    if (racetrack.active) updateTrack(dt);
    streetRace?.update(dt);
    // the Night Run's gates on where the car is after this step (held on the grid through the countdown)
    nightRun.update(dt);
    gameDay.update();
    darts.update();
    if (landmarkWalk.active) {
      const player = controllerManager.getActiveEntity();
      const notice = landmarkWalk.update(player.position, playerOnFoot());
      if (notice) showQuestProgress(notice);
    }
    {
      const cm = controllerManager, look = cm.carLook;
      const mode = cm.activeMode, inCar = mode === 'car' && !cm.entities.car.bike;
      carRadio.update(dt, { inCar, carKey: look && `${look.kind}:${look.hex}:${look.style ?? 0}`,
        own: Boolean(look && isOwnLook(look)), phones: !inCar && mode !== 'helicopter' && mode !== 'eagle', soundOn: audioSystem.enabled });
      cm.earbuds = carRadio.earbuds; // white earbuds on the player while one plays (controllers.js)
    }
    // a dump truck, an excavator or the airstairs truck backing up: its backup alarm, a beep a second
    {
      const car = controllerManager.activeMode === 'car' ? controllerManager.entities.car : null;
      if ((car?.machine || car?.rig === 'semi') && car.speed < -0.15) {
        car.beepIn = (car.beepIn ?? 0) - dt;
        if (car.beepIn <= 0) {
          car.beepIn = 1;
          const p = car.position;
          audioSystem?.cue('backup', { x: p.x, y: p.y + 1.2, z: p.z }, 1);
        }
      } else if (car) car.beepIn = 0;
    }
    // the protected bike lanes' flex posts fold under the car and spring back, and their curbs jolt it (bike-routes.js)
    {
      const cm = controllerManager, car = cm.activeMode === 'car' ? cm.entities.car : null;
      bikeRoutesPart.made.update?.(dt, car, (kind, x, z, strength) => {
        const at = { x, y: groundHeight(x, z), z };
        // a flex post's "whup" as it folds under the bumper, and its flick as it springs up behind
        if (kind === 'flick') { audioSystem?.cue('flick', at, strength); return; }
        audioSystem?.cue(kind === 'curb' ? 'thud' : 'whup', at, kind === 'curb' ? 0.5 + strength * 0.5 : 0.45 + strength * 0.55);
        rumble(0, kind === 'curb' ? 0.4 + strength * 0.5 : 0.15 + strength * 0.2, kind === 'curb' ? 0.3 + strength * 0.4 : 0.2, kind === 'curb' ? 0.2 : 0.1);
        if (kind === 'curb' && strength > 0.7) log('[bike routes] hit a lane curb hard');
      });
    }
    // parked cars a crash shoved, sliding to a stop (parked-cars.js), and found where they are now
    for (const col of parkedCars.step(dt, (p) => controllerManager.settleParked(p))) for (const cm of colliderManagers) cm.refreshCollider(col);
    // the parked trailers, after their pickups if a crash shoved them (trailers.js)
    truckRigs.update(parkedCars, dt, colliderManagers.flatMap((cm) => Object.values(cm.entities)), trafficSystem.cars);
    {
      const cm = controllerManager, mode = cm.activeMode;
      const ent = mode === 'car' ? cm.entities.car : mode === 'cyclist' ? cm.entities.cyclist : mode === 'person' ? cm.entities.person : null;
      const hit = waterSplash.track(ent, mode === 'car' ? (ent.bike ? 'bike' : 'car') : mode, dt);
      if (hit) {
        audioSystem.cue(hit.in ? 'plunge' : 'splash', hit, hit.in ? hit.strength : 0.6 + hit.strength * 0.4);
        if (hit.in) rumble(0, 0.5 * hit.strength, 0.8 * hit.strength, 0.3);
        log(`[splash] ${hit.in ? 'into' : 'out of'} the river at ${Math.round(hit.strength * 100)}%`);
      }
      waterSplash.update(dt, cameraSystem.camera);
    }
    cameraSystem.update(dt, elapsed);
    foamBlaster.update(dt);
    golf.updateGrass();
    updateMouseLookHint();
    {
      // a second controller: offered split screen once, and View on either controller turns it on and off
      const two = Boolean(f.pads[1]?.connected);
      // (View is split screen's while a second controller's in, not the toolbar's too: gamepad-controls.js)
      gamepadControls.viewIsSplit = two;
      if (two && !split.offered && !split.on) { split.offered = true; splitNotice('Second controller'); }
      if (two && QUALITY.shadows && !split.warmed) { split.warmed = true; warmSplit(); }
      if (two && ((f.pads[0].pressed | f.pads[1].pressed) & BUTTON.VIEW)) {
        split.on = !split.on;
        if (!split.on) splitNotice('One view');
      }
      showSplit(split.on && two);
      if (split.drawn) {
        const { cm } = split.second;
        const enabled = !mapSystem.isFullMapOpen;
        split.second.update(dt, elapsed, f.pads[1], enabled, () => Boolean(bankLobbies.get(1)));
        if (enabled && bankLobbies.get(1)) {
          const keys = cm.keys;
          bankLobbies.move(1, dt, keys.forward - keys.backward, keys.left - keys.right);
        }
      }
    }
    paintball.update(dt, f.pads, controllerManager);
    tickRecording(rawDt);
// the camera under the river's surface: murky green fog and a tint over the view
    {
      const under = underAt(cameraSystem.camera.position);
      if (lightingSystem.uUnder) lightingSystem.uUnder.value = under;
      // in split screen the tint over the half whose camera is under (each half's fog is set as it's drawn, below)
      const under2 = split.drawn ? underAt(split.second.camera.position) : 0;
      const shown = split.drawn ? `${under}${under2}` : `${under}`;
      if (shown !== lastUnder) {
        if (under !== +String(lastUnder)[0]) log(under ? '[underwater] the camera went under the river' : '[underwater] the camera came up');
        lastUnder = shown;
        underwaterEl.style.opacity = under || under2 ? '1' : '0';
        underwaterEl.style.clipPath = !split.drawn || (under && under2) ? '' : under ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)';
      }
    }
    streetDetails.signalClock.value = elapsed;
    controlsPart.made.update(elapsed);
    pedSignalsPart.made.update(elapsed);
    midblockPart.made.update(elapsed);
    trafficSystem.setStillBodies?.(stillBodies());
    syncSiren();
    trafficSystem.update(
      dt,
      elapsed,
      cameraSystem.currentPos,
      bankLobbies.get(0) ? null : controllerManager.getActiveEntity(),
      controllerManager.activeMode,
      cameraSystem.camera,
      split.drawn ? split.second.camera : null,
      split.drawn && !bankLobbies.get(1) ? split.second.cm.getActiveEntity() : null,
      split.drawn ? split.second.cm.activeMode : null,
      rpsCanInvite() ? controllerManager.entities.person.position : null,
      rpsMovementLocked
    );
    updateBankRobbery(dt);
    trialEffects.update(dt);
    mark('player & traffic');
    highwayTraffic.update(dt, cameraSystem.camera, controllerManager.getActiveEntity(), controllerManager.activeMode);
    arterialTraffic.update(dt, cameraSystem.camera, controllerManager.getActiveEntity());
    mark('highway');
    railways.update(dt, (at, hold, kind) => audioSystem.trainHorn(at, hold, kind), (crossings) => audioSystem.crossingBells(crossings),
      controllerManager.getActiveEntity().position);
    // (in split screen the second player's camera too: parked-cars.js keeps the cells near either)
    parkedCars.update(cameraSystem.camera, split.drawn ? split.second.camera : null);
    // (the cameras, so the work zones' town-wide meshes are hidden while no player is near one: road-work.js cull)
    roadWork.update(dt, controllerManager.getActiveEntity(), controllerManager.activeMode, trafficSystem.cars, trafficSystem.buses,
      [cameraSystem.camera, split.drawn ? split.second.camera : null]);
    // the second player knocks the cones and drums over too (no time passes in this call: the first moved them on)
    if (split.drawn) roadWork.update(0, split.second.cm.getActiveEntity(), split.second.cm.activeMode, [], []);
    riverPeoplePart.made.update(dt, elapsed, cameraSystem.currentPos, split.drawn ? split.second.camera.position : null);
    liveryPart.made.update(dt, elapsed, cameraSystem.currentPos,
      controllerManager.activeMode === 'person' ? controllerManager.entities.person.position : null);
    planesPart.made.update(dt, lightingSystem.lookId);
    shopRoomsPart.made.update(dt, cameraSystem.currentPos, split.drawn ? split.second.camera.position : null);
    scootersPart.made.update(dt, cameraSystem.currentPos, controllerManager.getActiveEntity(), controllerManager.activeMode, rackCue);
    racksPart.made.update(dt, cameraSystem.currentPos, controllerManager.getActiveEntity(), controllerManager.activeMode, rackCue);
    airportPart.made.update?.(dt, cameraSystem.currentPos);
    {
      // the truck the player drove the airstairs (or the fuel truck, a tug) as is hidden while the one it left stands
      // in its place
      const c = controllerManager.entities.car;
      if (GROUND_KINDS.has(c.machine) && controllerManager.activeMode !== 'car' && !airportPart.made.groundHeld) {
        c.mesh.visible = !airportPart.made.nearestGround?.(c.position.x, c.position.z, 1, c.machine);
      }
    }
    moonPart.made.update(cameraSystem.camera);
    starsPart.made.update(cameraSystem.camera, starsAt(cameraSystem.camera));
    mark('trains & parked');
    animalCtx.player = controllerManager.getActiveEntity();
    animalCtx.mode = controllerManager.activeMode;
    animalCtx.player2 = split.drawn ? split.second.cm.getActiveEntity() : null;
    animalCtx.mode2 = split.drawn ? split.second.cm.activeMode : null;
    animalCtx.look = lightingSystem.lookId;
    animalCtx.paddlers = riverPeoplePart.made.people || animalCtx.paddlers;
    // Lamp: no animals on the Xbox (their tree lookups stalled frames there by 100-170 ms; the person chose to do without)
    if (!XBOX) animalsPart.made.update(dt, elapsed, animalCtx);
    mark('animals');
    if (crowLimit) {
      crowsPart.made.update(dt, cameraSystem.camera.position, split.drawn ? split.second.camera.position : null,
        lightingSystem.shown?.nightFactor ?? 0);
      mark('crows');
    }
    // the dial's name follows whatever the player is in, however they got into it
    const dialLabel = controllerManager.getActiveEntity()?.label;
    if (elMode && dialLabel && dialLabel !== elMode.dataset.label) setDialName(dialLabel);
    const kayak = controllerManager.entities.kayak;
    if (kayak.strokes !== heardStrokes) {
      heardStrokes = kayak.strokes;
      // on the side the blade went in, a little stronger the harder it's pulled
      // (a canoe's and a rowboat's too; a hand in the water off a tube, softly)
      if (controllerManager.activeMode === 'kayak' && ['kayak', 'canoe', 'rowboat', 'tube'].includes(kayak.boat)) {
        const side = kayak.strokeSide || 0, h = kayak.heading;
        audioSystem.cue('paddle', { x: kayak.position.x + Math.cos(h) * side * 0.9, y: kayak.position.y, z: kayak.position.z - Math.sin(h) * side * 0.9 }, Math.min(1, 0.5 + Math.abs(kayak.speed) * 0.12) * (kayak.boat === 'tube' ? 0.35 : 1));
      }
    }
    // white water off the bow in the Argo Cascades (controllers.js kayakSpray)
    for (const s of kayak.sprays?.splice(0) || []) {
      waterSplash.spray(s.x, s.y, s.z, s.vx, s.vz, s.strength, s.dry);
      if (s.strength > 0.5) audioSystem.cue('splash', s, Math.min(1, s.strength));
    }
    if (!document.hidden && now >= nextPlayerSave) {
      savePlayerState();
      nextPlayerSave = now + 5000;
    }
    if (outskirts.update) outskirts.update(elapsed);
    mark('misc');
    {
      // (in split screen round the second player's view too)
      const two = split.drawn ? split.second.camera.position : null;
      cityBlocks.update(cameraSystem.currentPos.x, cameraSystem.currentPos.z, false, two?.x, two?.z);
    }
    // (the shops' pooled lights only with the clustered lighting: without it they were taken out of the scene)
    if (cityBlocks.updateLights && QUALITY.streetLights) cityBlocks.updateLights(cameraSystem.camera);
    mark('blocks');
    // (the trees near the second player's camera too in split screen, each at the level of the nearer: trees.js)
    streetDetails.update?.(cameraSystem.camera, split.drawn ? split.second.camera : null, dt, golf.on?.ball);
    groundShade.update(cameraSystem.camera, !renderer.shadowMap.enabled, split.drawn ? split.second.camera : null);
    mark('street details');
    lightingSystem.update(cameraSystem.currentPos);
    colorGrade.update();
    split.view?.grade.update();
    // (the radar every other frame on the Xbox, where each redraw of it costs a few tenths of a millisecond)
    radarTick = !radarTick;
    mapSystem.setPursuer?.(trafficSystem.pursuer?.());
    // (the police helicopter's roofs, this run's: after a change to the code, the helicopter's or this file's, it's
    // given them again, not left asking the controllers from before)
    if (trafficSystem.policeHeli && trafficSystem.policeHeli.roofAt !== heliRoofAt) trafficSystem.policeHeli.roofAt = heliRoofAt;
    policeHeliHome();
    mapSystem.setPoliceHeli?.(trafficSystem.policeHeli?.active && !trafficSystem.policeHeli.leaving ? trafficSystem.policeHeli.position : null);
    hunt.update();
    if (!XBOX || radarTick || mapSystem.isFullMapOpen) mapSystem.update();
    muralQuest.update();
    placeChampionSign();
    renderRockPaperScissor(rockPaperScissor.validateOpponent(), rpsNow);
    // (by the clock, as the weather is: a frame of play counts at most 0.05 s, and none while the page was hidden)
    if (lightingSystem.activePresetId === 'now' && Date.now() - nowCheckedAt > 60e3) {
      nowCheckedAt = Date.now();
      selectTime('now');
    }
    if (Date.now() - weatherAskedAt > 15 * 60e3) askWeather();
    precipitation.update(cameraSystem.camera, elapsed);
    fallingLeaves.update(cameraSystem.camera, elapsed);
    audioSystem.update(dt, elapsed, cameraSystem.camera, lightingSystem.lookId === 'midnight');
    outdoors.update(dt, elapsed, cameraSystem.camera);
    {
      const car = controllerManager.entities.car;
      const driving = controllerManager.activeMode === 'car' && car;
      audioSystem.tireSkid(driving ? car.skid || 0 : 0, driving ? Math.max(Math.abs(car.speed), car.spinSpeed || 0) : 0);
      // a car's nitrous and its exhaust's pops, and either player's bottle filled under a gas station's canopy (controllers.js)
      audioSystem.ownCar(driving ? car : null);
      for (const cm of [controllerManager, split.drawn ? split.second.cm : null]) {
        const c = cm?.entities.car;
        if (c?.nos) c.nos.pump = cm.activeMode === 'car' && insideCanopy(gasCanopies, c.position.x, c.position.z);
      }
      // the road under the wheels: brick, gravel, planks, wet roads' hiss, and the bicycle's gear changes
      audioSystem.ride(controllerManager.getActiveEntity(), controllerManager.activeMode);
    }
    mark('light, map, weather, sound');
  }

  const frame = (f) => {
    profAt = performance.now();
    prof.cur.clear();
    renderer.info.reset();
    const now = f.time * 1000;
    // the real time since the last frame, by the clock (f.dt is held to 0.05 s for the game's own step, so a badge or a
    // recording clock read from it couldn't go below 20 frames a second): the frame-rate badge, the slow watch and
    // the recording's length
    const rawDt = frameAt ? (profAt - frameAt) / 1000 : f.dt;
    frameAt = profAt;
    const dt = Math.min(Math.max(f.dt, 0.001), 0.05);
    const practicing = shrineTutorial.active;
    if (practicing) {
      combat.updatePractice(dt);
      controllerManager.updateCombatPractice(dt);
      combat.resolveBatSlam();
      shrineTutorial.update(dt);
      trialStick.update(combatPlayer.rig, shrineTutorial.active || shrineTrial.active);
      cameraSystem.update(dt, elapsed);
      updateMouseLookHint();
    } else if (shrineRestartDialog.hidden) stepWorld(f, dt, rawDt, now);
    shrineTint.classList.toggle('active', shrineTrial.active && !mapSystem.isFullMapOpen);
    // on the Xbox, short of processor, the culling runs every third frame and the ground's streaming every fourth (each
    // at once after a jump of the camera, and the culling every frame of a split screen, which culls twice a frame)
    const camAt = cameraSystem.camera.position;
    const leapt = Math.abs(camAt.x - lastChecked.x) + Math.abs(camAt.z - lastChecked.z) > 40;
    checkTick++;
    // the full map, once faded in, covers the whole view: the city isn't drawn under it (nor culled for drawing),
    // which gives the map's own drawing the frame; the canvas keeps the last picture, and closing it draws again
    const mapCovers = warmedUp && mapSystem.isFullMapOpen && mapOpenedAt != null && performance.now() - mapOpenedAt > 300 && !videoRecorder.recording;
    // the warm-up frame draws every chunk (below); a first frame without one culls as every later frame does
    const warmupFrame = !warmedUp && !warmStart && QUALITY.shadows && !XBOX;
    if (!warmupFrame && !mapCovers && (!warmedUp || !XBOX || split.drawn || wasSplit || leapt || checkTick % 3 === 0)) {
      updateSceneCulling(camAt);
      lastChecked.copy(camAt);
    }
    wasSplit = split.drawn;
    if (warmedUp && TIER.warmReach) warmAhead(elapsed);
    // (the tiles wanted looked for every fourth frame on every device and in split screen: a player covers a few metres
    // in four frames against 500 m tiles, and each look walks every tile of the town; at once after a leap)
    if (TIER.stream && (!warmedUp || leapt || checkTick % 4 === 1)) {
      const { x, z } = cameraSystem.camera.position;
      const two = split.drawn ? split.second.camera.position : null;
      updateGroundStreaming(x, z, two?.x, two?.z);
      houseStream?.update(x, z, two?.x, two?.z);
    } else if (TIER.stream) putStreamedGround(); // (the tiles waiting go in one a frame, between the Xbox's scans)
    // the far city's blocks give way to the detailed buildings and houses now drawn (far-city.js)
    farCityPart.made.update(rawDt, cameraSystem.camera.position);
    // the still parts' script copies let go once uploaded; the memory logged again once they've mostly gone
    if (warmedUp && (++releaseFrame & 31) === 0) {
      freedSinceReport += releaseUploaded(renderer);
      if (MEASURE_MEMORY && freedSinceReport > 0 && elapsed - reportedAt > 12) {
        reportedAt = elapsed; freedSinceReport = 0;
        reportMemory(scene, renderer, log, TIER.name !== 'full');
      }
    }
    basketball.afterCharacter();
    // Traffic collisions can move the player after controller updates; finalize moving hierarchies here.
    combatEffects.update(dt, cameraSystem.camera, { split: split.drawn, showNumbers: !mapSystem.isFullMapOpen,
      blindness: combat.smokeBlindness, playerPosition: combatPlayer.position, weaponRoot: trialStick.root, rig: combatPlayer.rig });
    for (const root of dynamicRoots) root.updateMatrixWorld();
    mark('culling');

    // Render frame via TSL RenderPipeline (SSR + Bloom)
    if (!warmedUp && !warmStart && QUALITY.shadows && !XBOX) {
      // First frame = pipeline warm-up behind the loading screen, for what precompileShaders() can't reach (the shadow
      // map passes): with frustum culling off, every visible material's pipelines compile now instead of stalling the
      // first time the camera turns towards it (one chunk / shadow stand-in per shared pipeline is enough)
      const culled = [];
      const pipelines = new Set();
      scene.traverseVisible((o) => {
        const pipeline = o.userData.sharesPipelineWith || o;
        if (pipelines.has(pipeline)) return;
        pipelines.add(pipeline);
        if (o.frustumCulled) {
          culled.push(o);
          o.frustumCulled = false;
        }
      });
      renderPipeline.render();
      for (const o of culled) o.frustumCulled = true;
      markInit('warmup');
    }
    // the far shaders compiled during play (compileLater) leave the renderer drawing into the scene pass's target
    // between their steps, which would keep every frame off the screen: each frame starts from the screen
    renderer.setMRT(null);
    renderer.setRenderTarget(null);
    characterEditor.render();
    smokeView.update(cameraSystem.camera, combatPlayer.position, shrineTrial.active ? combat.smokeBlindness : 0);
    gpuTime.begin();
    if (mapCovers) {
      // (nothing drawn: see mapCovers)
    } else if (split.drawn && warmedUp) {
      // each half with what's near its own camera shown, the far chunks hidden from it (scene-culling.js), and its own
      // rain or snow, murk under the river, airport and livery; the first player's come back with the next frame
      const cam2 = split.second.camera;
      const aspect = stage.w / 2 / stage.h;
      split.view.render([
        bankView(0, aspect) ?? { scene, camera: cameraSystem.camera },
        bankView(1, aspect) ?? { scene, camera: cam2, before: () => {
          updateSceneCulling(cam2.position);
          moonPart.made.update(cam2);
          starsPart.made.update(cam2, starsAt(cam2));
          precipitation.update(cam2, elapsed);
          if (lightingSystem.uUnder) lightingSystem.uUnder.value = underAt(cam2.position);
          airportPart.made.update?.(0, cam2.position);
          liveryPart.made.update(0, elapsed, cam2.position, null);
        } }
      ]);
      moonPart.made.update(cameraSystem.camera);
      starsPart.made.update(cameraSystem.camera, starsAt(cameraSystem.camera));
    } else {
      const room = bankView(0, stage.w / stage.h);
      if (room) {
        room.before();
        renderer.render(room.scene, room.camera);
      } else waterView(elapsed).render();
    }
    gpuTime.end();
    if (postcard.pending && !mapCovers && !mapSystem.isFullMapOpen) {
      postcard.capture(renderer.domElement, cameraSystem.camera, split.drawn, playerOnFoot());
    }
    mark('render');
    if (warmedUp && !mapCovers) frameSamples?.push(rawDt * 1000);
    prof.n++;
    prof.draws += renderer.info.render.drawCalls;
    prof.tris += renderer.info.render.triangles;
    {
      let t = 0;
      for (const v of prof.cur.values()) t += v;
      if (t > prof.worst) {
        prof.worst = t;
        prof.worstLine = [...prof.cur].filter(([, v]) => v >= 2).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
      }
      if (warmedUp) watchWork(t, rawDt);
    }
    if (elapsed >= prof.next && warmedUp) {
      prof.next = elapsed + 10;
      const parts = [...prof.parts].map(([k, v]) => `${k} ${(v / prof.n).toFixed(1)}`).join(', ');
      let logic = 0;
      for (const [k, v] of prof.parts) if (k !== 'render') logic += v / prof.n;
      const gpu = gpuTime.take();
      log(`[frame] ms a frame: ${parts}; logic ${logic.toFixed(1)}, render ${((prof.parts.get('render') || 0) / prof.n).toFixed(1)}, GPU ${gpu == null ? 'n/a' : gpu.toFixed(1)}; ${Math.round(prof.draws / prof.n)} draws, ${(prof.tris / prof.n / 1e6).toFixed(2)}M triangles; slowest ${prof.worst.toFixed(0)} (${prof.worstLine})`);
      if (frameSamples?.length) {
        frameSamples.sort((a, b) => a - b);
        const percentile = (p) => frameSamples[Math.ceil(frameSamples.length * p) - 1].toFixed(2);
        log(`[render profile] ${TIER.name}, ${frameSamples.length} frames, median ${percentile(0.5)} ms, p95 ${percentile(0.95)} ms`);
        frameSamples.length = 0;
      }
      prof.worst = 0;
      prof.lastDraws = prof.draws / prof.n;
      prof.parts.clear(); prof.n = prof.draws = prof.tris = 0;
      // once a run, what the camera has in front of it, part by part (triangle-report.js)
      // (and on the Xbox again whenever a view draws a lot, at most once a minute, to see what's behind it)
      const many = XBOX && prof.lastDraws > 350 && elapsed >= (prof.reportAgain || 0);
      if (!prof.measured || many) {
        prof.reportAgain = elapsed + 60;
        if (!prof.measured && renderer.userData.deviceLine) log(renderer.userData.deviceLine + ' (as found when the page opened)');
        prof.measured = true;
        showTriangles.frame = `${parts}; ${renderer.info.render.drawCalls} draws`;
        // (the shadow cascades' walks only while shadows are drawn)
        showTriangles(reportTriangles(scene, cameraSystem.camera, renderer.shadowMap.enabled ? lightingSystem.sunLight.shadow : null));
      }
    }
    if (!warmedUp) {
      warmedUp = true;
      markInit('firstFrame');
      // The loading screen stays up until the GPU has got through the first frame (and the pipelines its warm-up
      // compiled), i.e. until the city is actually on screen
      const device = renderer.backend.device;
      if (loadingStatus) loadingStatus.textContent = 'Waiting for graphics to finish the first frame...';
      Promise.resolve(device && device.queue.onSubmittedWorkDone()).catch(() => {}).then(() => {
        markInit('gpu');
        log(`[init] ${initTimings.join(', ')}`);
        initTimings = null;
        // Lamp's preview draws no frames on a screen, so a fade would never finish there: it goes at once.
        if (loadingOverlay && window.lampPreview) loadingOverlay.style.transition = 'none';
        if (loadingOverlay) loadingOverlay.classList.add('hidden');
        const guided = featureGuide.welcome();
        // the walking tour's popup, once the city's on screen (not after a change of code, nor in split screen,
        // nor on the first visit, when the feature guide has the screen)
        if (!guided && !split.drawn) tour?.offer();
        warm.compiled = true;
        // every kind of car ready to get into, compiled a few seconds into play (compileLater)
        const carsReady = compileLater([controllerManager.carsToPrepare()], { detached: true, what: 'cars to get into' });
        // and the squirrels' and the deer's skinned bodies (animals.js; none on the Xbox)
        const animalsReady = !XBOX && animalsPart.made?.toPrepare ? compileLater([animalsPart.made.toPrepare()], { detached: true, what: 'animals' }) : null;
        // the Night Run's gates, bands and ghost, so starting one compiles nothing: after those two, not alongside them
        // (three.js keeps one compile's state at a time: a third at once was seen to find it taken, night-run.js)
        Promise.allSettled([carsReady, animalsReady]).then(() => compileLater([nightRun.toPrepare()], { detached: true, what: 'the Night Run gates and ghost' }));
        audioSystem.ready = true;
        // Lamp: the Mac app lets the page play sound unasked, so the city is heard as it appears, not at the first key
        audioSystem.unlock();
        setLoadingProgress(1);
        // the town painted from above for the far ground (outskirts.js), once the city's on screen
        if (QUALITY.outskirts) setTimeout(() => paintTown({ blocks: cityBlocks.allBlocks, canopy: streetDetails.canopy }), 1000);
      });
    }

    // Telemetry uses wall time, not the clamped simulation step, so slow frames and high-refresh displays report
    // their actual frame rate (updates DOM every 250ms).
    frameCount++;
    fpsTimer += Math.max(0, rawDt);
    hud.clock += Math.max(0, rawDt);
    // The speed, the needle and the gear follow every frame, not the slower telemetry below
    {
      const ent = controllerManager.getActiveEntity();
      const dialMode = controllerManager.activeMode;
      // the gear and revs only for an engine that turns wheels (not the helicopter, the kayak, a hoverboard or a bicycle)
      const geared = dialMode === 'car' && ent.gears !== false ? '1' : '';
      if (document.body.dataset.geared !== geared) document.body.dataset.geared = geared;
      if (document.body.dataset.mode !== dialMode) document.body.dataset.mode = dialMode;
      const mphExact = (dialMode === 'kayak' || dialMode === 'eagle' ? ent.groundSpeed || 0 : Math.hypot(ent.speed, ent.strafeSpeed || 0)) * 2.237;
      const mph = Math.round(mphExact);
      if (elSpeed && mph !== hud.shownMph) { hud.shownMph = mph; elSpeed.textContent = String(mph); }
      // (written only when it moves by a pixel's worth: each new value is a style to work out again)
      if (elSpeedMeter && dialScale.max) {
        const fill = Math.round(Math.min(1, mphExact / dialScale.max) * 200) / 200;
        if (fill !== hud.shownFill) { hud.shownFill = fill; elSpeedMeter.style.transform = `scaleX(${fill})`; }
      }
      // the street's speed limit beside it, in the car or on the bike, looked up four times a second
      if (elLimit && hud.clock - (hud.limitAt || 0) >= 0.25) {
        hud.limitAt = hud.clock;
        const p = ent.position, road = ((dialMode === 'car' && !ent.train) || dialMode === 'cyclist'); // (not a train's: its line isn't the street's)
        let limit = road ? speedLimitAt(p.x, p.z, ent.heading) : 0;
        // kept a couple of seconds off the street (cutting a corner, a lawn, a lot) so the sign doesn't blink
        if (limit) hud.limitSeen = hud.clock;
        else if (road && hud.shownLimit && hud.clock - (hud.limitSeen || 0) < 2.5) limit = hud.shownLimit;
        if (limit !== hud.shownLimit) {
          hud.shownLimit = limit;
          elLimit.hidden = !limit;
          if (limit) elLimitMph.textContent = String(limit);
        }
        elLimit.classList.toggle('over', !!limit && mphExact > limit + 10);
      }
      if (split.drawn) {
        const mode2 = split.second.cm.activeMode;
        split.second.drawHud(mode2 === 'person' ? RUN_SPEED * 2.237 : topSpeedMph[mode2]);
      }
      if (elSprint) {
        const showSprint = dialMode === 'person' && !ent.onBus && !ent.swimming && !ent.chute;
        if (elSprint.hidden === showSprint) elSprint.hidden = !showSprint;
        if (showSprint) {
          const stamina = Math.round(ent.sprintStamina * 100);
          if (elSprintMeter.value !== stamina) elSprintMeter.value = stamina;
          elSprint.classList.toggle('on', ent.sprinting);
        }
      }
      // a car's nitrous: what's left in its bottle, lit while it's open
      if (elNos) {
        const nos = dialMode === 'car' ? ent.nos : null;
        if (elNos.hidden !== !nos) elNos.hidden = !nos;
        if (nos) {
          const left = Math.round(nos.left * 100) / 100, lit = nos.on > 0.1;
          if (left !== hud.nosLeft) { hud.nosLeft = left; elNosFill.style.transform = `scaleX(${left})`; }
          if (lit !== hud.nosLit) { hud.nosLit = lit; elNos.classList.toggle('on', lit); }
        }
      }
      // the gear and revs are worked out ten times a second, which is the rate the engine sound reads them at
      if (geared && elGear && hud.clock - hud.lastClock >= 0.1) {
        // (through a burnout, by its spinning back wheels)
        const read = gearReadout(Math.max(Math.abs(ent.speed), ent.spinSpeed || 0), ent.speed >= 0 || ent.spinSpeed > 0.5);
        if (read.gear !== hud.shownGear) { hud.shownGear = read.gear; elGear.textContent = read.gear; }
        if (elRpm && read.rpm !== hud.shownRpm) { hud.shownRpm = read.rpm; elRpm.textContent = String(read.rpm); }
      }
    }
    if (fpsTimer >= 0.25) {
      const currentFps = Math.round(frameCount / fpsTimer);
      frameCount = 0;
      fpsTimer = 0;

      const activeEnt = controllerManager.getActiveEntity();
      const mode = controllerManager.activeMode;
      // Lamp: height above the ground below (terrain.js)
      const { x, y, z } = activeEnt.position;
      const ground = groundHeight(x, z);
      const surface = mode === 'eagle' ? Math.max(ground, waterLevel(x, z) ?? ground) : ground;
      const altFt = Math.max(0, Math.round((y - surface) * 3.281));

      if (elFps) {
        elFps.textContent = String(currentFps);
        elFps.className = currentFps >= 50 ? 'fps-ok' : currentFps >= 30 ? 'fps-warn' : 'fps-bad';
      }
      const jumping = !!controllerManager.exitJump();
      const getIn = getInNow();
      updateMdenGearToggle();
      updateDiagPrompt(getIn);
      const passenger = controllerManager.entities.person.booberRide;
      const trip = passenger ? trafficSystem.booberTripStatus(passenger) : null;
      const skipWords = passenger && trip?.phase === 'en-route' ? 'Skip to destination' : '';
      watchBoat();
      if (jumping !== jumpOut || getIn !== getInWords) {
        jumpOut = jumping;
        getInWords = getIn;
        renderControlHints(mode);
        touchControls.setGetOutWords(mode === 'person' ? getIn || 'Get in' : mode === 'eagle' ? 'Return to departure point' : jumping ? 'Jump out' : 'Get out');
      }
      if (skipWords !== booberSkipWords) {
        booberSkipWords = skipWords;
        touchControls.setUpWords(skipWords || 'Jump');
        renderControlHints(mode);
      }
      buildDial(mode, activeEnt.drive);
      if (elAltitude) elAltitude.textContent = altFt.toLocaleString('en-US');
      if (mode === 'eagle' && elEagleClimb && elEagleLift) {
        const feetPerMinute = Math.round(activeEnt.verticalSpeed * 196.85 / 10) * 10;
        const status = activeEnt.takeoff ? 'Taking off' : activeEnt.thermalName ? 'Thermal lift'
          : activeEnt.verticalSpeed > 1 ? 'Climbing' : activeEnt.verticalSpeed < -2 ? 'Diving'
          : activeEnt.wingbeat > 0.5 ? 'Flapping' : 'Gliding';
        elEagleClimb.textContent = climbFormat.format(feetPerMinute);
        elEagleLift.textContent = status;
        elEagleLift.dataset.lift = String(Boolean(activeEnt.thermalName));
      }
      // The street corner of the player on the follow cameras, of the camera itself on the scenic ones
      const where = cameraSystem.getActivePreset().category === 'follow' ? activeEnt.position : cameraSystem.currentPos;
      updateChampion(now, where);
      if (arrival && Math.hypot(where.x - arrival.x, where.z - arrival.z) > 25) arrival = null;
      renderLocation(racetrack.active ? racetrack.placeLabel(where.x, where.z, activeEnt) : getLocationLabel(where.x, where.z, arrival?.id), racetrack.active ? null : busLine());
      // (no notice coming onto the Border to Border Trail: the place name up top already says so)
    }
  };


  // The city reads its own keys and draws its own touch controls; a controller, and the preview's moves, come as the
  // first pad. The canvas goes back under the HUD, where the page laid it out.
  // Lamp: where the player is, kept through a change Lamp makes while the city is played (lamp-game.js, "Changes while
  // it's played"): the mode, where each of the person, car, bike and helicopter is, which way it faces and how fast it
  // goes, the camera and its zoom, the time of day, and whether the full map is open and the HUD hidden. The new code
  // starts from it once it has built the city, before its first frame; a field an older snapshot lacks keeps its
  // start value.
  function snapshot() {
    const entities = Object.fromEntries(Object.entries(controllerManager.entities).map(([mode, entity]) => [mode,
      mode === 'person' ? (booberPlayerSnapshotPosition(entity, { includeSpeed: true })
        || { x: entity.position.x, y: entity.position.y, z: entity.position.z, heading: entity.heading, speed: entity.speed || 0 })
        : { x: entity.position.x, y: entity.position.y, z: entity.position.z, heading: entity.heading, speed: entity.speed || 0 }]));
    return { version: 2, robbery: robbery.snapshot(), activeMode: controllerManager.activeMode, entities, eagle: eagleSnapshot(), wardrobe: controllerManager.wardrobe, camera: cameraSystem.activePresetId,
             zoom: cameraSystem.zoomMultiplier, time: lightingSystem.activePresetId,
             map: mapSystem.isFullMapOpen, hudHidden: document.body.classList.contains('hud-minimized'),
             split: { on: split.on, offered: split.offered, second: split.second?.snapshot() ?? null }, golf: golf.snapshot(), fishing: fishing.snapshot(), basketball: basketball.snapshot(),
             // (a train the player has: where on its line, and how fast it's going)
             train: controllerManager.entities.car.train ? { ...controllerManager.carLook, v: controllerManager.entities.car.train.v } : null };
  }
  function startFrom(state) {
    if (state?.version !== 2) return;
    robbery.restore(state.robbery);
    if (state.wardrobe) {
      controllerManager.setWardrobe(state.wardrobe);
      syncWardrobe();
    }
    if (state.train?.kind === 'train') controllerManager.resumeTrain(state.train);
    for (const mode of Object.keys(controllerManager.entities)) {
      const p = state.entities?.[mode];
      if (!p || ![p.x, p.y, p.z, p.heading].every(Number.isFinite)) continue;
      restorePlace(mode, p);
      if (Number.isFinite(p.speed)) controllerManager.entities[mode].speed = p.speed;
    }
    selectMode(state.activeMode === 'eagle' ? 'person' : Object.hasOwn(controllerManager.entities, state.activeMode) ? state.activeMode : controllerManager.activeMode);
    if (state.activeMode === 'eagle' && state.eagle) startEagle(state.eagle);
    if (state.time) selectTime(state.time);
    if (state.camera) selectCamera(state.camera, true);
    if (Number.isFinite(state.zoom)) cameraSystem.zoomMultiplier = state.zoom;
    if (typeof state.hudHidden === 'boolean') hudChosen = true;
    if (typeof state.hudHidden === 'boolean' && hudToggleBtn && state.hudHidden !== document.body.classList.contains('hud-minimized')) hudToggleBtn.click();
    if (state.map === true) mapSystem.toggleFullMap(true);
    // split screen as it was: the second player where they were, drawn again once the frame sees both controllers
    if (state.golf && controllerManager.activeMode === 'person') golf.restore(state.golf);
    if (state.fishing && controllerManager.activeMode === 'person') fishing.restore(state.fishing);
    // (a delivery round runs in any mode, so it's taken up whatever the player is in)
    if (state.basketball && !state.split?.on) basketball.restore(state.basketball);
    if (state.split) { split.on = state.split.on === true; split.offered = state.split.offered === true; split.kept = state.split.second; }
  }

  // sharp: drawing smaller never made frames faster here (the log showed it undone every time), it only blurred the city
  // fill: drawn at the window's shape everywhere but the Xbox (stage.js), which keeps the fixed 1920x1080 stage
  let stopFilling = null;
  // A frame that throws is logged with where it came from and skipped, rather than stopping the game's loop for good
  // (a frozen picture); in the first frames after a start or a change it's thrown on, so a change that fails as it runs
  // still goes back out Lamp's safe way
  let framesRun = 0;
  const said = new Set();
  const guardedFrame = (f) => {
    try { frame(f); framesRun++; } catch (e) {
      if (framesRun < 30) throw e;
      const key = String(e?.message || e);
      if (!said.has(key)) { said.add(key); log(`[frame] skipped a frame that failed: ${e?.stack ? e.stack.split('\n').slice(0, 8).join(' | ') : key}`); }
    }
  };
  game({ renderer, init() {
    framesRun = 0;
    const passenger = controllerManager.entities.person;
    const resetRide = resetBooberRideForRestore({
      passenger,
      leaveBoober: (exit) => controllerManager.leaveBoober(exit),
      releasePickup: () => booberBookedVehicle && trafficSystem.releaseBooberPickup(booberBookedVehicle)
    });
    booberRideState = resetRide.state;
    booberBookedVehicle = null;
    booberReboardUntil = 0;
    // the Xbox: Lamp's stage at 1920x1080 (scale 1); elsewhere the window's shape at the tier's pixels
    stopFilling?.();
    stopFilling = fillWindow(renderer, (w, h) => { stage = { w, h }; fitCameras(); });
    const was = pendingRestore(); if (was) startFrom(was); else golf.resume(); // (a golf round saved at the last close)
  // (on an Xbox too: the runtime's own steps, from 1920x1080, undid its smaller size and left it at 960x540 or full size)
  }, frame: guardedFrame, touch: false, keyboard: false, snapshot, sharp: XBOX || TIER.name !== 'phone', fill: FILLS,
    // What this run made that no part keeps goes with it: the map and the camera system are made afresh by the next.
    // (the sound too: the next run makes its own, and this one's left playing would layer under it, frozen, a voice
    // more each run, until the browser runs out and the sound cuts out)
    dispose() { closeShrineRestart(); shrineTutorial.cancel(); shrineTrial.reset(); removeColliders([shrine.collider]); shrine.dispose(); trialStick.dispose(); trialPotions.dispose(); trialEffects.dispose(); combatEffects.dispose(); shrinePrompt.hidden = true; shrineTint.classList.remove('active');
      combatDamage.classList.remove('flash'); combatDamage.style.removeProperty('--low-health-opacity');
      combatCombo.textContent = ''; combatCombo.classList.remove('pop');
      combat.reset(); combatKnockout.hidden = true; combatHud.hidden = true; combatRating.classList.remove('flash');
      tour?.dispose(); basketball.dispose(); characterEditor.dispose(); controllerManager.characterAccessories.dispose(); offer.removeEventListener('keydown', chooseAnswer); offer.removeEventListener('close', answerOffer); if (offer.open) offer.close();
      questScene.crowd.meshes.forEach(m => m.removeFromParent()); questScene.pin.removeFromParent(); questScene.bag.removeFromParent();
      stopFilling?.(); captions.clear(); bankLobbies.dispose(); bankHud.forEach(hud => hud.dispose()); bankBoundary.removeFromParent(); boundaryGeometry.dispose(); boundaryMaterial.dispose(); audioSystem.dispose(); golf.dispose(); fishing.dispose(); build.dispose(); rpsListeners.abort(); clearRockPaperScissor(); missions?.dispose(); darts.dispose(); featureGuide.dispose(); foodDeliveryHud.dispose(); foodDeliveryHighlight.dispose(); controllerManager.interactOnE = null; gameDay.dispose(); nightRun.dispose(); streetRace?.dispose(); baseball.dispose(); fieldGoal.dispose(); cricket.dispose(); paintball.dispose(); foamBlaster.dispose(); sideQuests.dispose(); groundShade.group.removeFromParent(); groundShade.dispose(); split.second?.dispose(); split.view?.dispose(); document.body.classList.remove('split');
      controllerManager.disposeWardrobeHat(); controllerManager.eagle?.dispose(); cameraSystem.release(); mapSystem.release(); renderPipeline.dispose(); colorGrade.dispose(); reflectionView?.dispose(); aoPass?.dispose(); scenePass.dispose(); } });
  container.appendChild(renderer.domElement);
}

// A start that fails (a builder's error, a file that didn't come) says so where the loading screen says what it's
// doing, rather than leaving its bar sweeping for good; what went wrong goes to the log
initApp().catch((e) => {
  log(`[init] the city couldn't be built: ${e?.stack || e}`);
  console.error(e);
  const overlay = document.getElementById('loading-overlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  const track = overlay.querySelector('.loader-track');
  if (track) track.style.visibility = 'hidden';
  const status = document.getElementById('loading-status');
  if (status) status.textContent = 'The city couldn\'t load. Close Go To Ann Arbor and open it again.';
});
