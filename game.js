import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// ================= 基本設定（題目在 levels.js） =================
const $ = id => document.getElementById(id);
const LEVELS = window.LEVELS;
const W = 2.2, H = 2.7, EYE = 1.6;        // 走廊寬、高，眼睛高度
const Z0 = 11, JZ = -9, END = -11;        // 走廊起點、岔路口開始、盡頭的牆
const ARM = 4.2, PICK = 3.3, LIT = -2;    // 左右路的長度、走多遠算選了、走到哪裡燈才亮
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FACE = n => `img/f${n}.jpg`;         // 你給的驚嚇圖，編號照拼圖順序
const IMG = {};
for (let n = 1; n <= 10; n++) (IMG[n] = new Image()).src = FACE(n);
for (const n of ['smile', 'smile_o']) (IMG[n] = new Image()).src = `img/${n}.png`;

const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000); scene.fog = new THREE.Fog(0x000000, 1.5, 9.5);
const camera = new THREE.PerspectiveCamera(75, 1, .05, 40); camera.rotation.order = 'YXZ'; scene.add(camera);
const ambient = new THREE.AmbientLight(0x9aa4b0, .26); scene.add(ambient);
const glow = new THREE.PointLight(0xffe2c4, 1.1, 6, 1.4); scene.add(glow);          // 玩家身邊的微光
function fit(){ camera.aspect = innerWidth/innerHeight; camera.fov = camera.aspect < 1 ? 82 : 68; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
addEventListener('resize', fit); fit();
{ const c = $('grain'); c.width = innerWidth/2+80; c.height = innerHeight/2+80; c.style.width = c.width*2+'px'; c.style.height = c.height*2+'px'; const g = c.getContext('2d'), d = g.createImageData(c.width, c.height); for (let i = 0; i < d.data.length; i += 4){ d.data[i] = d.data[i+1] = d.data[i+2] = Math.random()*255; d.data[i+3] = 255; } g.putImageData(d, 0, 0); }

// ================= 材質 =================
const loader = new THREE.TextureLoader(), TX = {};
function tex(n, color = true){ if (TX[n+color]) return TX[n+color]; const t = loader.load(`img/${n}`); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return TX[n+color] = t; }
const std = o => new THREE.MeshStandardMaterial(o), basic = o => new THREE.MeshBasicMaterial(o);
const nrm = (n, s) => ({ normalMap:tex(n, false), normalScale:new THREE.Vector2(s, s) });
for (const n of ['g2.webp', 'g5.webp', 'g6.webp', 'g8.webp', 'run.webp', 'peek.jpg', 'art0.jpg', 'art1.jpg', 'art2.jpg', 'art3.jpg', 'art4.jpg']) tex(n);   // 先載好，嚇人時才不會慢半拍
for (let n = 1; n <= 10; n++) tex(`f${n}.jpg`);
const M = {
  wall:std({ map:tex('wall.jpg'), ...nrm('wall_n.jpg', .9), roughness:.82 }), floor:std({ map:tex('floor.jpg'), ...nrm('floor_n.jpg', .8), roughness:.55 }),
  ceil:std({ map:tex('ceil.jpg'), color:0x8a8a8a, roughness:1 }), door:std({ map:tex('door.jpg'), ...nrm('door_n.jpg', 1), roughness:.5 }), wood:std({ map:tex('wood.jpg'), roughness:.5 }),
  brass:std({ color:0x8a6a30, metalness:.8, roughness:.4 }), black:basic({ color:0x000000 }),
};
M.gilt = std({ map:tex('wood.jpg'), color:0xb09060, roughness:.45, metalness:.25 });
M.endWall = M.wall.clone(); M.endWall.fog = false;      // 盡頭的牆不吃霧，但沒開燈時是全黑的
const keep = new Set(Object.values(M));
function canvasTex(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.canvas = c; t.userData.own = true; return t; }
const FONT = '"Songti TC","Noto Serif TC","PingFang TC","Noto Sans TC",serif';
function paperBg(g, w, h){
  g.fillStyle = '#cfc3a2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++){ const x = Math.random()*w, y = Math.random()*h, r = 30+Math.random()*w*.2, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(96,66,28,${Math.random()*.13})`); q.addColorStop(1, 'rgba(96,66,28,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  const v = g.createRadialGradient(w/2, h/2, h*.3, w/2, h/2, w*.62); v.addColorStop(0, 'rgba(50,30,10,0)'); v.addColorStop(1, 'rgba(50,30,10,.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
}
function ink(g, text, cx, cy, maxW, maxH, size){
  let lines; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (;; size -= 4){ g.font = `900 ${size}px ${FONT}`; lines = ['']; for (const ch of text){ if (g.measureText(lines[lines.length-1]+ch).width > maxW) lines.push(''); lines[lines.length-1] += ch; } if (size < 34 || lines.length*size*1.25 <= maxH && (lines.length < 2 || lines[lines.length-1].length > 1)) break; }
  lines.forEach((l, i) => g.fillText(l, cx, cy + (i-(lines.length-1)/2)*size*1.25));
}
const boardTex = text => canvasTex(1024, 576, (g, w, h) => { paperBg(g, w, h); g.fillStyle = '#1c120c'; ink(g, text, w/2, h/2, w-130, h-110, 116); });
const signTex = (text, side) => canvasTex(640, 400, (g, w, h) => {
  paperBg(g, w, h); g.fillStyle = '#1c120c'; ink(g, text, w/2, h*.36, w-70, h*.52, 130);
  g.strokeStyle = '#8a1410'; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; const y = h*.8, q = () => (Math.random()-.5)*7; g.beginPath(); g.moveTo(w/2-side*130, y+q()); g.quadraticCurveTo(w/2, y+q()*2, w/2+side*130, y+q()); g.moveTo(w/2+side*88, y-34+q()); g.lineTo(w/2+side*130, y); g.lineTo(w/2+side*90, y+34+q()); g.stroke();
});
const scrawl = text => canvasTex(1024, 300, (g, w, h) => {
  g.fillStyle = 'rgba(122,8,8,.94)'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 190; do g.font = `italic 900 ${s -= 6}px ${FONT}`; while (g.measureText(text).width > w-90);
  let x = (w-g.measureText(text).width)/2; g.textAlign = 'left'; for (const ch of text){ g.save(); g.translate(x, h*.42+(Math.random()-.5)*14); g.rotate((Math.random()-.5)*.1); g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width; }
  for (let i = 0; i < 16; i++){ const X = 60+Math.random()*(w-120), a = 30+Math.random()*100, q = g.createLinearGradient(0, h*.5, 0, h*.5+a); q.addColorStop(0, 'rgba(122,8,8,.9)'); q.addColorStop(1, 'rgba(90,4,4,0)'); g.fillStyle = q; g.fillRect(X, h*.5, 2+Math.random()*4, a); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 500; i++){ g.fillStyle = `rgba(0,0,0,${Math.random()*.5})`; g.beginPath(); g.arc(Math.random()*w, Math.random()*h, Math.random()*3, 0, 7); g.fill(); }
});
const handTex = () => canvasTex(256, 300, (g, w, h) => {
  g.fillStyle = g.strokeStyle = 'rgba(112,6,6,.95)'; g.lineCap = 'round'; g.beginPath(); g.ellipse(128, 200, 46, 50, 0, 0, 7); g.fill();
  [[96, 160, 78, 72, 19], [118, 150, 112, 40, 20], [142, 150, 148, 44, 20], [164, 162, 184, 78, 17], [88, 212, 38, 168, 22]].forEach(([a, b, c, d, l]) => { g.lineWidth = l*.8; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); for (const k of [.12, .5, .92]){ g.beginPath(); g.ellipse(a+(c-a)*k, b+(d-b)*k, l*.52, l*.68, Math.atan2(d-b, c-a)+1.57, 0, 7); g.fill(); } });
  for (let i = 0; i < 8; i++){ const q = g.createLinearGradient(0, 210, 0, 296); q.addColorStop(0, 'rgba(112,6,6,.9)'); q.addColorStop(1, 'rgba(112,6,6,0)'); g.fillStyle = q; g.fillRect(92+Math.random()*70, 215, 2+Math.random()*4, 20+Math.random()*64); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++){ g.fillStyle = `rgba(0,0,0,${Math.random()*.55})`; g.beginPath(); g.arc(Math.random()*w, Math.random()*h, Math.random()*3.2, 0, 7); g.fill(); }
});
// 很像漢字、但不是真的字：把偏旁部首拆成筆畫，隨機拼成左右、上下或包圍的結構
const PARTS = [
  [[0,.2,1,.2],[.5,0,.5,1],[.5,.3,.05,.85],[.5,.3,.95,.85]], [[.1,.1,.1,.95],[.1,.1,.9,.1],[.9,.1,.9,.95],[.1,.52,.9,.52],[.1,.95,.9,.95]], [[0,.15,1,.15],[.12,.5,.88,.5],[0,.92,1,.92],[.5,.15,.5,.92]],
  [[.1,.08,.1,.95],[.1,.08,.9,.08],[.9,.08,.9,.95],[.1,.95,.9,.95],[.5,.08,.5,.95],[.1,.5,.9,.5]], [[.5,0,.5,.9],[.1,.35,.1,.9],[.9,.35,.9,.9],[.1,.9,.9,.9]], [[.5,0,.1,.5],[.3,.25,.95,.25],[.6,.3,.1,1],[.45,.55,.95,1]],
  [[.2,.02,.36,.16],[.05,.3,.95,.3],[.75,.3,.15,1],[.3,.5,.9,1]], [[.05,.1,.95,.1],[.5,.1,.5,.95],[.5,.95,.3,.82],[.05,.5,.95,.5],[.2,.68,.1,.85],[.8,.68,.9,.85]], [[.1,.08,.25,.2],[.02,.38,.18,.5],[.05,.95,.28,.6],[.6,.05,.45,.45],[.45,.4,1,.4],[.7,.4,.35,1],[.6,.6,1,1]],
  [[.05,.12,.95,.12],[.15,.36,.85,.36],[.15,.36,.15,.66],[.85,.36,.85,.66],[.15,.66,.85,.66],[.3,.74,.1,1],[.7,.74,.9,1]], [[.5,0,0,.5],[.5,0,1,.5],[.25,.45,.75,.45],[.5,.45,.5,1],[.1,.72,.9,.72],[.05,1,.95,1]],
];
const runeTex = () => canvasTex(192, 192, (g, w) => {
  const part = (x, y, a, b) => { for (const [x1, y1, x2, y2] of PARTS[Math.random()*PARTS.length|0]){ const q = () => (Math.random()-.5)*5, X = x+x1*a+q(), Y = y+y1*b+q(), U = x+x2*a+q(), V2 = y+y2*b+q(); g.lineWidth = 8.5; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo((X+U)/2+q(), (Y+V2)/2+q(), U, V2); g.stroke(); g.lineWidth = 12; g.beginPath(); g.moveTo(X, Y); g.lineTo(X+(U-X)*.12, Y+(V2-Y)*.12); g.stroke(); } };
  g.lineCap = g.lineJoin = 'round'; g.shadowColor = '#ff1500'; g.shadowBlur = 12; g.strokeStyle = '#ff2a12'; const k = Math.random(), m = 22, n = w-m*2;
  if (k < .45){ part(m, m+6, n*.36, n-12); part(m+n*.48, m, n*.52, n); } else if (k < .8){ part(m+8, m, n-16, n*.44); part(m, m+n*.55, n, n*.45); } else { part(m, m, n*.4, n*.42); part(m+n*.55, m, n*.45, n*.42); part(m+6, m+n*.55, n-12, n*.45); }
});
const shadeTex = canvasTex(128, 256, (g, w, h) => { g.filter = 'none'; for (let i = 0; i < 26; i++){ g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.ellipse(64, 128, 18+i*1.7, 80+i*1.8, 0, 0, 7); g.fill(); } }); shadeTex.userData.own = false;

// ================= 玩家 =================
const P = { pos:V(0, EYE, 10), yaw:0, pitch:0, locked:false, pull:null };
const keys = {}, joy = { id:null, x:0, y:0, sx:0, sy:0 }, look = { id:null, lx:0, ly:0 };
let playing = false;
const fwdH = () => V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
const angleTo = p => camera.getWorldDirection(V(0, 0, 0)).angleTo(p.clone().sub(camera.position).normalize());
const yawTo = p => Math.atan2(P.pos.x-p.x, P.pos.z-p.z);
function turn(dx, dy, k){ if (P.pull) return; P.yaw -= dx*k; P.pitch = Math.max(-1.4, Math.min(1.4, P.pitch - dy*k)); }
function pullTo(p, sec = .25){ let d = (yawTo(p)-P.yaw) % (Math.PI*2); if (d > Math.PI) d -= Math.PI*2; if (d < -Math.PI) d += Math.PI*2; P.pull = { a:P.yaw, d, p:P.pitch, t:0, sec }; }
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyE' && !e.repeat) interact(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const cvs = renderer.domElement;
const lockMouse = () => { if (!isTouch) cvs.requestPointerLock?.()?.catch?.(() => {}); };
cvs.addEventListener('click', () => { if (playing) lockMouse(); });
addEventListener('mousemove', e => { if (document.pointerLockElement === cvs) turn(e.movementX, e.movementY, .0022); });
cvs.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches){
  if (t.clientX < innerWidth*.45 && joy.id === null){ joy.id = t.identifier; joy.sx = t.clientX; joy.sy = t.clientY; const j = $('joy'); j.style.left = t.clientX+'px'; j.style.top = t.clientY+'px'; j.style.display = 'block'; }
  else if (look.id === null){ look.id = t.identifier; look.lx = t.clientX; look.ly = t.clientY; } } }, { passive:false });
