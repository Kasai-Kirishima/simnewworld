import { EVOLUTION_UNLOCKS, SPECIES_TEMPLATES, SCIENTIFIC_NAMES } from '../data/defaults.js';
import { mapCellIsWater } from './worldgen.js';
import { awardEvolutionPoints } from './evolution-design.js';

const REGIONS_X = 10;
const REGIONS_Y = 5;
const REGION_COUNT = REGIONS_X * REGIONS_Y;
const DAY = 24;
const HISTORY_INTERVAL_DAYS = 30.4375;
const HISTORY_LIMIT = 48;
const MAX_SPECIES = 42;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const randomId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createSpecies(template, name = template.label, parentId = null, generation = 1) {
  return {
    id: randomId('sp'),
    name,
    kind: template.kind,
    category: template.category,
    habitat: template.habitat,
    parentId,
    generation,
    createdAtDay: 0,
    ageDays: 0,
    description: template.description,
    traits: structuredClone(template.traits),
    populations: Array(REGION_COUNT).fill(0),
    totalPopulation: 0,
    born: 0,
    deaths: 0,
    mutations: 0,
    extinct: false,
  };
}

export function seedSpeciesPopulation(species, map, selectedRegions = null, amount = 30) {
  if (species.kind === 'algae' || species.kind === 'fish') species.habitat = 'water';
  if (['plant', 'fungus', 'insect', 'bird', 'mammal', 'human'].includes(species.kind)) species.habitat = 'land';
  const isPointPlacement = Array.isArray(selectedRegions) && selectedRegions.some(item => item && typeof item === 'object');
  if (isPointPlacement) {
    species.populations = Array(REGION_COUNT).fill(0);
    for (const point of selectedRegions) {
      const u = clamp(Number(point.u) || 0, 0, 0.999999);
      const v = clamp(Number(point.v) || 0, 0, 0.999999);
      const mapX = Math.min(map.width - 1, Math.floor(u * map.width));
      const mapY = Math.min(map.height - 1, Math.floor(v * map.height));
      const water = mapCellIsWater(map, mapX, mapY);
      const suitable = species.habitat === 'both'
        || (species.habitat === 'water' && water)
        || (species.habitat === 'land' && !water);
      if (!suitable) continue;
      const rx = Math.min(REGIONS_X - 1, Math.floor(u * REGIONS_X));
      const ry = Math.min(REGIONS_Y - 1, Math.floor(v * REGIONS_Y));
      const region = ry * REGIONS_X + rx;
      species.populations[region] += Math.max(1, Math.floor(point.count || 1));
    }
    species.totalPopulation = species.populations.reduce((sum, value) => sum + value, 0);
    return;
  }
  const selected = selectedRegions == null ? null : new Set(selectedRegions.map(Number));
  species.populations = Array.from({ length: REGION_COUNT }, (_, i) => {
    if (selected && !selected.has(i)) return 0;
    const x = i % REGIONS_X;
    const y = Math.floor(i / REGIONS_X);
    const cellX = Math.floor(((x + 0.5) / REGIONS_X) * map.width);
    const cellY = Math.floor(((y + 0.5) / REGIONS_Y) * map.height);
    const water = mapCellIsWater(map, cellX, cellY);
    const suitable = species.habitat === 'both'
      || (species.habitat === 'water' && water)
      || (species.habitat === 'land' && !water);
    return suitable ? 1 : 0;
  });
  const count = species.populations.filter(value => value > 0).length;
  const perRegion = count ? Math.max(1, Math.floor(amount / count)) : 0;
  species.populations = species.populations.map(value => value > 0 ? perRegion : 0);
  species.totalPopulation = species.populations.reduce((a, b) => a + b, 0);
}

export function availableKinds(world) {
  const biomass = (world.species || []).reduce((sum, species) => {
    return sum + (species.extinct ? 0 : (species.totalPopulation || 0));
  }, 0);
  const unlocked = EVOLUTION_UNLOCKS
    .filter(item => biomass >= item.at)
    .flatMap(item => item.kinds);
  // The primordial algae slot never locks again, even after every population dies out.
  return [...new Set(['algae', ...unlocked])];
}

