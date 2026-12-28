/* =====================================================================
   YEGFEST · 3D Türkiye haritası (Three.js)
   - Sade kabartma Türkiye; bölgeler açık renk alanlar olarak boyanır
   - Her YEG düz bir nokta (renk: bölge / içerik aşaması)
   - Ankara'daki festivale akan yaylar, seçim, filtre, odaklanma
===================================================================== */
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/addons/OrbitControls.js';

const K = Math.cos(39 * Math.PI / 180), S = 1.0, X0 = 35.3, Z0 = 38.9, KAL = 0.42;
export const izd = (lon, lat) => new THREE.Vector3((lon - X0) * K * S, 0, -(lat - Z0) * S);

function isik() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const YAY = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uRenk; uniform float uZaman; uniform float uOfs; uniform float uIlerleme; uniform float uSeffaf; varying vec2 vUv;
    void main(){ if(vUv.x > uIlerleme) discard; float d = fract(vUv.x - uZaman*.25 - uOfs); float p = smoothstep(.75, 1., d);
      gl_FragColor = vec4(uRenk, (.3 + p*.6) * uSeffaf); }`
};

export class Turkiye {
  constructor(kap, o = {}) {
    this.o = Object.assign({ veri: null, yegler: [], renkMod: 'bolge', bolgeRenk: {}, asamaRenk: [], onSec: null, onHover: null, akis: false, etiket: true }, o);
    this.kok = document.createElement('div'); this.kok.className = 'tr3-kok'; this.kok.style.cssText = 'position:absolute;inset:0';
    kap.appendChild(this.kok);
    this.saat = new THREE.Clock(); this.zaman = 0; this.efekt = []; this.filtreF = null; this.secili = null;
    this.kur();
  }
  kur() {
    const rd = this.rd = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    rd.setPixelRatio(Math.min(devicePixelRatio, 2)); rd.outputColorSpace = THREE.SRGBColorSpace;
    rd.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:pan-y';
    this.kok.appendChild(rd.domElement);
    const sc = this.sahne = new THREE.Scene();
    this.kam = new THREE.PerspectiveCamera(36, 1, 0.1, 200); this.kam.position.set(0, 26, 2);
    const k = this.kontrol = new OrbitControls(this.kam, rd.domElement);
    k.enableDamping = true; k.dampingFactor = 0.08; k.minDistance = 4; k.maxDistance = 30; k.maxPolarAngle = 1.2; k.minPolarAngle = 0.15;
    k.target.set(0, 0, 0.6); k.enablePan = true; k.screenSpacePanning = false; k.minAzimuthAngle = -0.9; k.maxAzimuthAngle = 0.9;
    k.addEventListener('start', () => { this.kamHedef = null; this.genelde = false; });
    this.dokuIsik = isik();

    sc.add(new THREE.HemisphereLight(0xffffff, 0x3b4c66, 1.1));
    const g = new THREE.DirectionalLight(0xfff3dc, 1.4); g.position.set(-6, 14, 8); sc.add(g);

    this.grup = new THREE.Group(); sc.add(this.grup);
    this.harita(); this.pinler(); this.ankaraKur(); this.yaylar();

    this.etiketKat = document.createElement('div'); this.etiketKat.className = 'tr3-etiketler'; this.kok.appendChild(this.etiketKat);
    this.ipucu = document.createElement('div'); this.ipucu.className = 'tr3-ipucu'; this.kok.appendChild(this.ipucu);

    this.ray = new THREE.Raycaster(); this.fare = new THREE.Vector2();
    const el = rd.domElement; let bas = null;
    el.addEventListener('pointerdown', e => bas = [e.clientX, e.clientY]);
    el.addEventListener('pointerup', e => { if (bas && Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) < 6) { const id = this.bul(e); if (id) this.o.onSec?.(id); } bas = null; });
    el.addEventListener('pointermove', e => { if (bas && e.buttons) { this.ipucu.classList.remove('on'); return; } this.uzerinde(e); });
    el.addEventListener('pointerleave', () => { this.ipucu.classList.remove('on'); this.uzerindeId = null; });

    this.ro = new ResizeObserver(() => this.boyut()); this.ro.observe(this.kok);
    this.io = new IntersectionObserver(e => { this.gorunur = e[0].isIntersecting; if (this.gorunur) this.baslat(); }); this.io.observe(this.kok);
    this.boyut(); this.baslat();
    // açılış uçuşu
    this.genel();
  }

  harita() {
    const v = this.o.veri, sekiller = v.sinir.map(p => { const s = new THREE.Shape(); p.forEach(([lon, lat], i) => { const q = izd(lon, lat); i ? s.lineTo(q.x, -q.z) : s.moveTo(q.x, -q.z); }); return s; });
    const geo = new THREE.ExtrudeGeometry(sekiller, { depth: KAL, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    this.zeminDoku = { bolge: this.bolgeDokusu(.70), asama: this.bolgeDokusu(1) };
    this.ustMat = new THREE.MeshBasicMaterial({ map: this.zeminDoku.bolge });
    this.grup.add(new THREE.Mesh(geo, [this.ustMat, new THREE.MeshBasicMaterial({ color: 0x8FA3BA })]));
    // yumuşak gölge
    const gol = new THREE.Mesh(new THREE.PlaneGeometry(21, 10), new THREE.MeshBasicMaterial({ map: this.dokuIsik, color: 0x14263F, transparent: true, opacity: .16, depthWrite: false }));
    gol.rotation.x = -Math.PI / 2; gol.position.set(0.1, -0.01, 0.6); this.grup.add(gol);
  }
  /* Bölgeleri düz, açık renk alanlar olarak boyar; aralarına ince beyaz sınır çizer.
     sade = 0 tam bölge rengi, 1 tamamen nötr zemin */
  bolgeDokusu(sade) {
    const v = this.o.veri, W = 900, H = 400, x0 = -8, y0 = -3.6, gw = 16, gh = 7.2, hucre = .25;
    if (!this.bolgeIzgara) {
      const kova = new Map(), N = v.bolgeler.length, iz = this.bolgeIzgara = new Uint8Array(W * H);
      for (let i = 0; i < v.nokta.length; i += 3) { const q = izd(v.nokta[i], v.nokta[i + 1]), k = Math.floor(q.x / hucre) + ',' + Math.floor(-q.z / hucre); (kova.get(k) || kova.set(k, []).get(k)).push([q.x, -q.z, v.nokta[i + 2]]); }
      const komsu = new Map(), yakin = (a, b) => { const k = a + ',' + b; if (!komsu.has(k)) { const l = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) l.push(...(kova.get((a + i) + ',' + (b + j)) || [])); komsu.set(k, l); } return komsu.get(k); };
      const oy = new Float32Array(N);
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const x = x0 + (px + .5) / W * gw, y = y0 + (1 - (py + .5) / H) * gh; oy.fill(0);
        for (const n of yakin(Math.floor(x / hucre), Math.floor(y / hucre))) oy[n[2]] += Math.exp(-((n[0] - x) ** 2 + (n[1] - y) ** 2) * 60);
        let en = 0; for (let b = 1; b < N; b++) if (oy[b] > oy[en]) en = b;
        iz[py * W + px] = oy[en] > 0 ? en : 255;
      }
    }
    const iz = this.bolgeIzgara, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
    const acik = new THREE.Color('#F4F0E6'), renk = v.bolgeler.map(b => { const r = new THREE.Color(this.o.bolgeRenk[b] || '#888').convertLinearToSRGB(), a = acik.clone().convertLinearToSRGB(); return r.lerp(a, sade); }), notr = acik.clone().convertLinearToSRGB();
    for (let i = 0; i < iz.length; i++) {
      const b = iz[i], sinir = b !== 255 && [1, W, W + 1, 2, 2 * W].some(d => i + d < iz.length && iz[i + d] !== b && iz[i + d] !== 255), r = b === 255 ? notr : renk[b];
      const ton = sinir ? (sade < 1 ? [1, 1, 1] : [.84, .82, .77]) : [r.r, r.g, r.b];
      im.data[i * 4] = ton[0] * 255; im.data[i * 4 + 1] = ton[1] * 255; im.data[i * 4 + 2] = ton[2] * 255; im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const d = new THREE.CanvasTexture(c); d.colorSpace = THREE.SRGBColorSpace; d.anisotropy = 8; d.repeat.set(1 / gw, 1 / gh); d.offset.set(-x0 / gw, -y0 / gh); return d;
  }
  /* Üst üste binen noktaları birbirinden hafifçe uzaklaştırır (kıyının dışına taşırmadan).
     Gerçek kayıtlar en fazla ~12 km, temsilî kayıtlar biraz daha fazla oynar. */
  aralikla() {
    const v = this.o.veri, L = this.pin, ara = .36, ilk = L.map(p => p.p.clone());
    const kara = this.karaN ??= (() => { const a = []; for (let i = 0; i < v.nokta.length; i += 3) { const q = izd(v.nokta[i], v.nokta[i + 1]); a.push([q.x, q.z]); } return a; })();
    const karada = (x, z) => kara.some(n => (n[0] - x) ** 2 + (n[1] - z) ** 2 < .012);
    for (let tur = 0; tur < 40; tur++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; let dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = Math.hypot(dx, dz); if (d >= ara) continue;
      if (d < 1e-4) { dx = Math.cos(i * 2.4); dz = Math.sin(i * 2.4); d = 1; }
      const it = Math.min(.05, (ara - Math.min(d, ara)) / 2 + .002);
      [[i, -1], [j, 1]].forEach(([k, yon]) => {
        const p = L[k]; if (p.y.pilot) return;
        const x = p.p.x + dx / d * it * yon, z = p.p.z + dz / d * it * yon, sinir = p.y.temsili ? .45 : .11;
        if (Math.hypot(x - ilk[k].x, z - ilk[k].z) <= sinir && karada(x, z)) { p.p.x = x; p.p.z = z; }
      });
    }
  }
  pinler() {
    const l = this.o.yegler, n = l.length;
    const halka = new THREE.CylinderGeometry(0.125, 0.125, 0.02, 28), ic = new THREE.CylinderGeometry(0.095, 0.095, 0.03, 28);
    this.sutun = new THREE.InstancedMesh(halka, new THREE.MeshBasicMaterial(), n); // beyaz çerçeve
    this.bas = new THREE.InstancedMesh(ic, new THREE.MeshBasicMaterial(), n);     // renkli nokta
    this.sutun.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sutun.frustumCulled = this.bas.frustumCulled = false;
    this.grup.add(this.sutun, this.bas);
    this.pin = l.map((y, i) => ({ y, i, p: izd(y.lon, y.lat).setY(KAL + 0.02), simdi: 0, gecikme: 0.2 + i * 0.003, olcek: 1, gorunur: true }));
    this.aralikla(); this.renkle();
  }
  renkle() {
    const c = new THREE.Color();
    this.pin.forEach(p => {
      const y = p.y;
      if (y.pilot) c.set('#E3B341');
      else if (this.o.renkMod === 'asama') c.set(this.o.asamaRenk[y.asama] || '#999');
      else c.set(this.o.bolgeRenk[y.bolge] || '#999');
      if (!p.gorunur) c.set('#C9C5BA');
      this.sutun.setColorAt(p.i, y.pilot ? new THREE.Color('#1F3A5F') : new THREE.Color('#ffffff')); this.bas.setColorAt(p.i, c);
    });
    this.sutun.instanceColor.needsUpdate = true; this.bas.instanceColor.needsUpdate = true;
  }
  ankaraKur() {
    const p = izd(...(this.o.ankara || [32.85, 39.93])).setY(KAL + 0.02), g = new THREE.Group(); g.position.copy(p);
    const disk = (r, y, renk) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .03, 36), new THREE.MeshBasicMaterial({ color: renk })); m.position.y = y; g.add(m); };
    disk(.24, .02, 0xffffff); disk(.2, .035, 0x1F3A5F); disk(.08, .05, 0xE3B341);
    this.grup.add(g); this.ankara = { g, p };
  }
  yaylar() {
    this.yayGrup = new THREE.Group(); this.grup.add(this.yayGrup); this.yayL = [];
    const hedef = this.ankara.p.clone().setY(KAL + .06);
    this.pin.forEach((p, i) => {
      const a = p.p.clone().setY(KAL + .05), m = a.clone().lerp(hedef, .5); m.y += 0.3 + a.distanceTo(hedef) * 0.28;
      const egri = new THREE.QuadraticBezierCurve3(a, m, hedef);
      const mat = new THREE.ShaderMaterial({ ...YAY, uniforms: { uRenk: { value: new THREE.Color(p.y.pilot ? '#C9A227' : this.o.bolgeRenk[p.y.bolge]) }, uZaman: { value: 0 }, uOfs: { value: Math.random() }, uIlerleme: { value: 0 }, uSeffaf: { value: p.y.pilot ? 1 : .4 } }, transparent: true, depthWrite: false });
      const t = new THREE.Mesh(new THREE.TubeGeometry(egri, 32, p.y.pilot ? 0.022 : 0.012, 4), mat);
      this.yayGrup.add(t); this.yayL.push({ t, mat, p, gecikme: i * 0.008 });
    });
    this.yayGrup.visible = this.o.akis;
  }

  /* ---------- API ---------- */
  akis(acik) { this.o.akis = acik; this.yayGrup.visible = acik; if (acik) { this.akisT0 = this.zaman; this.yayL.forEach(y => y.mat.uniforms.uIlerleme.value = 0); } }
  renkModu(m) { this.o.renkMod = m; this.ustMat.map = this.zeminDoku[m] || this.zeminDoku.bolge; this.renkle(); }
  filtre(f) { this.filtreF = f; this.pin.forEach(p => p.gorunur = !f || f(p.y)); this.renkle(); this.yayL.forEach(y => y.t.visible = y.p.gorunur); }
  sec(id) { this.secili = id; const p = this.pin.find(x => x.y.id === id); if (p) { p.olcek = 1.6; this.ping(id); } }
  odak(id, uzak = 5.5) {
    const p = this.pin.find(x => x.y.id === id); if (!p) return;
    this.genelde = false; this.kamHedef = { poz: new THREE.Vector3(p.p.x, uzak * 1.35, p.p.z + uzak * 0.6), bak: p.p.clone(), hiz: 2 };
  }
  bakis(px, py, pz, bx, by, bz, hiz = 1.4) { this.genelde = false; this.kamHedef = { poz: new THREE.Vector3(px, py, pz), bak: new THREE.Vector3(bx, by, bz), hiz }; }
  /* Türkiye'nin tamamını, ekran oranı ne olursa olsun kadraja sığdırır */
  genelPoz() { const f = Math.tan(this.kam.fov * Math.PI / 360), d = Math.max(8.1 / (f * this.kam.aspect), 4.6 / f); return new THREE.Vector3(0, d * .93, d * .37 + .1); }
  genel() { this.genelde = true; this.kamHedef = { poz: this.genelPoz(), bak: new THREE.Vector3(0, 0, .1), hiz: 2 }; }
  ping(id) {
    const p = this.pin.find(x => x.y.id === id); if (!p) return;
    const h = new THREE.Mesh(new THREE.RingGeometry(.1, .14, 40), new THREE.MeshBasicMaterial({ color: 0x1F3A5F, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    h.rotation.x = -Math.PI / 2; h.position.copy(p.p).setY(KAL + .07); this.grup.add(h); this.efekt.push({ m: h, t0: this.zaman });
  }
  yegleriGuncelle(l) {
    this.grup.remove(this.sutun, this.bas, this.yayGrup);
    this.o.yegler = l; this.pinler(); this.yaylar(); if (this.filtreF) this.filtre(this.filtreF);
  }

  bul(e) {
    const r = this.rd.domElement.getBoundingClientRect();
    this.fare.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.fare, this.kam);
    const h = this.ray.intersectObjects([this.bas, this.sutun], false)[0];
    if (h && h.instanceId != null) { const p = this.pin[h.instanceId]; return p.gorunur ? p.y.id : null; }
    // yakın pin (dokunmatik için tolerans)
    let en = null, ed = 22; const v = new THREE.Vector3();
    this.pin.forEach(p => { if (!p.gorunur) return; v.copy(p.p).project(this.kam); const x = (v.x * .5 + .5) * r.width, y = (-v.y * .5 + .5) * r.height; const d = Math.hypot(x - (e.clientX - r.left), y - (e.clientY - r.top)); if (d < ed) { ed = d; en = p; } });
    return en?.y.id;
  }
  uzerinde(e) {
    const id = this.bul(e); this.uzerindeId = id; this.rd.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (!id) { this.ipucu.classList.remove('on'); return; }
    const y = this.pin.find(p => p.y.id === id).y, r = this.kok.getBoundingClientRect();
    this.ipucu.innerHTML = this.o.ipucuHTML ? this.o.ipucuHTML(y) : esc(y.ad);
    this.ipucu.style.left = (e.clientX - r.left) + 'px'; this.ipucu.style.top = (e.clientY - r.top) + 'px'; this.ipucu.classList.add('on');
  }

  boyut() { const w = this.kok.clientWidth || 1, h = this.kok.clientHeight || 1; this.rd.setSize(w, h, false); this.kam.aspect = w / h; this.kam.fov = w / h < 1 ? 52 : 36; this.kam.updateProjectionMatrix(); if (this.genelde) this.genel(); }
  baslat() { if (this.raf || this.yok) return; this.saat.getDelta(); const d = () => { this.raf = requestAnimationFrame(d); this.kare(); }; this.raf = requestAnimationFrame(d); }
  durdur() { cancelAnimationFrame(this.raf); this.raf = null; }
  tasi(kap) { if (this.kok.parentNode !== kap) kap.appendChild(this.kok); this.boyut(); this.io.unobserve(this.kok); this.io.observe(this.kok); this.baslat(); }
  kare() {
    if (!this.kok.isConnected) { this.durdur(); return; }
    if (this.gorunur === false || document.hidden) return;
    const dt = Math.min(this.saat.getDelta(), .05); this.zaman += dt; const z = this.zaman;
    if (this.kamHedef) {
      const k = 1 - Math.exp(-dt * this.kamHedef.hiz);
      this.kam.position.lerp(this.kamHedef.poz, k); this.kontrol.target.lerp(this.kamHedef.bak, k);
      if (this.kam.position.distanceTo(this.kamHedef.poz) < .02) this.kamHedef = null;
    }
    this.kontrol.update();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pz = new THREE.Vector3();
    this.pin.forEach(p => {
      const uz = p.y.id === this.uzerindeId, sec = p.y.id === this.secili;
      const hedef = z > p.gecikme ? (p.gorunur ? 1 : .5) * (p.y.pilot ? 1.5 : 1) * (uz || sec ? (p.y.pilot ? 1.12 : 1.4) : 1) : 0.001;
      p.simdi += (hedef - p.simdi) * (1 - Math.exp(-dt * 9)); p.olcek += (1 - p.olcek) * (1 - Math.exp(-dt * 3));
      const o = Math.max(p.simdi * p.olcek, .001); s.set(o, 1, o); pz.copy(p.p); if (uz || sec || p.y.pilot) pz.y += .03;
      m.compose(pz, q, s); this.sutun.setMatrixAt(p.i, m); pz.y += .012; m.compose(pz, q, s); this.bas.setMatrixAt(p.i, m);
    });
    this.sutun.instanceMatrix.needsUpdate = true; this.bas.instanceMatrix.needsUpdate = true;
    if (this.yayGrup.visible) this.yayL.forEach(y => { const t = Math.max(0, Math.min(1, (z - (this.akisT0 || 0) - y.gecikme) / 1.4)); y.mat.uniforms.uIlerleme.value = 1 - Math.pow(1 - t, 3); y.mat.uniforms.uZaman.value = z; });
    this.efekt = this.efekt.filter(e => { const p = (z - e.t0) / 1.2; if (p >= 1) { this.grup.remove(e.m); e.m.geometry.dispose(); return false; } e.m.scale.setScalar(1 + p * 6); e.m.material.opacity = 1 - p; return true; });
    this.rd.render(this.sahne, this.kam);
    this.etiketCiz();
  }
  etiketCiz() {
    if (!this.o.etiket) { if (this.etiketEl?.size) { this.etiketKat.innerHTML = ''; this.etiketEl.clear(); } return; }
    this.etiketEl ??= new Map();
    const ids = new Set(this.pin.filter(p => p.y.pilot && p.gorunur).map(p => p.y.id)); if (this.secili) ids.add(this.secili); ids.add('__ankara');
    const r = this.kok.getBoundingClientRect(), v = new THREE.Vector3();
    this.etiketEl.forEach((el, id) => { if (!ids.has(id)) { el.remove(); this.etiketEl.delete(id); } });
    ids.forEach(id => {
      let el = this.etiketEl.get(id), konum;
      if (id === '__ankara') { konum = this.ankara.p.clone(); }
      else { const p = this.pin.find(x => x.y.id === id); if (!p) return; konum = p.p.clone(); }
      if (!el) { el = document.createElement('div'); el.className = 'tr3-etiket' + (id === '__ankara' ? ' ankara' : ''); el.textContent = id === '__ankara' ? 'YEGFEST · Ankara' : this.pin.find(x => x.y.id === id).y.ad; this.etiketKat.appendChild(el); this.etiketEl.set(id, el); }
      v.copy(konum).project(this.kam);
      el.style.transform = `translate(${(v.x * .5 + .5) * r.width}px,${(-v.y * .5 + .5) * r.height}px) ${id === '__ankara' ? 'translate(16px,-50%)' : 'translate(-50%,calc(-100% - 13px))'}`;
      el.style.opacity = v.z < 1 ? 1 : 0;
    });
  }
  yokEt() { this.yok = true; this.durdur(); this.ro.disconnect(); this.io.disconnect(); this.kontrol.dispose(); this.rd.dispose(); this.kok.remove(); }
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
