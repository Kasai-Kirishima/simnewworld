import { DEFAULT_WORLD_SETTINGS } from '../data/defaults.js';

export const MAP_W = 640;
export const MAP_H = 320;

function smoothNoise(x, y, seed) {
  const n = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7)) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

function valueNoise(x, y, scale, seed) {
  const gx = Math.floor(x / scale), gy = Math.floor(y / scale);
  const fx = (x / scale) - gx, fy = (y / scale) - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = smoothNoise(gx, gy, seed), b = smoothNoise(gx + 1, gy, seed);
  const c = smoothNoise(gx, gy + 1, seed), d = smoothNoise(gx + 1, gy + 1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function fbm(x, y, seed) {
  return valueNoise(x, y, 26, seed) * 0.52 + valueNoise(x, y, 13, seed + 9) * 0.27 + valueNoise(x, y, 6, seed + 31) * 0.14 + valueNoise(x, y, 3, seed + 57) * 0.07;
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor((1 - p / 100) * (sorted.length - 1))))];
}

export function createRandomWorldMap(settings = DEFAULT_WORLD_SETTINGS, seed = Math.floor(Math.random() * 1e9)) {
  const raw = new Float32Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    const latitude = Math.abs((y / (MAP_H - 1)) * 2 - 1);
    for (let x = 0; x < MAP_W; x++) {
      const nx = x / MAP_W, ny = y / MAP_H;
      const wrapX = Math.min(x, MAP_W - x);
      const continent = fbm(x + seed % 97, y + (seed % 131), seed % 1000);
      const ridge = 1 - Math.abs(fbm(x + 410, y - 120, seed % 911));
      const polar = latitude * 0.13;
      raw[y * MAP_W + x] = continent * 0.78 + ridge * 0.13 - polar + smoothNoise(wrapX * 0.25, y * 0.25, seed) * 0.04;
    }
  }
  let min = Infinity, max = -Infinity;
  for (const v of raw) { min = Math.min(min, v); max = Math.max(max, v); }
  const normalized = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) normalized[i] = Math.pow((raw[i] - min) / (max - min), 1.05);
  const seaLevel = percentile(normalized, settings.landPercent);
  return { width: MAP_W, height: MAP_H, heights: Array.from(normalized), seaLevel, seed };
}

export function cloneMap(map) {
  return { width: map.width, height: map.height, heights: [...map.heights], seaLevel: map.seaLevel, seed: map.seed };
}

export function upgradeMapResolution(map) {
  if (!map || !map.width || !map.height) return createRandomWorldMap();
  if (map.width >= MAP_W && map.height >= MAP_H) return map;
  const source = map.heights;
  const heights = new Array(MAP_W * MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    const sy = (y / (MAP_H - 1)) * (map.height - 1);
    const y0 = Math.floor(sy), y1 = Math.min(map.height - 1, y0 + 1), fy = sy - y0;
    for (let x = 0; x < MAP_W; x++) {
      const sx = (x / (MAP_W - 1)) * (map.width - 1);
      const x0 = Math.floor(sx), x1 = Math.min(map.width - 1, x0 + 1), fx = sx - x0;
      const a = source[y0 * map.width + x0] * (1 - fx) + source[y0 * map.width + x1] * fx;
      const b = source[y1 * map.width + x0] * (1 - fx) + source[y1 * map.width + x1] * fx;
      heights[y * MAP_W + x] = a * (1 - fy) + b * fy;
    }
  }
  return { ...map, width: MAP_W, height: MAP_H, heights };
}

export function getLandPercent(map) {
  let land = 0;
  for (const h of map.heights) if (h >= map.seaLevel) land++;
  return Math.round((land / map.heights.length) * 100);
}

export function setMapLandPercent(map, landPercent) {
  const values = Array.isArray(map.heights) ? map.heights : Array.from(map.heights);
  map.seaLevel = percentile(values, Math.max(5, Math.min(80, Number(landPercent) || 31)));
  return getLandPercent(map);
}

