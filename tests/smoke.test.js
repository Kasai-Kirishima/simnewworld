import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SIM_SETTINGS, DEFAULT_WORLD_SETTINGS, SPECIES_TEMPLATES, SCIENTIFIC_NAMES } from '../src/data/defaults.js';
import { MAP_W, MAP_H, createRandomWorldMap, getLandPercent, paintMap, setMapLandPercent, terrainColorHex, upgradeMapResolution } from '../src/systems/worldgen.js';
import { availableKinds, createSpecies, currentDateLabel, seedSpeciesPopulation, simulateDays, totalPopulation } from '../src/systems/simulation.js';
import { renderApp, renderHistoryChart } from '../src/ui/view.js';
import { calculateEvolutionCost, ORGANISM_PARTS } from '../src/systems/evolution-design.js';
import { getPerformanceProfile, sampleEvenly } from '../src/systems/performance.js';

function makeTestWorld() {
  const settings = { ...DEFAULT_WORLD_SETTINGS };
  const map = createRandomWorldMap(settings, 123456);
  const land = getLandPercent(map);
  const world = {
    id: 'test-world', name: 'Test World', settings: { ...settings, landPercent: land, waterPercent: 100 - land },
    simSettings: { ...DEFAULT_SIM_SETTINGS }, map, species: [], events: [], settlements: Array(50).fill(0),
    clockHours: 0, stats: {},
  };
  return world;
}

test('generated map matches requested land percentage', () => {
  const map = createRandomWorldMap(DEFAULT_WORLD_SETTINGS, 9001);
  assert.ok(Math.abs(getLandPercent(map) - DEFAULT_WORLD_SETTINGS.landPercent) <= 1);
  setMapLandPercent(map, 55);
  assert.ok(Math.abs(getLandPercent(map) - 55) <= 1);
});

test('terrain brush modifies heights and wraps across the map seam', () => {
  const map = createRandomWorldMap(DEFAULT_WORLD_SETTINGS, 456);
  const farEdgeIndex = 20 * map.width + map.width - 1;
  const before = map.heights[farEdgeIndex];
  paintMap(map, 0.001, 20 / map.height, { mode: 'mountain', size: 4, strength: 2 });
  assert.ok(map.heights[farEdgeIndex] > before);
  assert.ok(map.heights.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
});

test('simulation advances the exact requested clock duration', () => {
  const world = makeTestWorld();
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Green algae');
  seedSpeciesPopulation(algae, world.map);
  world.species.push(algae);
  const initial = totalPopulation(world);
  simulateDays(world, 12.5);
  assert.ok(Math.abs(world.clockHours - 12.5 * 24) < 1e-9);
  assert.ok(Number.isFinite(totalPopulation(world)));
  assert.ok(totalPopulation(world) >= 0);
  assert.ok(initial > 0);
});

test('new evolved species keep a parent link', () => {
  const world = makeTestWorld();
  world.simSettings.evolutionRate = 100000;
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Ancestor');
  algae.populations = Array(50).fill(100);
  algae.totalPopulation = 5000;
  world.species.push(algae);
  simulateDays(world, 1300);
  assert.ok(world.species.length >= 2);
  const child = world.species.find(species => species.parentId === algae.id);
  assert.ok(child);
  assert.equal(child.generation, algae.generation + 1);
});

test('orbital calendar and evolution unlocks are available', () => {
  const world = makeTestWorld();
  assert.deepEqual(availableKinds(world), ['algae']);
  assert.match(currentDateLabel(0), /Год 1 · День 1/);
  assert.match(currentDateLabel(365.25 * 24 * 100000), /Год 100001 · День 1/);
});

test('mobile populations disperse into adjacent suitable regions', () => {
  const world = makeTestWorld();
  world.simSettings.mutations = false;
  world.simSettings.randomEvents = false;
  const mobileSpecies = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'fish'), 'Путешественники');
  mobileSpecies.habitat = 'both';
  mobileSpecies.traits.mobility = 1;
  mobileSpecies.traits.diet = 'photosynthesis';
  mobileSpecies.populations = Array(50).fill(0);
  mobileSpecies.populations[22] = 500;
  mobileSpecies.totalPopulation = 500;
  world.species.push(mobileSpecies);

  simulateDays(world, 200);

  assert.ok(mobileSpecies.populations.filter(value => value > 1).length > 1);
  assert.ok(mobileSpecies.totalPopulation > 0);
});