cvs.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches){
  if (t.identifier === joy.id){ let dx = (t.clientX-joy.sx)/50, dy = (t.clientY-joy.sy)/50; const l = Math.hypot(dx, dy); if (l > 1){ dx /= l; dy /= l; } joy.x = dx; joy.y = dy; $('knob').style.transform = `translate(${dx*35}px,${dy*35}px)`; }
  else if (t.identifier === look.id){ turn(t.clientX-look.lx, t.clientY-look.ly, .0058); look.lx = t.clientX; look.ly = t.clientY; } } }, { passive:false });
function endTouch(e){ for (const t of e.changedTouches){ if (t.identifier === joy.id){ joy.id = null; joy.x = joy.y = 0; $('joy').style.display = 'none'; $('knob').style.transform = ''; } if (t.identifier === look.id) look.id = null; } }
cvs.addEventListener('touchend', endTouch); cvs.addEventListener('touchcancel', endTouch);
$('act').addEventListener('touchstart', e => { e.preventDefault(); interact(); }, { passive:false }); $('act').addEventListener('click', interact);
// 鏡子裡的自己：戴兜帽的人，只有鏡子看得到（圖層 1）
const body = new THREE.Group(); {
  const cloth = std({ color:0x565c66, roughness:1 }), dark = basic({ color:0x020202 }), pts = [[.27, 0], [.27, .75], [.31, 1.05], [.29, 1.28], [.13, 1.42]].map(p => new THREE.Vector2(...p));
  const coat = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), cloth); coat.scale.z = .62; const hood = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 16), cloth); hood.scale.set(1, 1.22, 1.05); hood.position.y = 1.58;
  const face = new THREE.Mesh(new THREE.SphereGeometry(.125, 18, 14), dark); face.scale.set(.95, 1.25, 1); face.position.set(0, 1.57, -.075); body.add(coat, hood, face); body.traverse(o => o.layers.set(1)); body.visible = false; scene.add(body);
}

