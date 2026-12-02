export const VERSION = '0.6.0';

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
    traits: { color: '#3da878', height: 0.18, stems: 3, vision: 0.1, mobility: 0, social: 0.35, activity: 0.55, lifespan: 120, reproduction: 0.72, diet: 'photosynthesis', morphology: 'filament', sunlightUse: 0.68, branchCount: 3, rootSpread: 0.1, leafArea: 0.1, capSize: 0.2, myceliumSpread: 0.2, sporeRate: 0.4, decomposition: 0.4, bodySize: 0.2, legCount: 0, moisture: 0.6 },
    description: 'Простейшие фотосинтезирующие организмы. Основа первой пищевой цепи.',
  },
  {
    kind: 'plant', label: 'Примитивное растение', category: 'Растения', habitat: 'land',
    traits: { color: '#589b55', height: 0.45, stems: 2, vision: 0, mobility: 0, social: 0.1, activity: 0.45, lifespan: 260, reproduction: 0.48, diet: 'photosynthesis', morphology: 'fern', sunlightUse: 0.72, branchCount: 2, rootSpread: 0.42, leafArea: 0.58, capSize: 0.2, myceliumSpread: 0.2, sporeRate: 0.1, decomposition: 0.05, bodySize: 0.35, legCount: 0, moisture: 0.5 },
    description: 'Небольшие наземные растения. Появляются после освоения суши.',
  },
  {
    kind: 'fungus', label: 'Примитивный гриб', category: 'Грибы', habitat: 'land',
    traits: { color: '#b59a76', height: 0.28, stems: 1, vision: 0, mobility: 0, social: 0.12, activity: 0.2, lifespan: 420, reproduction: 0.42, diet: 'decomposer', morphology: 'cap', sunlightUse: 0, branchCount: 1, rootSpread: 0.55, leafArea: 0, capSize: 0.5, myceliumSpread: 0.6, sporeRate: 0.48, decomposition: 0.76, bodySize: 0.25, legCount: 0, moisture: 0.7 },
    description: 'Грибной организм, разлагающий органику и возвращающий питательные вещества в почву.',
  },
  {
    kind: 'worm', label: 'Мягкотелое существо', category: 'Животные', habitat: 'water',
    traits: { color: '#b86e68', height: 0.12, stems: 0, vision: 0.12, mobility: 0.45, social: 0.08, activity: 0.5, lifespan: 90, reproduction: 0.58, diet: 'herbivore', morphology: 'segmented', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.18, legCount: 0, moisture: 0.6 },
    description: 'Примитивное подвижное существо, питающееся простыми организмами.',
  },
  {
    kind: 'fish', label: 'Ранняя рыба', category: 'Животные', habitat: 'water',
    traits: { color: '#719cb7', height: 0.22, stems: 0, vision: 0.62, mobility: 0.72, social: 0.3, activity: 0.7, lifespan: 220, reproduction: 0.4, diet: 'omnivore', morphology: 'fusiform', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.3, legCount: 0, moisture: 1 },
    description: 'Водное животное с развитым зрением и активным движением.',
  },
  {
    kind: 'insect', label: 'Членистоногое', category: 'Животные', habitat: 'land',
    traits: { color: '#b99b59', height: 0.16, stems: 6, vision: 0.42, mobility: 0.72, social: 0.22, activity: 0.84, lifespan: 70, reproduction: 0.62, diet: 'omnivore', morphology: 'arthropod', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.2, legCount: 6, moisture: 0.35 },
    description: 'Небольшое наземное существо с конечностями и активным поведением.',
  },
  {
    kind: 'bird', label: 'Птица', category: 'Животные', habitat: 'land',
    traits: { color: '#a98558', height: 0.42, stems: 2, vision: 0.78, mobility: 0.82, social: 0.36, activity: 0.76, lifespan: 420, reproduction: 0.34, diet: 'omnivore', morphology: 'avian', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.38, legCount: 2, moisture: 0.35 },
    description: 'Пернатое наземное животное с клювом, крыльями и лёгким скелетом.',
  },
  {
    kind: 'mammal', label: 'Раннее млекопитающее', category: 'Животные', habitat: 'land',
    traits: { color: '#9b806c', height: 0.48, stems: 4, vision: 0.68, mobility: 0.75, social: 0.58, activity: 0.72, lifespan: 520, reproduction: 0.28, diet: 'omnivore', morphology: 'quadruped', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.58, legCount: 4, moisture: 0.4 },
    description: 'Теплокровное наземное животное. Может формировать устойчивые группы.',
  },
  {
    kind: 'human', label: 'Разумный вид', category: 'Разумные', habitat: 'land',
    traits: { color: '#c49a79', height: 0.72, stems: 2, vision: 0.9, mobility: 0.68, social: 0.88, activity: 0.8, lifespan: 2600, reproduction: 0.12, diet: 'omnivore', intelligence: 0.72, construction: 0.6, morphology: 'biped', sunlightUse: 0, branchCount: 1, rootSpread: 0, leafArea: 0, capSize: 0, myceliumSpread: 0, sporeRate: 0, decomposition: 0, bodySize: 0.72, legCount: 2, moisture: 0.4 },
    description: 'Разумный вид, способный сотрудничать и со временем строить поселения.',
  },
];


