import * as THREE from 'three';

export class OrganismRenderer {
  constructor(canvas, draft) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111d28');
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    this.camera.position.set(0, 1.25, 4.2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.add(new THREE.HemisphereLight('#dcecff', '#33413b', 2));
    const key = new THREE.DirectionalLight('#fff2d9', 2.5); key.position.set(3, 5, 4); this.scene.add(key);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.55, 48), new THREE.MeshStandardMaterial({ color: '#263d43', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.82; this.scene.add(floor);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.update(draft);
    this.resize();
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas.parentElement);
    this.animate();
  }
  update(draft) {
    this.group.traverse(o => { if (o !== this.group) { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach(m=>m.dispose()); else o.material?.dispose?.(); } });
    this.group.clear();
    const color = new THREE.Color(draft?.traits?.color || '#4b9b70');
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.76 });
    const dark = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.62), roughness: 0.8 });
    const eye = new THREE.MeshStandardMaterial({ color: '#f3f4e9', roughness: 0.35 });
    const ball = (r, pos, material=mat, scale=[1,1,1]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), material); m.position.set(...pos); m.scale.set(...scale); this.group.add(m); return m; };
    const cylinder = (a,b,r,material=dark) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)); const m = new THREE.Mesh(new THREE.CylinderGeometry(r*0.72,r,d.length(),10),material); m.position.copy(new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); this.group.add(m); };
    const kind = draft?.kind || 'algae'; const traits = draft?.traits || {};
    if (kind === 'algae' || kind === 'plant' || kind === 'fungus') {
      const stems = Math.max(1, Math.min(10, Math.round(traits.stems || 2)));
      for (let i=0;i<stems;i++) { const x=(i-(stems-1)/2)*.19; cylinder([x,-.72,0],[x+Math.sin(i)*.12,.1+(traits.height||.25)*1.35,0],.055,mat); if(kind!=='fungus') for(let k=0;k<3;k++) ball(.13,[x+(k%2?-.2:.2),-.1+k*.25,.02],dark,[1,.42,.65]); }
      if(kind==='fungus'){ cylinder([0,-.7,0],[0,-.08,0],.12,mat); ball(.42,[0,.03,0],mat,[1,.45,1]); }
      if((draft?.parts||[]).includes('leaves') && kind!=='fungus') for(let i=0;i<stems;i++) ball(.18,[(i-(stems-1)/2)*.2,.08,.08],dark,[1,.35,.6]);
      if((draft?.parts||[]).includes('roots')) for(let i=0;i<4;i++) cylinder([-.16+i*.1,-.65,0],[-.22+i*.14,-.8,.04],.025,dark);
      if((draft?.parts||[]).includes('spores')) for(let i=0;i<5;i++) ball(.035,[Math.sin(i*2)*.35,.55+Math.cos(i)*.12,0],dark);
    } else {
      ball(.48,[0,-.12,0],mat,[1.35,.72,.78]); ball(.25,[.53,.12,0],mat,[.9,.9,.9]);
      const limbs=(draft?.parts||[]).includes('legs') ? Math.max(2,Math.min(8,Math.round(traits.stems ?? 4))) : 0;
      for(let i=0;i<limbs;i++){const x=-.38+(i/Math.max(1,limbs-1))*.76; cylinder([x,-.35,0],[x+(i%2?.12:-.12),-.78,.03],.065,mat);}
      const eyes=(draft?.parts||[]).includes('eye') ? Math.max(1,Math.min(4,Math.round(traits.eyes ?? (traits.vision>.5?2:1)))) : 0;
      for(let i=0;i<eyes;i++){const x=.58+(i%2)*.08,y=.22-Math.floor(i/2)*.13; ball(.07,[x,y,.19],eye); ball(.03,[x+.015,y,.25],new THREE.MeshStandardMaterial({color:'#17212a'}));}
      if((draft?.parts||[]).includes('fur')) for(let i=0;i<8;i++) ball(.055,[Math.cos(i*Math.PI/4)*.42,-.12+Math.sin(i*Math.PI/4)*.22,.12],dark);
      if((draft?.parts||[]).includes('shell')) ball(.34,[0,.02,-.04],dark,[1.1,.72,.9]);
      if((draft?.parts||[]).includes('fins')) for(let i=0;i<2;i++) ball(.2,[0,-.05,i?-.48:.48],dark,[.45,.25,1]);
    }
    this.group.position.y = -.05;
  }
  resize(){ const w=Math.max(1,this.canvas.clientWidth),h=Math.max(1,this.canvas.clientHeight); this.camera.aspect=w/h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w,h,false); }
  animate(){ if(this.disposed)return; this.frame=requestAnimationFrame(()=>this.animate()); this.group.rotation.y=Math.sin(performance.now()*.00025)*.12; this.renderer.render(this.scene,this.camera); }
  dispose(){this.disposed=true;cancelAnimationFrame(this.frame);this.observer?.disconnect();this.scene.traverse(o=>{o.geometry?.dispose?.(); if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose?.();});this.renderer.dispose();}
}