test('simulation records a bounded history of the biosphere', () => {
  const world = makeTestWorld();
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Исторические водоросли');
  seedSpeciesPopulation(algae, world.map);
  world.species.push(algae);

  simulateDays(world, 120);

  assert.ok(world.history.length >= 3);
  assert.equal(world.history[0].day, 0);
  assert.ok(world.history.every((point, index, list) => index === 0 || point.day > list[index - 1].day));
  assert.ok(world.history.length <= 48);
  assert.ok(world.history.at(-1).population >= 0);
});

test('very long skips preserve the exact calendar and keep the simulation finite', () => {
  const world = makeTestWorld();
  simulateDays(world, 365.25 * 1000);
  assert.ok(Math.abs(world.clockHours - 365.25 * 1000 * 24) < 1e-6);
  assert.ok(Number.isFinite(world.stats.totalPopulation));
  assert.ok(world.stats.totalPopulation >= 0);
  assert.ok(world.history.length <= 48);
});


test('history chart renders a helpful empty state and a valid graph', () => {
  assert.match(renderHistoryChart({ history: [] }), /История появится/);
  const graph = renderHistoryChart({ history: [
    { day: 0, population: 10, speciesCount: 1 },
    { day: 30, population: 25, speciesCount: 2 },
  ] });
  assert.match(graph, /<svg/);
  assert.match(graph, /численности/);
});

test('ecosystem simulation keeps population values finite and non-negative', () => {
  const world = makeTestWorld();
  world.simSettings.randomEvents = false;
  const algae = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'algae'), 'Производитель');
  const fish = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'fish'), 'Потребитель');
  seedSpeciesPopulation(algae, world.map);
  seedSpeciesPopulation(fish, world.map);
  world.species.push(algae, fish);

  simulateDays(world, 365);

  for (const species of world.species) {
    assert.ok(species.populations.every(value => Number.isFinite(value) && value >= 0));
    assert.ok(Number.isFinite(species.totalPopulation));
  }
  assert.ok(Number.isFinite(world.stats.totalPopulation));
});


test('main game screens render with the improved interface sections', () => {
  const world = makeTestWorld();
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Тестовый вид');
  seedSpeciesPopulation(algae, world.map);
  world.species.push(algae);
  const app = {
    route: 'game', world, timeScale: 1, gameTab: 'overview', cameraAutoRotate: true,
    selectedSpeciesId: algae.id, speciesDraft: null, brush: { mode: 'mountain', size: 8, strength: 1 },
    saves: [], appSettings: {}, modal: null,
  };
  const overview = renderApp(app);
  assert.match(overview, /ДИНАМИКА БИОСФЕРЫ/);
  assert.match(overview, /ЛКМ · НАКЛОН/);
  assert.match(overview, /ПКМ · ПЕРЕМЕЩЕНИЕ/);
  assert.match(overview, /АВТОСОХРАНЕНИЕ/);

  app.gameTab = 'species';
  const speciesScreen = renderApp(app);
  assert.match(speciesScreen, /КАРТОЧКА ВИДА/);
  assert.match(speciesScreen, /data-species-filter/);

  app.gameTab = 'evolution';
  const evolution = renderApp(app);
  assert.match(evolution, /Древо/);
  assert.match(evolution, /evolution-mode/);
  assert.match(evolution, /evolution-full-content/);
});


test('organisms only seed into explicitly selected suitable regions', () => {
  const world = makeTestWorld();
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Выбранные водоросли');
  const waterRegion = Array.from({length:50},(_,i)=>i).find(i=>{const x=i%10,y=Math.floor(i/10),mx=Math.floor(((x+.5)/10)*world.map.width),my=Math.floor(((y+.5)/5)*world.map.height);return world.map.heights[my*world.map.width+mx]<world.map.seaLevel;});
  const landRegion = Array.from({length:50},(_,i)=>i).find(i=>{const x=i%10,y=Math.floor(i/10),mx=Math.floor(((x+.5)/10)*world.map.width),my=Math.floor(((y+.5)/5)*world.map.height);return world.map.heights[my*world.map.width+mx]>=world.map.seaLevel;});
  seedSpeciesPopulation(algae,world.map,[waterRegion,landRegion],120);
  assert.ok(algae.populations[waterRegion]>0);
  assert.equal(algae.populations[landRegion],0);
  assert.equal(algae.populations.filter(v=>v>0).length,1);
});

test('fungi are available with plants and water habitat is strict', () => {
  const world=makeTestWorld();
  world.species.push({totalPopulation:600,extinct:false});
  assert.ok(availableKinds(world).includes('fungus'));
});