function regionMapPosition(world, index) {
  const x = index % REGIONS_X;
  const y = Math.floor(index / REGIONS_X);
  return {
    mapX: Math.min(world.map.width - 1, Math.floor(((x + 0.5) / REGIONS_X) * world.map.width)),
    mapY: Math.min(world.map.height - 1, Math.floor(((y + 0.5) / REGIONS_Y) * world.map.height)),
  };
}

function environmentForRegion(world, index) {
  const { mapX, mapY } = regionMapPosition(world, index);
  const water = mapCellIsWater(world.map, mapX, mapY);
  const latitude = Math.abs((mapY / Math.max(1, world.map.height - 1)) * 2 - 1);
  const orbitSpeed = Math.max(0.1, world.settings.orbitSpeed || 1);
  const season = world.simSettings.seasons
    ? Math.sin((world.clockHours * orbitSpeed / (365.25 * DAY)) * Math.PI * 2)
      * ((world.settings.axialTilt ?? 23.5) / 23.5) * 9
    : 0;
  const temp = world.settings.temperature - latitude * 25 + season;
  const nutrients = 0.4 + (world.settings.fertility ?? 0.6) * 0.6
    + (water ? 0.15 : 0)
    - (Math.max(0, mapY / world.map.height - 0.5) * 0.12);
  return {
    water,
    temp,
    latitude,
    nutrients: clamp(nutrients, 0.05, 1.6),
    sunlight: 0.55 + (1 - latitude) * 0.35,
  };
}

function suitability(species, env) {
  if (species.kind === 'algae' && !env.water) return 0;
  if (species.habitat === 'water' && !env.water && !(species.traits?.waterAdaptation > 0.9)) return 0;
  if (species.habitat === 'land' && env.water) return 0;
  const tempRange = species.kind === 'algae' ? 38 : 31;
  const coldTolerance = Number(species.traits?.coldTolerance || 0);
  const tempFit = Math.max(0.08, 1 - Math.max(0, Math.abs(env.temp - 17) - coldTolerance * 12) / tempRange);
  const latitudeFit = species.kind === 'algae' ? 1 : clamp(1.08 - env.latitude * 0.16, 0.72, 1.08);
  return Math.max(0.03, tempFit * env.nutrients * latitudeFit);
}

function buildFoodFields(world) {
  const fields = {
    plants: new Float64Array(REGION_COUNT),
    animals: new Float64Array(REGION_COUNT),
    herbivores: new Float64Array(REGION_COUNT),
    omnivores: new Float64Array(REGION_COUNT),
    carnivores: new Float64Array(REGION_COUNT),
  };
  for (const species of world.species) {
    if (species.extinct) continue;
    const diet = species.traits?.diet || 'omnivore';
    const isPlant = species.category === 'Растения' || species.category === 'Грибы' || diet === 'photosynthesis' || diet === 'decomposer';
    const isAnimal = species.category === 'Животные' || species.category === 'Разумные';
    for (let i = 0; i < REGION_COUNT; i++) {
      const population = species.populations[i] || 0;
      if (isPlant) fields.plants[i] += population;
      if (isAnimal) fields.animals[i] += population;
      if (diet === 'herbivore' || diet === 'decomposer') fields.herbivores[i] += population;
      if (diet === 'omnivore') fields.omnivores[i] += population;
      if (diet === 'carnivore') fields.carnivores[i] += population;
    }
  }
  return fields;
}

function nearbyFoodBundle(foodFields, regionIndex, species) {
  const x = regionIndex % REGIONS_X;
  const y = Math.floor(regionIndex / REGIONS_X);
  const radius = 0.8
    + (species.traits.vision || 0) * 2.2
    + (species.traits.mobility || 0) * 1.1
    + (species.traits.social || 0) * 0.45
    + (species.traits.activity || 0) * 0.35;
  const food = { plants: 0, animals: 0, herbivores: 0, omnivores: 0, carnivores: 0 };
  for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
    for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const yy = y + dy;
      if (yy < 0 || yy >= REGIONS_Y) continue;
      const xx = (x + dx + REGIONS_X) % REGIONS_X;
      const index = yy * REGIONS_X + xx;
      food.plants += foodFields.plants[index] || 0;
      food.animals += foodFields.animals[index] || 0;
      food.herbivores += foodFields.herbivores[index] || 0;
      food.omnivores += foodFields.omnivores[index] || 0;
      food.carnivores += foodFields.carnivores[index] || 0;
    }
  }
  return food;
}