export function sampleHeight(map, u, v) {
  const x = Math.max(0, Math.min(map.width - 1, Math.round((((u % 1) + 1) % 1) * (map.width - 1))));
  const y = Math.max(0, Math.min(map.height - 1, Math.round(Math.max(0, Math.min(1, v)) * (map.height - 1))));
  return map.heights[y * map.width + x];
}

export function paintMap(map, u, v, brush) {
  const cx = Math.max(0, Math.min(map.width - 1, Math.round(u * (map.width - 1))));
  const cy = Math.max(0, Math.min(map.height - 1, Math.round(v * (map.height - 1))));
  const rx = Math.max(1, brush.size);
  const ry = Math.max(1, Math.round(rx * map.height / map.width));
  for (let y = Math.max(0, cy - ry); y <= Math.min(map.height - 1, cy + ry); y++) {
    for (let rawX = cx - rx; rawX <= cx + rx; rawX++) {
      const x = ((rawX % map.width) + map.width) % map.width;
      const dx = (rawX - cx) / rx, dy = (y - cy) / ry;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) continue;
      const falloff = 1 - dist * dist * (3 - 2 * dist);
      const idx = y * map.width + x;
      const strength = brush.strength * falloff;
      if (brush.mode === 'mountain') map.heights[idx] = Math.min(1, map.heights[idx] + strength * 0.018);
      if (brush.mode === 'valley') map.heights[idx] = Math.max(0, map.heights[idx] - strength * 0.018);
      if (brush.mode === 'water') map.heights[idx] = Math.max(0, map.seaLevel - 0.025 - strength * 0.08);
      if (brush.mode === 'land') map.heights[idx] = Math.min(1, map.seaLevel + 0.035 + strength * 0.08);
      if (brush.mode === 'smooth') {
        let sum = 0, count = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const xx = x + ox, yy = y + oy;
          if (xx >= 0 && xx < map.width && yy >= 0 && yy < map.height) { sum += map.heights[yy * map.width + xx]; count++; }
        }
        const average = sum / count;
        map.heights[idx] += (average - map.heights[idx]) * Math.min(0.9, strength * 0.35);
      }
    }
  }
}

export function terrainColorHex(height, seaLevel, latitude = 0, temperature = 15) {
  if (height < seaLevel - 0.16) return '#0b3655';
  if (height < seaLevel) return '#236d88';
  const elevation = (height - seaLevel) / Math.max(0.001, 1 - seaLevel);
  if (elevation > 0.82) return '#bdc5c5'; // pale, rocky summits
  if (elevation > 0.60) return '#747a7b'; // bare grey mountains
  if (latitude > 0.82 || temperature < -4) return '#aeb6b5'; // cold bare rock / scree
  if (temperature > 28 && latitude < 0.48) return '#c3a06b'; // desert
  if (elevation > 0.28) return '#877e6d'; // dry uplands
  return '#a18e70'; // bare earth, no grass or vegetation
}

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function drawMap(canvas, map, settings = DEFAULT_WORLD_SETTINGS) {
  if (!canvas || !map) return;
  const ctx = canvas.getContext('2d');
  const { width, height } = map;
  const image = ctx.createImageData(width, height);
  const temp = settings.temperature ?? 15;
  for (let y = 0; y < height; y++) {
    const latitude = Math.abs((y / (height - 1)) * 2 - 1);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const h = map.heights[i];
      const p = i * 4;
      const color = hexToRgb(terrainColorHex(h, map.seaLevel, latitude, temp));
      image.data[p] = color[0]; image.data[p + 1] = color[1]; image.data[p + 2] = color[2]; image.data[p + 3] = 255;
    }
  }
  const off = document.createElement('canvas'); off.width = width; off.height = height;
  off.getContext('2d').putImageData(image, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
}

export function mapCellIsWater(map, x, y) {
  const idx = Math.max(0, Math.min(map.heights.length - 1, y * map.width + x));
  return map.heights[idx] < map.seaLevel;
}
