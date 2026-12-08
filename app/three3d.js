/* DeTrim 3D layers: real 3D scenes with objects, 3D text, imported models, lights, shadows and a camera.
   Each "3D scene" clip is a small scene description; this file turns it into a three.js scene and renders
   the frame for any time, so preview and export always match. */
window.DT = window.DT || {};
(() => {
const T3 = window.THREE;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = d => d * Math.PI / 180;
const ease = q => q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;

const KINDS = [
  ['box', 'Cube'], ['sphere', 'Sphere'], ['torus', 'Donut'], ['knot', 'Knot'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['capsule', 'Capsule'],
  ['plane', 'Plane'], ['ring', 'Ring'], ['gem', 'Gem'], ['ico', 'Ball of facets'], ['octa', 'Diamond'], ['tetra', 'Pyramid'], ['star', 'Star'], ['heart', 'Heart'],
  ['text3d', '3D text'], ['photo', 'Photo card'], ['model', 'Imported model']
];
const MATS = [
  ['plastic', 'Plastic'], ['glossy', 'Glossy paint'], ['matte', 'Matte'], ['metal', 'Metal'], ['chrome', 'Chrome'], ['gold', 'Gold'], ['glass', 'Glass'], ['neon', 'Neon light'], ['clay', 'Clay'], ['pearl', 'Pearl']
];
const MATP = {
  plastic:{metal:0, rough:.35, cc:0}, glossy:{metal:.1, rough:.15, cc:1}, matte:{metal:0, rough:.9, cc:0}, metal:{metal:1, rough:.35, cc:0}, chrome:{metal:1, rough:.05, cc:1},
  gold:{metal:1, rough:.22, cc:.5, color:'#ffcf5a'}, glass:{metal:0, rough:.05, cc:1, trans:1}, neon:{metal:0, rough:.4, cc:0, glow:2.5}, clay:{metal:0, rough:1, cc:0}, pearl:{metal:.2, rough:.25, cc:1, sheen:1}
};
const DEFAULT_SCENE = () => ({
  objects:[], sel:'',
  camera:{dist:7, az:0, el:8, fov:40, tx:0, ty:0, tz:0, orbit:0, dolly:0, shake:0, kf:{}},
  light:{az:-35, el:50, int:2.4, color:'#ffffff', shadows:1, soft:4},
  rim:{int:1.4, color:'#8fd3ff', az:150},
  amb:{int:.45, color:'#ffffff', ground:'#3a2a30'},
  env:1, envInt:.9, ground:{on:1, y:-1.3, opacity:.45}, bg:'', exposure:1, fog:0, fogColor:'#000000'
});
let uidN = 0; const oid = () => 'o' + Date.now().toString(36) + (uidN++).toString(36);
function newObject(kind, extra) {
  const name = (KINDS.find(k => k[0] === kind) || ['', 'Object'])[1];
  const o = {id:oid(), kind, name, x:0, y:0, z:0, rx:0, ry:0, rz:0, s:1, sx:1, sy:1, sz:1, color:'#ff8fa3', mat:'glossy', metal:.1, rough:.15, glow:0, glowColor:'', opacity:1, wire:0, flat:0, cast:1,
    spin:{x:0, y:0, z:0}, float:0, text:'DeTrim', font:'montserrat', depth:.35, bevel:1, model:'', media:'', kf:{}};
  if (kind === 'gem' || kind === 'octa' || kind === 'tetra' || kind === 'ico') o.flat = 1;
  if (kind === 'text3d') { o.name = '3D text'; o.color = '#ffffff'; o.mat = 'chrome'; o.metal = 1; o.rough = .08; }
  if (kind === 'photo') { o.color = '#ffffff'; o.mat = 'matte'; o.rough = .6; o.metal = 0; }
  return Object.assign(o, extra || {});
}

/* ---------- three.js plumbing ---------- */
let R3 = null, glCv = null, pmrem = null, envTex = null;
function renderer() {
  if (R3) return R3;
  if (!T3) return null;
  glCv = document.createElement('canvas');
  try { R3 = new T3.WebGLRenderer({canvas:glCv, alpha:true, antialias:true, preserveDrawingBuffer:true, premultipliedAlpha:false}); }
  catch (e) { return null; }
  R3.setPixelRatio(1); R3.shadowMap.enabled = true; R3.shadowMap.type = T3.PCFSoftShadowMap;
  R3.outputColorSpace = T3.SRGBColorSpace; R3.toneMapping = T3.ACESFilmicToneMapping;
  pmrem = new T3.PMREMGenerator(R3); envTex = pmrem.fromScene(new T3.RoomEnvironment(), .04).texture;
  return R3;
}
const fontCache = {}, fontWait = {};
function font3d(key, cb) {
  if (fontCache[key]) return fontCache[key];
  const raw = window.DT_FONTS3D && window.DT_FONTS3D[key];
  if (raw) { fontCache[key] = new T3.FontLoader().parse(raw); return fontCache[key]; }
  if (!fontWait[key]) { fontWait[key] = []; const s = document.createElement('script'); s.src = 'fonts3d/' + key + '.js'; s.onload = () => { const w = fontWait[key]; fontWait[key] = null; w.forEach(f => f()); }; s.onerror = () => { fontWait[key] = null; }; document.head.appendChild(s); }
  if (fontWait[key] && cb) fontWait[key].push(cb);
  return null;
}
const modelCache = new Map();
const MODEL_EXT = ['glb', 'gltf', 'fbx', 'obj', 'dae', 'usdz', '3mf', 'ply', 'stl'];
const baseName = p => String(p).split(/[\\/]/).pop();
const extOf = p => (String(p).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
// reads a stored model: one file, or a set of files (a .gltf with its .bin and textures, an .obj with its .mtl)
async function readModel(id, onTextures) {
  let rec = null; try { rec = await DT.idb.get('kv', 'model:' + id); } catch (e) {}
  if (!rec || !(rec.blob || rec.files)) throw new Error('missing');
  const files = rec.files || [{name:rec.name, blob:rec.blob}], mainName = rec.main || files[0].name, main = files.find(f => f.name === mainName) || files[0];
  const urls = new Map(); files.forEach(f => urls.set(baseName(f.name).toLowerCase(), URL.createObjectURL(f.blob)));
  const mgr = new T3.LoadingManager(); let pending = false;
  mgr.setURLModifier(u => { if (/^(blob|data):/.test(u)) return u; let k = u.split('?')[0]; try { k = decodeURIComponent(k); } catch (e) {} return urls.get(baseName(k).toLowerCase()) || u; });
  mgr.onStart = () => { pending = true; }; mgr.onLoad = () => { if (pending && onTextures) onTextures(); };
  const ext = extOf(main.name), buf = await main.blob.arrayBuffer(), text = () => new TextDecoder().decode(buf);
  let obj, anims = [];
  if (ext === 'glb' || ext === 'gltf') { const L = new T3.GLTFLoader(mgr); if (T3.MeshoptDecoder) L.setMeshoptDecoder(T3.MeshoptDecoder); const g = await new Promise((res, rej) => L.parse(buf, '', res, rej)); obj = g.scene; anims = g.animations || []; }
  else if (ext === 'obj') { const L = new T3.OBJLoader(mgr), mtl = files.find(f => extOf(f.name) === 'mtl'); if (mtl) { const m = new T3.MTLLoader(mgr).parse(await mtl.blob.text(), ''); m.preload(); L.setMaterials(m); } obj = L.parse(text()); }
  else if (ext === 'stl') { const g = new T3.STLLoader().parse(buf); g.computeVertexNormals(); obj = new T3.Mesh(g, new T3.MeshStandardMaterial({vertexColors:!!g.attributes.color})); obj.userData.plain = 1; }
  else if (ext === 'ply') { const g = new T3.PLYLoader().parse(buf); if (!g.attributes.normal) g.computeVertexNormals(); obj = new T3.Mesh(g, new T3.MeshStandardMaterial({vertexColors:!!g.attributes.color, roughness:.6})); obj.userData.plain = !g.attributes.color; }
  else if (ext === 'fbx') { obj = new T3.FBXLoader(mgr).parse(buf, ''); anims = obj.animations || []; }
  else if (ext === 'dae') { const c = new T3.ColladaLoader(mgr).parse(text(), ''); obj = c.scene; anims = (c.scene && c.scene.animations) || c.animations || []; }
  else if (ext === '3mf') obj = new T3.ThreeMFLoader(mgr).parse(buf);
  else if (ext === 'usdz') obj = new T3.USDZLoader(mgr).parse(buf);
  else throw new Error('type');
  // centre the model and scale it to about two units
  obj.updateMatrixWorld(true);
  const box = new T3.Box3().setFromObject(obj), size = box.getSize(new T3.Vector3()), ctr = box.getCenter(new T3.Vector3());
  const k = 2 / Math.max(size.x, size.y, size.z, 1e-6); obj.position.sub(ctr.multiplyScalar(k)); obj.scale.multiplyScalar(k);
  const wrap = new T3.Group(); wrap.add(obj); wrap.userData.anims = anims;
  let tris = 0; wrap.traverse(n => { if (n.isMesh && n.geometry) { const g = n.geometry; tris += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3; } });
  wrap.userData.tris = Math.round(tris);
  return wrap;
}
function model(id, cb) {
  const m = modelCache.get(id);
  if (m && m.obj) return m.obj;
  if (!m) { const e = {obj:null, err:null, cbs:new Set()}; modelCache.set(id, e); readModel(id, () => e.cbs.forEach(f => f())).then(o => { e.obj = o; e.cbs.forEach(f => f()); }).catch(er => { e.err = er; }); }
  const e2 = modelCache.get(id); if (cb && e2.cbs) e2.cbs.add(cb);
  return null;
}
function starShape(n, r1, r2) { const s = new T3.Shape(); for (let i = 0; i <= n * 2; i++) { const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; }
function heartShape() { const s = new T3.Shape(); s.moveTo(0, -.9); s.bezierCurveTo(-1.6, .1, -.7, 1.3, 0, .55); s.bezierCurveTo(.7, 1.3, 1.6, .1, 0, -.9); return s; }
const extr = (shape, d) => { const g = new T3.ExtrudeGeometry(shape, {depth:d, bevelEnabled:true, bevelThickness:.08, bevelSize:.06, bevelSegments:6, curveSegments:24}); g.center(); return g; };
function geometry(o, redraw) {
  switch (o.kind) {
    case 'box': return new T3.RoundedBoxGeometry(1.6, 1.6, 1.6, 5, .14);
    case 'sphere': return new T3.SphereGeometry(1, 96, 64);
    case 'torus': return new T3.TorusGeometry(.9, .34, 64, 160);
    case 'knot': return new T3.TorusKnotGeometry(.75, .24, 260, 40);
    case 'cylinder': return new T3.CylinderGeometry(.8, .8, 1.8, 96);
    case 'cone': return new T3.ConeGeometry(.95, 1.9, 96);
    case 'capsule': return new T3.CapsuleGeometry(.6, 1.1, 16, 48);
    case 'plane': return new T3.PlaneGeometry(2.4, 2.4);
    case 'ring': return new T3.RingGeometry(.6, 1.15, 128);
    case 'gem': return new T3.IcosahedronGeometry(1, 0);
    case 'ico': return new T3.IcosahedronGeometry(1, 1);
    case 'octa': return new T3.OctahedronGeometry(1.1, 0);
    case 'tetra': return new T3.TetrahedronGeometry(1.2, 0);
    case 'star': return extr(starShape(5, 1.1, .48), .35);
    case 'heart': return extr(heartShape(), .4);
    case 'photo': return new T3.BoxGeometry(2.4, 1.6, .04);
    case 'text3d': {
      const f = font3d(o.font || 'montserrat', redraw); if (!f) return null;
      const g = new T3.TextGeometry(String(o.text || ' ').slice(0, 80) || ' ', {font:f, size:1, depth:o.depth ?? .35, curveSegments:10, bevelEnabled:!!o.bevel, bevelThickness:.04, bevelSize:.025, bevelSegments:4});
      g.center(); return g;
    }
  }
  return new T3.BoxGeometry(1, 1, 1);
}
function material(o) {
  const p = MATP[o.mat] || {};
  const m = new T3.MeshPhysicalMaterial({color:o.color || '#ffffff'});
  return m;
}
function updMaterial(m, o, env) {
  const p = MATP[o.mat] || {};
  m.color.set(o.color || '#ffffff'); m.metalness = clamp(o.metal ?? p.metal ?? 0, 0, 1); m.roughness = clamp(o.rough ?? p.rough ?? .4, 0, 1);
  m.clearcoat = p.cc || 0; m.clearcoatRoughness = .08; m.sheen = p.sheen || 0; m.sheenColor = m.sheenColor || new T3.Color('#ffffff');
  const glow = (o.glow || 0) + (p.glow && !o.glow ? 0 : 0); m.emissive.set(o.glowColor || o.color || '#000000'); m.emissiveIntensity = glow;
  m.transmission = p.trans ? .95 : 0; m.thickness = p.trans ? 1 : 0; m.ior = 1.5;
  const op = clamp(o.opacity ?? 1, 0, 1); m.opacity = op; m.transparent = op < 1 || !!p.trans; m.wireframe = !!+o.wire; m.flatShading = !!+o.flat;
  m.envMapIntensity = env; m.side = o.kind === 'plane' || o.kind === 'ring' ? T3.DoubleSide : T3.FrontSide;
  m.needsUpdate = m.userData.flat !== m.flatShading; m.userData.flat = m.flatShading;
}

/* ---------- keyframes: per object and camera, eased in and out ---------- */
function kv(kf, k, t, base) {
  const a = kf && kf[k]; if (!a || !a.length) return base;
  if (t <= a[0].t) return a[0].v; const z = a[a.length - 1]; if (t >= z.t) return z.v;
  for (let i = 0; i < a.length - 1; i++) { const p = a[i], q = a[i + 1]; if (t >= p.t && t <= q.t) { const u = (t - p.t) / Math.max(1e-6, q.t - p.t); return p.v + (q.v - p.v) * (q.e === 'linear' ? u : ease(u)); } }
  return base;
}
function setKey(kf, k, t, v) { const a = (kf[k] ||= []); const i = a.findIndex(x => Math.abs(x.t - t) < .02); if (i >= 0) a[i].v = v; else { a.push({t, v}); a.sort((x, y) => x.t - y.t); } }
const OBJK = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'], CAMK = ['dist', 'az', 'el', 'fov', 'tx', 'ty', 'tz'];
function objAt(o, t) { const r = {}; OBJK.forEach(k => r[k] = kv(o.kf, k, t, o[k] ?? (k === 's' ? 1 : 0))); return r; }
function camAt(c, t) { const r = {}; CAMK.forEach(k => r[k] = kv(c.kf, k, t, c[k] ?? 0)); return r; }
function h1(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
function noise(t, s) { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return (h1(i + s) * (1 - u) + h1(i + 1 + s) * u) * 2 - 1; }

/* ---------- live scenes, one per 3D clip ---------- */
const live = new Map();
function structKey(o) { return [o.kind, o.text, o.font, o.depth, o.bevel, o.model, o.media].join('|'); }
function build(id) {
  const S = {scene:new T3.Scene(), cam:new T3.PerspectiveCamera(40, 16 / 9, .05, 400), meshes:new Map(), key:new T3.DirectionalLight('#ffffff', 2), rim:new T3.DirectionalLight('#8fd3ff', 1), hemi:new T3.HemisphereLight('#ffffff', '#3a2a30', .4), ground:null};
  S.key.castShadow = true; S.key.shadow.mapSize.set(2048, 2048); const sc = S.key.shadow.camera; sc.left = sc.bottom = -8; sc.right = sc.top = 8; sc.near = .5; sc.far = 60; S.key.shadow.bias = -.0004; S.key.shadow.normalBias = .02;
  S.scene.add(S.key, S.key.target, S.rim, S.hemi);
  S.ground = new T3.Mesh(new T3.PlaneGeometry(80, 80), new T3.ShadowMaterial({opacity:.45})); S.ground.rotation.x = -Math.PI / 2; S.ground.receiveShadow = true; S.scene.add(S.ground);
  live.set(id, S); return S;
}
function photoTex(mediaId, env) {
  const m = env && env.media && env.media.get(mediaId); if (!m || !m.img) return null;
  m._tex3 ||= Object.assign(new T3.Texture(m.img), {colorSpace:T3.SRGBColorSpace, needsUpdate:true}); return m._tex3;
}
function sync(S, sc, t, len, env, redraw) {
  const present = new Set(); let complete = true;
  for (const o of sc.objects) {
    present.add(o.id);
    let it = S.meshes.get(o.id);
    const sk = structKey(o);
    if (it && it.sk !== sk) { S.scene.remove(it.node); if (it.geo) it.geo.dispose(); S.meshes.delete(o.id); it = null; }
    if (!it) {
      let node = null, geo = null, mats = [];
      if (o.kind === 'model') {
        const src = o.model && model(o.model, redraw); if (!src) { complete = false; continue; }
        node = T3.SkeletonUtils ? T3.SkeletonUtils.clone(src) : src.clone(true); node.traverse(n => { if (n.isMesh) { n.castShadow = n.receiveShadow = true; if (n.material) { n.material = Array.isArray(n.material) ? n.material.map(x => x.clone()) : n.material.clone(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(x => mats.push(x)); } } });
      } else {
        geo = geometry(o, redraw); if (!geo) { complete = false; continue; }
        const m = material(o); mats.push(m); node = new T3.Mesh(geo, m); node.castShadow = node.receiveShadow = true;
      }
      it = {node, geo, mats, sk}; S.meshes.set(o.id, it); S.scene.add(node);
    }
    const a = objAt(o, t), n = it.node;
    const spin = o.spin || {}, fl = (o.float || 0) * Math.sin(t * 2 + (o.id.charCodeAt(1) || 0)) * .25;
    n.position.set(a.x, a.y + fl, a.z);
    n.rotation.set(rad(a.rx + (spin.x || 0) * t), rad(a.ry + (spin.y || 0) * t), rad(a.rz + (spin.z || 0) * t));
    n.scale.set(a.s * (o.sx ?? 1), a.s * (o.sy ?? 1), a.s * (o.sz ?? 1));
    n.castShadow = !!+o.cast; n.traverse(x => { if (x.isMesh) x.castShadow = !!+o.cast; });
    if (o.kind === 'model') {
      if (+o.tint) it.mats.forEach(m => { if (m.color) m.color.set(o.color); });
      // the model's own animation (a walk, a dance), played in step with the timeline
      const src = model(o.model), clips = (src && src.userData.anims) || [], ai = o.anim == null ? 0 : +o.anim;
      if (clips.length && ai >= 0 && clips[ai]) {
        if (!it.mixer || it.ai !== ai) { it.mixer = new T3.AnimationMixer(it.node); it.mixer.clipAction(clips[ai]).play(); it.ai = ai; }
        const d = clips[ai].duration || 1, tt = Math.max(0, t * (o.aspeed ?? 1) + (o.aoff || 0)); it.mixer.setTime(+(o.aloop ?? 1) ? tt % d : Math.min(tt, d - 1e-3));
      } else if (it.mixer) { it.mixer.stopAllAction(); it.mixer = null; it.ai = -1; }
    }
    else { updMaterial(it.mats[0], o, sc.env ? sc.envInt ?? .9 : 0); if (o.kind === 'photo') { const tx = photoTex(o.media, env); if (it.mats[0].map !== tx) { it.mats[0].map = tx; it.mats[0].needsUpdate = true; } } }
  }
  for (const [id, it] of S.meshes) if (!present.has(id)) { S.scene.remove(it.node); if (it.geo) it.geo.dispose(); S.meshes.delete(id); }
  return complete;
}
function lights(S, sc, t) {
  const L = sc.light || {}, Rm = sc.rim || {}, A = sc.amb || {};
  const pos = (az, el, d) => new T3.Vector3(Math.sin(rad(az)) * Math.cos(rad(el)) * d, Math.sin(rad(el)) * d, Math.cos(rad(az)) * Math.cos(rad(el)) * d);
  S.key.position.copy(pos(L.az ?? -35, L.el ?? 50, 14)); S.key.intensity = L.int ?? 2.4; S.key.color.set(L.color || '#ffffff'); S.key.castShadow = !!+(L.shadows ?? 1); S.key.shadow.radius = L.soft ?? 4;
  S.rim.position.copy(pos(Rm.az ?? 150, 25, 12)); S.rim.intensity = Rm.int ?? 1.4; S.rim.color.set(Rm.color || '#8fd3ff');
  S.hemi.intensity = A.int ?? .45; S.hemi.color.set(A.color || '#ffffff'); S.hemi.groundColor.set(A.ground || '#3a2a30');
  const G = sc.ground || {}; S.ground.visible = !!+(G.on ?? 1); S.ground.position.y = G.y ?? -1.3; S.ground.material.opacity = G.opacity ?? .45;
  S.scene.environment = sc.env ? envTex : null;
  S.scene.background = sc.bg ? new T3.Color(sc.bg) : null;
  S.scene.fog = sc.fog ? new T3.FogExp2(sc.fogColor || '#000000', sc.fog * .08) : null;
}
function camera(S, sc, t, len, W, H) {
  const c = sc.camera || {}, a = camAt(c, t), C = S.cam;
  const az = a.az + (c.orbit || 0) * t, el = clamp(a.el, -89, 89), d = Math.max(.5, a.dist - (c.dolly || 0) * t);
  const sh = c.shake || 0, j = sh ? [noise(t * 6, 1) * sh * .05, noise(t * 6, 7) * sh * .05] : [0, 0];
  C.fov = clamp(a.fov, 5, 120); C.aspect = W / H;
  C.position.set(a.tx + Math.sin(rad(az)) * Math.cos(rad(el)) * d + j[0], a.ty + Math.sin(rad(el)) * d + j[1], a.tz + Math.cos(rad(az)) * Math.cos(rad(el)) * d);
  C.lookAt(a.tx, a.ty, a.tz); if (sh) C.rotation.z += noise(t * 5, 3) * sh * .01;
  C.updateProjectionMatrix();
}
// draws the 3D clip c at clip time t into the 2D canvas out (W x H). Returns false while something is still loading.
function draw(c, t, len, out, W, H, env, redraw) {
  const r = renderer(); if (!r) return false;
  const sc = c.scene; if (!sc) return false;
  const S = live.get(c.id) || build(c.id);
  const complete = sync(S, sc, t, len, env, redraw); lights(S, sc, t); camera(S, sc, t, len, W, H);
  r.toneMappingExposure = sc.exposure ?? 1;
  if (glCv.width !== W || glCv.height !== H) r.setSize(W, H, false);
  r.setClearColor(0x000000, 0); r.clear(); r.render(S.scene, S.cam);
  if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
  const g = out.getContext('2d'); g.clearRect(0, 0, W, H); g.drawImage(glCv, 0, 0);
  return complete;
}
function animated(sc) {
  if (!sc) return false;
  const c = sc.camera || {}; if (c.orbit || c.dolly || c.shake || Object.values(c.kf || {}).some(a => a && a.length > 1)) return true;
  if (sc.objects.some(o => o.kind === 'model' && +(o.anim ?? 0) >= 0 && ((modelCache.get(o.model) || {}).obj || {userData:{}}).userData.anims && modelCache.get(o.model).obj.userData.anims.length)) return true;
  return sc.objects.some(o => o.float || (o.spin && (o.spin.x || o.spin.y || o.spin.z)) || Object.values(o.kf || {}).some(a => a && a.length > 1));
}
function forget(id) { const S = live.get(id); if (!S) return; S.meshes.forEach(it => it.geo && it.geo.dispose()); live.delete(id); }
// a small still picture of one object, for the library cards
const thumbs = new Map();
function thumb(kind, extra) {
  const k = kind + JSON.stringify(extra || {}); if (thumbs.has(k)) return thumbs.get(k);
  if (!renderer()) return '';
  const sc = DEFAULT_SCENE(); sc.camera.dist = kind === 'text3d' ? 6.5 : 5; sc.ground.y = -1.25;
  sc.objects.push(newObject(kind, Object.assign({ry:kind === 'text3d' ? -18 : 28, rx:kind === 'plane' || kind === 'photo' ? -20 : 12, text:'3D'}, extra || {})));
  const out = document.createElement('canvas'); const ok = draw({id:'thumb', scene:sc}, 0, 1, out, 240, 150, null, () => { thumbs.delete(k); DT.ed && DT.ed.refreshLib && DT.ed.refreshLib(); });
  forget('thumb'); if (!ok) return '';
  const url = out.toDataURL('image/png'); thumbs.set(k, url); return url;
}
// brings in 3D models: pick or drop one or more files, or a .zip as downloaded from model sites
function pickFiles() {
  return new Promise(res => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = MODEL_EXT.map(e => '.' + e).concat(['.zip', '.bin', '.mtl', '.png', '.jpg', '.jpeg', '.webp', '.ktx2']).join(',');
    inp.onchange = () => res([...inp.files]); inp.click(); });
}
async function importModel(list) {
  const picked = list ? [...list] : await pickFiles(); if (!picked.length) return null;
  const entries = [];
  for (const f of picked) {
    if (extOf(f.name) === 'zip') {
      try { const z = T3.unzipSync(new Uint8Array(await f.arrayBuffer())); for (const [p, d] of Object.entries(z)) if (!p.endsWith('/') && !/__MACOSX|\/\./.test(p)) entries.push({name:p, blob:new Blob([d])}); }
      catch (e) { DT.toast('That .zip could not be opened.'); return null; }
    } else entries.push({name:f.name, blob:f});
  }
  const size = entries.reduce((a, e) => a + e.blob.size, 0);
  // no fixed size cap below 4 GB: the model stays on this computer. Very big ones just take longer and need more memory.
  if (size > 4e9) { DT.toast('That model is over 4 GB, more than a browser engine can hold in one piece. Export a lighter version from your 3D app.'); return null; }
  if (size > 500e6) DT.toast(`Big model, ${(size / 1e9).toFixed(1)} GB. Opening it can take a minute and needs free memory.`, 9000);
  const main = MODEL_EXT.map(x => entries.find(e => extOf(e.name) === x)).find(Boolean);
  if (!main) { DT.toast('No 3D model found. Use GLB, GLTF, FBX, OBJ, DAE, USDZ, 3MF, PLY or STL, or a .zip with one inside.'); return null; }
  if (extOf(main.name) === 'gltf' && entries.length === 1) DT.toast('Tip: this .gltf may need its .bin and texture files. Pick them together, or use a .zip or .glb.');
  const id = 'm' + Date.now().toString(36), name = baseName(main.name).replace(/\.[^.]+$/, '');
  try {
    await DT.idb.put('kv', {id:'model:' + id, files:entries, main:main.name, name, added:Date.now()});
    const o = await readModel(id, () => { const e = modelCache.get(id); e && e.cbs && e.cbs.forEach(f => f()); });
    modelCache.set(id, {obj:o, cbs:new Set()});
    return {id, name, anims:(o.userData.anims || []).map(a => a.name || 'Animation'), tris:o.userData.tris};
  } catch (e) { try { await DT.idb.del('kv', 'model:' + id); } catch (er) {}
    const mem = e && (e.name === 'RangeError' || /memory|allocation|quota/i.test(e.message || ''));
    DT.toast(mem ? 'This computer ran out of memory or disk space opening that model. Close other apps, or export a lighter version from your 3D app.' : 'That 3D model could not be opened. ' + (e && e.message && e.message !== 'type' ? 'It may be damaged or use a feature DeTrim can not read yet.' : ''), 9000); return null; }
}
const isModelFile = f => MODEL_EXT.includes(extOf(f.name)) || extOf(f.name) === 'zip';
// the models this computer has imported, newest first
async function listModels() {
  let all = []; try { all = await DT.idb.all('kv'); } catch (e) {}
  return all.filter(r => r && typeof r.id === 'string' && r.id.startsWith('model:')).map(r => ({id:r.id.slice(6), name:r.name || baseName(r.main || r.id), added:r.added || 0, size:(r.files || [r]).reduce((a, f) => a + ((f.blob && f.blob.size) || 0), 0)})).sort((a, b) => b.added - a.added);
}
async function removeModel(id) { try { await DT.idb.del('kv', 'model:' + id); } catch (e) {} modelCache.delete(id); }
const modelInfo = id => { const m = modelCache.get(id); return m && m.obj ? {anims:(m.obj.userData.anims || []).map((a, i) => [i, (a.name || 'Animation ' + (i + 1)) + ' (' + (a.duration || 0).toFixed(1) + 's)']), tris:m.obj.userData.tris} : null; };
DT.three = {ok:!!T3, KINDS, MATS, MATP, newScene:DEFAULT_SCENE, newObject, draw, animated, forget, thumb, setKey, objAt, camAt, OBJK, CAMK, importModel, isModelFile, listModels, removeModel, modelInfo, MODEL_EXT, fonts:() => (window.DT_FONTS3D_LIST || [])};
})();