function dailyPopulationChange(world, species, regionIndex, population, days, env, localFood) {
  if (population <= 0) return 0;
  let fit = suitability(species, env);
  const gravity = Math.max(0.05, world.settings.gravity || 1);
  const atmosphere = Math.max(0, world.settings.atmosphere ?? 1);
  const gravityFit = Math.max(0.2, Math.exp(-Math.abs(Math.log(gravity)) * 0.19));
  const atmosphereFit = Math.max(0.15, Math.exp(-Math.abs(atmosphere - 1) * 0.24));
  fit *= gravityFit * (species.habitat === 'water' ? Math.sqrt(atmosphereFit) : atmosphereFit);

  const traits = species.traits;
  let growth = (traits.reproduction || 0) * 0.035 * fit;
  if (traits.diet === 'photosynthesis') {
    growth *= env.sunlight * 1.25;
  } else if (traits.diet === 'herbivore') {
    const food = localFood.plants;
    growth *= food > 5 ? Math.min(1.25, 0.45 + food / 180) : 0.12;
  } else if (traits.diet === 'carnivore') {
    const food = localFood.animals;
    growth *= food > 5 ? Math.min(1.2, 0.4 + food / 220) : 0.1;
  } else {
    const food = localFood.animals * 0.62 + localFood.plants;
    growth *= food > 5 ? Math.min(1.2, 0.45 + food / 220) : 0.14;
  }

  const plantPressure = traits.diet === 'photosynthesis'
    ? 0
    : (localFood.herbivores + localFood.omnivores * 0.38);
  const animalPressure = traits.diet === 'photosynthesis' || traits.diet === 'herbivore'
    ? 0
    : (localFood.carnivores + localFood.omnivores * 0.45);
  const preyPressure = species.category === 'Растения'
    ? Math.min(0.042, plantPressure / Math.max(80, localFood.plants + 80) * 0.0038)
    : (species.category === 'Животные'
      ? Math.min(0.035, animalPressure / Math.max(80, localFood.animals + 80) * 0.0032)
      : 0);

  const lifespan = clamp(Number(traits.lifespan) || 600, 20, 10000);
  const lifespanMortality = 0.0007 + (1 - Math.min(1, lifespan / 2800)) * 0.0012;
  const stressMortality = fit < 0.2 ? 0.025 : 0;
  const activityCost = (traits.activity || 0) * 0.00035;
  const groupBenefit = (traits.social || 0) * (population < 12 ? 0.00025 : 0.00005);
  const mortality = Math.max(0.00015, 0.0017 + lifespanMortality + stressMortality + preyPressure + activityCost - groupBenefit);
  const netGrowth = growth - mortality;
  const carryingCapacity = (180 + env.nutrients * 420) * (0.85 + (traits.social || 0) * 0.2);
  let nextPopulation;
  if (netGrowth <= 0) {
    nextPopulation = population * Math.exp(Math.max(-60, netGrowth * days));
  } else {
    const effectiveCapacity = Math.max(1, carryingCapacity * (netGrowth / Math.max(0.0001, growth)));
    const ratio = Math.max(-0.999999, effectiveCapacity / Math.max(0.001, population) - 1);
    nextPopulation = effectiveCapacity / (1 + ratio * Math.exp(Math.max(-60, -netGrowth * days)));
  }
  return clamp(nextPopulation - population, -population, 1e7 - population);
}

