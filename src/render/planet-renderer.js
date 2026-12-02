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
  // Flat rectangular world map: the terrain is a real 3D mesh, but never wrapped onto a globe.
  const w = map.width, h = map.height;
  const positions = [], colors = [], uvs = [], indices = [];
  const relief = settings.relief ?? 0.7;
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      const mx = Math.min(w - 1, x), my = Math.min(h - 1, y);
      const height = map.heights[my * w + mx];
      const land = height >= map.seaLevel;
      const elevation = land ? (height - map.seaLevel) / Math.max(0.001, 1 - map.seaLevel) : 0;
      const z = (land ? elevation * relief * 0.34 : (height / Math.max(0.001, map.seaLevel)) * 0.012) - 0.02;
      positions.push((x / w - 0.5) * 5.6, z, (0.5 - y / h) * 2.8);
      const latitude = Math.abs((y / h) * 2 - 1);
      const c = terrainColor(height, map.seaLevel, latitude, settings.temperature ?? 15);
      colors.push(c.r, c.g, c.b);
      uvs.push(x / w, y / h);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = y * (w + 1) + x, b = a + w + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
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
    this.camera.position.set(0, 8.2, 0.02);
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
    } catch (error) {
      container.innerHTML = '<div class="render-fallback">3D-режим недоступен в этом браузере. Открой игру в браузере с поддержкой WebGL.</div>';
      this.disposed = true;
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.domElement.className = 'planet-canvas';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 12;
    this.controls.autoRotate = false;
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
    this.controls.enableZoom = true;
    this.controls.enableRotate = false;
    this.controls.target.set(0, 0, 0);
    this.planet = new THREE.Group();
    this.scene.add(this.planet);
    this.buildPlanet();
    this.buildOrganisms();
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
    const oceanGeo = new THREE.PlaneGeometry(5.6, 2.8, 1, 1);
    const oceanMat = new THREE.MeshStandardMaterial({ color: '#176d91', roughness: 0.72, metalness: 0.0 });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.035;
    this.planet.add(this.ocean);
    // Flat map view intentionally has no spherical atmosphere or globe clouds.

  }

  buildOrganisms() {
    if (this.organisms) { this.planet.remove(this.organisms); this.organisms.traverse(o => { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach(m=>m.dispose()); else o.material?.dispose?.(); }); }
    this.organisms = new THREE.Group(); this.planet.add(this.organisms);
    const speciesList = (this.world.species || []).filter(s => !s.extinct && (s.totalPopulation || 0) > 0);
    const regionCount = 50;
    for (const species of speciesList) {
      const color = new THREE.Color(species.traits?.color || '#62a978');
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
      const dark = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.68), roughness: 0.9 });
      for (let i=0;i<regionCount;i++) {
        const population = species.populations?.[i] || 0; if (population < 1) continue;
        const rx = i % 10, ry = Math.floor(i / 10);
        const mx = Math.min(this.world.map.width-1, Math.floor(((rx+.5)/10)*this.world.map.width));
        const my = Math.min(this.world.map.height-1, Math.floor(((ry+.5)/5)*this.world.map.height));
        const water = this.world.map.heights[my*this.world.map.width+mx] < this.world.map.seaLevel;
        const habitat = species.habitat || 'both'; if ((habitat==='water'&&!water)||(habitat==='land'&&water)) continue;
        const h = this.world.map.heights[my*this.world.map.width+mx];
        const elev = h < this.world.map.seaLevel ? 0 : (h-this.world.map.seaLevel)/Math.max(.001,1-this.world.map.seaLevel)*.72*.34;
        const x = ((rx+.5)/10-.5)*5.6, z = (.5-(ry+.5)/5)*2.8;
        const group = new THREE.Group();
        const bodyGeo = species.category==='Растения' ? new THREE.ConeGeometry(.045+Math.min(.06,(species.traits?.height||.2)*.05), .12+Math.min(.25,(species.traits?.height||.2)*.2), 6) : new THREE.IcosahedronGeometry(.065,1);
        const body = new THREE.Mesh(bodyGeo, material); body.position.y=.07; group.add(body);
        if (species.category==='Животные' || species.category==='Разумные') {
          const head = new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),material); head.position.set(.045,.105,.01); group.add(head);
          const limbs = Math.min(6, Math.max(0, Math.round(species.traits?.stems ?? 4)));
          for(let k=0;k<limbs;k++){ const limb=new THREE.Mesh(new THREE.CylinderGeometry(.008,.012,.075,5),dark); limb.position.set((k-(limbs-1)/2)*.018,.025,.015); limb.rotation.z=(k%2?-.25:.25); group.add(limb); }
        } else if (species.kind==='fungus') { const cap=new THREE.Mesh(new THREE.SphereGeometry(.075,8,5),dark); cap.scale.y=.35; cap.position.y=.13; group.add(cap); }
        const parts = new Set(species.parts || species.traits?.bodyParts || []);
        if (parts.has('eye')) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.018,8,6), new THREE.MeshStandardMaterial({color:'#f5f0d8'})); eye.position.set(.045,.11,.05); group.add(eye); }
        if (parts.has('shell')) { const shell = new THREE.Mesh(new THREE.SphereGeometry(.085,8,6), dark); shell.scale.set(1.1,.62,.9); shell.position.y=.12; group.add(shell); }
        if (parts.has('fins')) for(let f=0;f<2;f++){ const fin=new THREE.Mesh(new THREE.ConeGeometry(.035,.12,5),dark); fin.position.set(f?-.07:.07,.06,f?-.06:.06); fin.rotation.z=Math.PI/2; group.add(fin); }
        if (parts.has('fur')) for(let f=0;f<4;f++){ const tuft=new THREE.Mesh(new THREE.ConeGeometry(.018,.06,4),dark); tuft.position.set((f-1.5)*.035,.15,.02); group.add(tuft); }
        group.position.set(x,elev+(water?-.012:0),z); this.organisms.add(group);
      }
    }
  }

  setAutoRotate(_enabled) {
    if (!this.controls) return;
    this.controls.autoRotate = false;
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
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
    this.camera.position.set(0, 8.2, 0.02);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 12;
    this.controls.update();
  }

  update(world) {
    this.world = world;
    if (this.controls) {
      const radius = this.world.settings.radius ?? 1;
      this.controls.minDistance = 5.2 * radius;
      this.controls.maxDistance = 12 * radius;
    }
    if (this.planet && !this.disposed) { this.buildPlanet(); this.buildOrganisms(); }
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
    // The map remains fixed in place; day/night is represented in simulation data, not camera motion.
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