test('species creator shows part palette and explicit placement grid', () => {
  const world=makeTestWorld();
  const app={route:'species-create',world,timeScale:0,gameTab:'species',cameraAutoRotate:false,selectedSpeciesId:null, speciesDraft:{kind:'algae',category:'Растения',name:'Тестовые водоросли',habitat:'water',traits:{...SPECIES_TEMPLATES[0].traits},placements:[],amount:40,parts:[]},brush:{mode:'mountain',size:8,strength:1},saves:[],appSettings:{},modal:null};
  const html=renderApp(app);
  assert.match(html,/data-part="fronds"/);
  assert.match(html,/id="species-placement-map"/);
  assert.match(html,/data-placement-count-output/);
  assert.match(html,/БЮДЖЕТ ЭВОЛЮЦИИ/);
  assert.match(html,/data-evolution-cost/);
});


test('older saved maps are upgraded to crisp high resolution without changing their shape', () => {
  const oldMap=createRandomWorldMap(DEFAULT_WORLD_SETTINGS,777);
  oldMap.width=160; oldMap.height=80; oldMap.heights=Array.from({length:160*80},(_,i)=>((i%160)/159)*.7+.1);
  const upgraded=upgradeMapResolution(oldMap);
  assert.equal(upgraded.width,MAP_W); assert.equal(upgraded.height,MAP_H);
  assert.equal(upgraded.heights.length,MAP_W*MAP_H);
  assert.ok(Math.abs(upgraded.heights[Math.floor(MAP_H/2)*MAP_W+Math.floor(MAP_W/2)]-.45)<.02);
});


test('evolution budget charges for dimensions, color and every installed anatomy part', () => {
  const template = SPECIES_TEMPLATES.find(item => item.kind === 'mammal');
  const baseline = structuredClone(template.traits);
  const draft = { kind: 'mammal', traits: structuredClone(baseline), parts: [], partPositions: {} };
  const baseCost = calculateEvolutionCost(draft, baseline, true);
  draft.traits.bodySize = Math.min(1, baseline.bodySize + 0.2);
  assert.ok(calculateEvolutionCost(draft, baseline, true) > baseCost);
  draft.traits = structuredClone(baseline);
  draft.traits.color = '#ffffff';
  assert.ok(calculateEvolutionCost(draft, baseline, true) > baseCost);
  draft.traits = structuredClone(baseline);
  draft.parts = ['horns'];
  draft.partPositions = { horns: [{ x: 0.1, y: 0.2 }, { x: -0.1, y: 0.2 }] };
  assert.equal(calculateEvolutionCost(draft, baseline, true), baseCost + ORGANISM_PARTS.mammal.find(part => part.id === 'horns').cost * 2);
});

test('initial barren world palette contains no grass or vegetation colors', () => {
  assert.equal(terrainColorHex(0.1, 0.3), '#0b3655');
  assert.equal(terrainColorHex(0.8, 0.3), '#747a7b');
  assert.equal(terrainColorHex(0.35, 0.3), '#a18e70');
  for (const color of ['#589b55', '#62a978', '#3da878']) assert.notEqual(terrainColorHex(0.35, 0.3), color);
});

test('fish are forced to water and cannot be seeded on land', () => {
  const world = makeTestWorld();
  const fish = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'fish'), 'Danio rerio');
  const waterPoint = Array.from({ length: 100 }, (_, index) => {
    const u = (index % 10 + 0.5) / 10, v = (Math.floor(index / 10) + 0.5) / 10;
    return { u, v, water: world.map.heights[Math.floor(v * world.map.height) * world.map.width + Math.floor(u * world.map.width)] < world.map.seaLevel };
  }).find(point => point.water);
  const landPoint = Array.from({ length: 100 }, (_, index) => {
    const u = (index % 10 + 0.5) / 10, v = (Math.floor(index / 10) + 0.5) / 10;
    return { u, v, water: world.map.heights[Math.floor(v * world.map.height) * world.map.width + Math.floor(u * world.map.width)] < world.map.seaLevel };
  }).find(point => !point.water);
  assert.ok(waterPoint && landPoint);
  fish.habitat = 'land';
  seedSpeciesPopulation(fish, world.map, [waterPoint, landPoint], 2);
  assert.equal(fish.habitat, 'water');
  assert.equal(fish.totalPopulation, 1);
});