function disperseSpecies(world, species, days, environments) {
  const mobility = clamp(Number(species.traits.mobility) || 0, 0, 1);
  if (mobility < 0.08 || days <= 0) return;
  const before = Float64Array.from(species.populations);
  const change = new Float64Array(REGION_COUNT);
  const moveFraction = Math.min(0.15, mobility * (1 - Math.exp(-days * 0.0025)));
  if (moveFraction < 0.00001) return;

  for (let i = 0; i < REGION_COUNT; i++) {
    const population = before[i] || 0;
    if (population < 2) continue;
    const x = i % REGIONS_X;
    const y = Math.floor(i / REGIONS_X);
    const sourceEnv = environments[i];
    const sourceFit = suitability(species, sourceEnv);
    const sourceCapacity = 180 + sourceEnv.nutrients * 420;
    const sourceScore = sourceFit / (1 + population / sourceCapacity * 0.8);
    const candidates = [
      y > 0 ? (y - 1) * REGIONS_X + x : -1,
      y < REGIONS_Y - 1 ? (y + 1) * REGIONS_X + x : -1,
      y * REGIONS_X + ((x - 1 + REGIONS_X) % REGIONS_X),
      y * REGIONS_X + ((x + 1) % REGIONS_X),
    ].filter(index => index >= 0 && index !== i);

    let target = -1;
    let targetScore = sourceScore;
    for (const candidate of candidates) {
      const env = environments[candidate];
      const fit = suitability(species, env);
      if (fit < 0.04) continue;
      const capacity = 180 + env.nutrients * 420;
      const score = fit / (1 + (before[candidate] || 0) / capacity * 0.8);
      if (score > targetScore) {
        targetScore = score;
        target = candidate;
      }
    }
    if (target < 0) continue;
    const pressure = clamp((targetScore - sourceScore) * 1.8 + 0.18, 0, 1);
    const moved = population * moveFraction * pressure;
    if (moved <= 0) continue;
    change[i] -= moved;
    change[target] += moved;
  }

  for (let i = 0; i < REGION_COUNT; i++) {
    species.populations[i] = Math.max(0, before[i] + change[i]);
  }
}

function maybeTriggerEvent(world, days) {
  if (!world.simSettings.randomEvents || days <= 0) return;
  const rate = Math.max(0, Number(world.simSettings.eventRate) || 0);
  const probability = 1 - Math.exp(-0.00045 * rate * days);
  if (Math.random() > probability) return;

  const event = Math.random();
  if (event < 0.42) {
    const impact = (0.06 + Math.random() * 0.14) * (1 - (world.settings.magneticField || 0) * 0.4);
    for (const species of world.species) {
      const region = Math.floor(Math.random() * species.populations.length);
      species.populations[region] *= 1 - impact;
      species.totalPopulation = species.populations.reduce((sum, value) => sum + value, 0);
    }
    world.events.unshift({ day: world.clockHours / DAY, title: 'Падение метеорита', text: 'Локальная катастрофа изменила численность организмов в одном регионе.' });
  } else if (event < 0.76) {
    world.settings.fertility = Math.min(1, (world.settings.fertility ?? 0.6) + 0.025);
    world.events.unshift({ day: world.clockHours / DAY, title: 'Период высокой продуктивности', text: 'В некоторых регионах стало больше доступных питательных веществ.' });
  } else {
    world.settings.temperature = clamp(world.settings.temperature + (Math.random() - 0.5) * 2.5, -50, 60);
    world.events.unshift({ day: world.clockHours / DAY, title: 'Климатическое колебание', text: 'Средняя температура планеты немного изменилась.' });
  }
  world.events.length = Math.min(30, world.events.length);
}

function mutateColor(hex) {
  const n = parseInt((hex || '#4a9b70').replace('#', ''), 16);
  const amount = 18 + Math.floor(Math.random() * 28);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255]
    .map(value => clamp(value + (Math.random() > 0.5 ? amount : -amount), 0, 255));
  return `#${rgb.map(value => value.toString(16).padStart(2, '0')).join('')}`;
}

