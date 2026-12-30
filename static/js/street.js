/* Paying Fair hero: a low-poly street at dusk, homes light up, price tags float above them. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const host = document.getElementById('street');
const hero = document.getElementById('hero');
const reduced = document.documentElement.classList.contains('reduced');
if (host && hero) {
  try { init(); } catch (e) { console.warn('street', e); }
}

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f3d2e, 26, 60);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  // lights: dusk
  scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x0b2e22, 0.9));
  const sun = new THREE.DirectionalLight(0xffd7a1, 2.4);
  sun.position.set(-14, 18, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 16, bottom: -16, near: 1, far: 70 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fd3ff, 0.8); rim.position.set(16, 8, -12); scene.add(rim);

  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0, ...o });
  const mat = {
    ground: M(0x15543d), pave: M(0x9fb8aa, { roughness: .95 }), road: M(0x23332c, { roughness: .9 }), line: M(0xf3efe2),
    walls: [M(0xf4efe4), M(0xe9dcc8), M(0xd9e8de), M(0xf0d9c7), M(0xe2e6ee), M(0xc9d9c4)],
    brick: M(0xc7826a), roofs: [M(0x2f4a40), M(0x3c3a46), M(0x5b3f36), M(0x31505f)], door: [M(0x0f3d2e), M(0xff6a4d), M(0x2c5f8a), M(0xffcf5a)],
    trunk: M(0x6b4b38), leaf: [M(0x2f8f5b), M(0x3fa36b), M(0x23784b)], frame: M(0xffffff), lamp: M(0x1d2a25),
    winOff: new THREE.MeshStandardMaterial({ color: 0x27403a, roughness: .2, metalness: .2 }),
    winOn: new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb347, emissiveIntensity: 1.6, roughness: .4 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffd27a, emissiveIntensity: 3 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0xe8f3ee, transparent: true, opacity: .5, roughness: 1 }),
  };
  const world = new THREE.Group(); scene.add(world);

  // ground, pavement, road
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 80), mat.ground);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
  const pave = new THREE.Mesh(new THREE.BoxGeometry(80, .12, 2.2), mat.pave); pave.position.set(0, .06, 2.6); pave.receiveShadow = true; world.add(pave);
  const road = new THREE.Mesh(new THREE.BoxGeometry(80, .06, 5), mat.road); road.position.set(0, .03, 6.2); road.receiveShadow = true; world.add(road);
  for (let x = -38; x < 40; x += 3.2) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, .07, .16), mat.line); l.position.set(x, .05, 6.2); world.add(l); }

  const windows = [], chimneys = [], tagAnchors = [];
  const box = (w, h, d, m, r = .06) => { const g = new RoundedBoxGeometry(w, h, d, 2, r); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  function roof(w, d, h, m) {
    const s = new THREE.Shape(); s.moveTo(-w / 2 - .25, 0); s.lineTo(0, h); s.lineTo(w / 2 + .25, 0); s.lineTo(-w / 2 - .25, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d + .5, bevelEnabled: false }); g.translate(0, 0, -(d + .5) / 2);
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o;
  }
  function win(parent, x, y, z, w = .7, h = .8) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w + .14, h + .14, .06), mat.frame); f.position.set(x, y, z); parent.add(f);
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, .08), Math.random() < .55 ? mat.winOn : mat.winOff); g.position.set(x, y, z + .02); parent.add(g);
    windows.push(g);
  }
  function house(x, { w = 3.2, h = 2.6, d = 3, floors = 2, wall, roofM, door, chimney = true, z = 0, flat = false }) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const body = box(w, h, d, wall); body.position.y = h / 2; g.add(body);
    if (flat) { const top = box(w + .2, .25, d + .2, roofM, .04); top.position.y = h + .12; g.add(top); }
    else { const r = roof(w, d, Math.min(1.6, w * .42), roofM); r.position.y = h; g.add(r); }
    if (chimney && !flat) { const c = box(.45, 1.1, .45, mat.brick, .03); c.position.set(w * .28, h + .9, -.2); g.add(c); chimneys.push(new THREE.Vector3(x + w * .28, h + 1.5, z - .2)); }
    const front = d / 2 + .03;
    const dr = box(.62, 1.15, .1, door, .03); dr.position.set(-w * .18, .58, front); g.add(dr);
    const cols = Math.max(2, Math.round(w / 1.4));
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const wx = -w / 2 + (c + .5) * (w / cols);
        if (f === 0 && Math.abs(wx - (-w * .18)) < .6) continue;
        win(g, wx, .9 + f * (h - .4) / floors + (f ? .25 : .25), front);
      }
    }
    world.add(g);
    tagAnchors.push(new THREE.Vector3(x, h + (flat ? .8 : 2.1), z));
    return g;
  }
  // build a varied street: detached, semis, terrace, bungalow, flats
  const pick = a => a[Math.floor(Math.random() * a.length)];
  let x = -26;
  const plan = ['det', 'semi', 'bung', 'terr', 'flat', 'det', 'semi', 'terr', 'det', 'bung', 'semi', 'flat', 'det'];
  plan.forEach(kind => {
    const wall = pick(mat.walls), roofM = pick(mat.roofs), door = pick(mat.door);
    if (kind === 'det') { house(x + 1.8, { w: 3.6, h: 3, wall, roofM, door }); x += 5.4; }
    else if (kind === 'semi') { house(x + 1.5, { w: 3, h: 2.8, wall, roofM, door }); house(x + 4.5, { w: 3, h: 2.8, wall: pick(mat.walls), roofM, door: pick(mat.door), chimney: false }); x += 7.2; }
    else if (kind === 'terr') { for (let i = 0; i < 3; i++) house(x + 1.25 + i * 2.5, { w: 2.5, h: 2.7, wall: pick(mat.walls), roofM, door: pick(mat.door), chimney: i === 1 }); x += 8.6; }
    else if (kind === 'bung') { house(x + 1.9, { w: 3.8, h: 1.7, floors: 1, wall, roofM, door }); x += 5.4; }
    else if (kind === 'flat') { house(x + 2.2, { w: 4.4, h: 5.2, floors: 4, d: 3.4, wall, roofM, door, flat: true }); x += 6.2; }
  });
  // trees and lamps along the pavement
  for (let t = -28; t < 30; t += 4.6 + Math.random() * 2) {
    const tr = new THREE.Group(); tr.position.set(t, 0, 3.9);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 1.2, 6), mat.trunk); trunk.position.y = .6; trunk.castShadow = true; tr.add(trunk);
    const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(.75 + Math.random() * .3, 0), pick(mat.leaf)); lf.position.y = 1.65; lf.castShadow = true; lf.rotation.set(Math.random(), Math.random(), 0); tr.add(lf);
    tr.userData.sway = Math.random() * 6; world.add(tr);
  }
  const lights = [];
  for (let l = -24; l < 28; l += 11) {
    const lp = new THREE.Group(); lp.position.set(l, 0, 3.4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 2.8, 6), mat.lamp); pole.position.y = 1.4; pole.castShadow = true; lp.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(.5, .12, .22), mat.lamp); head.position.set(.2, 2.8, 0); lp.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), mat.bulb); bulb.position.set(.32, 2.72, 0); lp.add(bulb);
    const pl = new THREE.PointLight(0xffc56b, 6, 7, 1.6); pl.position.set(.32, 2.6, .2); lp.add(pl); lights.push(pl);
    world.add(lp);
  }

  // chimney smoke puffs
  const puffs = [];
  const puffGeo = new THREE.IcosahedronGeometry(.22, 0);
  chimneys.slice(0, 6).forEach((c, i) => {
    for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(puffGeo, mat.smoke.clone()); p.userData = { base: c, t: k / 4 + i * .13 }; world.add(p); puffs.push(p); }
  });

  // little car driving past
  const car = new THREE.Group();
  const cb = box(1.8, .5, .9, M(0xff6a4d, { roughness: .4 }), .15); cb.position.y = .45; car.add(cb);
  const ct = box(1, .4, .8, M(0xffffff, { roughness: .2, metalness: .1 }), .12); ct.position.set(-.1, .85, 0); car.add(ct);
  for (const [wx, wz] of [[-.55, .45], [.55, .45], [-.55, -.45], [.55, -.45]]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .14, 12), M(0x111111)); wh.rotation.x = Math.PI / 2; wh.position.set(wx, .2, wz); car.add(wh); }
  const hl = new THREE.Mesh(new THREE.BoxGeometry(.06, .12, .5), mat.bulb); hl.position.set(.92, .5, 0); car.add(hl);
  car.position.set(-40, 0, 7.4); world.add(car);

  // floating price tags (HTML, so they stay crisp)
  const prices = [['Detached', 3480], ['Semi', 2390], ['Bungalow', 2130], ['Terrace', 2160], ['Flat', 1420]];
  const tagIdx = [0, 1, 3, 4, 7, 11];
  const tags = tagIdx.map((ti, i) => {
    const el = document.createElement('div');
    const you = i === 2;
    el.className = 'tag-float' + (you ? ' you' : '');
    if (you) el.innerHTML = '<small>Your home?</small>Check it →';
    else { const p = prices[i % prices.length]; el.innerHTML = `<small>${p[0]}</small>£${p[1].toLocaleString('en-GB')}/yr`; }
    hero.appendChild(el);
    return { el, a: tagAnchors[ti] || tagAnchors[0], phase: i * 1.3, on: false };
  });

  // layout: keep the street on the right on wide screens, below text on narrow ones
  let wide = true;
  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    wide = w > 920;
    cam.fov = wide ? 30 : 42;
    cam.setViewOffset(w, h, wide ? -w * .2 : 0, wide ? -h * .04 : -h * .2, w, h);
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; }, { passive: true });
  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: 0 }).observe(hero);

  const clock = new THREE.Clock();
  const v = new THREE.Vector3();
  let first = true;
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    mouse.x += (mouse.tx - mouse.x) * .04; mouse.y += (mouse.ty - mouse.y) * .04;
    const pan = reduced ? 0 : Math.sin(t * .05) * 9;
    cam.position.set(pan + mouse.x * 3 - 2, 10.5 - mouse.y * 1.5, wide ? 27 : 30);
    cam.lookAt(pan * .9 + mouse.x * 1.5, 1.6, 0);
    // windows flick on and off now and then
    if (!reduced && Math.random() < dt * 1.5) { const w = windows[Math.floor(Math.random() * windows.length)]; w.material = w.material === mat.winOn ? mat.winOff : mat.winOn; }
    mat.winOn.emissiveIntensity = 1.5 + Math.sin(t * 2) * .08;
    puffs.forEach(p => {
      const k = (p.userData.t + t * .12) % 1;
      p.position.copy(p.userData.base).add(v.set(Math.sin(k * 6 + p.userData.t * 9) * .25 + k * .8, k * 2.6, 0));
      p.scale.setScalar(.5 + k * 1.6); p.material.opacity = (1 - k) * .45;
    });
    car.position.x = ((t * 4.2) % 90) - 45;
    car.children.forEach(c => { if (c.geometry && c.geometry.type === 'CylinderGeometry') c.rotation.y += dt * 12; });
    world.children.forEach(o => { if (o.userData.sway != null) o.children[1] && (o.children[1].rotation.z = Math.sin(t * 1.2 + o.userData.sway) * .05); });
    renderer.render(scene, cam);
    // project price tags
    const W = hero.clientWidth, H = hero.clientHeight;
    tags.forEach((tg, i) => {
      v.copy(tg.a); v.y += Math.sin(t * 1.4 + tg.phase) * .15; v.project(cam);
      const sx = (v.x * .5 + .5) * W, sy = (-v.y * .5 + .5) * H;
      const inView = v.z < 1 && sx > (wide ? W * .5 : 60) && sx < W - 60 && sy > (wide ? 90 : H * .66) && sy < H - 60;
      tg.el.style.left = sx + 'px'; tg.el.style.top = sy + 'px';
      if (inView !== tg.on) { tg.on = inView; tg.el.classList.toggle('on', inView); }
    });
    if (first) { first = false; hero.classList.add('three-ready'); }
  }
  frame();
  // make the "your home?" tag clickable
  tags[2].el.style.pointerEvents = 'auto'; tags[2].el.style.cursor = 'pointer';
  tags[2].el.addEventListener('click', () => { const i = document.getElementById('pc'); i && i.focus(); });
}