// ================= 聲音 =================
let AC, master; const SND = {}, bgm = { menu:$('bgmMenu'), game:$('bgmGame') };
function audio(){
  if (!AC){
    AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination);
    for (const n of ['s_red', 'giggle', 'glitch', 'ring', 'switch', 'step1', 'step2', 'step4', 'step6', 'step7', 'heavy1', 'heavy2', 'heavy3', 'heavy4', 'open1', 'open3', 'close1', 'slam1', 'slam2', 'lamp0', 'lamp1', 'lamp2', 'lamp3', 'flip1', 'flip2',
      's_rush', 's_drop', 's_face1', 's_face2', 's_crawl', 's_hit', 's_chase', 's_pulse', 's_cover', 's_burst', 's_paint', 's_dark', 's_corridor']) fetch(`snd/${n}.mp3`).then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b, d => SND[n] = d, () => {})).catch(() => {});
  }
  if (AC.state !== 'running') AC.resume();   // iPhone 接電話或切換 App 後要叫醒
}
function play(n, vol = 1, rate = 1, delay = 0){ audio(); if (!SND[n]) return; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = SND[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(master); s.start(AC.currentTime+delay); LIVE[n] = { s, g }; }
const LIVE = {}, stopSnd = (n, sec) => { const l = LIVE[n]; if (!l) return; const t = AC.currentTime; l.g.gain.setValueAtTime(l.g.gain.value, t); l.g.gain.linearRampToValueAtTime(0, t+sec); l.s.stop(t+sec+.05); delete LIVE[n]; };
const pick = a => a[Math.random()*a.length|0];
const step = () => play(pick(['step1', 'step2', 'step4', 'step6', 'step7']), .38, .94+Math.random()*.12);               // 自己的腳步
const heavy = (vol = .7, delay = 0, rate = 1) => play(pick(['heavy1', 'heavy2', 'heavy3', 'heavy4']), vol, rate*(.95+Math.random()*.1), delay);   // 別人的腳步
function whisper(){
  audio(); const t = AC.currentTime, n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate*1.6, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; n.buffer = b;
  const f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 2; g.gain.setValueAtTime(0, t); for (let i = 0; i < 6; i++){ g.gain.linearRampToValueAtTime(.5, t+i*.25+.1); g.gain.linearRampToValueAtTime(.04, t+i*.25+.22); } g.gain.linearRampToValueAtTime(0, t+1.55); n.connect(f).connect(g).connect(master); n.start(t);
}

// ================= 畫面效果 =================
const wait = ms => new Promise(r => setTimeout(r, ms));
function scareImg(n, ms, { shake = false, still = false, over = 1, cy = .5, fill = ({ 3:1.7, 7:1.3, 10:1.7 })[n] || 1.45 } = {}){
  const el = $('scare'), im = el.querySelector('img'), i = IMG[n], w = i.naturalWidth || 400, h = i.naturalHeight || 600, a = Math.min(innerWidth/w, innerHeight/h), k = Math.min(Math.max(innerWidth/w, innerHeight/h), a*fill)*over;
  im.src = i.src; im.style.width = w*k+'px'; im.style.height = h*k+'px'; im.style.top = `calc(50% + ${Math.min((.5-cy)*h*k, Math.max(0, h*k-innerHeight)*.33)}px)`; el.className = 'on' + (shake ? ' shake' : still ? ' still' : ''); return wait(ms).then(() => { el.className = ''; });
}
const FX = { shake:0, zoom:0, dip:0 };          // 鏡頭晃動、拉近、低頭，會自己慢慢恢復
const jolt = (shake, zoom = 0) => { FX.shake = shake; FX.zoom = Math.max(FX.zoom, zoom); };
const cut = () => { FX.shake = FX.zoom = FX.dip = 0; };
async function scareThen(n, ms, fn, snd = 's_paint', opt){ const s = S; P.locked = true; play(snd); await scareImg(n, ms, opt); if (S !== s) return; P.locked = false; fn?.(); }
function fade(on, text = '', red = false){ const f = $('fade'); f.textContent = text; f.classList.toggle('red', red); f.style.opacity = on ? 1 : 0; return wait(420); }
// 電腦故障：彩色橫條閃現
function glitchFrame(on, strength = 1){
  const c = $('glitch'), g = c.getContext('2d'); c.style.display = on ? 'block' : 'none'; $('game').style.transform = on ? `translate(${(Math.random()-.5)*22*strength}px,${(Math.random()-.5)*8*strength}px) skewX(${(Math.random()-.5)*3*strength}deg)` : ''; if (!on) return;
  g.clearRect(0, 0, 96, 160); const col = ['#ff0044', '#00ffd0', '#ffe600', '#2b4bff', '#ff00e1', '#22ff3a', '#ff7a00', '#ffffff'];
  for (let i = 0; i < 16*strength; i++){ g.globalAlpha = .25+Math.random()*.5; g.fillStyle = col[Math.random()*8|0]; const y = Math.random()*160|0; if (Math.random() < .5) g.fillRect(0, y, 96, 1+Math.random()*5|0); else g.fillRect(Math.random()*90|0, y, 4+Math.random()*34|0, 2+Math.random()*14|0); } g.globalAlpha = 1;
}

// ================= 走廊 =================
const room = new THREE.Group(); scene.add(room);
let bulbs = [], arts = [], sideDoors = [], armDoors = [], board, signs = [], spot, spill, open = false, lit = 0, inter = [], busy = false, cur = 0, S = {};
function clearRoom(){ room.traverse(o => { if (o.isReflector) return o.dispose(); o.geometry?.dispose(); const m = o.material; if (m && !keep.has(m)){ if (m.map?.userData.own) m.map.dispose(); m.dispose(); } }); room.clear(); bulbs = []; arts = []; sideDoors = []; armDoors = []; inter = []; }
const plane = (w, h, m) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
function put(o, x, y, z, ry = 0, rx = 0){ o.position.set(x, y, z); o.rotation.set(rx, ry, 0); room.add(o); return o; }
function surf(w, h, m, x, y, z, rx, ry, floor, off = 0){ const p = plane(w, h, m), uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*w/(floor ? W : 2.7)+off, floor ? uv.getY(i)*h/W : uv.getY(i)); return put(p, x, y, z, ry, rx); }
function buildShell(){
  const cl = Z0-JZ, cz = (Z0+JZ)/2, jd = JZ-END, jz = (JZ+END)/2, sd = ARM-W/2, sx = (ARM+W/2)/2;
  surf(W, cl, M.floor, 0, 0, cz, -Math.PI/2, 0, true); surf(ARM*2, jd, M.floor, 0, 0, jz, -Math.PI/2, 0, true);
  surf(W, cl, M.ceil, 0, H, cz, Math.PI/2, 0, true); surf(ARM*2, jd, M.ceil, 0, H, jz, Math.PI/2, 0, true);
  surf(cl, H, M.wall, -W/2, H/2, cz, 0, Math.PI/2); surf(cl, H, M.wall, W/2, H/2, cz, 0, -Math.PI/2, false, .4);
  surf(W, H, M.wall, 0, H/2, Z0, 0, Math.PI); surf(ARM*2, H, M.endWall, 0, H/2, END, 0, 0);
  for (const s of [-1, 1]){ surf(sd, H, M.wall, s*sx, H/2, JZ, 0, Math.PI); surf(jd, H, M.wall, s*ARM, H/2, jz, 0, -s*Math.PI/2); armDoors.push(door(s*(ARM-.02), jz, -s*Math.PI/2)); }
  for (const z of [6.9, 1.6, -3.9]){ for (const s of [-1, 1]) put(box(.13, H, .2, M.wood), s*(W/2-.065), H/2, z); put(box(W, .16, .2, M.wood), 0, H-.08, z); }   // 木框拱門
  for (const s of [-1, 1]) put(box(.1, H, .14, M.wood), s*(W/2), H/2, JZ);
  addBulb(8.6, 2.8); addBulb(3.2, 2.8); addBulb(-2.6, 0);
}
function addBulb(z, base){
  const g = new THREE.Group(), cord = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .34, 5), M.black), cap = new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, .06, 10), M.brass), b = new THREE.Mesh(new THREE.SphereGeometry(.042, 14, 12), basic({ color:0xffc880 }));
  cord.position.y = -.17; cap.position.y = -.36; b.position.y = -.42; b.scale.y = 1.25; g.add(cord, cap, b); put(g, 0, H, z);
  const l = new THREE.PointLight(0xffd0a0, 0, 7.5, 1.6); put(l, 0, H-.5, z); bulbs.push({ l, b, base, cur:base, on:base > 0 });
}
// 圖 4 那種深色木門，可以打開
function door(x, z, ry, inside){
  const g = new THREE.Group(), w = .9, h = 2.08, hinge = new THREE.Group(); put(g, x, 0, z, ry);
  for (const s of [-1, 1]){ const j = box(.11, h+.1, .09, M.wood); j.position.set(s*(w/2+.055), (h+.1)/2, .03); g.add(j); } const t = box(w+.3, .13, .11, M.wood); t.position.set(0, h+.1, .035); g.add(t);
  const hole = plane(w, h, inside ? basic({ map:inside, color:0xffffff }) : M.black); hole.position.set(0, h/2, .006); g.add(hole);
  hinge.position.set(-w/2, 0, .03); const p = box(w, h, .035, M.door); p.position.set(w/2, h/2, 0); hinge.add(p); const k = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 10), M.brass); k.position.set(w-.07, 1, .055); hinge.add(k); g.add(hinge);
  return { g, hinge, hole, a:0, to:0, speed:1.5 };
}
const ART = [0, 1, 2, 3, 4], SLOTS = [[-1, 9.1], [1, 7.9], [-1, 5.7], [1, 4.6], [-1, 3], [1, .4], [-1, -.8], [1, -2], [-1, -2.9], [1, -7], [-1, -6]];
function hang(side, z, n, i){
  const tall = n === 4, w = tall ? .5 : .78, h = tall ? .66 : .58, g = new THREE.Group(), y = 1.62+(i%3-1)*.06;
  const sh = plane(w*1.7, h*1.75, basic({ map:shadeTex, transparent:true, opacity:.75, depthWrite:false })); sh.position.set(.02, -.05, .004); g.add(sh);
  const c = plane(w, h, std({ map:tex(`art${n}.jpg`), roughness:.42 })); c.position.z = .02; g.add(c);
  for (const [a, b, px, py] of [[w+.14, .075, 0, h/2+.03], [w+.14, .075, 0, -h/2-.03], [.075, h+.06, -w/2-.032, 0], [.075, h+.06, w/2+.032, 0]]){ const f = box(a, b, .045, M.gilt); f.position.set(px, py, .022); g.add(f); const f2 = box(a > b ? a-.05 : .022, a > b ? .022 : b, .062, M.wood); f2.position.set(px, py, .022); g.add(f2); }
  put(g, side*(W/2-.004), y, z, -side*Math.PI/2); g.rotateZ((i*37%7-3)*.007); arts.push({ g, c, w, h });
}
function buildEnd(){
  board = plane(1.36, .765, std({ map:boardTex(''), roughness:.8, fog:false })); put(board, 0, 1.83, END+.035); const fr = box(1.48, .885, .03, M.wood.clone()); fr.material.fog = false; put(fr, 0, 1.83, END+.018);
  signs = [-1, 1].map(s => { const m = plane(.66, .4125, std({ map:signTex('？', s), roughness:.8, fog:false })); put(m, s*.4, 1.1, END+.03); m.rotation.z = -s*.02; return { m, s }; });
  spot = new THREE.SpotLight(0xffe6bc, 0, 8, .5, .75, 1.3); put(spot, 0, H-.12, END+2.1); spot.target.position.set(0, 1.45, END); room.add(spot.target); spill = new THREE.PointLight(0xffd4a4, 0, 7, 1.3); put(spill, 0, 2.2, END+1.1);
}
const setTask = t => { $('task').textContent = t; $('hint2').textContent = ''; };
const swap = (m, t) => { m.material.map?.dispose(); m.material.map = t; m.material.needsUpdate = true; };
function showText(){ const l = LEVELS[cur]; swap(board, boardTex(open ? l.q : l.task)); if (open){ signs.forEach((d, i) => swap(d.m, signTex(l.opts[i], d.s))); setTask(l.q); } }
function unlock(){ open = true; if (lit) showText(); else setTask('往前走。'); }
function lightUp(){ lit = 1; play('lamp0', .9); showText(); TYPES[LEVELS[cur].type].onLit?.(LEVELS[cur]); }
function setLights(on, amb = .26){ bulbs.forEach(b => { b.on = on && b.base > 0; if (!b.on) b.l.intensity = 0; }); ambient.intensity = on ? amb : .012; glow.intensity = on ? 1.1 : .10; S.dark = !on; }
function decal(w, h, t, side, y, z, fog = true){ const m = plane(w, h, std({ map:t, transparent:true, depthWrite:false, roughness:.6, fog })); if (side === 'end') return put(m, z, y, END+.02); return put(m, side*(W/2-.012), y, z, -side*Math.PI/2); }
// 去背後的驚嚇圖站在場景裡，下半身融進黑暗
function ghost(n, w, h, y, dim = 1){
  const g = new THREE.Group(), sh = plane(1.0, 2.1, basic({ map:shadeTex, transparent:true, depthWrite:false, fog:false })); sh.position.set(0, .82, -.03); const f = plane(w, h, basic({ map:tex(n), transparent:true, depthWrite:false, color:new THREE.Color(dim, dim, dim) })); f.position.y = y; sh.renderOrder = 3; f.renderOrder = 4; g.add(sh, f); g.userData = { f, sh }; room.add(g); return g;
}
function faceGhost(n, h, y, body = true){ const im = IMG[n], g = ghost(`f${n}.jpg`, h*(im.naturalWidth/im.naturalHeight || .8), h, y); g.userData.f.material.blending = THREE.AdditiveBlending; g.userData.sh.visible = body; return g; }
const drop = g => { g.traverse(o => { if (o.geometry){ o.geometry.dispose(); o.material.dispose(); } }); room.remove(g); if (S.g === g) S.g = null; };
const faceMe = g => { g.rotation.y = yawTo(g.position)+Math.PI; g.rotation.y = Math.atan2(P.pos.x-g.position.x, P.pos.z-g.position.z); };
function interact(){ if (!playing || P.locked) return; const it = nearest(); if (it){ inter = inter.filter(i => i !== it); it.use(); } }
function nearest(){ let best = null, bd = 1.9; for (const it of inter){ const d = it.pos.distanceTo(camera.position); if (d < bd && angleTo(it.pos) < .8){ bd = d; best = it; } } return best; }
function later(sec, fn){ (S.timers ||= []).push({ t:sec, fn }); }
function runTimers(dt){ const s = S; if (!s.timers) return; for (const t of [...s.timers]){ t.t -= dt; if (t.t <= 0){ s.timers.splice(s.timers.indexOf(t), 1); t.fn(); if (S !== s) return; } } }
function blackout(sec, mid, after){ setLights(false); play('s_dark', .8); mid?.(); later(sec, () => { setLights(true); play('switch', .7); after?.(); }); }

