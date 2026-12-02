import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js';
import { mapCellIsWater, terrainColorHex } from '../systems/worldgen.js';
import { sampleEvenly, getPerformanceProfile } from '../systems/performance.js';

function terrainColor(height, sea, latitude, temperature) {
  return new THREE.Color(terrainColorHex(height, sea, latitude, temperature));
}

function makeTerrain(map, settings, profile) {
  // Decimate the render mesh independently from the source map. The saved map stays full resolution.
  const targetW = Math.max(32, profile?.terrainWidth || 160);
  const targetH = Math.max(16, profile?.terrainHeight || 80);
  const segmentsX = Math.min(map.width, targetW);
  const segmentsY = Math.min(map.height, targetH);
  const positions = [], colors = [], uvs = [], indices = [];
  const relief = settings.relief ?? 0.7;
  for (let y = 0; y <= segmentsY; y++) {
    for (let x = 0; x <= segmentsX; x++) {
      const u = x / segmentsX, v = y / segmentsY;
      const mx = Math.min(map.width - 1, Math.floor(u * map.width));
      const my = Math.min(map.height - 1, Math.floor(v * map.height));
      const height = map.heights[my * map.width + mx];
      const land = height >= map.seaLevel;
      const elevation = land ? (height - map.seaLevel) / Math.max(0.001, 1 - map.seaLevel) : 0;
      const z = (land ? elevation * relief * 0.34 : (height / Math.max(0.001, map.seaLevel)) * 0.012) - 0.02;
      positions.push((u - 0.5) * 5.6, z, (0.5 - v) * 2.8);
      const latitude = Math.abs(v * 2 - 1);
      const c = terrainColor(height, map.seaLevel, latitude, settings.temperature ?? 15);
      colors.push(c.r, c.g, c.b);
      uvs.push(u, v);
    }
  }
  for (let y = 0; y < segmentsY; y++) for (let x = 0; x < segmentsX; x++) {
    const a = y * (segmentsX + 1) + x, b = a + segmentsX + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeStars(scene, count = 650) {
  if (!count) return;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 28 + Math.random() * 36;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: '#a6bdcd', size: 0.12, transparent: true, opacity: 0.72, sizeAttenuation: true });
  scene.add(new THREE.Points(geometry, material));
}

export class PlanetRenderer {
  constructor(container, world, profile = null) {
    this.container = container;
    this.profile = profile || getPerformanceProfile();
    this.world = world;
    this.disposed = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#07111b');
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);
    this.camera.position.set(0, 5.8, 2.7);
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch (error) {
      container.innerHTML = '<div class="render-fallback">3D-режим недоступен в этом браузере. Открой игру в браузере с поддержкой WebGL.</div>';
      this.disposed = true;
      return;
    }
    this.renderer.setPixelRatio(this.profile.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.profile.lowPower ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.domElement.className = 'planet-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // No perpetual damping loop: render only when the player changes the camera.
    this.controls.enableDamping = false;
    this.controls.minDistance = 0.42;
    this.controls.maxDistance = 17;
    this.controls.autoRotate = false;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.03;
    this.controls.target.set(0, 0, 0);
    this.onControlsChange = () => this.requestRender();
    this.controls.addEventListener('change', this.onControlsChange);
    this.planet = new THREE.Group();
    this.scene.add(this.planet);
    this.organismGeometry = {
      sphere: new THREE.SphereGeometry(1, 8, 6),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 6),
      cone: new THREE.ConeGeometry(1, 1, 5),
    };
    this.buildPlanet();
    this.buildOrganisms();
    this.scene.add(new THREE.AmbientLight('#a8c5d8', this.profile.lowPower ? 1.05 : 0.78));
    this.sunLight = new THREE.DirectionalLight('#fff0d4', this.profile.lowPower ? 1.8 : 2.6);
    this.sunLight.position.set(4, 2.6, 5);
    this.scene.add(this.sunLight);
    const rim = new THREE.DirectionalLight('#2e8cba', 1.25);
    rim.position.set(-4, -1, -3);
    this.scene.add(rim);
    makeStars(this.scene, this.profile.starCount);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.requestRender();
    this.onVisibilityChange = () => { if (!document.hidden) this.requestRender(); };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  buildPlanet() {
    if (this.terrain) {
      this.planet.remove(this.terrain);
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
    }
    const terrainMaterial = this.profile.lowPower
      ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
    this.terrain = new THREE.Mesh(makeTerrain(this.world.map, this.world.settings, this.profile), terrainMaterial);
    this.planet.add(this.terrain);
    if (this.ocean) {
      this.planet.remove(this.ocean);
      this.ocean.geometry.dispose();
      this.ocean.material.dispose();
    }
    const oceanGeo = new THREE.PlaneGeometry(5.6, 2.8, 1, 1);
    const oceanMat = this.profile.lowPower
      ? new THREE.MeshLambertMaterial({ color: '#176d91' })
      : new THREE.MeshStandardMaterial({ color: '#176d91', roughness: 0.72, metalness: 0.0 });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.035;
    this.planet.add(this.ocean);
    // Flat map view intentionally has no spherical atmosphere or globe clouds.

  }

