export const STARTING_EVOLUTION_POINTS = 42;
export const SPECIES_CREATION_COST = 5;

const entry = (id, icon, label, cost, note = '') => ({ id, icon, label, cost, note });

// Anatomy is deliberately specific to each biological group. Each dropped copy is paid separately.
export const ORGANISM_PARTS = {
  algae: [
    entry('fronds', '≋', 'Талломные лопасти', 2),
    entry('holdfast', '⌁', 'Ризоид / прикрепительный диск', 2),
    entry('airbladders', '◉', 'Пневматоцисты', 3),
    entry('stems', '╱', 'Стволик (стипа)', 2),
    entry('spores', '✧', 'Спорангии', 4),
    entry('branches', 'Y', 'Дихотомическое ветвление', 3),
    entry('blades', '❧', 'Ламинарные пластинки', 3),
    entry('conceptacles', '◎', 'Концептакулы', 4),
  ],
  plant: [
    entry('roots', '⌁', 'Корневая система', 4),
    entry('stems', '╱', 'Стебель и ксилема', 3),
    entry('leaves', '❧', 'Листовая пластинка', 3),
    entry('stomata', '◌', 'Устьичный аппарат', 3),
    entry('flowers', '✿', 'Цветки', 5),
    entry('fruits', '●', 'Плоды', 6),
    entry('seeds', '✧', 'Семена', 4),
    entry('thorns', '♢', 'Колючки и шипы', 3),
    entry('bark', '▤', 'Перидерма (кора)', 4),
    entry('tendrils', '〰', 'Усики (цирры)', 3),
    entry('rhizoids', '⌁', 'Ризоиды', 2),
    entry('cones', '♧', 'Стробилы (шишки)', 5),
  ],
  fungus: [
    entry('mycelium', '⌁', 'Мицелий', 3),
    entry('cap', '◒', 'Плодовое тело (шляпка)', 4),
    entry('gillsFungus', '▤', 'Гименофор (пластинки)', 4),
    entry('pores', '▦', 'Трубчатый гименофор', 4),
    entry('spores', '✧', 'Споры (базидиоспоры)', 3),
    entry('stems', '╱', 'Ножка плодового тела', 3),
    entry('rhizomorphs', '⋔', 'Ризоморфы', 4),
    entry('ring', '◎', 'Аннулюс (кольцо)', 2),
    entry('volva', '⌒', 'Вольва', 3),
  ],
  worm: [
    entry('eyes', '◉', 'Глазные пятна / оцеллии', 3),
    entry('segments', '▤', 'Метамерные сегменты', 3),
    entry('bristles', '⌁', 'Хеты (щетинки)', 3),
    entry('tentacles', '〰', 'Сенсорные щупальца', 4),
    entry('proboscis', '➤', 'Хоботок (пробосцис)', 3),
    entry('jaw', '◖', 'Глоточный челюстной аппарат', 4),
    entry('tail', '〰', 'Пигидий (задний отдел)', 2),
    entry('parapodia', '⌁', 'Параподии', 4),
    entry('clitellum', '◎', 'Поясок (клетеллум)', 3),
    entry('cuticle', '▧', 'Кутикула', 3),
  ],
  fish: [
    entry('eyes', '◉', 'Глаза (oculi)', 3),
    entry('fins', '≋', 'Грудные плавники', 4),
    entry('pelvic-fins', '≋', 'Брюшные плавники', 3),
    entry('dorsal-fin', '⌁', 'Спинной плавник', 3),
    entry('tail-fin', '⌁', 'Хвостовой плавник', 4),
    entry('gills', '≋', 'Жаберный аппарат', 5),
    entry('scales', '▦', 'Дермальные чешуи', 3),
    entry('jaw', '◖', 'Челюстной аппарат', 5),
    entry('teeth', '⌃', 'Конические зубы', 3),
    entry('vertebrae', '⋮', 'Позвоночный столб', 5),
    entry('barbels', '〰', 'Усики (барбелы)', 3),
    entry('lateral-line', '〰', 'Боковая линия', 3),
    entry('operculum', '▤', 'Жаберная крышка (operculum)', 3),
  ],
  insect: [
    entry('eyes', '◉', 'Фасеточные глаза', 4),
    entry('legs', '⌁', 'Членистые конечности', 4),
    entry('antennae', '〰', 'Антенны (усики)', 3),
    entry('wings', '⌁', 'Крылья', 6),
    entry('exoskeleton', '⬡', 'Хитиновый экзоскелет', 6),
    entry('mandibles', '⌃', 'Мандибулы', 4),
    entry('cerci', '⋔', 'Церки', 2),
    entry('ovipositor', '▽', 'Яйцеклад (овипозитор)', 4),
    entry('ocelli', '◉', 'Простые глаза (оцеллии)', 2),
    entry('spiracles', '◌', 'Дыхальца (стигмы)', 3),
    entry('tarsal-claws', '⌑', 'Тарзальные коготки', 3),
  ],
  bird: [
    entry('eyes', '◉', 'Глаза (oculi)', 3),
    entry('beak', '◢', 'Роговой клюв (ramphotheca)', 5),
    entry('wings', '⌁', 'Крылья', 6),
    entry('feathers', '▤', 'Перьевой покров', 5),
    entry('legs', '⌁', 'Задние конечности', 4),
    entry('tail', '〰', 'Рулевые перья хвоста', 3),
    entry('claws', '⌑', 'Когтевые фаланги', 3),
    entry('vertebrae', '⋮', 'Позвоночный столб', 5),
    entry('cervical', '⋮', 'Шейные позвонки', 4),
    entry('color-pattern', '▧', 'Покровная окраска / рисунок', 3),
  ],
  mammal: [
    entry('eyes', '◉', 'Глаза', 3),
    entry('legs', '⌁', 'Конечности (автоподии)', 4),
    entry('tail', '〰', 'Хвост', 3),
    entry('fur', '▤', 'Шерстный покров', 4),
    entry('bone-growth', '⌃', 'Костные остеодермы', 5),
    entry('tusk', '➤', 'Бивни', 6),
    entry('horns', '⌁', 'Рога', 5),
    entry('fangs', '⌃', 'Крупные клыки', 4),
    entry('wings', '⌁', 'Крылья (передние конечности)', 8),
    entry('jaw', '◖', 'Увеличенная нижняя челюсть', 5),
    entry('molars', '▥', 'Жевательные коренные зубы', 4),
    entry('vertebrae', '⋮', 'Позвоночный столб', 5),
    entry('cervical', '⋮', 'Шейные позвонки', 4),
    entry('nose', '◇', 'Носовой отдел', 3),
    entry('ears', '◖', 'Ушные раковины', 3),
    entry('color-pattern', '▧', 'Покровная окраска / рисунок', 3),
  ],
  human: [
    entry('eyes', '◉', 'Глаза', 3),
    entry('legs', '⌁', 'Нижние конечности', 4),
    entry('arms', '↗', 'Верхние конечности', 4),
    entry('tail', '〰', 'Хвост', 3),
    entry('hair', '▤', 'Волосы', 3),
    entry('bone-growth', '⌃', 'Костные наросты (остеофиты)', 5),
    entry('tusk', '➤', 'Бивни', 6),
    entry('horns', '⌁', 'Рога', 5),
    entry('fangs', '⌃', 'Клыки', 4),
    entry('wings', '⌁', 'Крылья', 8),
    entry('jaw', '◖', 'Увеличенная нижняя челюсть', 5),
    entry('molars', '▥', 'Жевательные коренные зубы', 4),
    entry('vertebrae', '⋮', 'Позвоночный столб', 5),
    entry('cervical', '⋮', 'Шейные позвонки', 4),
    entry('nose', '◇', 'Нос', 3),
    entry('ears', '◖', 'Ушные раковины', 3),
    entry('antennae', '〰', 'Антенны', 5),
    entry('color-pattern', '▧', 'Покровная окраска', 3),
  ],
};

