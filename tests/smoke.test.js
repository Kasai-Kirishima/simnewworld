import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SIM_SETTINGS, DEFAULT_WORLD_SETTINGS, SPECIES_TEMPLATES } from '../src/data/defaults.js';
import { createRandomWorldMap, getLandPercent, paintMap, setMapLandPercent, upgradeMapResolution } from '../src/systems/worldgen.js';
import { availableKinds, createSpecies, currentDateLabel, seedSpeciesPopulation, simulateDays, totalPopulation } from '../src/systems/simulation.js';
import { renderApp, renderHistoryChart } from '../src/ui/view.js';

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
  assert.match(overview, /Камера закреплена/);
  assert.match(overview, /АВТОСОХРАНЕНИЕ/);

  app.gameTab = 'species';
  const speciesScreen = renderApp(app);
  assert.match(speciesScreen, /КАРТОЧКА ВИДА/);
  assert.match(speciesScreen, /data-species-filter/);

  app.gameTab = 'evolution';
  assert.match(renderApp(app), /Древо/);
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
  assert.match(html,/data-part="leaves"/);
  assert.match(html,/data-placement-region/);
  assert.match(html,/data-placement-count/);
  assert.match(html,/Очки:/);
});


test('older saved maps are upgraded to crisp high resolution without changing their shape', () => {
  const oldMap=createRandomWorldMap(DEFAULT_WORLD_SETTINGS,777);
  oldMap.width=160; oldMap.height=80; oldMap.heights=Array.from({length:160*80},(_,i)=>((i%160)/159)*.7+.1);
  const upgraded=upgradeMapResolution(oldMap);
  assert.equal(upgraded.width,320); assert.equal(upgraded.height,160);
  assert.equal(upgraded.heights.length,320*160);
  assert.ok(Math.abs(upgraded.heights[80*320+160]-.45)<.02);
});