// ================= 每一關的機關 =================
// skip：這一關哪些位置不掛畫；build：擺東西；update：每一格執行；onLit：盡頭燈亮時
const near = (a, b, d) => Math.abs(a-b) < d;
const TYPES = {
  calm:{ build(){}, update(){} },

  math:{ skip:(s, z) => s < 0 && near(z, 4.4, 2), build(l){ decal(2.9, .85, scrawl(l.formula), -1, 1.5, 4.4); }, // 有另一個人的腳步聲跟在後面，你停下來，他會多走兩步才停
    update(dt){ if (S.done) return; const d = S.last ? Math.hypot(P.pos.x-S.last.x, P.pos.z-S.last.z)/dt : 0; S.last = P.pos.clone(); if (P.pos.z > 8.4) return;
      if (d > .4){ S.idle = 0; if ((S.st = (S.st ?? .2)-dt) <= 0){ S.st = .47; S.n = (S.n || 0)+1; heavy(Math.min(1, .3+S.n*.08)); } } else if (S.n && !S.idle){ S.idle = 1; heavy(.8, .32); heavy(.9, .85); }
      if (P.pos.z < 0){ S.done = 1; blackout(.7, () => { for (let i = 0; i < 4; i++) heavy(1, .1+i*.13, 1.1); }); } } },

  // 關燈：鬼（圖 8）在身後，轉超過 90 度就拉正，衝過來時旁邊閃圖 1
  lights:{
    build(){
      const z = 6.9+.1, plate = box(.085, .13, .012, std({ color:0xcfc6ac, roughness:.4 })), sw = box(.018, .04, .025, std({ color:0x9a917c })); put(plate, -W/2+.068, 1.32, z+.006); put(sw, -W/2+.068, 1.33, z+.02);
      inter.push({ pos:V(-W/2+.068, 1.32, z), label:'關燈', use(){
        play('switch'); setLights(false); P.locked = true; setTask('……'); const g = S.g = ghost('g8.webp', .98, .88, 1.6, .8); g.position.set(Math.max(-.4, Math.min(.4, P.pos.x)), 0, Math.min(Z0-.3, P.pos.z+2.5)); S.phase = 'dark'; S.t = 0; } });
    },
    update(dt){
      const g = S.g; if (!g) return; faceMe(g); S.t += dt; const d = V(g.position.x-P.pos.x, 0, g.position.z-P.pos.z), dist = d.length(); d.normalize();
      if (S.phase === 'dark'){ if (S.t > 6) $('hint2').textContent = '轉身看看。'; if (fwdH().dot(d) > 0){ S.phase = 'seen'; $('hint2').textContent = ''; pullTo(g.position); play('giggle', 1, 1, .15); later(1.3, () => { S.phase = 'rush'; play('s_rush'); }); } }
      else if (S.phase === 'rush'){ const el = $('side'); S.fl = (S.fl || 0)+dt; el.style.opacity = S.fl % .16 < .09 ? 1 : 0; el.style.left = (S.fl / .32 | 0) % 2 ? '-12vmin' : 'auto'; el.style.right = (S.fl / .32 | 0) % 2 ? 'auto' : '-12vmin';
        g.position.addScaledVector(d, -Math.min(dist, 3.4*dt)); FX.shake = .012*S.fl; if (dist < .42){ S.phase = 'done'; el.style.opacity = 0; play('s_hit'); jolt(.09, .5); later(.45, () => { drop(g); cut(); later(1.1, () => { P.pull = null; P.locked = false; setLights(true); play('lamp0', .7); unlock(); }); }); } }
    } },

  // 電話：最後一聲隔很久，接起來是圖 7
  phone:{ skip:(s, z) => s > 0 && near(z, 4.6, 1),
    build(){
      const t = new THREE.Group(), top = box(.42, .035, .6, M.wood); put(t, W/2-.24, 0, 4.6); top.position.y = .78; t.add(top); const ap = box(.36, .1, .54, M.wood); ap.position.y = .71; t.add(ap); for (const [x, z] of [[-.17, -.25], [.17, -.25], [-.17, .25], [.17, .25]]){ const g = new THREE.Mesh(new THREE.CylinderGeometry(.022, .013, .76, 8), M.wood); g.position.set(x, .38, z); t.add(g); }
      const bk = std({ color:0x0c0c0d, roughness:.22 }), ph = new THREE.Group(); ph.position.y = .8; ph.rotation.y = -Math.PI/2; t.add(ph); const pts = [[0, .115], [.05, .115], [.062, .1], [.075, .06], [.115, .025], [.122, 0]].map(p => new THREE.Vector2(...p)); const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), bk); b.scale.z = .85; ph.add(b);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(.052, .055, .012, 26), std({ color:0x9a8a60, metalness:.5, roughness:.35 })); dial.position.set(0, .07, .068); dial.rotation.x = 1; ph.add(dial); for (let i = 0; i < 10; i++){ const h = new THREE.Mesh(new THREE.CylinderGeometry(.0075, .0075, .014, 10), bk), a = i*.55; h.position.set(Math.cos(a)*.038, .001, Math.sin(a)*.038); dial.add(h); }
      const hs = new THREE.Group(); hs.position.y = .145; ph.add(hs); const bar = new THREE.Mesh(new THREE.TorusGeometry(.13, .014, 10, 24, 1.9), bk); bar.rotation.z = Math.PI/2-.95; bar.position.y = -.105; hs.add(bar); for (const s of [-1, 1]){ const e = new THREE.Mesh(new THREE.SphereGeometry(.032, 14, 10), bk); e.scale.y = .75; e.position.set(s*.108, -.03, 0); hs.add(e); }
      const pl = new THREE.PointLight(0xffe0b8, .9, 2.6, 1.4); put(pl, W/2-.35, 1.6, 4.7);
      Object.assign(S, { hs, ph:pl, n:0, w:2.5, r:0 }); },
    update(dt, l){
      if (S.g){ if (S.falling){ S.fall += dt; const t = S.fall, y = t < .16 ? H+.9-(H+.9-1.45)*(t/.16)**2 : 1.6-.15*Math.cos((t-.16)*17)*Math.exp(-(t-.16)*3); S.g.position.y = y; S.g.rotation.z = Math.sin(t*6)*.12*Math.exp(-t*.7); S.g.position.z += dt*(t > 1.35 ? .9 : 0); } S.ph.intensity = 0; } else if (S.ph) S.ph.intensity = .9;
      if (S.r > 0){ S.r -= dt; S.hs.rotation.z = S.r > 0 ? (Math.random()-.5)*.12 : 0; return; }
      if (S.n < l.rings){ if ((S.w -= dt) <= 0){ S.n++; S.r = 1.05; play('ring', .8); S.w = S.n === l.rings-1 ? 4.5 : .9; } return; }
      if (!S.ready){ S.ready = 1; later(1.2, () => { setTask('接起電話。'); inter.push({ pos:V(W/2-.24, .95, 4.6), label:'接電話', use(){ P.locked = true; S.hs.position.set(0, .3, .1); play('switch', .6, 1.4); setTask('……'); later(.5, whisper); later(2.5, () => {
        setLights(false); P.pull = null; pullTo(V(P.pos.x, 0, P.pos.z-5), .3); const g = S.g = faceGhost(7, 1.15, 0, false); g.position.set(P.pos.x, H+.9, P.pos.z-.95); g.userData.f.rotation.z = Math.PI; S.fall = 0;
        later(.7, () => { S.falling = 1; play('s_drop'); jolt(.05); }); later(2.5, () => { drop(g); cut(); play('switch', .7); later(.6, () => { P.pull = null; P.locked = false; setLights(true); unlock(); }); }); }); } }); }); }
    } },

  // a + b：不嚇人，燈亮時像電腦壞掉，牆上浮出紅色符文
  glitch:{ skip:(s, z) => z < -2.5 || s < 0 && near(z, 5.4, 1.2) || s > 0 && near(z, 1.4, 1.2),
    build(){},
    onLit(){
      S.gl = 2.6; play('glitch'); play('glitch', .8, .7, .7); play('glitch', .9, 1.2, 1.5); S.runes = []; S.tint = new THREE.Color(0x000000); const at = [], kinds = 20, o = new THREE.Object3D();
      for (const s of [-1, 1]) for (let r = 0; r < 7; r++) for (let z = -2.3; z > -8.85; z -= .33) if (!near(z, -3.9, .2)) at.push([s, .3+r*.345, z]);
      for (const x of [-.93, .93]) for (let y = .3; y < 2.6; y += .32) at.push(['end', y, x]); for (let x = -.62; x < .7; x += .31){ at.push(['end', .3, x]); at.push(['end', .64, x]); at.push(['end', 2.5, x]); }
      at.sort(() => Math.random()-.5); const per = Math.ceil(at.length/kinds);
      for (let k = 0; k < kinds; k++){ const list = at.slice(k*per, (k+1)*per), m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), basic({ map:runeTex(), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending }), list.length); m.frustumCulled = false; room.add(m);
        list.forEach(([s, y, z], i) => { const w = .29+Math.random()*.07, j = () => (Math.random()-.5)*.05; s === 'end' ? (o.position.set(z+j(), y+j(), END+.02), o.rotation.set(0, 0, 0)) : (o.position.set(s*(W/2-.014), y+j(), z+j()), o.rotation.set(0, -s*Math.PI/2, 0)); o.scale.set(w, w, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, S.tint); S.runes.push({ m, i, d:Math.random()*1.6, p:Math.random()*6 }); }); }
      S.red = new THREE.PointLight(0xff1808, 0, 7, 1.4); put(S.red, 0, 1.3, -6); S.t = 0; },
    update(dt){ if (!S.runes) return; S.t += dt; S.runes.forEach(r => { r.m.setColorAt(r.i, S.tint.setScalar(Math.max(0, Math.min(1, (S.t-r.d)*3))*(.72+.28*Math.sin(S.t*3+r.p)))); r.m.instanceColor.needsUpdate = true; }); S.red.intensity = Math.min(1, S.t)*2.2*(.8+.2*Math.sin(S.t*5));
      if (S.gl > 0){ S.gl -= dt; S.gf = (S.gf || 0)-dt; if (S.gf <= 0){ S.gf = .1; glitchFrame(true, 1); } if (S.gl <= 0){ glitchFrame(false); S.gn = 3; } } else if ((S.gn -= dt) <= 0){ S.gl = .28; S.gf = 0; play('glitch', .5, 1.1); } } },

  // 看鏡子：圖 2 只出現在鏡子裡，轉身就消失，轉回來被嚇
  mirror:{ skip:(s, z) => s < 0 && near(z, 4.4, 1.7) || s > 0 && near(z, 4.6, .5),
    build(){
      const q = Math.min(1024, 900*renderer.getPixelRatio()), m = new Reflector(new THREE.PlaneGeometry(.95, 1.5), { textureWidth:q, textureHeight:q, color:0x8c9494 }); m.isReflector = true; m.camera.layers.enable(1); put(m, -W/2+.045, 1.45, 4.4, Math.PI/2); S.m = V(-W/2, 1.5, 4.4);
      for (const [a, b, z, y] of [[.1, 1.7, -.52, 0], [.1, 1.7, .52, 0], [1.14, .1, 0, .8], [1.14, .1, 0, -.8]]){ const f = box(.06, b, a, M.gilt); put(f, -W/2+.03, 1.45+y, 4.4+z); const e = box(.085, b > a ? b : .03, b > a ? .03 : a, M.wood); put(e, -W/2+.03, 1.45+y, 4.4+z); }
      body.visible = true; S.phase = 'wait'; S.t = 0; },
    update(dt){
      const to = V(-1, 0, 0), f = fwdH().dot(to);
      if (S.phase === 'wait'){ S.t = near(P.pos.z, 4.4, .55) && angleTo(S.m) < .6 ? S.t+dt : 0; if (S.t > .9){ S.phase = 'face'; P.locked = true; S.t = 0; const g = S.g = ghost('g2.webp', .5, .88, 1.62, 1); g.position.set(.92, 0, P.pos.z+.5*(P.pos.z > 4.4 ? -1 : 1)); g.rotation.y = -Math.PI/2; g.traverse(o => o.layers.set(1)); setTask('……'); whisper(); } }
      else if (S.phase === 'face'){ S.t += dt; if (S.t > 6) $('hint2').textContent = '回頭看看。'; if (f < .05){ S.phase = 'behind'; S.t = 0; $('hint2').textContent = ''; const g = S.g; g.traverse(o => o.layers.set(0)); g.position.set(P.pos.x-.55, 0, P.pos.z); g.rotation.y = Math.PI/2; play('s_dark', .5, 1.3); } }
      else if (S.phase === 'behind'){ S.t += dt; if (S.t > 5) $('hint2').textContent = '再轉回去。'; if (f > .55){ S.phase = 'done'; room.remove(S.g); P.locked = true; scareImg(2, 1500, { still:true, fill:1.75 }); play('s_face1'); play('s_face2', .9, 1, 1.45); setLights(false); const s = S; setTimeout(() => { if (S === s) later(.9, () => { P.locked = false; setLights(true); unlock(); }); }, 1500); } } } },

  // 紅線：碰到第一條就熄燈，圖 6 越閃越近
  lasers:{
    build(l){
      const core = basic({ color:0xff2a2a }), halo = basic({ color:0xff0000, transparent:true, opacity:.16, blending:THREE.AdditiveBlending, depthWrite:false }); S.z = 5.4;
      for (let i = 0; i < l.lasers; i++){ const last = i === l.lasers-1, z = last ? 7.6 : 5.4-i*(8/(l.lasers-1)), A = V(-W/2, last ? H-.07 : .3+(i*41%11)*.17, z), B = V(W/2, last ? H-.07 : .3+(i*67%11)*.17, z), n = A.distanceTo(B); for (const [r, m] of [[.004, core], [.018, halo]]){ const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, n, 6), m); put(t, 0, 0, 0); t.position.copy(A).add(B).multiplyScalar(.5); t.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()); } } },
    update(dt){
      const g = S.g; if (g){ S.t += dt; if (S.t > 0){ g.position.z += (15+89*S.t)*dt; const n = P.pos.z-g.position.z, k = Math.min(1, Math.max(0, n-.5)/3); g.position.x = P.pos.x+Math.sin(S.t*26)*.06*k; g.position.y = Math.abs(Math.sin(S.t*26))*.09*k; g.rotation.z = Math.sin(S.t*26)*.09*k; S.red.position.set(g.position.x, 1.5, g.position.z+.4); S.red.intensity = 2.2; FX.shake = n < 2 ? .035 : .008; if (n < .04){ drop(g); S.red.intensity = 0; jolt(.05); later(.5, cut); for (let i = 0; i < 5; i++) heavy(.8-i*.13, .06+i*.11, 1.35); later(1.7, () => { P.pull = null; P.locked = false; setLights(true); play('lamp0', .7); }); } } return; }
      if (S.hit || P.pos.z > S.z) return; S.hit = 1; P.locked = true; pullTo(V(0, 0, END)); play('switch'); setLights(false);
      const n = S.g = faceGhost(6, .95, EYE, false); n.position.set(P.pos.x, 0, P.pos.z-8.5); S.red = new THREE.PointLight(0xff1a0c, 0, 4.5, 1.2); put(S.red, 0, .5, n.position.z); S.t = -.9; later(.85, () => play('s_crawl')); for (let i = 0; i < 5; i++) heavy(.35+i*.15, .9+i*.06, 1.45); } },

  // 背後：圖 5 一直跟著，轉身才看得到
  behind:{ start:7.6, build(){ S.g = ghost('g5.webp', .92, 1.53, 1.12, .62); S.g.visible = false; S.t = 0; S.st = 1.5; },
    update(dt){
      const g = S.g; if (!g) return; S.t += dt; if (S.seen) return faceMe(g); if ((S.st -= dt) < 0){ S.st = .8; heavy(.85); } if (S.t > 7) $('hint2').textContent = '轉身看看。'; if (S.t < 1.5) return;
      const p = P.pos.clone().sub(fwdH().multiplyScalar(1.7)); walk(p, .35); const head = V(g.position.x, 1.5, g.position.z), a = angleTo(head);
      if (!g.visible || a > 1.1){ g.visible = Math.hypot(p.x-P.pos.x, p.z-P.pos.z) > 1.1; if (g.visible) g.position.set(p.x, 0, p.z); }
      else if (a < .55){ S.seen = 1; P.locked = true; setTask('……'); pullTo(head, .15); play('giggle', .8, .8); const o = P.pos.clone(), dir = V(head.x-o.x, 0, head.z-o.z).normalize(), at = (d, k) => { g.visible = true; g.position.set(o.x+dir.x*d, 0, o.z+dir.z*d); setLights(true, .1); bulbs.forEach(b => b.l.intensity *= .3); play(`lamp${k}`); }, off = () => { g.visible = false; setLights(false); };
        const far = Math.min(4.6, (Z0-.5-o.z)/Math.max(.01, dir.z) || 4.6); later(1.7, off); [[2.9, Math.max(1.75, far), 1], [4.82, 1.35, 2], [7.24, .82, 3]].forEach(([t, d, k]) => { later(t, () => at(d, k)); later(t+.42, off); });
        const len = SND.s_crawl?.duration || 1.7; later(12.66, () => { off(); play('s_crawl'); scareImg(5, len*1000, { fill:99, over:1.8, cy:.33 }); }); later(12.66+len+1, () => { P.pull = null; P.locked = false; drop(g); setLights(true); play('lamp0', .7); unlock(); }); } faceMe(g); } },

  // 數笑臉：99 張黃的，背後多一張橘的，裂開變成圖 3
  smiles:{ skip:(s, z) => s < 0 && z > 0 || s > 0 && z > 1,
    build(l){
      const t = canvasTex(2048, 820, (g, w, h) => { const c = []; for (let r = 0; r < 6; r++) for (let k = 0; k < 18; k++) c.push([k, r]); c.sort(() => Math.random()-.5).slice(0, l.smiles).forEach(([k, r]) => { const R = 35+Math.random()*9; g.save(); g.translate((k+.5)*w/18+(Math.random()-.5)*16, (r+.5)*h/6+(Math.random()-.5)*8); g.rotate((Math.random()-.5)*.6); g.drawImage(IMG.smile, -R, -R, R*2, R*2); g.restore(); }); });
      const m = plane(4.7, 1.88, std({ map:t, emissiveMap:t, emissive:0x2c2c2c, transparent:true, depthWrite:false, roughness:.4 })); put(m, -W/2+.014, 1.4, 4.25, Math.PI/2); S.look = 0; S.t = 0; S.phase = 'count'; },
    update(dt){
      if (S.phase === 'count'){ S.t += dt; if (S.t > 9) $('hint2').textContent = '笑臉在左邊的牆上。'; if (fwdH().x < -.5 && P.pos.z > .5) S.look += dt; if (S.look > 4){ S.phase = 'armed'; const t = S.tex = canvasTex(512, 512, () => {}); morph(t, 0); const m = S.o = plane(.42, .42, basic({ map:t, transparent:true, color:0xb0b0b0, depthWrite:false })); put(m, W/2-.02, 1.6, P.pos.z, -Math.PI/2); setTask('數完了嗎？回頭看看。'); } }
      else if (S.phase === 'armed'){ if (angleTo(S.o.position) < .7) S.seen = (S.seen || 0)+dt; if (S.seen > .5){ S.phase = 'morph'; S.p = 0; P.locked = true; pullTo(S.o.position, .3); play('open3', .8, .6); } }
      else if (S.phase === 'morph'){ S.p += dt; morph(S.tex, Math.min(1, S.p)); const k = 1+S.p*1.5; S.o.scale.set(k, k, 1); if (S.p >= 1){ S.phase = 'done'; jolt(.04); scareThen(3, 1200, () => { cut(); P.pull = null; unlock(); }); } } } },

  // 人影跑過岔路口，最後是圖 10
  runners:{ build(){}, update(dt, l){
      if (!S.go){ if (P.pos.z > -5) return; S.go = 1; S.t = 0; P.locked = true; pullTo(V(0, 0, END)); setTask('……'); play('switch'); setLights(false); S.sp = .75; S.run = []; let t = 1; for (let i = 0; i < l.runners; i++){ const close = i === l.runners-1 && i > 0, pr = S.run[i-1], d = close ? pr.d : i%3 === 1 ? -1 : 1; if (close) t = pr.t+.08; const x = tex('run.webp').clone(); x.repeat.x = 1/3; x.userData.own = true; const m = plane(1.2, 1.6, basic({ map:x, transparent:true, depthWrite:false, fog:false, color:0xffffff })); put(m, -d*3.4, .84, JZ-(close ? 1.25 : .75)); m.scale.x = d; m.visible = false; S.run.push({ m, x, d, t }); t += .46+(i*7%3)*.15; } return; }
      if (S.chase) return chase(dt); if (S.end) return; S.t += dt; let left = 0; for (const r of S.run){ if (S.t < r.t){ left++; continue; } if (!r.on){ r.on = 1; r.m.visible = true; for (let k = 0; k < 5; k++) heavy(.75, k*.09, 1.45); } r.m.position.x += r.d*14*dt; r.m.position.y = .84+Math.abs(Math.sin(S.t*30))*.05; r.x.offset.x = [0, 1, 2, 1][S.t*28&3]/3; if (Math.abs(r.m.position.x) < 3.6) left++; else r.m.visible = false; }
      if (!left){ S.end = 1; later(1.5, startChase); } } },

  // 手印：熄燈後多一個，再往前走旁邊的門會打開（圖 4）
  hands:{ skip:(s, z) => (z*10|0)%2 === 0 || s > 0 && z < -1,
    build(l){ const t = S.tex = handTex(), sp = [[-1, 1.5, 7.9], [1, 1.8, 6.1], [-1, 1.35, 4.6], [1, 1.4, 3.1], [-1, 1.9, 2.5], [1, 1.45, .9], [-1, 1.5, .2], [1, 1.85, -.6], [-1, 1.8, 8.6], [1, 1.2, 8.8], [-1, 1.9, 3.9], [1, 1.6, 4.6]]; for (let i = 0; i < l.hands-1; i++){ const [s, y, z] = sp[i%sp.length]; blood(decal(.4, .48, t, s, y, z)).rotateZ(((i*29%10)/10-.5)*1.4); } S.peek = door(W/2-.01, -6, -Math.PI/2, tex('peek.jpg')); S.peek.hole.material.color.set(0x000000); S.t = 0; },
    update(dt){
      S.t += dt; if (S.t > 12 && !S.a) $('hint2').textContent = '數好了就往前走。';
      if (!S.a && P.pos.z < -1.4){ S.a = 1; P.locked = true; setLights(false); play('switch'); for (const t of [.4, 1.4, 2.4]) later(t, () => { play('s_pulse'); jolt(.02); }); later(3.3, () => { play('s_cover'); jolt(.05); const h = $('palms'); h.className = 'on'; later(1.6, () => { h.className = 'on out'; cut(); }); later(2.7, () => h.className = ''); }); later(5.2, () => { blood(decal(.42, .5, S.tex, 'end', .6, 0, false)); setLights(true); P.locked = false; unlock(); if (!lit) lightUp(); }); }
      if (S.a === 1 && open && P.pos.z < -4.7){ S.a = 2; P.locked = true; pullTo(V(W/2, 0, -6), .25); later(.5, () => { play('s_burst'); S.peek.to = 1.9; S.peek.speed = 16; S.peek.hole.material.color.set(0xffffff); jolt(.03, .2); }); later(1.35, () => { S.peek.to = 0; S.peek.speed = 16; play('slam1'); jolt(.05); }); later(1.55, () => S.peek.hole.material.color.set(0x000000)); later(2.3, () => { cut(); P.pull = null; P.locked = false; }); } } },

  // 答對幾題：熄燈後，牆上的畫全部變成那些臉
  count:{ build(){}, update(){
      if (S.done || P.pos.z > 6.6) return; S.done = 1; const a = arts.reduce((m, x) => Math.abs(x.g.position.z-P.pos.z+1.1) < Math.abs(m.g.position.z-P.pos.z+1.1) ? x : m), was = a.c.material.map; P.locked = true; pullTo(a.g.position, .5); setTask('……');
      [1.1, 2.1, 2.9, 3.4].forEach((t, i) => later(t, () => { a.c.material.map = tex(`art${(i*2+1)%5}.jpg`); play(i%2 ? 'flip2' : 'flip1'); }));
      later(4, () => { [4, 6, 7, 10, 5, 9, 8, 2, 3].forEach((n, i) => { const x = i ? arts.filter(q => q !== a)[i-1] : a; if (x) portrait(x, n); }); play('s_paint'); jolt(.03, .6); });
      later(6, () => { cut(); P.pull = null; P.locked = false; unlock(); }); } },

  // 最後一題：不管選哪邊都是圖 9 加紅臉那段音效
  final:{ build(){}, update(){ if (!S.done && P.pos.z < 3){ S.done = 1; blackout(.8, () => play('giggle', .4, .7)); } } },
};
// 追逐：轉身往回跑，跑到門口那盞燈就安全；被追上會被抓一下，但不會重來
function startChase(){
  const g = S.g = faceGhost(10, 1.15, 1.5); g.position.set(0, 0, JZ-.6); S.chase = 1; S.ct = 0; S.st = 0; S.sp = 0; S.red = new THREE.PointLight(0xff3a1c, 5, 11, 1); room.add(S.red); ambient.intensity = .16;
  put(plane(1.9, .56, basic({ map:scrawl('快跑！'), color:0xffb0a0, transparent:true, depthWrite:false })), 0, .012, P.pos.z+2.6, Math.PI, -Math.PI/2).rotation.set(-Math.PI/2, 0, Math.PI);
  setTask('快跑！往回跑！'); play('s_chase'); jolt(.04); later(.9, () => { P.pull = null; pullTo(V(0, 0, Z0), .3); later(.35, () => { P.locked = false; P.pull = null; S.fast = 1.6; }); });
}
function chase(dt){
  const g = S.g; if (!g) return; S.ct += dt; faceMe(g); S.red.position.set(P.pos.x, 2.1, P.pos.z+1.4); S.red.intensity = 4.5+Math.sin(S.ct*14)*1.8; if (S.ct < 1.2) return;
  const d = V(P.pos.x-g.position.x, 0, P.pos.z-g.position.z), n = d.length(); g.position.addScaledVector(d.normalize(), Math.min(n, 3.45*dt)); g.position.y = Math.abs(Math.sin(S.ct*11))*.06; if ((S.st -= dt) < 0){ S.st = .26; heavy(Math.max(.3, 1-n*.12), 0, 1.15); }
  const end = hit => { S.fast = 0; P.locked = true; stopSnd('s_chase', hit ? .5 : .25); drop(g); S.red.intensity = 0; setLights(false); play(hit ? 's_dark' : 'slam2'); setTask('……'); later(1.4, () => { S.chase = 0; P.pull = null; P.locked = false; S.sp = 1; setLights(true); play('lamp0', .7); unlock(); }); };
  if (n < .55){ S.g = null; pullTo(g.position, .12); play('s_hit'); jolt(.08); S.fast = 0; P.locked = true; S.caught = 1; scareImg(10, 700); later(.7, () => { cut(); end(true); }); } else if (P.pos.z > 4){ end(false); }
}
const blood = m => { m.material.color.set(0xff5040); m.material.emissive.set(0xb01008); m.material.emissiveMap = m.material.map; m.material.emissiveIntensity = 1.1; return m; };   // 手印自己帶一點亮度，暗的地方也看得到
function portrait(a, n){ const t = tex(`f${n}.jpg`).clone(), r = (IMG[n].naturalWidth/IMG[n].naturalHeight)/(a.w/a.h); r > 1 ? (t.repeat.x = 1/r, t.offset.x = (1-1/r)/2) : (t.repeat.y = r, t.offset.y = (1-r)*.6); t.userData.own = true; t.needsUpdate = true; a.c.material.map = t; a.c.material.color.set(0xd0b890); }
// 橘色笑臉裂開
function morph(t, p){
  const c = t.userData.canvas, g = c.getContext('2d'), q = 512, r = q*.45, cx = q/2, a = Math.min(1, p/.7), b = Math.max(0, (p-.55)/.45), jx = (Math.random()-.5)*8*a; g.clearRect(0, 0, q, q); g.save(); g.translate(jx, 0); g.drawImage(IMG.smile_o, cx-r, cx-r, r*2, r*2);
  if (a > 0){
    for (const s of [-1, 1]){ g.fillStyle = '#0a0202'; g.beginPath(); g.ellipse(cx+s*r*.27, cx-r*.27, r*(.12+.12*a), r*(.2+.14*a), 0, 0, 7); g.fill(); g.fillStyle = `rgba(255,240,230,${a})`; g.beginPath(); g.arc(cx+s*r*.27, cx-r*.25, 5, 0, 7); g.fill(); }
    const mw = r*(.68+.24*a), ye = cx+r*(.05-.28*a), yu = cx+r*(.62-.35*a), yl = cx+r*(.72+.3*a); g.beginPath(); g.moveTo(cx-mw, ye); g.quadraticCurveTo(cx, 2*yu-ye, cx+mw, ye); g.quadraticCurveTo(cx, 2*yl-ye, cx-mw, ye); g.closePath(); g.fillStyle = '#1c0000'; g.fill(); g.strokeStyle = '#7a0a06'; g.lineWidth = 5+a*8; g.stroke(); g.save(); g.clip();
    for (let i = -9; i <= 9; i++){ const x = cx+i*mw/9.5, k = 1-(i/9.5)**2, w = mw/10.5, u = ye+(yu-ye)*k, l = ye+(yl-ye)*k, h = (l-u)*.36; g.fillStyle = i%3 ? '#d9cda6' : '#c4b382'; g.beginPath(); g.moveTo(x-w/2, u-6); g.lineTo(x+w/2, u-6); g.lineTo(x+w*.12, u+h); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x-w/2, l+6); g.lineTo(x+w/2, l+6); g.lineTo(x-w*.1, l-h); g.closePath(); g.fill(); } g.restore();
    g.strokeStyle = `rgba(110,10,5,${a})`; g.lineWidth = 3; for (const s of [-1, 1]) for (let i = 0; i < 4; i++){ g.beginPath(); g.moveTo(cx+s*mw, ye); g.lineTo(cx+s*(mw+14*a), ye-10-i*12*a); g.lineTo(cx+s*(mw-6+i*5), ye-26-i*16*a); g.stroke(); }
  }
  g.restore(); if (b > 0){ g.save(); g.globalAlpha = b; g.beginPath(); g.arc(cx, cx, r*1.05, 0, 7); g.clip(); const im = IMG[3], k = q/im.naturalHeight*1.12; g.drawImage(im, cx-im.naturalWidth*k/2, cx-im.naturalHeight*k/2, im.naturalWidth*k, im.naturalHeight*k); g.restore(); } t.needsUpdate = true;
}