export function getPartsForKind(kind) {
  return ORGANISM_PARTS[kind] || ORGANISM_PARTS.mammal;
}

// Every tunable number is an evolutionary trade-off, including dimensions and ecology sliders.
const TRAIT_WEIGHTS = {
  height: 16, bodySize: 18, capSize: 12, myceliumSpread: 12, rootSpread: 10, leafArea: 10,
  stems: 1.0, legCount: 1.2, branchCount: 0.85,
  vision: 8, mobility: 8, social: 6, activity: 6, lifespan: 0.012,
  reproduction: 9, sunlightUse: 8, sporeRate: 8, decomposition: 8, moisture: 8,
  coldTolerance: 8, nutrientUse: 8, intelligence: 12, construction: 10,
  attack: 9, defense: 8, armor: 10, seedDispersal: 8, waterAdaptation: 8,
};

function colorDistance(a, b) {
  if (!/^#[\da-f]{6}$/i.test(a || '') || !/^#[\da-f]{6}$/i.test(b || '')) return 0;
  const rgb = value => [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  const left = rgb(a), right = rgb(b);
  const distance = Math.sqrt(left.reduce((sum, value, i) => sum + (value - right[i]) ** 2, 0));
  return Math.ceil((distance / 441.673) * 12);
}

export function calculateEvolutionCost(draft, baselineTraits, isNew = true) {
  if (!draft || !baselineTraits) return isNew ? SPECIES_CREATION_COST : 0;
  const traits = draft.traits || {};
  let cost = isNew ? SPECIES_CREATION_COST : 0;

  for (const [key, baselineValue] of Object.entries(baselineTraits)) {
    const currentValue = traits[key];
    if (typeof baselineValue === 'number' && Number.isFinite(Number(currentValue))) {
      const weight = TRAIT_WEIGHTS[key] ?? 6;
      cost += Math.abs(Number(currentValue) - baselineValue) * weight;
    } else if (typeof baselineValue === 'string' && currentValue != null && currentValue !== baselineValue) {
      if (key === 'color') cost += colorDistance(String(currentValue), String(baselineValue));
      else if (key === 'morphology' || key === 'diet') cost += 4;
      else cost += 2;
    }
  }
  // Charge for any new numerical trait added by a future module too.
  for (const [key, currentValue] of Object.entries(traits)) {
    if (!(key in baselineTraits) && typeof currentValue === 'number' && Number.isFinite(currentValue)) {
      cost += Math.abs(currentValue) * (TRAIT_WEIGHTS[key] ?? 6);
    }
  }

  const positions = draft.partPositions || {};
  const ids = new Set([...(draft.parts || []), ...Object.keys(positions)]);
  for (const id of ids) {
    const definition = getPartsForKind(draft.kind).find(item => item.id === id);
    if (!definition) continue;
    const copies = Math.max(1, Array.isArray(positions[id]) ? positions[id].length : 0);
    cost += definition.cost * copies;
  }
  return Math.ceil(cost - 1e-9);
}

export function evolutionPointsPerDay(world) {
  const living = (world.species || []).filter(species => !species.extinct && (species.totalPopulation || 0) > 0);
  if (!living.length) return 0;
  const biomass = living.reduce((sum, species) => sum + Math.max(0, species.totalPopulation || 0), 0);
  return 0.001 + Math.log10(1 + biomass) * 0.002 + living.length * 0.0015;
}

export function awardEvolutionPoints(world, days) {
  const duration = Math.max(0, Number(days) || 0);
  const living = (world.species || []).some(species => !species.extinct && (species.totalPopulation || 0) > 0);
  world.evolutionPoints = Math.max(0, Number(world.evolutionPoints) || 0);
  world.evolutionPointsEarned = Math.max(0, Number(world.evolutionPointsEarned) || 0);

  if (!living) {
    if ((world.species || []).length > 0 && !world.recoveryGrantIssued) {
      // Prevent a total-extinction softlock: abiogenesis leaves enough points to
      // design one minimal starter organism. Its construction still costs points.
      const grant = Math.max(0, SPECIES_CREATION_COST - world.evolutionPoints);
      world.evolutionPoints += grant;
      world.evolutionPointsEarned += grant;
      world.recoveryGrantIssued = true;
      world.events ||= [];
      world.events.unshift({
        day: (Number(world.clockHours) || 0) / 24,
        title: 'Потенциал нового зарождения',
        text: 'После исчезновения всей жизни геохимические процессы накопили резерв для создания одной новой стартовой формы. Её конструирование по-прежнему требует очков эволюции.',
      });
      return grant;
    }
    return 0;
  }

  world.recoveryGrantIssued = false;
  const gain = evolutionPointsPerDay(world) * duration;
  world.evolutionPoints = Math.min(1_000_000, world.evolutionPoints + gain);
  world.evolutionPointsEarned += gain;
  return gain;
}