  buildOrganisms() {
    if (this.organisms) {
      this.planet.remove(this.organisms);
      const oldMaterials = new Set();
      this.organisms.traverse(object => {
        if (Array.isArray(object.material)) object.material.forEach(material => oldMaterials.add(material));
        else if (object.material) oldMaterials.add(object.material);
      });
      oldMaterials.forEach(material => material.dispose());
    }

    this.organisms = new THREE.Group();
    this.planet.add(this.organisms);
    const { sphere, cylinder, cone } = this.organismGeometry;
    const alive = (this.world.species || [])
      .filter(species => !species.extinct && (species.totalPopulation || 0) > 0)
      .sort((a, b) => (b.totalPopulation || 0) - (a.totalPopulation || 0))
      .slice(0, this.profile.maxVisibleSpecies || 24);
    let remainingBudget = this.profile.maxOrganisms;
    const perSpeciesBudget = Math.max(1, Math.floor(remainingBudget / Math.max(1, alive.length)));
    const dummy = new THREE.Object3D();

    const addBatch = (geometry, material, matrices) => {
      if (!matrices.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.organisms.add(mesh);
    };

    const pushTransform = (list, position, scale, rotation = [0, 0, 0]) => {
      dummy.position.set(position[0], position[1], position[2]);
      dummy.rotation.set(rotation[0], rotation[1], rotation[2]);
      dummy.scale.set(scale[0], scale[1], scale[2]);
      dummy.updateMatrix();
      list.push(dummy.matrix.clone());
    };

    for (let speciesIndex = 0; speciesIndex < alive.length && remainingBudget > 0; speciesIndex++) {
      const species = alive[speciesIndex];
      const kind = species.kind || 'mammal';
      const traits = species.traits || {};
      const mainColor = new THREE.Color(traits.color || '#62a978');
      const Material = this.profile.lowPower ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
      const material = new Material({ color: mainColor, ...(this.profile.lowPower ? {} : { roughness: 0.88, metalness: 0.0 }) });
      const dark = new Material({ color: mainColor.clone().multiplyScalar(0.62), ...(this.profile.lowPower ? {} : { roughness: 0.92 }) });
      const light = new Material({ color: mainColor.clone().lerp(new THREE.Color('#eee8d8'), 0.28), ...(this.profile.lowPower ? {} : { roughness: 0.84 }) });

      const isAquatic = kind === 'algae' || kind === 'fish';
      const habitat = isAquatic ? 'water' : (species.habitat || 'land');
      let seeds = Array.isArray(species.placedPoints)
        ? species.placedPoints.filter(point => Number.isFinite(point?.u) && Number.isFinite(point?.v)).map(point => ({ u: point.u, v: point.v }))
        : [];

      if (!seeds.length) {
        for (let index = 0; index < (species.populations || []).length; index++) {
          if ((species.populations[index] || 0) <= 0) continue;
          const rx = index % 10, ry = Math.floor(index / 10);
          seeds.push({ u: (rx + 0.5) / 10, v: (ry + 0.5) / 5 });
        }
      }

      const isSuitable = point => {
        const mx = Math.min(this.world.map.width - 1, Math.max(0, Math.floor(point.u * this.world.map.width)));
        const my = Math.min(this.world.map.height - 1, Math.max(0, Math.floor(point.v * this.world.map.height)));
        const water = mapCellIsWater(this.world.map, mx, my);
        if (isAquatic || habitat === 'water') return water;
        if (habitat === 'land') return !water;
        return true;
      };
      seeds = seeds.filter(isSuitable);
      if (!seeds.length) continue;

      // Render a bounded visual sample. Population values remain exact in the simulation;
      // the scene only needs enough representative models to communicate density.
      const population = Math.max(1, Number(species.totalPopulation) || 1);
      const speciesBudget = Math.min(remainingBudget, perSpeciesBudget);
      const visualTarget = Math.min(speciesBudget, Math.max(1, Math.ceil(Math.sqrt(population) * 0.55)));
      const points = sampleEvenly(seeds, Math.min(seeds.length, visualTarget));
      const originalPoints = [...points];
      for (let index = points.length; index < visualTarget && originalPoints.length; index++) {
        const base = originalPoints[index % originalPoints.length];
        let found = null;
        for (let attempt = 0; attempt < 8; attempt++) {
          const angle = (index + attempt * 0.37) * 2.399963;
          const radius = 0.004 + ((index + attempt) % 5) * 0.0022;
          const candidate = {
            u: Math.max(0.001, Math.min(0.999, base.u + Math.cos(angle) * radius)),
            v: Math.max(0.001, Math.min(0.999, base.v + Math.sin(angle) * radius)),
          };
          if (isSuitable(candidate)) { found = candidate; break; }
        }
        if (found) points.push(found);
      }

      const bodyMatrices = [];
      const secondaryMatrices = [];
      const detailMatrices = [];
      const limbMatrices = [];
      const sizeBase = THREE.MathUtils.clamp(Number(traits.bodySize ?? traits.height ?? 0.28), 0.12, 1);
      const visualScale = kind === 'algae'
        ? 0.64 + sizeBase * 0.20
        : kind === 'plant' || kind === 'fungus'
          ? 0.72 + sizeBase * 0.30
          : 0.95 + sizeBase * 0.34;

      points.forEach((point, index) => {
        const mx = Math.min(this.world.map.width - 1, Math.max(0, Math.floor(point.u * this.world.map.width)));
        const my = Math.min(this.world.map.height - 1, Math.max(0, Math.floor(point.v * this.world.map.height)));
        const height = this.world.map.heights[my * this.world.map.width + mx];
        const water = mapCellIsWater(this.world.map, mx, my);
        const elevation = water
          ? -0.012
          : Math.max(0, (height - this.world.map.seaLevel) / Math.max(0.001, 1 - this.world.map.seaLevel)) * (this.world.settings.relief ?? 0.72) * 0.34 - 0.015;
        const x = (point.u - 0.5) * 5.6 + ((index % 3) - 1) * 0.004;
        const z = (0.5 - point.v) * 2.8 + ((Math.floor(index / 3) % 3) - 1) * 0.004;
        const baseY = elevation + (water ? 0.018 : 0.035);
        const scale = visualScale;

        if (kind === 'algae') {
          const stalkCount = traits.morphology === 'kelp' ? 2 : traits.morphology === 'colony' ? 3 : 1;
          for (let stalk = 0; stalk < stalkCount; stalk++) {
            const offset = (stalk - (stalkCount - 1) / 2) * 0.024 * scale;
            const stemHeight = (traits.morphology === 'kelp' ? 0.14 : 0.075) * scale;
            pushTransform(limbMatrices, [x + offset, baseY + stemHeight * 0.5, z], [0.006 * scale, stemHeight, 0.006 * scale]);
            pushTransform(secondaryMatrices, [x + offset - 0.014 * scale, baseY + stemHeight * 0.58, z], [0.022 * scale, 0.006 * scale, 0.010 * scale], [0, 0, -0.35]);
            pushTransform(secondaryMatrices, [x + offset + 0.014 * scale, baseY + stemHeight * 0.82, z], [0.022 * scale, 0.006 * scale, 0.010 * scale], [0, 0, 0.35]);
          }
        } else if (kind === 'plant') {
          const stemHeight = (0.10 + Number(traits.height || 0.3) * 0.12) * scale;
          pushTransform(limbMatrices, [x, baseY + stemHeight * 0.5, z], [0.012 * scale, stemHeight, 0.012 * scale]);
          const leafCount = Math.max(2, Math.min(4, Math.round((Number(traits.leafArea) || 0.4) * 5)));
          for (let leaf = 0; leaf < leafCount; leaf++) {
            const side = leaf % 2 ? 1 : -1;
            const y = baseY + stemHeight * (0.28 + leaf / leafCount * 0.62);
            pushTransform(secondaryMatrices, [x + side * 0.025 * scale, y, z], [0.025 * scale, 0.009 * scale, 0.014 * scale], [0, 0, side * 0.45]);
          }
        } else if (kind === 'fungus') {
          const stemHeight = 0.075 * scale;
          pushTransform(limbMatrices, [x, baseY + stemHeight * 0.5, z], [0.018 * scale, stemHeight, 0.018 * scale]);
          pushTransform(bodyMatrices, [x, baseY + stemHeight + 0.018 * scale, z], [0.065 * scale, 0.028 * scale, 0.060 * scale]);
        } else if (kind === 'worm') {
          pushTransform(bodyMatrices, [x, baseY + 0.028 * scale, z], [0.095 * scale, 0.026 * scale, 0.030 * scale]);
          for (let segment = 0; segment < 3; segment++) {
            pushTransform(secondaryMatrices, [x + (segment - 1) * 0.043 * scale, baseY + 0.03 * scale, z], [0.032 * scale, 0.027 * scale, 0.032 * scale]);
          }
        } else if (kind === 'fish') {
          pushTransform(bodyMatrices, [x, baseY + 0.060 * scale, z], [0.105 * scale, 0.045 * scale, 0.050 * scale]);
          pushTransform(secondaryMatrices, [x - 0.105 * scale, baseY + 0.060 * scale, z], [0.045 * scale, 0.034 * scale, 0.008 * scale], [0, 0, Math.PI / 2]);
          pushTransform(detailMatrices, [x + 0.050 * scale, baseY + 0.076 * scale, z + 0.035 * scale], [0.009 * scale, 0.009 * scale, 0.004 * scale]);
        } else if (kind === 'insect') {
          pushTransform(bodyMatrices, [x, baseY + 0.045 * scale, z], [0.070 * scale, 0.035 * scale, 0.045 * scale]);
          pushTransform(secondaryMatrices, [x + 0.065 * scale, baseY + 0.060 * scale, z], [0.027 * scale, 0.026 * scale, 0.026 * scale]);
          for (let leg = 0; leg < 6; leg++) {
            const side = leg % 2 ? 1 : -1;
            const along = Math.floor(leg / 2) - 1;
            pushTransform(limbMatrices, [x + along * 0.033 * scale + side * 0.018 * scale, baseY + 0.012 * scale, z], [0.0045 * scale, 0.040 * scale, 0.0045 * scale], [0, 0, side * 0.65]);
          }
        } else {
          pushTransform(bodyMatrices, [x, baseY + 0.060 * scale, z], [0.078 * scale, 0.050 * scale, 0.048 * scale]);
          pushTransform(secondaryMatrices, [x + 0.065 * scale, baseY + 0.090 * scale, z], [0.034 * scale, 0.034 * scale, 0.032 * scale]);
          const limbCount = kind === 'bird' || kind === 'human' ? 2 : Math.max(2, Math.min(4, Math.round(Number(traits.legCount) || 4)));
          for (let leg = 0; leg < limbCount; leg++) {
            const side = leg % 2 ? 1 : -1;
            const along = limbCount > 2 ? (leg < 2 ? -1 : 1) : 0;
            pushTransform(limbMatrices, [x + along * 0.042 * scale, baseY + 0.018 * scale, z + side * 0.024 * scale], [0.007 * scale, 0.050 * scale, 0.007 * scale], [0, 0, along * 0.18]);
          }
        }
      });

      // At most four draw calls per species, even for thousands of simulated individuals.
      addBatch(sphere, material, bodyMatrices);
      addBatch(sphere, light, secondaryMatrices);
      addBatch(sphere, dark, detailMatrices);
      addBatch(cylinder, kind === 'algae' || kind === 'insect' ? material : dark, limbMatrices);
      remainingBudget -= points.length;
    }
    this.requestRender();
  }

  setAutoRotate(_enabled) {
    if (!this.controls) return;
    this.controls.autoRotate = false;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
  }

  getCameraState() {
    if (!this.camera || !this.controls) return null;
    return {
      position: this.camera.position.toArray(),
      target: this.controls.target.toArray(),
    };
  }

  setCameraState(state) {
    if (!state || !this.camera || !this.controls) return;
    if (Array.isArray(state.position) && state.position.length === 3) {
      this.camera.position.set(...state.position);
    }
    if (Array.isArray(state.target) && state.target.length === 3) {
      this.controls.target.set(...state.target);
    }
    this.controls.update();
  }

  resetCamera() {
    if (!this.camera || !this.controls) return;
    const radius = this.world.settings.radius ?? 1;
    this.camera.position.set(0, 5.8, 2.7);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 0.42;
    this.controls.maxDistance = 17;
    this.controls.update();
    this.requestRender();
  }

  update(world) {
    this.world = world;
    if (this.controls) {
      const radius = this.world.settings.radius ?? 1;
      this.controls.minDistance = 0.34 * radius;
      this.controls.maxDistance = 17 * radius;
    }
    if (this.planet && !this.disposed) { this.buildPlanet(); this.buildOrganisms(); this.requestRender(); }
  }

  resize() {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.requestRender();
  }

  requestRender() {
    // No software FPS cap: draw on the next display refresh when the scene changes.
    // A still scene sleeps instead of running a permanent loop, preserving battery and GPU time.
    if (this.disposed || !this.renderer || document.hidden || this.renderPending) return;
    this.renderPending = true;
    this.frame = requestAnimationFrame(() => {
      this.renderPending = false;
      if (this.disposed || document.hidden) return;
      this.renderer.render(this.scene, this.camera);
    });
  }

  screenshot() {
    try {
      if (!this.renderer) return null;
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL('image/jpeg', 0.72);
    } catch { return null; }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.controls?.removeEventListener('change', this.onControlsChange);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    const geometries = new Set();
    const materials = new Set();
    this.scene?.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach(m => materials.add(m));
      else if (obj.material) materials.add(obj.material);
    });
    Object.values(this.organismGeometry || {}).forEach(geometry => geometries.add(geometry));
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this.renderer?.dispose();
  }
}