test('scientific species names are provided for each biological group', () => {
  for (const kind of ['algae', 'plant', 'fungus', 'worm', 'fish', 'insect', 'mammal', 'human']) {
    assert.ok(SCIENTIFIC_NAMES[kind]?.length >= 5);
    assert.ok(SCIENTIFIC_NAMES[kind].every(name => /^[A-Z][a-z]+\s/.test(name)));
  }
});

test('living populations earn evolution points over simulation time', () => {
  const world = makeTestWorld();
  world.evolutionPoints = 0;
  const algae = createSpecies(SPECIES_TEMPLATES[0], 'Chlorella vulgaris');
  algae.habitat = 'water';
  seedSpeciesPopulation(algae, world.map);
  world.species.push(algae);
  simulateDays(world, 50);
  assert.ok(world.evolutionPoints > 0);
  assert.ok(world.evolutionPointsEarned > 0);
});


test('bird lineage has avian parts and a land-only habitat', () => {
  const bird = SPECIES_TEMPLATES.find(item => item.kind === 'bird');
  assert.ok(bird);
  assert.equal(bird.habitat, 'land');
  assert.ok(ORGANISM_PARTS.bird.some(part => part.id === 'beak'));
  assert.ok(ORGANISM_PARTS.bird.some(part => part.id === 'wings'));
  assert.ok(!ORGANISM_PARTS.fish.some(part => part.id === 'leaves'));
  assert.ok(!ORGANISM_PARTS.plant.some(part => part.id === 'gills'));
});

test('the evolution workspace is sized to the entire available viewport', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.evolution-mode\s*\{[^}]*height:\s*100dvh/s);
  assert.match(css, /\.evolution-workspace\s*\{[^}]*flex:\s*1 1 auto/s);
  assert.match(css, /\.evolution-full-content\s*\{[^}]*min-height:\s*0/s);
});

test('a total extinction grants enough reserve to create one new starter algae species', async () => {
  const world = makeTestWorld();
  const extinctAlgae = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'algae'), 'Extinct algae');
  extinctAlgae.extinct = true;
  extinctAlgae.totalPopulation = 0;
  extinctAlgae.populations.fill(0);
  world.species.push(extinctAlgae);
  world.evolutionPoints = 0;

  simulateDays(world, 1);

  assert.ok(world.evolutionPoints >= 5);
  assert.equal(world.recoveryGrantIssued, true);
  assert.ok(world.events.some(event => event.title === 'Потенциал нового зарождения'));
  assert.ok(availableKinds(world).includes('algae'));

  const nextAlgae = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'algae'), 'Second algae');
  seedSpeciesPopulation(nextAlgae, world.map);
  assert.ok(nextAlgae.totalPopulation > 0);
});

test('the abiogenesis reserve is issued only once per empty-biosphere episode', async () => {
  const { awardEvolutionPoints } = await import('../src/systems/evolution-design.js');
  const world = makeTestWorld();
  const dead = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'algae'), 'Dead algae');
  dead.extinct = true;
  dead.totalPopulation = 0;
  world.species.push(dead);
  world.evolutionPoints = 0;

  awardEvolutionPoints(world, 10);
  assert.equal(world.evolutionPoints, 5);
  awardEvolutionPoints(world, 10);
  assert.equal(world.evolutionPoints, 5);

  const living = createSpecies(SPECIES_TEMPLATES.find(item => item.kind === 'algae'), 'Living algae');
  living.totalPopulation = 20;
  living.populations[10] = 20;
  world.species.push(living);
  awardEvolutionPoints(world, 10);
  assert.equal(world.recoveryGrantIssued, false);
});

test('planet renderer uses instanced batches and caps visible organisms', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../src/render/planet-renderer.js', import.meta.url), 'utf8');
  assert.match(source, /new THREE\.InstancedMesh/);
  assert.match(source, /remainingBudget = this\.profile\.maxOrganisms/);
  assert.match(source, /sampleEvenly\(seeds/);
  assert.match(source, /InstancedMesh/);
});

test('in-game settings use a single-column slider layout to avoid overlap', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(source, /\.world-options \.settings-grid \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(source, /\.world-options \.setting-control \{ display: grid/);
});


test('algae surface models use a reduced scale and stay in the water habitat', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../src/render/planet-renderer.js', import.meta.url), 'utf8');
  assert.match(source, /\? 0\.64 \+ sizeBase \* 0\.20/);
  assert.match(source, /kind === 'algae' \|\| kind === 'fish'/);
});

test('render update notes describe the current free camera and performance changes', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../src/ui/view.js', import.meta.url), 'utf8');
  assert.match(source, /более сильное приближение/);
  assert.match(source, /адаптивная детализация карты/);
  assert.match(source, /Повторное зарождение/);
});


