import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js';
import { getPerformanceProfile } from '../systems/performance.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class OrganismRenderer {
  constructor(canvas, draft, profile = null) {
    this.canvas = canvas;
    this.profile = profile || getPerformanceProfile();
    this.disposed = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#101a21');
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    this.camera.position.set(0, 1.18, 4.25);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(this.profile.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.controls = new OrbitControls(this.camera, canvas);
    // Static preview: redraw only after gestures or model changes.
    this.controls.enableDamping = false;
    this.controls.enablePan = false;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 8;
    this.controls.target.set(0, 0.12, 0);
    this.onControlsChange = () => this.requestRender();
    this.controls.addEventListener('change', this.onControlsChange);
    this.scene.add(new THREE.HemisphereLight('#e1f1ec', '#263b42', 1.6));
    const key = new THREE.DirectionalLight('#fff1d8', 2.6); key.position.set(3, 5, 4); this.scene.add(key);
    const fill = new THREE.DirectionalLight('#8eb9c7', 1.0); fill.position.set(-4, 2, -3); this.scene.add(fill);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.52, 64), new THREE.MeshStandardMaterial({ color: '#243b3a', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.82; this.scene.add(floor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.006, 5, 96), new THREE.MeshBasicMaterial({ color: '#809d91', transparent: true, opacity: 0.27 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.805; this.scene.add(ring);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.update(draft);
    this.resize();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas.parentElement);
    this.onVisibilityChange = () => { if (!document.hidden) this.requestRender(); };
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.requestRender();
  }

  addMesh(geometry, material, position, scale = [1, 1, 1], rotation = null) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position); mesh.scale.set(...scale);
    if (rotation) mesh.rotation.set(...rotation);
    this.group.add(mesh); return mesh;
  }

  addBall(radius, position, material, scale = [1, 1, 1]) {
    return this.addMesh(new THREE.SphereGeometry(radius, 18, 12), material, position, scale);
  }

  addRod(start, end, radius, material, radial = 9) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const d = b.clone().sub(a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, d.length(), radial), material);
    mesh.position.copy(a.add(b).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.group.add(mesh); return mesh;
  }

  makeMaterials(draft) {
    const color = new THREE.Color(draft?.traits?.color || '#4b9b70');
    return {
      main: new THREE.MeshStandardMaterial({ color, roughness: 0.76 }),
      dark: new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.58), roughness: 0.82 }),
      light: new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color('#f0e8c9'), 0.32), roughness: 0.72 }),
      eye: new THREE.MeshStandardMaterial({ color: '#f4f1df', roughness: 0.32 }),
      pupil: new THREE.MeshStandardMaterial({ color: '#18232a', roughness: 0.25 }),
    };
  }

  update(draft) {
    if (!this.group) return;
    this.group.traverse(o => {
      if (o !== this.group) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else if (o.material && !o.material.userData?.shared) o.material.dispose?.();
      }
    });
    this.group.clear();
    const t = draft?.traits || {};
    const m = this.makeMaterials(draft);
    const kind = draft?.kind || 'algae';
    const height = clamp(Number(t.height ?? 0.25), 0.05, 1);
    const count = clamp(Math.round(Number(t.stems ?? 2)), 1, 12);

    if (kind === 'algae') {
      const morphology = t.morphology || 'filament';
      const stalks = morphology === 'kelp' ? Math.max(2, Math.ceil(count / 2)) : morphology === 'colony' ? Math.max(4, count) : count;
      for (let i = 0; i < stalks; i++) {
        const x = (i - (stalks - 1) / 2) * (morphology === 'colony' ? 0.16 : 0.22);
        const top = -0.62 + height * 1.6;
        this.addRod([x, -0.7, 0], [x + Math.sin(i * 1.7) * 0.1, top, 0], morphology === 'kelp' ? 0.075 : 0.035, m.main);
        if (morphology === 'filament') for (let l = 1; l <= 3; l++) this.addBall(0.085, [x + Math.sin(i + l) * 0.1, -0.58 + l * height * 0.35, 0.03], m.light, [0.28, 1.5, 0.55]);
        if (morphology === 'kelp' || morphology === 'sheet') for (let l = 1; l <= 4; l++) this.addBall(0.13, [x + (l % 2 ? -0.18 : 0.18), -0.52 + l * height * 0.29, 0.02], m.light, [1.0, 0.32, 0.58]);
      }
      if ((draft.parts || []).includes('airbladders')) for (let i = 0; i < 4; i++) this.addBall(0.055, [(i - 1.5) * 0.17, 0.02 + (i % 2) * 0.18, 0.08], m.light);
    } else if (kind === 'plant') {
      const morphology = t.morphology || 'fern';
      const stemCount = clamp(count, 1, 10);
      for (let i = 0; i < stemCount; i++) {
        const x = (i - (stemCount - 1) / 2) * 0.17;
        const top = -0.68 + height * 1.65;
        const thickness = morphology === 'tree' ? 0.075 : 0.035;
        this.addRod([x, -0.7, 0], [x, top, 0], thickness, m.dark);
        if (morphology === 'tree') {
          this.addBall(0.28 + (Number(t.leafArea) || 0.4) * 0.17, [x, top + 0.12, 0], m.main, [1, 1.18, 0.9]);
          this.addBall(0.2, [x - 0.2, top - 0.02, 0.02], m.light, [1, 1.1, 0.85]);
        } else if (morphology === 'fern') {
          for (let side of [-1, 1]) for (let l = 1; l <= 3; l++) this.addBall(0.12, [x + side * (0.1 + l * 0.055), -0.6 + l * height * 0.4, 0.04], m.main, [1.2, 0.36, 0.55]);
        } else if (morphology === 'shrub') {
          for (let l = 0; l < 3; l++) this.addBall(0.18, [x + (l - 1) * 0.14, top - 0.06 + (l % 2) * 0.08, 0], m.light, [1, 0.85, 0.8]);
        } else this.addBall(0.11, [x + 0.1, top - 0.04, 0], m.light, [1.4, 0.35, 0.7]);
      }
    } else if (kind === 'fungus') {
      const morphology = t.morphology || 'cap';
      this.addRod([0, -0.7, 0], [0, 0.05 + height * 0.35, 0], 0.12, m.light, 12);
      if (morphology === 'puffball') this.addBall(0.38 + (Number(t.capSize) || 0.5) * 0.2, [0, 0.13, 0], m.main, [1, 0.9, 1]);
      else if (morphology === 'shelf') this.addBall(0.34, [0.02, 0.12, -0.02], m.main, [1.3, 0.35, 0.8]);
      else this.addBall(0.4 + (Number(t.capSize) || 0.5) * 0.18, [0, 0.17 + height * 0.28, 0], m.main, [1.1, 0.42, 1]);
      if ((draft.parts || []).includes('spores')) for (let i = 0; i < 12; i++) this.addBall(0.025, [Math.sin(i * 2.1) * 0.45, 0.45 + (i % 4) * 0.12, Math.cos(i * 2.1) * 0.18], m.light);
    } else if (kind === 'worm') {
      const morphology = t.morphology || 'segmented';
      const segments = Math.max(4, Math.min(14, Math.round((Number(t.bodySize) || 0.3) * 14)));
      for (let i = 0; i < segments; i++) {
        const x = -0.68 + i * (1.36 / Math.max(1, segments - 1));
        const radius = morphology === 'flat' ? 0.12 : morphology === 'round' ? 0.105 : 0.16;
        this.addBall(radius, [x, -0.2 + Math.sin(i * 0.55) * 0.055, 0], i % 2 ? m.main : m.light, morphology === 'flat' ? [1.2,.48,.9] : [1.05,.76,.86]);
      }
      this.addBall(0.17, [0.72, -0.18, 0], m.main, [1.05, 0.88, 0.86]);
    } else if (kind === 'fish') {
      const morphology = t.morphology || 'fusiform';
      const bodyScale = morphology === 'deep-bodied' ? [1.12,1.15,.78] : morphology === 'anguilliform' ? [2.0,.43,.55] : [1.6,.72,.72];
      this.addBall(0.43, [0, -0.05, 0], m.main, bodyScale);
      this.addMesh(new THREE.ConeGeometry(morphology === 'anguilliform' ? .16 : .26, morphology === 'anguilliform' ? .28 : .42, 6), m.dark, [-0.72, -0.04, 0], [1, 0.9, 0.6], [0, 0, Math.PI / 2]);
      this.addMesh(new THREE.ConeGeometry(0.16, 0.27, 5), m.light, [-0.05, 0.33, 0], [1, 0.65, 0.7]);
      if (morphology === 'armored') for (let k=0;k<5;k++) this.addBall(.22,[-.42+k*.2,-.02,.02],m.dark,[.18,.75,.72]);
    } else if (kind === 'insect') {
      const morphology = t.morphology || 'beetle';
      this.addBall(morphology === 'spider' ? .28 : .25, [-0.25, -0.12, 0], m.dark, [1.45, 0.8, 0.82]);
      this.addBall(0.18, [0.22, -0.1, 0], m.main, morphology === 'dragonfly' ? [1.65,.56,.62] : [1.1,0.85,.8]);
      this.addBall(0.16, [0.49, 0.02, 0], m.light, [0.85, 0.85, 0.8]);
      if (morphology === 'dragonfly') for(let k=0;k<4;k++) this.addBall(.22,[.02+(k%2)*.12,.12+(k<2?.11:-.11),-.13],m.light,[1.25,.22,.12]);
      if (morphology === 'spider') for(let k=0;k<8;k++){const side=k%2?1:-1, row=Math.floor(k/2);this.addRod([-.2+row*.12,-.18,0],[-.2+row*.12+side*.28,-.42,.03],.035,m.dark);}
    } else if (kind === 'bird') {
      this.addBall(0.32, [-0.05, -0.12, 0], m.main, [1.2, 0.88, 0.82]);
      this.addBall(0.18, [0.34, 0.12, 0], m.light, [0.92, 0.95, 0.85]);
      this.addMesh(new THREE.ConeGeometry(0.075, 0.28, 5), m.dark, [0.52, 0.1, 0], [0.65, 1.0, 0.65], [0, 0, -Math.PI / 2]);
      for (const side of [-1, 1]) {
        this.addBall(0.22, [-0.08, 0.03, side * 0.2], m.light, [1.45, 0.24, 0.62]);
        this.addRod([0.02, -0.2, side * 0.08], [0.02, -0.55, side * 0.08], 0.045, m.dark);
      }
    } else if (kind === 'human') {
      this.addBall(0.26, [0, -0.08, 0], m.main, [0.72, 1.55, 0.62]);
      this.addBall(0.18, [0, 0.48, 0], m.light, [0.9, 1, 0.9]);
    } else {
      this.addBall(0.42, [-0.08, -0.12, 0], m.main, [1.38, 0.86, 0.78]);
      this.addBall(0.22, [0.48, 0.1, 0], m.light, [1, 0.9, 0.9]);
    }

    // Every selected body part is a real mesh positioned where it was dropped on the model.
    const partPositions = draft?.partPositions || {};
    const attach = (id, fallback) => partPositions[id]?.length ? partPositions[id] : fallback;
    const parts = new Set(draft?.parts || []);
    for (const p of attach('eyes', attach('eye', []))) {
      this.addBall(0.065, [p.x, p.y, 0.31], m.eye); this.addBall(0.026, [p.x + 0.012, p.y, 0.365], m.pupil);
    }
    for (const p of attach('legs', [])) this.addRod([p.x, p.y + 0.15, 0], [p.x - 0.08, p.y - 0.2, 0.02], 0.055, m.dark);
    for (const p of attach('fins', attach('tail-fin', []))) this.addMesh(new THREE.ConeGeometry(0.12, 0.35, 5), m.light, [p.x, p.y, 0], [1, 0.55, 0.7], [0, 0, Math.PI / 2]);
    for (const p of attach('fur', attach('feathers', []))) this.addBall(0.11, [p.x, p.y, 0.12], m.light, [1, 0.65, 0.6]);
    for (const p of attach('shell', attach('exoskeleton', []))) this.addBall(0.22, [p.x, p.y, -0.12], m.dark, [1.25, 0.62, 0.9]);
    for (const p of attach('antennae', [])) { this.addRod([p.x, p.y, 0.1], [p.x + 0.08, p.y + 0.25, 0.08], 0.018, m.dark); }
    for (const p of attach('wings', [])) this.addBall(0.2, [p.x, p.y, -0.1], m.light, [1.25, 0.5, 0.2]);
    for (const p of attach('gills', [])) for (let i = 0; i < 3; i++) this.addRod([p.x + i * 0.05, p.y + 0.08, 0.12], [p.x + i * 0.05, p.y - 0.07, 0.12], 0.012, m.dark);
    for (const p of attach('roots', attach('mycelium', []))) for (let i = 0; i < 3; i++) this.addRod([p.x, p.y, 0], [p.x + (i - 1) * 0.12, p.y - 0.2, 0], 0.025, m.dark);
    for (const p of attach('leaves', attach('fronds', []))) this.addBall(0.16, [p.x, p.y, 0], m.light, [1.3, 0.42, 0.65]);
    for (const p of attach('flowers', attach('spores', []))) {
      this.addBall(0.09, [p.x, p.y, 0], m.light);
      for (let i = 0; i < 5; i++) this.addBall(0.045, [p.x + Math.cos(i * 1.256) * 0.09, p.y + Math.sin(i * 1.256) * 0.09, 0], m.main);
    }
    for (const p of attach('cap', [])) this.addBall(0.24, [p.x, p.y, 0], m.main, [1.3, 0.48, 1]);
    for (const p of attach('segments', [])) this.addBall(0.13, [p.x, p.y, 0], m.dark, [1.2, 0.8, 0.8]);
    for (const p of attach('bristles', attach('thorns', []))) this.addMesh(new THREE.ConeGeometry(0.045, 0.22, 5), m.dark, [p.x, p.y, 0], [1, 1, 1], [0, 0, -0.45]);
    for (const p of attach('tail', [])) this.addRod([p.x - 0.15, p.y, 0], [p.x + 0.18, p.y - 0.1, 0], 0.045, m.dark);
    for (const p of attach('horns', [])) this.addMesh(new THREE.ConeGeometry(0.07, 0.28, 6), m.dark, [p.x, p.y, 0], [1, 1, 1], [0, 0, -0.2]);
    for (const p of attach('arms', attach('hands', []))) this.addRod([p.x, p.y + 0.12, 0], [p.x + 0.04, p.y - 0.16, 0.02], 0.045, m.light);
    for (const p of attach('ears', [])) this.addBall(0.07, [p.x, p.y, 0.2], m.light);
    for (const p of attach('stems', attach('holdfast', []))) this.addRod([p.x, p.y - 0.12, 0], [p.x, p.y + 0.16, 0], 0.035, m.dark);
    for (const p of attach('airbladders', [])) this.addBall(0.075, [p.x, p.y, 0.08], m.light);
    for (const p of attach('seeds', [])) this.addBall(0.045, [p.x, p.y, 0.08], m.dark);
    for (const p of attach('gillsFungus', [])) for (let i=0;i<4;i++) this.addRod([p.x - .12 + i*.08,p.y+.02,0],[p.x - .12 + i*.08,p.y-.08,.02],.012,m.dark);
    for (const p of attach('pores', [])) for (let i=0;i<5;i++) this.addBall(.025,[p.x-.12+i*.06,p.y,0],m.dark,[1,.45,1]);
    for (const p of attach('beak', [])) this.addMesh(new THREE.ConeGeometry(.085,.28,5),m.dark,[p.x,p.y,0],[.65,1.15,.7],[0,0,-Math.PI/2]);
    for (const p of attach('claws', [])) for(let i=0;i<3;i++) this.addMesh(new THREE.ConeGeometry(.035,.16,5),m.dark,[p.x+(i-1)*.07,p.y,0],[1,1,1],[0,0,.45]);
    for (const p of attach('tusk', [])) this.addMesh(new THREE.ConeGeometry(.07,.34,8),m.light,[p.x,p.y,0],[.7,1.2,.7],[0,0,.3]);
    for (const p of attach('fangs', [])) for(let i=0;i<2;i++) this.addMesh(new THREE.ConeGeometry(.045,.19,7),m.light,[p.x+(i?-.07:.07),p.y,0],[1,1,1],[0,0,Math.PI]);
    for (const p of attach('jaw', [])) this.addBall(.13,[p.x,p.y,0],m.dark,[1.5,.55,.8]);
    for (const p of attach('molars', [])) for(let i=0;i<4;i++) this.addBall(.035,[p.x-.1+i*.065,p.y,0],m.light,[.85,.7,.8]);
    for (const p of attach('vertebrae', [])) for(let i=0;i<6;i++) this.addBall(.045,[p.x,p.y-.13+i*.052,0],m.light,[1,.8,.8]);
    for (const p of attach('cervical', [])) for(let i=0;i<4;i++) this.addBall(.045,[p.x,p.y-.08+i*.055,0],m.dark,[1,.8,.8]);
    for (const p of attach('bone-growth', [])) for(let i=0;i<3;i++) this.addMesh(new THREE.ConeGeometry(.05,.2,6),m.light,[p.x+(i-1)*.11,p.y,0],[1,1,1],[0,0,.15]);
    for (const p of attach('nose', [])) this.addBall(.065,[p.x,p.y,.12],m.light,[1.3,.7,.8]);
    for (const p of attach('ears', [])) for(let i=0;i<2;i++) this.addBall(.09,[p.x+(i?-.12:.12),p.y,0],m.light,[.6,1.4,.45]);
    for (const p of attach('mandibles', [])) for(let i=0;i<2;i++) this.addRod([p.x,p.y,0],[p.x+(i?-.16:.16),p.y-.12,.03],.035,m.dark);
    for (const p of attach('cerci', [])) for(let i=0;i<2;i++) this.addRod([p.x,p.y,0],[p.x+(i?-.13:.13),p.y-.12,0],.018,m.dark);
    for (const p of attach('ovipositor', [])) this.addRod([p.x,p.y,0],[p.x,p.y-.28,0],.025,m.dark);
    for (const p of attach('ocelli', [])) for(let i=0;i<3;i++) this.addBall(.035,[p.x+(i-1)*.07,p.y,.1],m.eye,[1,1,.6]);
    for (const p of attach('spiracles', [])) for(let i=0;i<4;i++) this.addBall(.025,[p.x-.1+i*.065,p.y,0],m.dark,[1,.7,.6]);
    for (const p of attach('tarsal-claws', [])) for(let i=0;i<2;i++) this.addMesh(new THREE.ConeGeometry(.025,.13,5),m.dark,[p.x+(i?-.04:.04),p.y,0],[1,1,1],[0,0,.7]);
    for (const p of attach('pelvic-fins', attach('dorsal-fin', []))) this.addMesh(new THREE.ConeGeometry(.08,.24,5),m.light,[p.x,p.y,0],[1,.65,.7],[0,0,.1]);
    for (const p of attach('operculum', attach('lateral-line', []))) this.addRod([p.x-.04,p.y+.12,.02],[p.x+.04,p.y-.12,.02],.02,m.dark);
    for (const p of attach('parapodia', [])) for(let i=0;i<4;i++) this.addMesh(new THREE.ConeGeometry(.04,.16,5),m.dark,[p.x+(i-1.5)*.11,p.y,0],[1,1,1],[0,0,(i%2?.4:-.4)]);
    for (const p of attach('clitellum', [])) this.addBall(.17,[p.x,p.y,0],m.light,[1.2,.28,.9]);
    for (const p of attach('cuticle', [])) this.addBall(.2,[p.x,p.y,-.02],m.dark,[1.45,.82,.8]);
    for (const p of attach('rhizoids', attach('roots', []))) for(let i=0;i<5;i++) this.addRod([p.x,p.y,0],[p.x+(i-2)*.07,p.y-.18-Math.abs(i-2)*.018,0],.015,m.dark);
    for (const p of attach('tendrils', [])) this.addRod([p.x,p.y,0],[p.x+.12,p.y+.24,0],.018,m.main);
    for (const p of attach('stomata', [])) for(let i=0;i<3;i++) this.addBall(.025,[p.x+(i-1)*.07,p.y,.04],m.dark);
    for (const p of attach('bark', [])) this.addBall(.15,[p.x,p.y,0],m.dark,[1.2,.52,.85]);
    for (const p of attach('cones', [])) this.addMesh(new THREE.ConeGeometry(.09,.23,7),m.dark,[p.x,p.y,0]);
    for (const p of attach('branches', [])) for(let i=0;i<2;i++) this.addRod([p.x,p.y,0],[p.x+(i?-.15:.15),p.y+.19,0],.025,m.dark);
    for (const p of attach('blades', [])) this.addBall(.18,[p.x,p.y,0],m.light,[.7,1.5,.35]);
    for (const p of attach('conceptacles', [])) this.addBall(.06,[p.x,p.y,0],m.dark,[1,1,.8]);
    for (const p of attach('ring', [])) this.addMesh(new THREE.TorusGeometry(.12,.025,6,24),m.light,[p.x,p.y,0]);
    for (const p of attach('volva', [])) this.addBall(.15,[p.x,p.y,0],m.light,[1.2,.25,1]);
    this.group.scale.setScalar(clamp(.78 + Number(t.bodySize ?? t.height ?? .3) * .48, .72, 1.35));
    this.group.userData.kind = kind;
    this.group.userData.hasParts = parts.size;
    this.group.position.y = -0.02;
    this.requestRender?.();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h, false);
    this.requestRender();
  }
  requestRender() {
    // No software FPS cap: draw on the next display refresh whenever the scene changes.
    // Static scenes remain idle, so removing the cap does not create an unnecessary render loop.
    if (this.disposed || !this.renderer || document.hidden || this.renderPending) return;
    this.renderPending = true;
    this.frame = requestAnimationFrame(() => {
      this.renderPending = false;
      if (!this.disposed && !document.hidden) this.renderer.render(this.scene, this.camera);
    });
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.controls?.removeEventListener('change', this.onControlsChange);
    this.observer?.disconnect(); this.controls?.dispose();
    this.scene.traverse(o => { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material?.dispose?.(); });
    this.renderer.dispose();
  }
}