function maybeEvolve(world, species, days) {
  if (!world.simSettings.mutations || species.totalPopulation < 100 || world.species.length >= MAX_SPECIES) return;
  const evolutionScale = Math.max(0, Number(world.simSettings.evolutionRate ?? 1));
  if (species.totalPopulation < 900 || (world.clockHours / DAY - (species.lastEvolutionDay ?? 0)) < 1200) return;
  const chance = 0.000004 * evolutionScale * days * Math.min(1.5, species.totalPopulation / 5000);
  if (Math.random() > chance) return;

  const child = {
    ...structuredClone(species),
    id: randomId('sp'),
    name: (() => {
      const names = SCIENTIFIC_NAMES[species.kind] || SCIENTIFIC_NAMES.mammal;
      const used = new Set(world.species.map(item => item.name));
      return names.find(name => !used.has(name)) || names[Math.floor(Math.random() * names.length)];
    })(),
    parentId: species.id,
    generation: species.generation + 1,
    createdAtDay: world.clockHours / DAY,
    ageDays: 0,
    traits: { ...species.traits },
    populations: species.populations.map(population => Math.floor(population * (0.015 + Math.random() * 0.025))),
    totalPopulation: 0,
    born: 0,
    deaths: 0,
    mutations: 0,
    extinct: false,
    description: `Новая ветвь вида «${species.name}». Отличается случайным изменением признаков.`,
  };
  const traitKeys = ['vision', 'mobility', 'social', 'activity', 'reproduction', 'height', 'stems'];
  const key = traitKeys[Math.floor(Math.random() * traitKeys.length)];
  const maxValue = key === 'stems' ? 12 : 1;
  const step = key === 'stems' ? 3 : 0.22;
  child.traits[key] = clamp(child.traits[key] + (Math.random() - 0.45) * step, 0, maxValue);
  child.traits.color = mutateColor(child.traits.color);
  if (child.kind === 'algae' && Math.random() < 0.22) child.traits.stems = Math.min(12, child.traits.stems + 1);
  child.totalPopulation = child.populations.reduce((a, b) => a + b, 0);

  for (let i = 0; i < species.populations.length; i++) species.populations[i] -= child.populations[i];
  species.totalPopulation = Math.max(0, species.totalPopulation - child.totalPopulation);
  species.mutations++;
  species.lastEvolutionDay = world.clockHours / DAY;
  child.lastEvolutionDay = world.clockHours / DAY;
  world.species.push(child);
  world.events.unshift({ day: world.clockHours / DAY, title: 'Появилась новая ветвь', text: `От вида «${species.name}» отделилась популяция «${child.name}».` });
}

function simulateConstruction(world, days) {
  if (!world.settlements) world.settlements = Array(REGION_COUNT).fill(0);
  const builders = world.species.filter(species => species.kind === 'human'
    && !species.extinct && (species.traits.construction || 0) > 0.2);
  for (const species of builders) {
    for (let i = 0; i < species.populations.length; i++) {
      const population = species.populations[i] || 0;
      if (population < 12) continue;
      const work = Math.max(0, population - 10) / 90
        * species.traits.construction * 0.0018 * days;
      world.settlements[i] += work;
    }
  }
}

function updateStats(world) {
  world.stats ||= {};
  world.stats.totalPopulation = Math.round(world.species.reduce((sum, species) => sum + (species.totalPopulation || 0), 0));
  world.stats.speciesCount = world.species.filter(species => !species.extinct).length;
  world.stats.extinctions = world.species.filter(species => species.extinct).length;
  world.stats.structures = Math.floor((world.settlements || []).reduce((sum, count) => sum + count, 0));
}

function recordHistory(world) {
  world.history ||= [];
  const day = world.clockHours / DAY;
  const nextDay = Number(world.nextHistoryDay) || HISTORY_INTERVAL_DAYS;
  if (!world.history.length) {
    world.history.push({
      day: 0,
      population: Math.round(world.species.reduce((sum, species) => sum + (species.totalPopulation || 0), 0)),
      speciesCount: world.species.filter(species => !species.extinct).length,
      extinctions: world.species.filter(species => species.extinct).length,
    });
  }
  if (day + 1e-8 < nextDay) return;
  world.history.push({
    day,
    population: Math.round(world.species.reduce((sum, species) => sum + (species.totalPopulation || 0), 0)),
    speciesCount: world.species.filter(species => !species.extinct).length,
    extinctions: world.species.filter(species => species.extinct).length,
  });
  world.nextHistoryDay = (Math.floor(day / HISTORY_INTERVAL_DAYS) + 1) * HISTORY_INTERVAL_DAYS;
  if (world.history.length > HISTORY_LIMIT) world.history.splice(0, world.history.length - HISTORY_LIMIT);
}

