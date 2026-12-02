import { VERSION, DEFAULT_WORLD_SETTINGS, DEFAULT_SIM_SETTINGS, SPECIES_TEMPLATES, SCIENTIFIC_NAMES } from './data/defaults.js';
import { createRandomWorldMap, cloneMap, drawMap, paintMap, getLandPercent, setMapLandPercent, upgradeMapResolution, mapCellIsWater } from './systems/worldgen.js';
import { createSpecies, seedSpeciesPopulation, availableKinds, simulateDays, currentDateLabel, timeToSeason, totalPopulation } from './systems/simulation.js';
import { loadSaves, saveWorld, deleteSave, loadAppSettings, saveAppSettings, formatSaveDate } from './systems/storage.js';
import { renderApp, renderHistoryChart } from './ui/view.js';
import { STARTING_EVOLUTION_POINTS, calculateEvolutionCost, getPartsForKind } from './systems/evolution-design.js';
import { getPerformanceProfile } from './systems/performance.js';

const clone = value => structuredClone(value);

function makeDraft() {
  const settings = clone(DEFAULT_WORLD_SETTINGS);
  const map = createRandomWorldMap(settings);
  return { name: 'Новый мир', settings, map, originalMap: cloneMap(map) };
}

function updateDerivedLand(settings, map) {
  const land = getLandPercent(map);
  settings.landPercent = land;
  settings.waterPercent = 100 - land;
}