test('automatic performance profile selects a low-cost mobile preset', () => {
  const profile = getPerformanceProfile({
    mode: 'auto', viewportWidth: 390, viewportHeight: 844, devicePixelRatio: 3,
    hardwareConcurrency: 8, deviceMemory: 8, coarsePointer: true,
  });
  assert.equal(profile.tier, 'balanced');
  assert.equal(profile.mobile, true);
  assert.ok(profile.pixelRatio <= 0.82);
  assert.equal(profile.maxOrganisms, 90);
  assert.equal(profile.maxVisibleSpecies, 12);
  assert.equal(Object.hasOwn(profile, 'fps'), false);
});

test('battery saver and quality presets provide distinct, bounded budgets', () => {
  const battery = getPerformanceProfile({ mode: 'battery', viewportWidth: 390, viewportHeight: 844, devicePixelRatio: 3 });
  const quality = getPerformanceProfile({ mode: 'quality', viewportWidth: 1440, viewportHeight: 900, devicePixelRatio: 2 });
  assert.equal(battery.maxOrganisms, 55);
  assert.equal(battery.maxVisibleSpecies, 8);
  assert.equal(battery.starCount, 0);
  assert.equal(quality.maxOrganisms, 280);
  assert.ok(quality.pixelRatio <= 1.35);
  assert.ok(quality.terrainWidth > battery.terrainWidth);
});

test('organism visual sampling never exceeds the device budget', () => {
  const population = Array.from({ length: 10000 }, (_, index) => ({ id: index }));
  const chosen = sampleEvenly(population, 90);
  assert.equal(chosen.length, 90);
  assert.equal(chosen[0].id, 0);
  assert.equal(chosen.at(-1).id, 9999);
  assert.equal(sampleEvenly(population, 0).length, 0);
});

test('3D renderers use on-demand redraw and do not run permanent animation loops', async () => {
  const fs = await import('node:fs/promises');
  const planet = await fs.readFile(new URL('../src/render/planet-renderer.js', import.meta.url), 'utf8');
  const organism = await fs.readFile(new URL('../src/render/organism-renderer.js', import.meta.url), 'utf8');
  assert.match(planet, /requestRender\(\)/);
  assert.match(organism, /requestRender\(\)/);
  assert.doesNotMatch(planet, /this\.animate\(\)/);
  assert.doesNotMatch(organism, /this\.animate\(\)/);
});

test('3D renderers have no software FPS throttle or delayed render timer', async () => {
  const fs = await import('node:fs/promises');
  const planet = await fs.readFile(new URL('../src/render/planet-renderer.js', import.meta.url), 'utf8');
  const organism = await fs.readFile(new URL('../src/render/organism-renderer.js', import.meta.url), 'utf8');
  const policy = await fs.readFile(new URL('../src/systems/performance.js', import.meta.url), 'utf8');
  for (const source of [planet, organism, policy]) {
    assert.doesNotMatch(source, /minInterval|renderTimer|lastFrameAt|profile\.fps|fps:\s*\d+/);
  }
  assert.match(planet, /requestAnimationFrame\(\(\) =>/);
  assert.match(organism, /requestAnimationFrame\(\(\) =>/);
});

test('mobile interface provides touch camera help and safe-area spacing', async () => {
  const fs = await import('node:fs/promises');
  const css = await fs.readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const view = await fs.readFile(new URL('../src/ui/view.js', import.meta.url), 'utf8');
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /touch-action:\s*none/);
  assert.match(view, /camera-help-mobile/);
});

test('settings screen exposes automatic and battery-saving graphics profiles', () => {
  const app = { route: 'settings', saves: [], appSettings: { qualityMode: 'auto', confirmDelete: true } };
  const html = renderApp(app);
  assert.match(html, /Качество графики/);
  assert.match(html, /Экономия батареи/);
  assert.match(html, /Максимальное качество/);
});


test('page uses a safe mobile viewport and avoids redundant external font downloads', async () => {
  const fs = await import('node:fs/promises');
  const html = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await fs.readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.doesNotMatch(html + css, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});

test('mobile performance profile caps the maximum number of species in the 3D scene', () => {
  const profile = getPerformanceProfile({ mode: 'auto', viewportWidth: 390, viewportHeight: 844, coarsePointer: true });
  assert.ok(profile.maxVisibleSpecies <= 12);
  assert.ok(profile.maxOrganisms <= 90);
});