// ================= 關卡流程 =================
function startLevel(i){
  cur = i; S = {}; busy = false; P.locked = false; P.pull = null; open = false; lit = 0; body.visible = false; glitchFrame(false); $('side').style.opacity = 0; $('palms').className = ''; cut(); stopSnd('s_chase', .1);
  clearRoom(); buildShell(); buildEnd(); const l = LEVELS[i], T = TYPES[l.type]; SLOTS.forEach(([s, z], k) => { if (!T.skip?.(s, z)) hang(s, z, ART[(k+i)%5], k+i); });
  if (l.type !== 'hands') sideDoors.push(door(W/2-.01, -4.9, -Math.PI/2)); setLights(true); P.pos.set(0, EYE, T.start ?? 10); P.yaw = P.pitch = 0; camera.position.copy(P.pos); camera.rotation.set(0, 0, 0);
  if (l.task) setTask(l.task); else { setTask(''); open = true; } T.build(l); fade(false);
}
async function choose(k){
  if (busy) return; busy = true; const s = S, l = LEVELS[cur]; glitchFrame(false);
  if (cur === LEVELS.length-1){ play('s_red'); bgm.game.volume = .15; await scareImg(9, 3000, { shake:true, fill:1.6 }); if (S === s) leave('end'); return; }
  if (l.ans === '都對' || k === (l.ans === '左' ? 0 : 1)){ play('close1', .8); await fade(true); await wait(250); if (S === s) startLevel(cur+1); }
  else { const re = window.WRONG === 'retry'; play('s_corridor'); await fade(true, re ? '答錯了。再走一次……' : '答錯了。回到起點……', true); await wait(1400); if (S !== s) return; $('fade').textContent = ''; startLevel(re ? cur : 0); }
}
function leave(id){
  playing = false; S = {}; P.pull = null; document.exitPointerLock?.(); glitchFrame(false); $('side').style.opacity = 0; ['hud', 'cross', 'act', 'prompt', 'menuBtn', 'title', 'end'].forEach(x => $(x).style.display = 'none');
  $('scare').className = $('palms').className = ''; cut(); stopSnd('s_chase', .1); fade(false); $(id).style.display = 'flex'; bgm.game.pause(); bgm.menu.currentTime = 0; bgm.menu.play().catch(() => {});
}
function begin(i = 0){
  audio(); if (navigator.audioSession) navigator.audioSession.type = 'playback'; bgm.menu.pause(); bgm.game.currentTime = 0; bgm.game.volume = .75; bgm.game.play().catch(() => {});
  $('title').style.display = $('end').style.display = 'none'; ['hud', 'cross', 'menuBtn'].forEach(x => $(x).style.display = 'block'); playing = true; startLevel(i); lockMouse();
}
$('title').addEventListener('pointerdown', () => { audio(); if (bgm.menu.paused) bgm.menu.play().catch(() => {}); });
$('startBtn').addEventListener('click', () => begin()); $('againBtn').addEventListener('click', () => begin()); for (const b of ['menuBtn', 'homeBtn']) $(b).addEventListener('click', () => leave('title'));
LEVELS.forEach((l, i) => { const b = document.createElement('button'); b.textContent = `${i+1} ${l.title}`; b.addEventListener('click', () => begin(i)); $('levels').append(b); });
if (!isTouch) $('ctrlHint').textContent = 'WASD 移動・滑鼠看（點畫面鎖定滑鼠）・E 互動・點一下播放音樂';
document.addEventListener('visibilitychange', () => { if (document.hidden){ bgm.menu.pause(); bgm.game.pause(); } else (playing ? bgm.game : bgm.menu).play().catch(() => {}); });

