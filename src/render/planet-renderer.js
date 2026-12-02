import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js';

function terrainColor(height, sea, latitude, temperature) {
  if (height < sea) return new THREE.Color('#24465a');
  const elevation = (height - sea) / Math.max(0.001, 1 - sea);
  if (elevation > 0.78) return new THREE.Color('#d7ddd9');
  if (elevation > 0.52) return new THREE.Color('#817e70');
  if (latitude > 0.82 || temperature < -4) return new THREE.Color('#c3cbc4');
  if (temperature > 29 && latitude < 0.44) return new THREE.Color('#b99a64');
  if (elevation > 0.24) return new THREE.Color('#527d55');
  return new THREE.Color('#6b9d69');
}

function makeTerrain(map, settings) {
  const w = map.width, h = map.height;
  const positions = [], colors = [], uvs = [], indices = [];
  const relief = settings.relief ?? 0.7;
  for (let y = 0; y <= h; y++) {
    const lat = Math.PI * (y / h - 0.5);
    const clat = Math.cos(lat), slat = Math.sin(lat);
    for (let x = 0; x <= w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const u = x === w ? 0 : x / w;
      const v = y / h;
      const mx = Math.min(w - 1, Math.round(u * (w - 1)));
      const my = Math.min(h - 1, Math.round(v * (h - 1)));
      const height = map.heights[my * w + mx];
      const land = height >= map.seaLevel;
      const raised = land ? 1.002 + ((height - map.seaLevel) / Math.max(0.001, 1 - map.seaLevel)) * relief * 0.16 : 0.94 + (height / Math.max(0.001, map.seaLevel)) * 0.045;
      const r = raised * (settings.radius ?? 1);
      positions.push(Math.cos(lon) * clat * r, slat * r, Math.sin(lon) * clat * r);
      const c = terrainColor(height, map.seaLevel, Math.abs(slat), settings.temperature ?? 15);
      colors.push(c.r, c.g, c.b);
      uvs.push(u, v);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = y * (w + 1) + x, b = a + w + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeStars(scene) {
  const count = 900;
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
  constructor(container, world) {
    this.container = container;
    this.world = world;
    this.disposed = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#07111b');
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 160);
    this.camera.position.set(0, 0.3, 3.45);
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
    } catch (error) {
      container.innerHTML = '<div class="render-fallback">3D-режим недоступен в этом браузере. Открой игру в браузере с поддержкой WebGL.</div>';
      this.disposed = true;
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.domElement.className = 'planet-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 1.55 * (this.world.settings.radius ?? 1);
    this.controls.maxDistance = 8 * (this.world.settings.radius ?? 1);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.32;
    this.planet = new THREE.Group();
    this.scene.add(this.planet);
    this.buildPlanet();
    this.scene.add(new THREE.AmbientLight('#a8c5d8', 0.78));
    this.sunLight = new THREE.DirectionalLight('#fff0d4', 2.6);
    this.sunLight.position.set(4, 2.6, 5);
    this.scene.add(this.sunLight);
    const rim = new THREE.DirectionalLight('#2e8cba', 1.25);
    rim.position.set(-4, -1, -3);
    this.scene.add(rim);
    makeStars(this.scene);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.animate();
  }

  buildPlanet() {
    if (this.terrain) {
      this.planet.remove(this.terrain);
      this.terrain.geometry.dispose();
      this.terrain.material.dispose();
    }
    this.terrain = new THREE.Mesh(makeTerrain(this.world.map, this.world.settings), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }));
    this.planet.add(this.terrain);
    if (this.ocean) {
      this.planet.remove(this.ocean);
      this.ocean.geometry.dispose();
      this.ocean.material.dispose();
    }
    const oceanGeo = new THREE.SphereGeometry(0.999 * (this.world.settings.radius ?? 1), 96, 64);
    const oceanMat = new THREE.MeshPhysicalMaterial({ color: '#176d91', roughness: 0.27, metalness: 0.04, clearcoat: 0.65, clearcoatRoughness: 0.2, transparent: true, opacity: 0.88 });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.planet.add(this.ocean);
    if (this.atmosphere) {
      this.planet.remove(this.atmosphere);
      this.atmosphere.geometry.dispose();
      this.atmosphere.material.dispose();
    }
    const atmosphereGeo = new THREE.SphereGeometry(1.035 * (this.world.settings.radius ?? 1), 72, 48);
    const atmosphereMat = new THREE.MeshBasicMaterial({ color: '#50a8d4', transparent: true, opacity: 0.09 * (this.world.settings.atmosphere ?? 1), side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
    this.atmosphere = new THREE.Mesh(atmosphereGeo, atmosphereMat);
    this.planet.add(this.atmosphere);
    if (this.clouds) {
      this.planet.remove(this.clouds);
      this.clouds.geometry.dispose();
      this.clouds.material.dispose();
    }
    const cloudColors = [];
    const cloudPositions = [];
    for (let i = 0; i < 1800; i++) {
      const y = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y) * 1.012 * (this.world.settings.radius ?? 1);
      const x = Math.cos(theta) * r, z = Math.sin(theta) * r;
      cloudPositions.push(x, y * 1.012 * (this.world.settings.radius ?? 1), z);
      cloudColors.push(0.78 + Math.random() * 0.2, 0.86 + Math.random() * 0.1, 0.92 + Math.random() * 0.08);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cloudPositions, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(cloudColors, 3));
    this.clouds = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, opacity: 0.18, depthWrite: false }));
    this.planet.add(this.clouds);
  }

  setAutoRotate(enabled) {
    if (!this.controls) return;
    this.controls.autoRotate = !!enabled;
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
    this.camera.position.set(0, 0.3 * radius, 3.45 * radius);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 1.55 * radius;
    this.controls.maxDistance = 8 * radius;
    this.controls.update();
  }

  update(world) {
    this.world = world;
    if (this.controls) {
      const radius = this.world.settings.radius ?? 1;
      this.controls.minDistance = 1.55 * radius;
      this.controls.maxDistance = 8 * radius;
    }
    if (this.planet && !this.disposed) this.buildPlanet();
  }

  resize() {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  animate() {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(() => this.animate());
    if (this.world.simSettings.dayNight) {
      const turns = this.world.clockHours / (this.world.settings.dayLength || 24);
      this.planet.rotation.y = turns * Math.PI * 2 * (this.world.settings.rotationSpeed || 1);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  screenshot() {
    try { return this.renderer?.domElement.toDataURL('image/jpeg', 0.72) || null; } catch { return null; }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.scene?.traverse(obj => {
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
      else obj.material?.dispose?.();
    });
    this.renderer?.dispose();
  }
}
