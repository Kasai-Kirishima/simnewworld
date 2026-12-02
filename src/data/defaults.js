export const VERSION = '0.3.0';

export const DEFAULT_WORLD_SETTINGS = {
  gravity: 1.0,
  atmosphere: 1.0,
  landPercent: 31,
  waterPercent: 69,
  temperature: 15,
  orbitSpeed: 1.0,
  rotationSpeed: 1.0,
  radius: 1.0,
  relief: 0.72,
  axialTilt: 23.5,
  fertility: 0.62,
  magneticField: 0.75,
  dayLength: 24,
};

export const DEFAULT_SIM_SETTINGS = {
  dayNight: true,
  seasons: true,
  randomEvents: true,
  mutations: true,
  evolutionRate: 1,
  eventRate: 1,
};

export const SPECIES_TEMPLATES = [
  {
    kind: 'algae', label: 'Водоросли', category: 'Растения', habitat: 'water',
    traits: { color: '#3da878', height: 0.18, stems: 3, vision: 0.1, mobility: 0, social: 0.35, activity: 0.55, lifespan: 120, reproduction: 0.72, diet: 'photosynthesis' },
    description: 'Простейшие фотосинтезирующие организмы. Основа первой пищевой цепи.',
  },
  {
    kind: 'plant', label: 'Примитивное растение', category: 'Растения', habitat: 'land',
    traits: { color: '#589b55', height: 0.45, stems: 2, vision: 0, mobility: 0, social: 0.1, activity: 0.45, lifespan: 260, reproduction: 0.48, diet: 'photosynthesis' },
    description: 'Небольшие наземные растения. Появляются после освоения суши.',
  },
  {
    kind: 'fungus', label: 'Примитивный гриб', category: 'Грибы', habitat: 'land',
    traits: { color: '#b59a76', height: 0.28, stems: 1, vision: 0, mobility: 0, social: 0.12, activity: 0.2, lifespan: 420, reproduction: 0.42, diet: 'decomposer' },
    description: 'Грибной организм, разлагающий органику и возвращающий питательные вещества в почву.',
  },
  {
    kind: 'worm', label: 'Мягкотелое существо', category: 'Животные', habitat: 'water',
    traits: { color: '#b86e68', height: 0.12, stems: 0, vision: 0.12, mobility: 0.45, social: 0.08, activity: 0.5, lifespan: 90, reproduction: 0.58, diet: 'herbivore' },
    description: 'Примитивное подвижное существо, питающееся простыми организмами.',
  },
  {
    kind: 'fish', label: 'Ранняя рыба', category: 'Животные', habitat: 'water',
    traits: { color: '#719cb7', height: 0.22, stems: 0, vision: 0.62, mobility: 0.72, social: 0.3, activity: 0.7, lifespan: 220, reproduction: 0.4, diet: 'omnivore' },
    description: 'Водное животное с развитым зрением и активным движением.',
  },
  {
    kind: 'insect', label: 'Членистоногое', category: 'Животные', habitat: 'land',
    traits: { color: '#b99b59', height: 0.16, stems: 6, vision: 0.42, mobility: 0.72, social: 0.22, activity: 0.84, lifespan: 70, reproduction: 0.62, diet: 'omnivore' },
    description: 'Небольшое наземное существо с конечностями и активным поведением.',
  },
  {
    kind: 'mammal', label: 'Раннее млекопитающее', category: 'Животные', habitat: 'land',
    traits: { color: '#9b806c', height: 0.48, stems: 4, vision: 0.68, mobility: 0.75, social: 0.58, activity: 0.72, lifespan: 520, reproduction: 0.28, diet: 'omnivore' },
    description: 'Теплокровное наземное животное. Может формировать устойчивые группы.',
  },
  {
    kind: 'human', label: 'Разумный вид', category: 'Разумные', habitat: 'land',
    traits: { color: '#c49a79', height: 0.72, stems: 2, vision: 0.9, mobility: 0.68, social: 0.88, activity: 0.8, lifespan: 2600, reproduction: 0.12, diet: 'omnivore', intelligence: 0.72, construction: 0.6 },
    description: 'Разумный вид, способный сотрудничать и со временем строить поселения.',
  },
];

export const EVOLUTION_UNLOCKS = [
  { at: 0, kinds: ['algae'] },
  { at: 500, kinds: ['plant', 'fungus'] },
  { at: 3500, kinds: ['worm'] },
  { at: 10000, kinds: ['fish', 'insect'] },
  { at: 28000, kinds: ['mammal'] },
  { at: 65000, kinds: ['human'] },
];