// ================= 主迴圈 =================
function walk(v, m = .3){
  const hw = W/2-m; v.z = Math.max(END+m, Math.min(Z0-m, v.z));
  if (Math.abs(v.x) > hw){ if (v.z < JZ-m || Math.abs(v.x) > W/2){ v.x = Math.max(-ARM+m, Math.min(ARM-m, v.x)); v.z = Math.min(JZ-m, v.z); } else v.x = Math.sign(v.x)*hw; } return v;
}
const clock = new THREE.Clock(); let bob = 0, stepAt = 0;
function loop(){
  requestAnimationFrame(loop); const dt = Math.min(clock.getDelta(), .1), now = clock.elapsedTime;
  if (playing){
    if (P.pull){ const q = P.pull; q.t += dt; const k = Math.min(1, q.t/q.sec), e = k*k*(3-2*k); P.yaw = q.a+q.d*e; P.pitch = q.p*(1-e); if (k >= 1 && !P.locked) P.pull = null; }
    if (!P.locked && !busy){
      const mz = (keys.KeyW||keys.ArrowUp ? 1 : 0)-(keys.KeyS||keys.ArrowDown ? 1 : 0)-joy.y, mx = (keys.KeyD||keys.ArrowRight ? 1 : 0)-(keys.KeyA||keys.ArrowLeft ? 1 : 0)+joy.x;
      const mv = fwdH().multiplyScalar(mz).add(V(Math.cos(P.yaw), 0, -Math.sin(P.yaw)).multiplyScalar(mx)); if (mv.length() > 1) mv.normalize(); P.pos.addScaledVector(mv, 2.3*(S.fast || 1)*dt); walk(P.pos); bob += mv.length()*dt*7.5; if (bob-stepAt > Math.PI){ stepAt = bob; step(); }
      if (!lit && P.pos.z < LIT && !S.dark) lightUp(); if (open && lit && Math.abs(P.pos.x) > PICK) choose(P.pos.x < 0 ? 0 : 1);
    }
    camera.position.set(P.pos.x, P.pos.y+Math.sin(bob*2)*.018, P.pos.z); const q = () => (Math.random()-.5)*2*FX.shake; camera.rotation.set(P.pitch-FX.dip+q(), P.yaw+q(), Math.sin(bob)*.004+q()); FX.z = (FX.z || 0)+(FX.zoom-(FX.z || 0))*Math.min(1, dt*14); if (Math.abs(camera.zoom-1-FX.z) > .002){ camera.zoom = 1+FX.z; camera.updateProjectionMatrix(); } body.position.set(P.pos.x, 0, P.pos.z); body.rotation.y = P.yaw;
    armDoors.forEach((d, i) => { const want = open && (i ? 1 : -1)*P.pos.x > 1.5 ? 1.5 : 0; if (want && !d.to) play('open1', .9); d.to = want; });
    if (!busy){ runTimers(dt); TYPES[LEVELS[cur].type].update(dt, LEVELS[cur]); }
    const it = !P.locked && nearest(), pr = $('prompt'); pr.style.display = it ? 'block' : 'none'; if (it) pr.textContent = (isTouch ? '按「互動」' : '按 E ')+it.label; if (isTouch) $('act').style.display = it ? 'block' : 'none';
  } else { camera.position.set(Math.sin(now*.2)*.12, 1.55, 9.6-(now*.12%3)); camera.rotation.set(0, Math.sin(now*.17)*.12, 0); }
  glow.position.copy(camera.position);
  for (const d of [...armDoors, ...sideDoors, ...(S.peek ? [S.peek] : [])]){ d.a += Math.max(-d.speed*dt, Math.min(d.speed*dt, d.to-d.a)); d.hinge.rotation.y = -d.a; }
  for (const b of bulbs){ if (b.on){ const t = Math.random() < .02 ? b.base*.25 : b.base*(.94+Math.random()*.1); b.cur += (t-b.cur)*.4; b.l.intensity = b.cur; } b.b.material.color.setHex(b.on ? 0xffc880 : 0x15110c); }
  if (lit){ lit += dt; const f = lit < 1.35 ? (Math.random() < .5 ? 1 : .08) : (Math.random() < .012 ? .5 : 1), k = f*(S.dark ? S.sp ?? .0 : 1); spot.intensity = 11*k; spill.intensity = 1.7*k; }
  renderer.render(scene, camera);
}
buildShell(); buildEnd(); SLOTS.forEach(([s, z], k) => hang(s, z, k%5, k)); setLights(true); loop();
{ const g = $('palms').getContext('2d'), im = handTex().userData.canvas; for (const s of [-1, 1]){ g.save(); g.translate(300+s*138, 330); g.rotate(-s*.28); g.scale(-s*1.5, 1.6); g.drawImage(im, -128, -170); g.restore(); } g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(205,14,10,.8)'; g.fillRect(0, 0, 600, 640); }
window.__game = { P, get S(){ return S; }, get cur(){ return cur; }, get open(){ return open; }, get lit(){ return lit; } };