export function simulateDays(world, requestedDays) {
  if (!Number.isFinite(requestedDays) || requestedDays <= 0) return;
  world.simSettings ||= { seasons: true, randomEvents: true, mutations: true, evolutionRate: 1, eventRate: 1 };
  world.events ||= [];
  world.species ||= [];
  world.history ||= [];
  const steps = Math.min(365, Math.max(1, Math.ceil(requestedDays / 30)));
  const daysPerStep = requestedDays / steps;

  for (let step = 0; step < steps; step++) {
    const active = world.species.filter(species => !species.extinct);
    const foodFields = buildFoodFields(world);
    const environments = Array.from({ length: REGION_COUNT }, (_, index) => environmentForRegion(world, index));
    for (const species of active) {
      disperseSpecies(world, species, daysPerStep, environments);
      const localFoods = Array.from({ length: REGION_COUNT }, (_, index) => nearbyFoodBundle(foodFields, index, species));
      let born = 0;
      let deaths = 0;
      for (let region = 0; region < species.populations.length; region++) {
        const before = species.populations[region] || 0;
        if (before <= 0) continue;
        const delta = dailyPopulationChange(world, species, region, before, daysPerStep, environments[region], localFoods[region]);
        const after = clamp(before + delta, 0, 1e7);
        species.populations[region] = after;
        if (delta > 0) born += delta;
        else deaths += -delta;
      }
      species.totalPopulation = species.populations.reduce((a, b) => a + b, 0);
      species.born += born;
      species.deaths += deaths;
      species.ageDays += daysPerStep;
      if (species.totalPopulation < 0.5) {
        species.totalPopulation = 0;
        species.extinct = true;
        species.populations.fill(0);
      } else {
        maybeEvolve(world, species, daysPerStep);
      }
    }
    simulateConstruction(world, daysPerStep);
    world.clockHours += daysPerStep * DAY;
    awardEvolutionPoints(world, daysPerStep);
    maybeTriggerEvent(world, daysPerStep);
    updateStats(world);
    recordHistory(world);
  }

  const previousStructures = world.stats.structures || 0;
  updateStats(world);
  if (previousStructures === 0 && world.stats.structures > 0) {
    world.events.unshift({ day: world.clockHours / DAY, title: 'Первые постройки', text: 'Разумный вид начал создавать простые жилища в местах своего обитания.' });
  }
  world.events.length = Math.min(30, world.events.length);
  world.lastSimulatedAt = Date.now();
}

export function currentDateLabel(clockHours, orbitSpeed = 1) {
  const totalDays = Math.floor(clockHours / DAY);
  const yearLength = 365.25 / Math.max(0.1, orbitSpeed || 1);
  const year = Math.floor(totalDays / yearLength) + 1;
  const dayOfYear = Math.floor(totalDays - (year - 1) * yearLength) + 1;
  return `Год ${year} · День ${dayOfYear}`;
}

export function timeToSeason(world) {
  if (!world.simSettings?.seasons) return 'Сезоны выключены';
  const day = Math.floor(((world.clockHours / DAY) * (world.settings.orbitSpeed || 1)) % 365.25);
  if (day < 80 || day >= 355) return 'Зима';
  if (day < 172) return 'Весна';
  if (day < 264) return 'Лето';
  return 'Осень';
}

export function totalPopulation(world) {
  return Math.round((world.species || []).reduce((sum, species) => sum + (species.totalPopulation || 0), 0));
}

export function getTemplate(kind) {
  return SPECIES_TEMPLATES.find(item => item.kind === kind);
}