function makeWorldFromDraft(draft) {
  const settings = clone(draft.settings);
  updateDerivedLand(settings, draft.map);
  return {
    id: `world-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: (draft.name || '').trim() || 'Новый мир',
    settings,
    simSettings: clone(DEFAULT_SIM_SETTINGS),
    map: cloneMap(draft.map),
    species: [],
    evolutionPoints: STARTING_EVOLUTION_POINTS,
    evolutionPointsEarned: 0,
    events: [],
    settlements: Array(50).fill(0),
    clockHours: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    stats: { totalPopulation: 0, speciesCount: 0, extinctions: 0, structures: 0 },
    history: [{ day: 0, population: 0, speciesCount: 0, extinctions: 0 }],
    nextHistoryDay: 30.4375,
  };
}

function formatDuration(days) {
  if (days < 1) return `${(days * 24).toFixed(1)} часов`;
  if (days < 30.44) return `${days.toFixed(2)} дней`;
  if (days < 365.25) return `${(days / 30.44).toFixed(2)} месяцев`;
  return `${(days / 365.25).toFixed(2)} лет`;
}

function traitDisplay(key, value) {
  if (key === 'color' || typeof value === 'string') return value;
  if (key === 'lifespan') return `${Math.round(Number(value))} дн.`;
  if (['stems', 'legCount', 'branchCount'].includes(key)) return String(Math.round(Number(value)));
  if (['height', 'bodySize', 'capSize', 'myceliumSpread', 'rootSpread', 'leafArea', 'sunlightUse', 'sporeRate', 'decomposition', 'moisture'].includes(key)) return Number(value).toFixed(2);
  return `${Math.round(Number(value) * 100)}%`;
}

function habitatForKind(kind, fallback = 'land') {
  if (kind === 'algae' || kind === 'fish') return 'water';
  if (['plant', 'fungus', 'insect', 'bird', 'mammal', 'human'].includes(kind)) return 'land';
  return fallback;
}


function drawOrganismPreview(canvas, draft) {
  if (!canvas || !draft) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, '#122b38');
  gradient.addColorStop(1, '#081720');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(135,183,191,.11)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  const color = draft.traits.color || '#3da878';
  const cx = w * 0.5, floor = h * 0.82;
  const height = 72 + (draft.traits.height || 0.2) * 280;
  if (draft.kind === 'algae' || draft.kind === 'plant') {
    const stems = Math.max(1, Math.round(draft.traits.stems || 1));
    ctx.lineCap = 'round';
    for (let i = 0; i < stems; i++) {
      const spread = (i - (stems - 1) / 2) * 38;
      const sway = Math.sin(i * 1.8) * 26;
      ctx.beginPath();
      ctx.moveTo(cx + spread * 0.18, floor);
      ctx.bezierCurveTo(cx + spread * 0.6 + sway, floor - height * 0.32, cx + spread + sway * 0.4, floor - height * 0.72, cx + spread + sway, floor - height * (0.88 + (i % 3) * 0.035));
      ctx.strokeStyle = color;
      ctx.lineWidth = 9 + (draft.traits.height || 0.2) * 6;
      ctx.stroke();
      const leafCount = 2 + Math.min(4, stems);
      for (let leaf = 0; leaf < leafCount; leaf++) {
        const t = (leaf + 1) / (leafCount + 1);
        const yy = floor - height * t * 0.88;
        const xx = cx + spread * t + sway * t;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(xx, yy);
          ctx.quadraticCurveTo(xx + side * 20, yy - 22, xx + side * 37, yy + 4);
          ctx.quadraticCurveTo(xx + side * 18, yy + 14, xx, yy);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.82;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }
  } else {
    const bodyW = 130 + (draft.traits.height || 0.2) * 90;
    const bodyH = 54 + (draft.traits.height || 0.2) * 55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, floor - bodyH, bodyW / 2, bodyH / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    const limbs = Math.max(2, Math.round(draft.traits.stems || 4));
    ctx.strokeStyle = color;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    for (let i = 0; i < limbs; i++) {
      const x = cx - bodyW * 0.36 + (i / Math.max(1, limbs - 1)) * bodyW * 0.72;
      const side = i % 2 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(x, floor - bodyH * 0.75); ctx.lineTo(x + side * 15, floor - 16); ctx.stroke();
    }
    ctx.fillStyle = '#dcebe5'; ctx.beginPath(); ctx.arc(cx + bodyW * 0.28, floor - bodyH * 1.12, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c1b22'; ctx.beginPath(); ctx.arc(cx + bodyW * 0.3, floor - bodyH * 1.12, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(130,176,171,.25)';
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(100, floor + 1); ctx.lineTo(w - 100, floor + 1); ctx.stroke();
  ctx.fillStyle = '#8ca9ad'; ctx.font = '18px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`Высота: ${Number(draft.traits.height).toFixed(2)}  ·  Элементов: ${Math.round(draft.traits.stems)}`, 28, 38);
}

export class GameApp {
  constructor(root) {
    this.root = root;
    this.route = 'home';
    this.modal = null;
    this.saves = loadSaves();
    this.appSettings = { confirmDelete: true, qualityMode: 'auto', ...loadAppSettings() };
    this.performanceProfile = this.getDevicePerformanceProfile();
    document.documentElement.classList.toggle('reduced-motion', !!this.appSettings.reducedMotion);
    this.draft = makeDraft();
    this.world = null;
    this.gameTab = 'overview';
    this.timeScale = 1;
    this.cameraAutoRotate = false;
    this.evolutionZoom = 1;
    this.lastAutoSaveAt = Date.now();
    this.brush = { mode: 'mountain', size: 8, strength: 1 };
    this.isPainting = false;
    this.selectedSpeciesId = null;
    this.speciesDraft = null;
    this.renderer = null;
    this.organismRenderer = null;
    this.renderVersion = 0;
    this.rendererModulePromise = null;
    this.lastTick = Date.now();
    this.organismRefreshAt = 0;
    this.bindEvents();
    this.render();
    this.clock = window.setInterval(() => this.tick(), 1000);
    this.autoSaveClock = window.setInterval(() => this.autoSaveIfDue(), 15000);
    this.handlePageHide = () => this.persistWorldSilently();
    this.handleVisibilityChange = () => { if (document.visibilityState === 'hidden') this.persistWorldSilently(); };
    window.addEventListener('pagehide', this.handlePageHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  getDevicePerformanceProfile() {
    return getPerformanceProfile({
      mode: this.appSettings?.qualityMode || 'auto',
      viewportWidth: window.innerWidth || 1280,
      viewportHeight: window.innerHeight || 800,
      devicePixelRatio: window.devicePixelRatio || 1,
      hardwareConcurrency: navigator.hardwareConcurrency || 4,
      deviceMemory: navigator.deviceMemory || 4,
      coarsePointer: !!window.matchMedia?.('(pointer: coarse)').matches,
    });
  }

  bindEvents() {
    this.root.addEventListener('click', event => this.handleClick(event));
    this.root.addEventListener('input', event => this.handleInput(event));
    this.root.addEventListener('change', event => this.handleChange(event));
    this.root.addEventListener('submit', event => this.handleSubmit(event));
    this.root.addEventListener('pointerdown', event => this.handlePointerDown(event));
    this.root.addEventListener('dragstart', event => { const part=event.target.closest('[data-part]'); if(part) event.dataTransfer.setData('text/plain', part.dataset.part); });
    this.root.addEventListener('dragover', event => { if(event.target.closest('#organism-preview')) event.preventDefault(); });
    this.root.addEventListener('drop', event => { const canvas=event.target.closest('#organism-preview'); if(!canvas) return; event.preventDefault(); const part=event.dataTransfer.getData('text/plain') || this.speciesDraft?.selectedPart; if(part) this.placeOrganismPart(part,event,canvas); });
    this.root.addEventListener('pointermove', event => this.handlePointerMove(event));
    this.root.addEventListener('pointerup', () => { this.isPainting = false; });
    this.root.addEventListener('pointercancel', () => { this.isPainting = false; });
    this.root.addEventListener('lostpointercapture', () => { this.isPainting = false; });
  }

  render() {
    const renderVersion = ++this.renderVersion;
    const cameraState = this.renderer?.getCameraState?.() || this.cameraState || null;
    if (cameraState) this.cameraState = cameraState;
    this.renderer?.dispose();
    this.renderer = null;
    this.organismRenderer?.dispose?.();
    this.organismRenderer = null;
    this.root.innerHTML = renderApp(this);
    if (this.route === 'game' && this.world) {
      this.renderedSpeciesCount = this.world.species.length;
      this.renderedAchievementCount = (this.world.achievements || []).length;
      const latest = this.world.events?.[0];
      this.renderedEventSignature = latest ? `${latest.day}|${latest.title}|${latest.text}` : '';
    }
    if (this.route === 'editor') {
      const canvas = this.root.querySelector('#planet-map');
      drawMap(canvas, this.draft.map, this.draft.settings);
    }
    if (this.route === 'species-create') { this.mountOrganismPreview(); this.drawSpeciesPlacementMap(); }
    if (this.route === 'game' && this.gameTab === 'species') {
      const selected = this.world?.species.find(item => item.id === this.selectedSpeciesId) || this.world?.species[0];
      if (selected) this.mountOrganismPreview('#species-detail-preview', { ...selected, parts: selected.parts || [], partPositions: selected.partPositions || {} }, 'game');
    }
    if (this.route === 'game') {
      const target = this.root.querySelector('#planet-view');
      if (target && this.world) this.mountPlanetRenderer(target, renderVersion, cameraState);
      this.updateGameClockUI();
    }
  }

  async mountOrganismPreview(selector = '#organism-preview', draft = this.speciesDraft, expectedRoute = 'species-create') {
    const canvas = this.root.querySelector(selector);
    if (!canvas || !draft) return;
    try {
      const { OrganismRenderer } = await import('./render/organism-renderer.js');
      if (!canvas.isConnected || this.route !== expectedRoute) return;
      if (expectedRoute === 'game' && this.gameTab !== 'species') return;
      this.organismRenderer = new OrganismRenderer(canvas, draft, this.performanceProfile);
    } catch (error) { console.warn('3D preview unavailable', error); }
  }

  async mountPlanetRenderer(target, renderVersion, cameraState = null) {
    try {
      this.rendererModulePromise ||= import('./render/planet-renderer.js');
      const { PlanetRenderer } = await this.rendererModulePromise;
      if (renderVersion !== this.renderVersion || this.route !== 'game' || !target.isConnected) return;
      this.renderer = new PlanetRenderer(target, this.world, this.performanceProfile);
      this.organismRefreshAt = Date.now();
      this.renderer.setAutoRotate?.(this.cameraAutoRotate);
      if (cameraState) this.renderer.setCameraState?.(cameraState);
    } catch (error) {
      console.error('Не удалось загрузить 3D-движок:', error);
      this.rendererModulePromise = null;
      if (renderVersion === this.renderVersion && target.isConnected) {
        target.innerHTML = '<div class="render-fallback">Не удалось загрузить 3D-движок. Проверь подключение к интернету и обнови страницу.</div>';
      }
    }
  }

  toast(message, type = 'info') {
    let host = this.root.querySelector('#game-toast') || this.root.querySelector('#toast-region');
    if (!host) {
      host = document.createElement('div'); host.id = 'toast-region'; document.body.appendChild(host);
    }
    const notice = document.createElement('div');
    notice.className = `toast-message ${type}`;
    notice.textContent = String(message);
    host.replaceChildren(notice);
    window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => { if (host.isConnected) host.replaceChildren(); }, 2800);
  }

  go(route) {
    this.route = route;
    this.modal = null;
    if (route !== 'game') this.isPainting = false;
    this.render();
  }

  handleClick(event) {
    const partTarget = event.target.closest('[data-part]');
    if (partTarget && this.route === 'species-create') { this.selectOrganismPart(partTarget.dataset.part); return; }
    const target = event.target.closest('[data-action], [data-tab], [data-brush]');
    if (!target) {
      if (event.target.classList.contains('modal-scrim')) this.modal = null, this.render();
      return;
    }
    if (target.dataset.tab) {
      this.gameTab = target.dataset.tab;
      this.render();
      return;
    }
    if (target.dataset.brush) {
      this.brush.mode = target.dataset.brush;
      this.root.querySelectorAll('[data-brush]').forEach(button => button.classList.toggle('selected', button === target));
      return;
    }
    const action = target.dataset.action;
    const id = target.dataset.id;
    switch (action) {
      case 'home': if (this.world) this.persistWorldSilently(); this.timeScale = 1; this.go('home'); break;
      case 'new-world': this.draft = makeDraft(); this.go('create'); break;
      case 'continue': this.saves = loadSaves(); this.go('saves'); break;
      case 'settings': this.go('settings'); break;
      case 'updates': this.modal = { type: 'updates' }; this.render(); break;
      case 'close-modal': this.modal = null; this.render(); break;
      case 'exit': this.modal = { type: 'exit' }; this.render(); break;
      case 'randomize-world-settings': {
        const r = (min,max,step=1) => Math.round((min + Math.random() * (max-min)) / step) * step;
        Object.assign(this.draft.settings,{gravity:r(0.25,2.4,.05),atmosphere:r(.25,2,.05),landPercent:r(18,68,1),waterPercent:0,temperature:r(-12,34,1),orbitSpeed:r(.45,2.6,.05),rotationSpeed:r(.35,3.2,.05),radius:r(.65,1.8,.05),relief:r(.35,1.65,.05),axialTilt:r(0,48,1),fertility:r(.25,.95,.01),magneticField:r(.15,.95,.01)});
        this.draft.settings.waterPercent = 100 - this.draft.settings.landPercent;
        this.draft.map = createRandomWorldMap(this.draft.settings);
        updateDerivedLand(this.draft.settings,this.draft.map);
        this.render();
        break;
      }
      case 'randomize-map': {
        this.draft.map = createRandomWorldMap(this.draft.settings);
        this.draft.originalMap = cloneMap(this.draft.map);
        updateDerivedLand(this.draft.settings, this.draft.map);
        this.render();
        break;
      }
      case 'open-editor':
        this.draft.name = this.root.querySelector('[data-draft-name]')?.value || this.draft.name;
        setMapLandPercent(this.draft.map, this.draft.settings.landPercent);
        updateDerivedLand(this.draft.settings, this.draft.map);
        this.draft.originalMap = cloneMap(this.draft.map);
        this.brush = { mode: 'mountain', size: 8, strength: 1 };
        this.go('editor');
        break;
      case 'back-create': this.go('create'); break;
      case 'reset-map': this.draft.map = cloneMap(this.draft.originalMap); updateDerivedLand(this.draft.settings, this.draft.map); this.render(); break;
      case 'launch-world':
        this.draft.name = this.root.querySelector('#world-name')?.value || this.draft.name;
        this.world = makeWorldFromDraft(this.draft);
        this.cameraState = null;
        this.timeScale = 1;
        this.gameTab = 'overview';
        this.selectedSpeciesId = null;
        this.lastAutoSaveAt = Date.now();
        this.go('game');
        this.persistWorldSilently();
        break;
      case 'save-world': this.saveCurrentWorld(); break;
      case 'toggle-camera-spin':
        this.cameraAutoRotate = !this.cameraAutoRotate;
        this.renderer?.setAutoRotate?.(this.cameraAutoRotate);
        target.classList.toggle('active', this.cameraAutoRotate);
        target.textContent = this.cameraAutoRotate ? '⟳ Автоповорот' : '⟲ Ручной обзор';
        break;
      case 'reset-camera': this.renderer?.resetCamera?.(); break;
      case 'evolution-zoom-in': this.evolutionZoom = Math.min(1.8, (this.evolutionZoom || 1) + 0.15); this.render(); break;
      case 'evolution-zoom-out': this.evolutionZoom = Math.max(0.45, (this.evolutionZoom || 1) - 0.15); this.render(); break;
      case 'evolution-fit': this.evolutionZoom = 0.85; this.render(); break;
      case 'remove-last-placement': this.speciesDraft?.placements?.pop(); this.drawSpeciesPlacementMap(); this.updatePlacementCount(); break;
      case 'load-save': if (this.world) this.persistWorldSilently(); this.loadWorld(id); break;
      case 'save-copy': {
        const save = this.saves.find(s => s.id === id);
        if (save) { const ok = saveWorld(save); this.saves = loadSaves(); this.toast(ok ? 'Сохранение обновлено.' : 'Не удалось сохранить мир.', ok ? 'success' : 'error'); }
        break;
      }
      case 'delete-save': {
        const save = this.saves.find(s => s.id === id);
        if (!save) break;
        if (this.appSettings.confirmDelete !== false) { this.modal = { type: 'confirm-delete', id, name: save.name }; this.render(); }
        else { deleteSave(id); this.saves = loadSaves(); this.render(); }
        break;
      }
      case 'confirm-delete': deleteSave(id); this.saves = loadSaves(); this.modal = null; this.render(); break;
      case 'export-saves': this.exportSaves(); break;
      case 'create-species': this.startSpeciesCreate(); break;
      case 'back-species': this.speciesDraft = null; this.go('game'); break;
      case 'save-new-species': this.saveSpeciesDraft(); break;
      case 'select-species': this.selectedSpeciesId = id; this.render(); break;
      case 'rename-species': this.renameSpecies(id); break;
      case 'edit-species': this.startSpeciesEdit(id); break;
      case 'apply-world-settings': this.toast('Физика и география зафиксированы после запуска мира. Можно менять только правила симуляции.', 'info'); break;
      case 'time-pause': this.timeScale = 0; this.updateTimeControls(); break;
      case 'time-speed': this.timeScale = Number(target.dataset.speed) || 1; this.updateTimeControls(); break;
      case 'time-skip': this.timeScale = 0; this.modal = { type: 'time-skip' }; this.render(); break;
      default: break;
    }
  }

  handleInput(event) {
    const el = event.target;
    // Native select controls are committed on change, avoiding duplicate profile rebuilds.
    if (el.matches('[data-setting]') && el.tagName === 'SELECT') return;
    if (el.matches('[data-evolution-search]')) {
      const query = el.value.trim().toLocaleLowerCase('ru-RU');
      this.root.querySelectorAll('.tree-node').forEach(node => { node.hidden = query && !node.textContent.toLocaleLowerCase('ru-RU').includes(query); });
      return;
    }
    if (el.matches('[data-species-filter]')) {
      const query = el.value.trim().toLocaleLowerCase('ru-RU');
      this.root.querySelectorAll('.species-list-row').forEach(row => {
        row.hidden = !row.textContent.toLocaleLowerCase('ru-RU').includes(query);
      });
      return;
    }
    if (el.matches('[data-setting]')) {
      const key = el.dataset.setting;
      const value = el.type === 'checkbox' ? el.checked : (el.tagName === 'SELECT' ? el.value : Number(el.value));
      if (this.route === 'create') {
        this.draft.settings[key] = value;
        if (key === 'landPercent' || key === 'waterPercent') {
          const paired = key === 'landPercent' ? 'waterPercent' : 'landPercent';
          this.draft.settings[paired] = 100 - value;
        }
        this.syncSettingOutputs(key, value);
      } else if (this.route === 'game') {
        if (key in this.world.simSettings) this.world.simSettings[key] = value;
        else if (key in this.world.settings) { /* world physics are immutable after launch */ }
        this.syncSettingOutputs(key, value);
      } else if (this.route === 'species-create' && key === 'habitat') {
        this.speciesDraft.habitat = this.speciesDraft.kind === 'algae' ? 'water' : value;
      } else if (this.route === 'settings') {
        this.appSettings[key] = value;
        saveAppSettings(this.appSettings);
        if (key === 'qualityMode') {
          this.performanceProfile = this.getDevicePerformanceProfile();
          this.toast('Режим графики сохранён. Он будет применён при следующем открытии 3D-сцены.', 'success');
        }
        document.documentElement.classList.toggle('reduced-motion', !!this.appSettings.reducedMotion);
      }
      return;
    }
    if (el.matches('[data-brush-setting]')) {
      const key = el.dataset.brushSetting;
      this.brush[key] = Number(el.value);
      this.syncSettingOutputs(key === 'size' ? 'brushSize' : 'brushStrength', key === 'size' ? this.brush.size : `${Math.round(this.brush.strength * 100)}%`);
      return;
    }
    if (el.matches('[data-trait]')) {
      this.trySetDraftTrait(el);
      return;
    }
    if (el.matches('[data-species-name]')) {
      this.speciesDraft.name = el.value;
      return;
    }
    if (el.closest('#time-skip-form')) {
      const form = this.root.querySelector('#time-skip-form');
      if (form) {
        const amount = Math.max(0, Number(form.elements.amount.value) || 0);
        const unit = form.elements.unit.value;
        const factors = { hours: 1 / 24, days: 1, months: 30.4375, years: 365.25 };
        const preview = this.root.querySelector('#time-skip-preview');
        if (preview) preview.textContent = `Будет обработано: ${formatDuration(amount * factors[unit])}`;
      }
    }
  }

  handleChange(event) {
    const el = event.target;
    if (el.matches('[data-setting]')) {
      const key = el.dataset.setting;
      if (this.route === 'create') {
        const value = el.type === 'checkbox' ? el.checked : (el.tagName === 'SELECT' ? el.value : Number(el.value));
        this.draft.settings[key] = value;
        if (key === 'landPercent' || key === 'waterPercent') this.draft.settings[key === 'landPercent' ? 'waterPercent' : 'landPercent'] = 100 - value;
      } else if (this.route === 'species-create' && key === 'habitat') {
        this.speciesDraft.habitat = this.speciesDraft.kind === 'algae' ? 'water' : el.value;
      } else if (this.route === 'game' && key in this.world.simSettings) {
        this.world.simSettings[key] = el.type === 'checkbox' ? el.checked : Number(el.value);
      } else if (this.route === 'settings') {
        this.appSettings[key] = el.type === 'checkbox' ? el.checked : el.value;
        saveAppSettings(this.appSettings);
        if (key === 'qualityMode') {
          this.performanceProfile = this.getDevicePerformanceProfile();
          this.toast('Режим графики сохранён. Он будет применён при следующем открытии 3D-сцены.', 'success');
        }
        document.documentElement.classList.toggle('reduced-motion', !!this.appSettings.reducedMotion);
      }
    }
    if (el.closest('#time-skip-form')) {
      const form = this.root.querySelector('#time-skip-form');
      if (form) {
        const amount = Math.max(0, Number(form.elements.amount.value) || 0);
        const unit = form.elements.unit.value;
        const factors = { hours: 1 / 24, days: 1, months: 30.4375, years: 365.25 };
        const preview = this.root.querySelector('#time-skip-preview');
        if (preview) preview.textContent = `Будет обработано: ${formatDuration(amount * factors[unit])}`;
      }
    }
    if (el.matches('[data-species-kind]')) {
      const template = SPECIES_TEMPLATES.find(t => t.kind === el.value);
      if (template) {
        if (this.speciesDraft.editId) {
          el.value = this.speciesDraft.kind;
          return;
        }
        this.speciesDraft.kind = template.kind;
        this.speciesDraft.category = template.category;
        this.speciesDraft.habitat = template.habitat;
        this.speciesDraft.traits = clone(template.traits);
        this.speciesDraft.baselineTraits = clone(template.traits);
        this.speciesDraft.parts = []; this.speciesDraft.partPositions = {}; this.speciesDraft.selectedPart = null;
        this.speciesDraft.placements = [];
        this.speciesDraft.name = this.generateSpeciesName(template.kind);
        this.render();
      }
    }
    if (el.matches('[data-species-name]')) this.speciesDraft.name = el.value;
    if (el.matches('[data-trait]')) this.trySetDraftTrait(el);


  }

  handleSubmit(event) {
    if (event.target.id !== 'time-skip-form') return;
    event.preventDefault();
    const data = new FormData(event.target);
    const amount = Math.max(0, Number(data.get('amount')) || 0);
    const unit = data.get('unit');
    const factors = { hours: 1 / 24, days: 1, months: 30.4375, years: 365.25 };
    const days = amount * factors[unit];
    if (days <= 0) return;
    this.modal = null;
    simulateDays(this.world, days);
    this.updateAchievements();
    this.world.stats.totalPopulation = totalPopulation(this.world);
    this.persistWorldSilently();
    this.saves = loadSaves();
    this.render();
    this.toast(`Время пропущено: ${formatDuration(days)}. Обработано ${this.world.species.length} эволюционных линий.`, 'success');
  }

  syncSettingOutputs(key, value) {
    const output = this.root.querySelector(`[data-output="${key}"]`);
    if (output) {
      let displayed = value;
      if (key === 'gravity' || key === 'orbitSpeed' || key === 'rotationSpeed' || key === 'radius' || key === 'relief' || key === 'atmosphere') displayed = Number(value).toFixed(2);
      if (key === 'landPercent' || key === 'waterPercent') displayed = `${Math.round(value)}%`;
      if (key === 'temperature') displayed = `${Math.round(value)}°C`;
      output.textContent = displayed;
    }
    if (key === 'landPercent' || key === 'waterPercent') {
      const paired = key === 'landPercent' ? 'waterPercent' : 'landPercent';
      const pairedInput = this.root.querySelector(`[data-setting="${paired}"]`);
      const pairValue = 100 - Number(value);
      if (pairedInput) pairedInput.value = pairValue;
      const pairedOutput = this.root.querySelector(`[data-output="${paired}"]`);
      if (pairedOutput) pairedOutput.textContent = `${Math.round(pairValue)}%`;
    }
  }

  handlePointerDown(event) {
    const organismCanvas = event.target.closest('#organism-preview');
    if (organismCanvas && this.route === 'species-create' && this.speciesDraft?.selectedPart && event.button === 0) {
      event.preventDefault();
      this.placeOrganismPart(this.speciesDraft.selectedPart, event, organismCanvas);
      return;
    }
    const placementCanvas = event.target.closest('#species-placement-map');
    if (placementCanvas && this.route === 'species-create' && event.button === 0) {
      event.preventDefault();
      this.addSpeciesPlacement(event, placementCanvas);
      return;
    }
    const canvas = event.target.closest('#planet-map');
    if (!canvas || event.button > 0) return;
    event.preventDefault();
    this.isPainting = true;
    canvas.setPointerCapture?.(event.pointerId);
    this.paintAt(event, canvas);
  }

  handlePointerMove(event) {
    if (!this.isPainting) return;
    const canvas = event.target.closest('#planet-map');
    if (!canvas) return;
    this.paintAt(event, canvas);
  }

  paintAt(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    paintMap(this.draft.map, u, v, this.brush);
    drawMap(canvas, this.draft.map, this.draft.settings);
    updateDerivedLand(this.draft.settings, this.draft.map);
    const land = this.draft.settings.landPercent;
    const water = this.draft.settings.waterPercent;
    this.root.querySelectorAll('[data-land-percent]').forEach(el => el.textContent = `${land}%`);
    this.root.querySelectorAll('[data-water-percent]').forEach(el => el.textContent = `${water}%`);
    const side = this.root.querySelector('[data-land-percent-side]'); if (side) side.textContent = `${land}%`;
  }

  drawSpeciesPlacementMap() {
    const canvas = this.root.querySelector('#species-placement-map');
    if (!canvas || !this.world || !this.speciesDraft) return;
    drawMap(canvas, this.world.map, this.world.settings);
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.lineWidth = Math.max(2, canvas.width / 520);
    for (const point of this.speciesDraft.placements || []) {
      const x = point.u * canvas.width, y = point.v * canvas.height;
      ctx.beginPath(); ctx.arc(x, y, Math.max(5, canvas.width / 180), 0, Math.PI * 2);
      ctx.fillStyle = this.speciesDraft.traits.color || '#f0d18c'; ctx.globalAlpha = 0.9; ctx.fill();
      ctx.strokeStyle = '#f8f7e9'; ctx.globalAlpha = 0.95; ctx.stroke();
    }
    ctx.restore();
  }

  addSpeciesPlacement(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    const u = Math.max(0, Math.min(0.999999, (event.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(0.999999, (event.clientY - rect.top) / rect.height));
    const mx = Math.min(this.world.map.width - 1, Math.floor(u * this.world.map.width));
    const my = Math.min(this.world.map.height - 1, Math.floor(v * this.world.map.height));
    const water = mapCellIsWater(this.world.map, mx, my);
    const habitat = habitatForKind(this.speciesDraft.kind, this.speciesDraft.habitat);
    const suitable = habitat === 'both' || (habitat === 'water' && water) || (habitat === 'land' && !water);
    if (!suitable) return this.toast(habitat === 'water' ? 'Это суша. Выбери синюю область воды.' : 'Это вода. Выбери серо-коричневую область суши.', 'error');
    this.speciesDraft.placements.push({u,v,count:1});
    this.drawSpeciesPlacementMap();
    this.updatePlacementCount();
  }

  updatePlacementCount() {
    const output = this.root.querySelector('[data-placement-count-output]');
    if (output) output.textContent = String(this.speciesDraft?.placements?.length || 0);
  }

  startSpeciesCreate() {
    const unlocked = availableKinds(this.world);
    const template = SPECIES_TEMPLATES.find(t => unlocked.includes(t.kind)) || SPECIES_TEMPLATES[0];
    this.speciesDraft = { kind: template.kind, category: template.category, name: this.generateSpeciesName(template.kind), habitat: template.habitat, traits: clone(template.traits), baselineTraits: clone(template.traits), placements: [], parts: [], partPositions: {}, selectedPart: null };
    this.go('species-create');
  }

  startSpeciesEdit(id) {
    const species = this.world.species.find(s => s.id === id);
    if (!species) return;
    const template = SPECIES_TEMPLATES.find(t => t.kind === species.kind) || SPECIES_TEMPLATES[0];
    this.speciesDraft = { editId: id, kind: species.kind, category: species.category, name: species.name, habitat: species.habitat, traits: clone(species.baseTraits || species.traits), baselineTraits: clone(species.designBaseTraits || template.traits), placements: [...(species.placedPoints || [])], parts: [...(species.parts || [])], partPositions: clone(species.partPositions || {}), selectedPart: null };
    this.go('species-create');
  }

  saveSpeciesDraft() {
    const draft = this.speciesDraft;
    if (!draft) return;
    const baseline = draft.baselineTraits || (SPECIES_TEMPLATES.find(t => t.kind === draft.kind) || SPECIES_TEMPLATES[0]).traits;
    const designCost = calculateEvolutionCost(draft, baseline, !draft.editId);
    const oldSpecies = draft.editId ? this.world.species.find(s => s.id === draft.editId) : null;
    const refundable = Number(oldSpecies?.evolutionCost) || 0;
    const available = Number(this.world.evolutionPoints || 0) + refundable;
    if (designCost > available) { this.toast(`Не хватает очков эволюции: нужно ${designCost}, доступно ${Math.floor(available)}.`, 'error'); return; }
    if (draft.editId) {
      const species = this.world.species.find(s => s.id === draft.editId);
      if (species) {
        species.name = (draft.name || '').trim() || species.name;
        species.habitat = habitatForKind(species.kind, draft.habitat);
        species.baseTraits = clone(draft.traits);
        species.designBaseTraits = clone(baseline);
        species.evolutionCost = designCost;
        species.traits = clone(draft.traits);
        this.applyPartTraits(species.traits, draft.parts || [], species.kind, draft.partPositions || {});
        species.parts = [...(draft.parts || [])];
        species.partPositions = clone(draft.partPositions || {});
        this.selectedSpeciesId = species.id;
      }
      this.world.evolutionPoints = Math.max(0, available - designCost);
      this.speciesDraft = null;
      this.gameTab = 'species';
      this.go('game');
      this.persistWorldSilently();
      this.toast('Признаки вида обновлены.', 'success');
      return;
    }
    const template = SPECIES_TEMPLATES.find(t => t.kind === draft.kind) || SPECIES_TEMPLATES[0];
    const parent = this.world.species.find(s => s.id === this.selectedSpeciesId && !s.extinct);
    const speciesName = (draft.name || '').trim() || this.generateSpeciesName(draft.kind);
    const species = createSpecies(template, speciesName, parent?.id || null, parent ? parent.generation + 1 : 1);
    species.habitat = habitatForKind(draft.kind, draft.habitat);
    species.baseTraits = clone(draft.traits);
    species.designBaseTraits = clone(baseline);
    species.evolutionCost = designCost;
    species.traits = clone(draft.traits);
    this.applyPartTraits(species.traits, draft.parts || [], draft.kind, draft.partPositions || {});
    species.createdAtDay = this.world.clockHours / 24;
    species.populations = Array(50).fill(0);
    species.placedPoints = clone(draft.placements || []);
    species.parts = [...(draft.parts || [])];
    species.partPositions = clone(draft.partPositions || {});
    if (!species.placedPoints.length) { this.toast('Нажми на подходящие места карты, чтобы разместить хотя бы одну особь.', 'error'); return; }
    seedSpeciesPopulation(species, this.world.map, species.placedPoints, species.placedPoints.length);
    if (species.totalPopulation <= 0) { this.toast('В выбранных регионах нет подходящей среды. Выбери другие клетки карты.', 'error'); return; }
    this.world.evolutionPoints = Math.max(0, available - designCost);
    this.world.species.push(species);
    this.world.recoveryGrantIssued = false;
    this.updateAchievements();
    this.world.stats.totalPopulation = totalPopulation(this.world);
    this.world.stats.speciesCount = this.world.species.filter(s => !s.extinct).length;
    this.selectedSpeciesId = species.id;
    this.speciesDraft = null;
    this.gameTab = 'species';
    this.go('game');
    this.persistWorldSilently();
    this.toast(`Создан вид «${species.name}».`, 'success');
  }

  generateSpeciesName(kind) {
    const names = SCIENTIFIC_NAMES[kind] || SCIENTIFIC_NAMES.mammal;
    const alreadyUsed = new Set((this.world?.species || []).map(species => species.name));
    const available = names.filter(name => !alreadyUsed.has(name));
    const pool = available.length ? available : names;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  applyPartTraits(traits, parts, kind, partPositions = {}) {
    const set = new Set(parts);
    const copies = id => Math.max(0, Array.isArray(partPositions[id]) ? partPositions[id].length : (set.has(id) ? 1 : 0));
    const countAny = ids => ids.reduce((sum, id) => sum + copies(id), 0);
    const bounded = (key, delta) => { traits[key] = Math.min(1, Math.max(0, (Number(traits[key]) || 0) + delta)); };

    if (copies('eyes')) bounded('vision', 0.12 * copies('eyes'));
    if (copies('antennae') || copies('barbels') || copies('tentacles')) bounded('vision', 0.06 * countAny(['antennae', 'barbels', 'tentacles']));
    if (countAny(['legs', 'fins', 'pelvic-fins', 'tail-fin', 'wings', 'claws'])) bounded('mobility', 0.055 * countAny(['legs', 'fins', 'pelvic-fins', 'tail-fin', 'wings', 'claws']));
    if (countAny(['fur', 'feathers', 'exoskeleton', 'bone-growth', 'scales'])) {
      const protection = countAny(['fur', 'feathers', 'exoskeleton', 'bone-growth', 'scales']);
      traits.lifespan = Math.round((Number(traits.lifespan) || 100) * (1 + Math.min(0.2, protection * 0.025)));
      bounded('defense', protection * 0.05);
    }
    if (countAny(['leaves', 'fronds', 'blades', 'stomata', 'flowers'])) bounded('sunlightUse', 0.05 * countAny(['leaves', 'fronds', 'blades', 'stomata', 'flowers']));
    if (countAny(['roots', 'mycelium', 'holdfast', 'rhizomorphs', 'rhizoids'])) bounded('nutrientUse', 0.06 * countAny(['roots', 'mycelium', 'holdfast', 'rhizomorphs', 'rhizoids']));
    if (countAny(['spores', 'seeds', 'flowers', 'fruits', 'cones'])) bounded('reproduction', 0.045 * countAny(['spores', 'seeds', 'flowers', 'fruits', 'cones']));
    if (copies('gills')) traits.waterAdaptation = 1;
    if (countAny(['exoskeleton', 'cuticle'])) bounded('armor', 0.12 * countAny(['exoskeleton', 'cuticle']));
    if (countAny(['fangs', 'tusk', 'mandibles', 'jaw', 'teeth', 'molars', 'beak'])) bounded('attack', 0.08 * countAny(['fangs', 'tusk', 'mandibles', 'jaw', 'teeth', 'molars', 'beak']));
    if (countAny(['thorns', 'bone-growth', 'horns', 'osteoderms'])) bounded('defense', 0.08 * countAny(['thorns', 'bone-growth', 'horns', 'osteoderms']));
    if (copies('fruits')) bounded('seedDispersal', 0.1 * copies('fruits'));
    if (kind === 'fungus' && copies('spores')) bounded('sporeRate', 0.08 * copies('spores'));
    if (kind === 'fungus' && copies('mycelium')) bounded('decomposition', 0.06 * copies('mycelium'));

    traits.bodyParts = [...set];
    traits.bodyPartCopies = Object.fromEntries(Object.keys(partPositions).map(id => [id, copies(id)]).filter(([, count]) => count > 0));
    traits.color = traits.color || (kind === 'fungus' ? '#b59a76' : '#5a9b70');
  }

  updatePartPaletteUI() {
    if (!this.speciesDraft) return;
    const positions = this.speciesDraft.partPositions || {};
    let total = 0;
    this.root.querySelectorAll('[data-part]').forEach(el => {
      const count = Array.isArray(positions[el.dataset.part]) ? positions[el.dataset.part].length : 0;
      total += count;
      el.classList.toggle('placed', count > 0);
      const badge = el.querySelector('i');
      if (badge) badge.textContent = String(count);
    });
    const counter = this.root.querySelector('.parts-counter');
    if (counter) counter.textContent = `${total} деталей`;
  }

  selectOrganismPart(part) {
    if (!this.speciesDraft) return;
    this.speciesDraft.selectedPart = part;
    this.root.querySelectorAll('[data-part]').forEach(el => el.classList.toggle('active', el.dataset.part === part));
  }

  partLabel(part) {
    return getPartsForKind(this.speciesDraft?.kind).find(item => item.id === part)?.label || part;
  }

  getAllowedParts(kind) { return getPartsForKind(kind); }

  getDraftEvolutionCost() {
    if (!this.speciesDraft) return 0;
    const base = this.speciesDraft.baselineTraits || (SPECIES_TEMPLATES.find(t => t.kind === this.speciesDraft.kind) || SPECIES_TEMPLATES[0]).traits;
    return calculateEvolutionCost(this.speciesDraft, base, !this.speciesDraft.editId);
  }

  getDraftEvolutionBalance() {
    const old = this.speciesDraft?.editId ? this.world.species.find(s => s.id === this.speciesDraft.editId) : null;
    return Number(this.world.evolutionPoints || 0) + Number(old?.evolutionCost || 0);
  }

  trySetDraftTrait(el) {
    if (!this.speciesDraft) return;
    const key = el.dataset.trait;
    const oldValue = this.speciesDraft.traits[key];
    const value = (key === 'color' || el.tagName === 'SELECT') ? el.value : Number(el.value);
    this.speciesDraft.traits[key] = value;
    const cost = this.getDraftEvolutionCost();
    const balance = this.getDraftEvolutionBalance();
    if (cost > balance) {
      this.speciesDraft.traits[key] = oldValue;
      el.value = oldValue;
      this.toast(`Недостаточно очков эволюции. Нужно ${cost}, доступно ${Math.floor(balance)}.`, 'error');
    } else {
      this.syncSettingOutputs(`trait-${key}`, traitDisplay(key, this.speciesDraft.traits[key]));
      this.organismRenderer?.update?.(this.speciesDraft);
    }
    this.updateEvolutionBudgetUI();
  }

  updateEvolutionBudgetUI() {
    if (!this.speciesDraft) return;
    const cost = this.getDraftEvolutionCost();
    const balance = this.getDraftEvolutionBalance();
    const costEl = this.root.querySelector('[data-evolution-cost]');
    const balanceEl = this.root.querySelector('[data-evolution-balance]');
    if (costEl) costEl.textContent = String(cost);
    if (balanceEl) balanceEl.textContent = String(Math.max(0, Math.floor(balance - cost)));
  }

  placeOrganismPart(part, event, canvas) {
    if (!this.speciesDraft) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const allowed = this.getAllowedParts(this.speciesDraft.kind).map(item=>item.id);
    if (!allowed.includes(part)) return this.toast('Этот элемент не подходит данному царству организмов.', 'error');
    const positions = this.speciesDraft.partPositions ||= {};
    positions[part] ||= [];
    const point = { x: (x - 0.5) * 2.1, y: (0.52 - y) * 2.1 };
    positions[part].push(point);
    if (!this.speciesDraft.parts.includes(part)) this.speciesDraft.parts.push(part);
    const cost = this.getDraftEvolutionCost();
    if (cost > this.getDraftEvolutionBalance()) {
      positions[part].pop();
      if (!positions[part].length) { delete positions[part]; this.speciesDraft.parts = this.speciesDraft.parts.filter(id => id !== part); }
      this.toast(`Не хватает очков эволюции на «${this.partLabel(part)}».`, 'error');
      return;
    }
    this.speciesDraft.selectedPart = null;
    this.root.querySelectorAll('[data-part]').forEach(el => el.classList.toggle('active', false));
    this.updatePartPaletteUI();
    this.organismRenderer?.update?.(this.speciesDraft);
    this.updateEvolutionBudgetUI();
  }

  renameSpecies(id) {
    const species = this.world?.species.find(s => s.id === id);
    if (!species) return;
    const next = window.prompt('Новое название вида:', species.name);
    if (next === null) return;
    const trimmed = next.trim().slice(0, 32);
    if (!trimmed) return this.toast('Название не может быть пустым.', 'error');
    species.name = trimmed;
    this.render();
    this.persistWorldSilently();
    this.toast('Название вида обновлено.', 'success');
  }

  applyWorldSettings() {
    const settings = this.world.settings;
    this.root.querySelectorAll('[data-setting]').forEach(el => {
      const key = el.dataset.setting;
      if (key in settings && el.type !== 'checkbox') settings[key] = Number(el.value);
      else if (key in this.world.simSettings) this.world.simSettings[key] = el.type === 'checkbox' ? el.checked : Number(el.value);
    });
    setMapLandPercent(this.world.map, settings.landPercent);
    updateDerivedLand(settings, this.world.map);
    this.gameTab = 'world-settings';
    this.render();
    this.persistWorldSilently();
    this.toast('Параметры планеты применены.', 'success');
  }

  loadWorld(id) {
    const save = this.saves.find(s => s.id === id);
    if (!save) return;
    this.world = clone(save);
    this.world.map = upgradeMapResolution(this.world.map);
    this.cameraState = null;
    this.world.simSettings ||= clone(DEFAULT_SIM_SETTINGS);
    this.world.evolutionPoints = Math.max(0, Number(this.world.evolutionPoints ?? STARTING_EVOLUTION_POINTS));
    this.world.evolutionPointsEarned = Math.max(0, Number(this.world.evolutionPointsEarned) || 0);
    this.world.stats ||= { totalPopulation: totalPopulation(this.world), speciesCount: this.world.species.length, extinctions: 0, structures: 0 };
    this.world.events ||= [];
    this.world.history ||= [{ day: 0, population: totalPopulation(this.world), speciesCount: this.world.species.filter(s => !s.extinct).length, extinctions: this.world.species.filter(s => s.extinct).length }];
    this.world.settlements ||= Array(50).fill(0);
    this.lastAutoSaveAt = Date.now();
    this.selectedSpeciesId = this.world.species[0]?.id || null;
    this.gameTab = 'overview';
    this.timeScale = 1;
    this.go('game');
  }

  updateAchievements() {
    const w=this.world; if(!w) return;
    w.achievements ||= [];
    const rules = [
      ['first-life','Первые шаги','Размести первый организм',()=>w.species.length>0],
      ['diversity-3','Маленькая биосфера','Создай три разных вида',()=>new Set(w.species.map(s=>s.kind)).size>=3],
      ['population-1000','Тысяча жизней','Достигни численности 1 000',()=>totalPopulation(w)>=1000],
      ['first-mutation','Новая ветвь','Получи первую эволюционную мутацию',()=>w.species.some(s=>s.parentId)],
      ['first-extinction','Следы прошлого','Переживи первое вымирание',()=>w.species.some(s=>s.extinct)],
      ['century','Столетие','Проследи за миром 100 лет',()=>w.clockHours>=365.25*100*24],
      ['mushroom','Царство грибов','Создай первый гриб',()=>w.species.some(s=>s.kind==='fungus')],
    ];
    for(const [id,title,description,check] of rules) if(!w.achievements.some(a=>a.id===id)&&check()) w.achievements.push({id,title,description,day:w.clockHours/24});
  }

  saveCurrentWorld() {
    if (!this.world) return;
    const thumbnail = this.renderer?.screenshot();
    if (thumbnail) this.world.thumbnail = thumbnail;
    const ok = saveWorld(this.world);
    this.saves = loadSaves();
    if (ok) this.lastAutoSaveAt = Date.now();
    this.updateAutosaveLabel(ok ? 'СОХРАНЕНО ТОЛЬКО ЧТО' : 'ОШИБКА СОХРАНЕНИЯ');
    this.toast(ok ? `Мир «${this.world.name}» сохранён.` : 'Не удалось сохранить. Возможно, хранилище браузера заполнено.', ok ? 'success' : 'error');
  }

  updateAutosaveLabel(label = '') {
    const el = this.root.querySelector('[data-autosave-state]');
    if (el) el.textContent = label || `АВТОСОХРАНЕНИЕ · ${Math.max(0, Math.round((Date.now() - this.lastAutoSaveAt) / 1000))} СЕК. НАЗАД`;
  }

  persistWorldSilently() {
    if (!this.world) return false;
    const ok = saveWorld(this.world);
    if (ok) {
      this.saves = loadSaves();
      this.lastAutoSaveAt = Date.now();
      this.updateAutosaveLabel('АВТОСОХРАНЕНО');
    } else {
      this.updateAutosaveLabel('АВТОСОХРАНЕНИЕ НЕ УДАЛОСЬ');
    }
    return ok;
  }

  autoSaveIfDue() {
    if (!this.world || this.route !== 'game') return;
    if (Date.now() - this.lastAutoSaveAt < 45000) return;
    this.persistWorldSilently();
  }

  exportSaves() {
    const blob = new Blob([JSON.stringify(this.saves, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'sim-new-world-saves.json'; a.click(); URL.revokeObjectURL(url);
  }

  updateTimeControls() {
    this.root.querySelectorAll('[data-action="time-speed"]').forEach(button => button.classList.toggle('active', Number(button.dataset.speed) === this.timeScale));
    this.root.querySelector('[data-action="time-pause"]')?.classList.toggle('active', this.timeScale === 0);
    const status = this.root.querySelector('[data-game-status]'); if (status) status.textContent = this.timeScale ? 'ВРЕМЯ ИДЁТ' : 'ПАУЗА';
    const live = this.root.querySelector('.live-indicator'); if (live) live.innerHTML = `<i></i> ${this.timeScale ? 'СИМУЛЯЦИЯ' : 'ПАУЗА'}`;
  }

  updateGameClockUI() {
    const latestEvent = this.world.events?.[0];
    const eventSignature = latestEvent ? `${latestEvent.day}|${latestEvent.title}|${latestEvent.text}` : '';
    if (this.renderedSpeciesCount !== this.world.species.length || this.renderedEventSignature !== eventSignature || this.renderedAchievementCount !== (this.world.achievements || []).length) {
      this.render();
      return;
    }
    const date = this.root.querySelector('[data-game-date]'); if (date) date.textContent = currentDateLabel(this.world.clockHours, this.world.settings.orbitSpeed);
    const season = this.root.querySelector('[data-game-season]'); if (season) season.textContent = timeToSeason(this.world);
    const overlayChip = this.root.querySelector('.planet-overlay-chip');
    if (overlayChip) overlayChip.innerHTML = `${Number(this.world.settings.temperature).toFixed(0)}°C <b>·</b> ${timeToSeason(this.world)}`;
    const statValues = { population: totalPopulation(this.world).toLocaleString('ru-RU'), species: this.world.species.filter(s => !s.extinct).length, extinctions: this.world.species.filter(s => s.extinct).length, structures: (this.world.stats.structures || 0).toLocaleString('ru-RU'), 'evolution-points': Math.floor(this.world.evolutionPoints || 0).toLocaleString('ru-RU') };
    for (const [key, value] of Object.entries(statValues)) { const output = this.root.querySelector(`[data-stat="${key}"]`); if (output) output.textContent = value; }
    this.world.species.forEach(species => { const output = this.root.querySelector(`[data-species-pop="${species.id}"]`); if (output) output.textContent = Math.round(species.totalPopulation || 0).toLocaleString('ru-RU'); });
    for (const species of this.world.species) {
      const selectors = {
        pop: `[data-selected-pop="${species.id}"]`,
        born: `[data-selected-born="${species.id}"]`,
        deaths: `[data-selected-deaths="${species.id}"]`,
        mutations: `[data-selected-mutations="${species.id}"]`,
        tree: `[data-tree-pop="${species.id}"]`,
      };
      const popValue = Math.round(species.totalPopulation || 0).toLocaleString('ru-RU');
      for (const [key, selector] of Object.entries(selectors)) {
        const output = this.root.querySelector(selector);
        if (!output) continue;
        if (key === 'pop') output.textContent = popValue;
        else if (key === 'born') output.textContent = Math.round(species.born || 0).toLocaleString('ru-RU');
        else if (key === 'deaths') output.textContent = Math.round(species.deaths || 0).toLocaleString('ru-RU');
        else if (key === 'mutations') output.textContent = species.mutations || 0;
        else output.textContent = `${popValue} особей${species.extinct ? ' · вымер' : ''}`;
      }
    }
    const chart = this.root.querySelector('[data-history-chart]');
    if (chart && Number(chart.dataset.count) !== (this.world.history?.length || 0)) {
      chart.innerHTML = renderHistoryChart(this.world);
      chart.dataset.count = this.world.history?.length || 0;
    }
    this.updateAutosaveLabel();
  }

  tick() {
    if (this.route !== 'game' || !this.world || this.timeScale <= 0 || document.hidden) return;
    const hours = this.timeScale;
    simulateDays(this.world, hours / 24);
    this.world.stats.totalPopulation = totalPopulation(this.world);
    this.world.stats.speciesCount = this.world.species.filter(s => !s.extinct).length;
    this.world.stats.extinctions = this.world.species.filter(s => s.extinct).length;
    this.updateAchievements();
    this.updateGameClockUI();
    // Rebuild 3D population samples by real time, not every simulated day.
    // At high time scales this prevents a full scene rebuild on every tick.
    if (Date.now() - (this.organismRefreshAt || 0) >= this.performanceProfile.organismRefreshMs) {
      this.renderer?.buildOrganisms?.();
      this.organismRefreshAt = Date.now();
    }
  }
}