export const SCIENTIFIC_NAMES = {
  algae: ['Chlorella vulgaris', 'Ulva lactuca', 'Spirogyra sp.', 'Chlamydomonas reinhardtii', 'Laminaria digitata', 'Fucus vesiculosus', 'Volvox aureus', 'Cladophora glomerata'],
  plant: ['Marchantia polymorpha', 'Funaria hygrometrica', 'Selaginella moellendorffii', 'Dryopteris filix-mas', 'Pinus sylvestris', 'Arabidopsis thaliana', 'Quercus robur', 'Equisetum arvense'],
  fungus: ['Saccharomyces cerevisiae', 'Agaricus bisporus', 'Amanita muscaria', 'Penicillium chrysogenum', 'Rhizopus stolonifer', 'Coprinopsis cinerea', 'Lentinula edodes', 'Morchella esculenta'],
  worm: ['Lumbricus terrestris', 'Eisenia fetida', 'Nereis diversicolor', 'Planaria torva', 'Caenorhabditis elegans', 'Hirudo medicinalis', 'Arenicola marina', 'Tubifex tubifex'],
  fish: ['Danio rerio', 'Gasterosteus aculeatus', 'Carassius auratus', 'Salmo salar', 'Oreochromis niloticus', 'Poecilia reticulata', 'Esox lucius', 'Clupea harengus'],
  insect: ['Drosophila melanogaster', 'Apis mellifera', 'Tenebrio molitor', 'Coccinella septempunctata', 'Locusta migratoria', 'Formica rufa', 'Danaus plexippus', 'Anopheles gambiae'],
  mammal: ['Mus musculus', 'Rattus norvegicus', 'Vulpes vulpes', 'Canis lupus', 'Felis catus', 'Equus caballus', 'Ursus arctos', 'Lepus europaeus'],
  bird: ['Passer domesticus', 'Gallus gallus', 'Corvus corax', 'Aquila chrysaetos', 'Anas platyrhynchos', 'Struthio camelus', 'Columba livia', 'Bubo bubo'],
  human: ['Homo sapiens', 'Homo neanderthalensis', 'Homo erectus', 'Homo habilis', 'Australopithecus afarensis', 'Paranthropus boisei', 'Homo floresiensis', 'Homo heidelbergensis'],
};

export const EVOLUTION_UNLOCKS = [
  { at: 0, kinds: ['algae'] },
  { at: 500, kinds: ['plant', 'fungus'] },
  { at: 3500, kinds: ['worm'] },
  { at: 10000, kinds: ['fish', 'insect'] },
  { at: 28000, kinds: ['mammal', 'bird'] },
  { at: 65000, kinds: ['human'] },
];
