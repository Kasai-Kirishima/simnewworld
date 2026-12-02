import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js';
import { mapCellIsWater, terrainColorHex } from '../systems/worldgen.js';

function terrainColor(height, sea, latitude, temperature) {
  return new THREE.Color(terrainColorHex(height, sea, latitude, temperature));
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
    this.camera.position.set(0, 8.2, 3.9);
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
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 16;
    this.controls.autoRotate = false;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.controls.enableZoom = true;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.03;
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
    if (this.organisms) {
      this.planet.remove(this.organisms);
      this.organisms.traverse(o => { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach(m=>m.dispose()); else o.material?.dispose?.(); });
    }
    this.organisms = new THREE.Group(); this.planet.add(this.organisms);
    const addBall = (group, radius, pos, material, scale=[1,1,1], segments=8) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius,segments,Math.max(5,segments-2)),material);
      mesh.position.set(...pos); mesh.scale.set(...scale); group.add(mesh); return mesh;
    };
    const addRod = (group, a, b, radius, material) => {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), d=end.clone().sub(start);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius*.72,radius,d.length(),5),material);
      mesh.position.copy(start.add(end).multiplyScalar(.5)); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); group.add(mesh);
    };
    const speciesList = (this.world.species || []).filter(s => !s.extinct && (s.totalPopulation || 0) > 0);
    for (const species of speciesList) {
      const color = new THREE.Color(species.traits?.color || '#62a978');
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
      const dark = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.62), roughness: 0.9 });
      const light = new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color('#e5e2c7'),.28), roughness: .82 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#f3edda', roughness: .35 });
      const isPlant = species.category === 'Растения' || species.kind === 'algae' || species.kind === 'plant';
      const isFungus = species.kind === 'fungus';
      const isAquatic = species.kind === 'fish' || species.kind === 'algae';
      let points = Array.isArray(species.placedPoints) ? species.placedPoints.map(p=>({u:p.u,v:p.v})) : [];
      if (!points.length) {
        for (let i=0;i<(species.populations||[]).length;i++) if ((species.populations[i]||0)>0) {
          const rx=i%10, ry=Math.floor(i/10);
          points.push({u:(rx+.5)/10,v:(ry+.5)/5});
        }
      }
      const desired = Math.min(420, Math.max(points.length, Math.ceil((species.totalPopulation||0)/120)));
      const seeds = [...points];
      for (let i=points.length;i<desired && seeds.length;i++) {
        const base=seeds[i%seeds.length];
        for(let attempt=0;attempt<5;attempt++){
          const angle=(i*2.399963+attempt*.61), radius=.007+((i%7)*.003);
          const candidate={u:Math.min(.999,Math.max(.001,base.u+Math.cos(angle)*radius)),v:Math.min(.999,Math.max(.001,base.v+Math.sin(angle)*radius))};
          const mx=Math.min(this.world.map.width-1,Math.floor(candidate.u*this.world.map.width));
          const my=Math.min(this.world.map.height-1,Math.floor(candidate.v*this.world.map.height));
          const water=mapCellIsWater(this.world.map,mx,my);
          if((isAquatic && !water) || (!isAquatic && species.habitat==='land' && water)) continue;
          points.push(candidate); break;
        }
      }
      for (let index=0;index<Math.min(points.length,420);index++) {
        const point=points[index];
        const mx=Math.min(this.world.map.width-1,Math.floor(point.u*this.world.map.width));
        const my=Math.min(this.world.map.height-1,Math.floor(point.v*this.world.map.height));
        const water=mapCellIsWater(this.world.map,mx,my);
        if((isAquatic && !water) || (!isAquatic && species.habitat==='land' && water)) continue;
        if((species.kind==='algae' || species.kind==='fish') && !water) continue;
        const h=this.world.map.heights[my*this.world.map.width+mx];
        const elev=water ? -.035 : ((h-this.world.map.seaLevel)/Math.max(.001,1-this.world.map.seaLevel))*(this.world.settings.relief??.72)*.34-.02;
        const x=(point.u-.5)*5.6, z=(.5-point.v)*2.8;
        const group=new THREE.Group();
        const size=THREE.MathUtils.clamp(Number(species.traits?.bodySize ?? species.traits?.height ?? .3),.08,1);
        if (species.kind==='algae') {
          const morphology=species.traits?.morphology||'filament';
          const stemCount=morphology==='kelp'?3:morphology==='colony'?5:2;
          for(let k=0;k<stemCount;k++){
            const px=(k-(stemCount-1)/2)*.045;
            addRod(group,[px,0,0],[px+Math.sin(k)*.025,.16+size*.08,0],morphology==='kelp'?.018:.009,material);
            addBall(group,.025,[px-.025,.07,0],light,[1.8,.32,.7],6);
            addBall(group,.022,[px+.026,.12,0],dark,[1.8,.3,.7],6);
          }
        } else if (species.kind==='plant') {
          const top=.11+Number(species.traits?.height||.4)*.2;
          addRod(group,[0,0,0],[0,top,0],.018+size*.012,dark);
          const leaves=Math.max(2,Math.min(8,Math.round((species.traits?.leafArea||.4)*8)));
          for(let k=0;k<leaves;k++){
            const side=k%2?1:-1, y=.04+(k/leaves)*top;
            addBall(group,.035,[side*.04,y,0],material,[1.6,.42,.65],6);
          }
        } else if (isFungus) {
          addRod(group,[0,0,0],[0,.1+size*.05,0],.02,light);
          addBall(group,.065+Number(species.traits?.capSize||.4)*.035,[0,.14+size*.05,0],material,[1.3,.48,1],8);
        } else if (species.kind==='worm') {
          const segments=4+Math.round(size*3);
          for(let k=0;k<segments;k++) addBall(group,.027,[(k-(segments-1)/2)*.035,.035+Math.sin(k*.5)*.008,0],k%2?material:light,[1.2,.72,.8],6);
          addBall(group,.028,[.09,.04,0],material,[1.1,.9,.9],6);
        } else if (species.kind==='fish') {
          addBall(group,.07,[0,.075,0],material,[1.55,.72,.68],8);
          const tail=new THREE.Mesh(new THREE.ConeGeometry(.045,.1,5),dark); tail.position.set(-.12,.075,0); tail.rotation.z=Math.PI/2; group.add(tail);
          const fin=new THREE.Mesh(new THREE.ConeGeometry(.035,.075,5),light); fin.position.set(0,.13,0); group.add(fin);
        } else if (species.kind==='bird') {
          addBall(group,.065,[-.015,.1,0],material,[1.45,.85,.78],8);
          addBall(group,.04,[.075,.14,.008],light,[.9,.95,.85],7);
          const beak=new THREE.Mesh(new THREE.ConeGeometry(.026,.09,5),dark); beak.position.set(.12,.13,.015); beak.rotation.z=-Math.PI/2; group.add(beak);
          for(const side of [-1,1]) {
            addBall(group,.07,[-.015,.12,side*.06],light,[1.35,.18,.48],6);
            addRod(group,[.015,.06,side*.025],[.015,.008,side*.025],.008,dark);
          }
        } else if (species.kind==='insect') {
          addBall(group,.042,[-.025,.055,0],dark,[1.3,.65,.7],7);
          addBall(group,.03,[.045,.065,0],material,[1,.8,.8],7);
          const legs=Math.max(4,Math.min(8,Math.round(species.traits?.legCount||6)));
          for(let k=0;k<legs;k++){const side=k%2?1:-1, x=-.05+Math.floor(k/2)*.045; addRod(group,[x,.04,0],[x+side*.035,.005,.015],.005,dark);}
          if((species.parts||[]).includes('antennae')) for(let k=0;k<2;k++) addRod(group,[.06,.08,0],[.075+(k?.02:-.02),.13,.02],.003,dark);
        } else {
          addBall(group,.065,[0,.075,0],material,[1.3,.8,.8],8);
          addBall(group,.035,[.06,.11,.015],light,[1,.9,.9],7);
          const limbs=Math.max(2,Math.min(4,Math.round(species.traits?.legCount||species.traits?.stems||4)));
          for(let k=0;k<limbs;k++){const xx=(k-(limbs-1)/2)*.045; addRod(group,[xx,.05,0],[xx-.01,.005,.012],.007,dark);}
        }
        const parts=new Set(species.parts||[]);
        if(parts.has('beak')) { const beak=new THREE.Mesh(new THREE.ConeGeometry(.025,.1,5),dark); beak.position.set(.12,.13,.03); beak.rotation.z=-Math.PI/2; group.add(beak); }
        if(parts.has('wings')||parts.has('feathers')) for(const side of [-1,1]) addBall(group,.055,[-.02,.13,side*.065],light,[1.5,.22,.4],6);
        if(parts.has('exoskeleton')||parts.has('scales')) addBall(group,.075,[0,.07,-.012],dark,[1.4,.65,.85],7);
        if(parts.has('horns')) for(const side of [-1,1]) { const horn=new THREE.Mesh(new THREE.ConeGeometry(.018,.09,5),dark); horn.position.set(.015,.19,side*.04); group.add(horn); }
        if(parts.has('tusk')||parts.has('fangs')) for(const side of [-1,1]) { const tooth=new THREE.Mesh(new THREE.ConeGeometry(.014,.07,5),light); tooth.position.set(.095,.07,side*.025); tooth.rotation.z=Math.PI; group.add(tooth); }
        if(parts.has('tail')) addRod(group,[-.08,.06,0],[-.18,.02,0],.014,dark);
        if(parts.has('eyes')||parts.has('eye')) addBall(group,.012,[.09,.105,.048],eyeMat,[1,1,.7],6);
        if(parts.has('fur')) for(let k=0;k<3;k++) addBall(group,.018,[(k-1)*.04,.13,.01],dark,[1,.7,1],6);
        if(parts.has('fins')||parts.has('tail-fin')) for(let k=0;k<2;k++){const fin=new THREE.Mesh(new THREE.ConeGeometry(.025,.07,5),dark);fin.position.set(k?-.04:.04,.045,k?.035:-.035);fin.rotation.z=Math.PI/2;group.add(fin);}
        const lift = 0.018;
        const visualScale = isPlant || isFungus ? 1.55 + size * 0.28 : 1.85 + size * 0.38;
        group.scale.setScalar(visualScale);
        group.position.set(x,elev+lift,z);
        // Small height differences keep multiple clicks at one point visually separable.
        group.position.x += ((index%3)-1)*.008;
        group.position.z += ((Math.floor(index/3)%3)-1)*.008;
        this.organisms.add(group);
      }
    }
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
    this.camera.position.set(0, 8.2, 3.9);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 16;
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
    // User can orbit and pan the flat terrain; no automatic camera rotation is applied.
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
