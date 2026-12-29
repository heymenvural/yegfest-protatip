/* =====================================================================
   YEGFEST · 3D Festival salonu (Three.js)
   - 7 bölge alanında 152 YEG stantı (InstancedMesh), pilot meydanında
     3 ayrıntılı pilot stant (QR panosu okutulabilir)
   - Sahne + LED ekran, bilgi masası, tadım alanı, gezinen ziyaretçiler
   - Stant seçimi, kameranın stanta uçuşu, sinematik tur, yerleşim güncelleme
   - Şenlik: kapıdan açılış, halay ekibi, kilimler, ip ışıklar, akşam modu ve havai fişek
===================================================================== */
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/addons/OrbitControls.js';

const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .78, metalness: .02, ...o });

function tuval(w, h, ciz) { const c = document.createElement('canvas'); c.width = w; c.height = h; ciz(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function yazi(x, metin, px, ag, y, w, renk = '#fff', hiza = 'center') { x.fillStyle = renk; x.textAlign = hiza; x.textBaseline = 'middle'; x.font = `${ag} ${px}px ${FONT}`; x.fillText(metin, hiza === 'center' ? w / 2 : 30, y, w - 40); }
function svgResim(svg) { return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); let x = svg.replace(/width="[^"]*"/, 'width="512"').replace(/height="[^"]*"/, 'height="512"'); if (!/xmlns=/.test(x)) x = x.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x); }); }

const BOLGE_SIMGE = { 'Marmara': '🌻', 'Ege': '🍇', 'Akdeniz': '🍊', 'İç Anadolu': '🌾', 'Karadeniz': '🍵', 'Doğu Anadolu': '🍯', 'Güneydoğu Anadolu': '🌶️' };
const yumusak = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const zipla = p => p >= 1 ? 1 : 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2); // hafif taşarak oturur
const etiketci = (w, h, ciz) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tuval(w, h, ciz), transparent: true, depthWrite: false, fog: false }));
/* Kilim: baklava ve basamak motifli, tekrar eden doku */
function kilim(zemin, motif, ic, tekrar) {
  const t = tuval(128, 128, x => {
    x.fillStyle = zemin; x.fillRect(0, 0, 128, 128);
    const bak = (r, c) => { x.fillStyle = c; for (let i = -r; i <= r; i += 8) { const w = r - Math.abs(i) + 4; x.fillRect(64 - w, 60 + i, w * 2, 8); } };
    bak(52, motif); bak(36, zemin); bak(24, ic); bak(8, zemin);
    x.fillStyle = ic; [[0, 0], [112, 0], [0, 112], [112, 112]].forEach(([a, b]) => x.fillRect(a, b, 16, 16));
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...tekrar); return t;
}

export class Fuar {
  constructor(kap, o = {}) {
    this.o = Object.assign({ plan: null, ilce: {}, qr: {}, slotYeg: () => null, bolgeRenk: {}, onSlot: null, onPilot: null, onKamera: null, insan: 150, zoom: true }, o);
    this.kok = document.createElement('div'); this.kok.className = 'fuar-kok'; this.kok.style.cssText = 'position:absolute;inset:0;overflow:hidden';
    kap.appendChild(this.kok);
    this.saat = new THREE.Clock(); this.zaman = 0; this.anim = [];
    this.kur();
  }
  kur() {
    const rd = this.rd = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    rd.setPixelRatio(Math.min(devicePixelRatio, 2)); rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFSoftShadowMap;
    rd.outputColorSpace = THREE.SRGBColorSpace; rd.toneMapping = THREE.NoToneMapping;
    rd.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:pan-y';
    this.kok.appendChild(rd.domElement);
    const s = this.sahne = new THREE.Scene(); s.fog = new THREE.Fog(0xE6ECF2, 130, 280);
    this.kam = new THREE.PerspectiveCamera(40, 1, .5, 400); this.kam.position.set(-3, 80, 70);
    const k = this.kontrol = new OrbitControls(this.kam, rd.domElement);
    k.enableDamping = true; k.dampingFactor = .07; k.maxPolarAngle = 1.36; k.minPolarAngle = .2; k.minDistance = 6; k.maxDistance = 130; k.target.set(-3, 0, -2); k.enableZoom = this.o.zoom;
    k.addEventListener('start', () => { this.turDur(); this.kamHedef = null; this.genelde = false; });

    this.gok = new THREE.HemisphereLight(0xffffff, 0xE9E2D2, 2.1); s.add(this.gok);
    const g = this.gunes = new THREE.DirectionalLight(0xFFF8EC, 1.25); g.position.set(18, 70, 26); g.castShadow = true; g.shadow.mapSize.set(2048, 2048);
    Object.assign(g.shadow.camera, { left: -62, right: 62, top: 45, bottom: -45, near: 1, far: 160 }); g.shadow.bias = -.0005; g.shadow.normalBias = .03; s.add(g);
    this.zemin(); this.alanlar(); this.stantlar(); this.pilotlar(); this.sahneKur(); this.donatilar(); this.insanlar(); this.senlik();

    this.etiketKat = document.createElement('div'); this.etiketKat.className = 'fuar-etiketler'; this.kok.appendChild(this.etiketKat);
    this.ipucu = document.createElement('div'); this.ipucu.className = 'fuar-ipucu'; this.kok.appendChild(this.ipucu);
    this.ray = new THREE.Raycaster(); this.fare = new THREE.Vector2();
    const el = rd.domElement; let bas = null;
    el.addEventListener('pointerdown', e => bas = [e.clientX, e.clientY]);
    el.addEventListener('pointerup', e => { if (bas && Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) < 6) this.tikla(e); bas = null; });
    el.addEventListener('pointermove', e => { if (bas && e.buttons) { this.ipucu.classList.remove('on'); return; } this.uzerinde(e); });
    el.addEventListener('pointerleave', () => { this.ipucu.classList.remove('on'); this.hover(-1); });
    this.ro = new ResizeObserver(() => this.boyut()); this.ro.observe(this.kok); this.genelde = true;
    this.io = new IntersectionObserver(e => { this.gorunur = e[0].isIntersecting; if (this.gorunur) this.baslat(); }); this.io.observe(this.kok);
    this.boyut(); this.baslat();
  }

  /* ---------- Yapı ---------- */
  zemin() {
    const { x0, x1, z0, z1 } = this.o.plan.sinir, w = x1 - x0 + 6, d = z1 - z0 + 6, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    this.merkez = new THREE.Vector3(cx, 0, cz);
    const z = new THREE.Mesh(new THREE.BoxGeometry(w, .4, d), M(0xF3EFE6)); z.position.set(cx, -.2, cz); z.receiveShadow = true; this.sahne.add(z);
    const kenar = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, .3, d + 1.4), M(0x1F3A5F)); kenar.position.set(cx, -.45, cz); this.sahne.add(kenar);
    // koridor şeridi
    const kor = new THREE.Mesh(new THREE.PlaneGeometry(w - 6, 8.6), M(0xE9E2D3)); kor.rotation.x = -Math.PI / 2; kor.position.set(cx, .01, -7); kor.receiveShadow = true; this.sahne.add(kor);
    // arka duvar + dev yazı
    const duvar = new THREE.Mesh(new THREE.BoxGeometry(w, 9, .5), M(0x18304F)); duvar.position.set(cx, 4.5, z0 - 3); duvar.receiveShadow = true; this.sahne.add(duvar);
    const yaz = new THREE.Mesh(new THREE.PlaneGeometry(40, 8), new THREE.MeshBasicMaterial({ transparent: true, map: tuval(1600, 320, (x, W, H) => {
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 200px ${FONT}`; const a = x.measureText('YEG').width, b = x.measureText('FEST').width, s0 = W / 2 - (a + b) / 2;
      x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText('YEG', s0, 130); x.fillStyle = '#E3B341'; x.fillText('FEST', s0 + a, 130);
      x.textAlign = 'center'; x.font = `italic 600 64px Fraunces, Georgia, serif`; x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText('155 ilçe · tek çatı', W / 2, 265);
    }) }));
    yaz.position.set(cx, 5, z0 - 2.7); this.sahne.add(yaz);
  }
  alanlar() {
    this.o.plan.alanlar.forEach(a => {
      const c = new THREE.Color(a.renk);
      const hal = new THREE.Mesh(new THREE.PlaneGeometry(a.w, a.d), M(c.clone().lerp(new THREE.Color(0xF6F2EA), .8))); hal.rotation.x = -Math.PI / 2; hal.position.set(a.x + a.w / 2, .015, a.z + a.d / 2); hal.receiveShadow = true; this.sahne.add(hal);
      // alanın önünde zemine yazılı bölge adı
      const bant = new THREE.Mesh(new THREE.PlaneGeometry(a.w, 1.9), new THREE.MeshBasicMaterial({ map: tuval(1400, 148, (x, W, H) => { x.fillStyle = a.renk; x.fillRect(0, 0, W, H); yazi(x, a.bolge, 104, '800', H / 2 + 4, W); }) }));
      bant.rotation.x = -Math.PI / 2; bant.position.set(a.x + a.w / 2, .03, a.z + a.d + .95); this.sahne.add(bant);
    });
  }
  stantlar() {
    const sl = this.o.plan.slotlar, n = sl.length, W = 2.6, Dd = 2.3;
    const geo = {
      taban: new THREE.BoxGeometry(W, .06, Dd), arka: new THREE.BoxGeometry(W, 2.1, .07), yan: new THREE.BoxGeometry(.06, 2.1, Dd),
      fas: new THREE.BoxGeometry(W, .42, .09), tez: new THREE.BoxGeometry(W * .62, .9, .45), sec: new THREE.BoxGeometry(W, 2.6, Dd), urun: new THREE.BoxGeometry(.24, .2, .2)
    };
    const im = (g, m, c, golge = true) => { const x = new THREE.InstancedMesh(g, m, c); x.castShadow = golge; x.receiveShadow = true; this.sahne.add(x); return x; };
    this.ins = {
      taban: im(geo.taban, M(0xF6F1E4), n, false), arka: im(geo.arka, M(0xffffff), n), yan: im(geo.yan, M(0xffffff), n * 2),
      fas: im(geo.fas, M(0xffffff, { roughness: .5 }), n), tez: im(geo.tez, M(0xffffff), n), urun: im(geo.urun, M(0xffffff), n * 3),
      sec: im(geo.sec, new THREE.MeshBasicMaterial({ visible: false }), n, false)
    };
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), o = new THREE.Vector3();
    const koy = (mesh, i, sl, ox, oy, oz, f, dy) => {
      e.set(0, sl.yon === 1 ? 0 : Math.PI, 0); q.setFromEuler(e); s1.set(1, Math.max(f, .001), 1);
      o.set(ox, oy * f + dy, oz).applyQuaternion(q); p.set(sl.x, 0, sl.z).add(o); mt.compose(p, q, s1); mesh.setMatrixAt(i, mt);
    };
    /* f: yükselme oranı (0 yerde, 1 tam), dy: zıplama */
    this.stantKoy = (i, f = 1, dy = 0) => {
      const x = sl[i];
      koy(this.ins.taban, i, x, 0, .03, 0, 1, 0); koy(this.ins.arka, i, x, 0, 1.05, -Dd / 2, f, dy);
      koy(this.ins.yan, i * 2, x, -W / 2, 1.05, 0, f, dy); koy(this.ins.yan, i * 2 + 1, x, W / 2, 1.05, 0, f, dy);
      koy(this.ins.fas, i, x, 0, 2.3, Dd / 2 - .05, f, dy); koy(this.ins.tez, i, x, 0, .45, Dd / 2 - .5, f, dy);
      for (let u = 0; u < 3; u++) koy(this.ins.urun, i * 3 + u, x, -.45 + u * .45, 1.0, Dd / 2 - .5, f, dy * 1.5);
    };
    sl.forEach((x, i) => { this.stantKoy(i); koy(this.ins.sec, i, x, 0, 1.3, 0, 1, 0); });
    this.ins.sec.computeBoundingSphere();
    this.renkle();
  }
  renkle() {
    const c = new THREE.Color(), bos = new THREE.Color(0xD8D2C4);
    this.o.plan.slotlar.forEach((sl, i) => {
      const y = this.o.slotYeg(sl.id), r = new THREE.Color(this.o.bolgeRenk[sl.bolge]);
      c.copy(y ? r : bos); if (i === this.hoverI) c.lerp(new THREE.Color(0xffffff), .45); if (sl.id === this.seciliSlot) c.set(0xE3B341);
      this.ins.fas.setColorAt(i, c);
      this.ins.tez.setColorAt(i, y ? r.clone().lerp(new THREE.Color(0xffffff), .55) : bos);
      for (let u = 0; u < 3; u++) this.ins.urun.setColorAt(i * 3 + u, y ? r.clone().lerp(new THREE.Color(0xffffff), .15 + u * .15) : bos);
    });
    this.ins.fas.instanceColor.needsUpdate = true; this.ins.tez.instanceColor.needsUpdate = true; this.ins.urun.instanceColor.needsUpdate = true;
  }
  async pilotlar() {
    this.pilot = [];
    for (const p of this.o.plan.pilot) {
      const d = this.o.ilce[p.k], g = new THREE.Group(); g.position.set(p.x, 0, p.z); this.sahne.add(g);
      const W = 4.6, Dd = 3.6, c = new THREE.Color(d.c), c2 = new THREE.Color(d.c2);
      const taban = new THREE.Mesh(new THREE.BoxGeometry(W + .4, .12, Dd + .4), M(0xF4E7C4)); taban.position.y = .06; taban.receiveShadow = true;
      const arka = new THREE.Mesh(new THREE.BoxGeometry(W, 3.2, .12), new THREE.MeshStandardMaterial({ map: tuval(900, 640, (x, w, h) => {
        const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, d.c); gr.addColorStop(1, d.c2); x.fillStyle = gr; x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `800 30px ${FONT}`; x.textAlign = 'left'; x.fillText((d.il + ' · ' + d.bolge).toLocaleUpperCase('tr'), 50, h - 170);
        x.fillStyle = '#fff'; x.font = `italic 600 62px Fraunces, Georgia, serif`; x.fillText(d.tl, 50, h - 100, w - 100);
        x.font = `200px ${FONT}`; x.textAlign = 'right'; x.fillText(typeof d.art === 'string' && !d.art.startsWith('<') ? d.art : '', w - 40, 230);
      }), roughness: .6 }));
      arka.position.set(0, 1.6, -Dd / 2); arka.castShadow = arka.receiveShadow = true;
      const yanM = M(c2), yanL = new THREE.Mesh(new THREE.BoxGeometry(.1, 3.2, Dd), yanM); yanL.position.set(-W / 2, 1.6, 0); yanL.castShadow = true; const yanR = yanL.clone(); yanR.position.x = W / 2;
      const bas = new THREE.Mesh(new THREE.BoxGeometry(W + .3, .7, .14), [M(c), M(c), M(c), M(c), new THREE.MeshBasicMaterial({ map: tuval(900, 140, (x, w, h) => { x.fillStyle = d.c; x.fillRect(0, 0, w, h); yazi(x, d.name.toLocaleUpperCase('tr') + '  ·  YEG', 78, '800', h / 2, w); }) }), M(c)]);
      bas.position.set(0, 3.55, Dd / 2); bas.castShadow = true;
      const dir = new THREE.Mesh(new THREE.BoxGeometry(.12, 3.5, .12), M(0xE9E2D0)); dir.position.set(-W / 2 - .05, 1.75, Dd / 2); const dir2 = dir.clone(); dir2.position.x = W / 2 + .05;
      const tez = new THREE.Mesh(new THREE.BoxGeometry(W * .8, 1, .7), [M(0xFBF7EE), M(0xFBF7EE), M(0xE9E0CC), M(0xFBF7EE), new THREE.MeshStandardMaterial({ map: tuval(800, 180, (x, w, h) => { x.fillStyle = '#FBF7EE'; x.fillRect(0, 0, w, h); x.fillStyle = '#C9A227'; x.fillRect(0, 0, w, 16); yazi(x, d.chips[0].toLocaleUpperCase('tr'), 64, '800', h / 2 + 8, w, '#1F3A5F'); }) }), M(0xFBF7EE)]);
      tez.position.set(0, .5, Dd / 2 - .7); tez.castShadow = tez.receiveShadow = true;
      g.add(taban, arka, yanL, yanR, bas, dir, dir2, tez);
      // ürün emojileri
      d.prodE.forEach((em, j) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
        sp.position.set(-1.2 + j * 1.2, 1.38, Dd / 2 - .7); sp.scale.setScalar(.75); g.add(sp);
        if (em.startsWith('<svg')) svgResim(em).then(im => { if (im) sp.material.map = tuval(256, 256, x => x.drawImage(im, 16, 16, 224, 224)), sp.material.needsUpdate = true; });
        else { sp.material.map = tuval(256, 256, (x, w, h) => { x.font = `200px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(em, w / 2, h / 2 + 10); }); }
      });
      // QR panosu
      const qrMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const qr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.45, .06), [M(0xffffff), M(0xffffff), M(0xffffff), M(0xffffff), qrMat, M(0xffffff)]);
      qr.position.set(1.45, 2.05, Dd / 2 - .25); qr.rotation.y = -.25; qr.castShadow = true; g.add(qr);
      svgResim(this.o.qr[p.k]).then(im => { qrMat.map = tuval(300, 400, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); if (im) x.drawImage(im, 24, 24, 252, 252); yazi(x, 'OKUT · DİNLE', 34, '800', 330, w, '#1F3A5F'); }); qrMat.needsUpdate = true; });
      const qrHalka = new THREE.Mesh(new THREE.RingGeometry(.85, .95, 40), new THREE.MeshBasicMaterial({ color: 0xE3B341, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      qrHalka.position.copy(qr.position); qrHalka.position.z += .05; qrHalka.rotation.y = -.25; g.add(qrHalka);
      const sec = new THREE.Mesh(new THREE.BoxGeometry(W + .4, 4, Dd + .4), new THREE.MeshBasicMaterial({ visible: false })); sec.position.y = 2; sec.userData.pilot = p.k; g.add(sec);
      this.pilot.push({ ...p, g, qr, qrHalka, sec });
    }
  }
  sahneKur() {
    const sh = this.o.plan.sahne;
    const p = new THREE.Mesh(new THREE.BoxGeometry(sh.w, 1, sh.d), M(0x14263F)); p.position.set(sh.x, .5, sh.z); p.castShadow = p.receiveShadow = true; this.sahne.add(p);
    const c = document.createElement('canvas'); c.width = 1400; c.height = 300; this.led = c; this.ledT = new THREE.CanvasTexture(c); this.ledT.colorSpace = THREE.SRGBColorSpace;
    const ekran = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.8), new THREE.MeshBasicMaterial({ map: this.ledT, toneMapped: false })); ekran.position.set(sh.x, 3.9, sh.z - sh.d / 2 + .25); this.sahne.add(ekran);
    const cer = new THREE.Mesh(new THREE.BoxGeometry(13.5, 3.3, .25), M(0x0F1E33)); cer.position.set(sh.x, 3.9, sh.z - sh.d / 2 + .05); this.sahne.add(cer);
    this.ledCiz(0);
  }
  ledCiz(t) {
    const x = this.led.getContext('2d'), w = this.led.width, h = this.led.height, g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#14263F'); g.addColorStop(.5, '#1F3A5F'); g.addColorStop(1, '#14263F'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.font = `800 110px ${FONT}`; x.textBaseline = 'middle'; const m = 'YEGFEST  ·  155 ilçe · tek çatı  ·  QR okut, hikâyeyi dinle  ·  ', mw = x.measureText(m).width, of = (t * 60) % mw;
    x.fillStyle = '#E3B341'; for (let i = -1; i < 3; i++) x.fillText(m, i * mw - of, h / 2);
    x.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < h; y += 5) x.fillRect(0, y, w, 1.5); this.ledT.needsUpdate = true;
  }
  donatilar() {
    // bilgi masası
    const b = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.05, 32, 1, false, 0, Math.PI * 1.4), M(0x1F3A5F)); b.position.set(-12, .52, -7); b.castShadow = true; this.sahne.add(b);
    const bt = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, .1), new THREE.MeshBasicMaterial({ map: tuval(600, 130, (x, w, h) => { x.fillStyle = '#E3B341'; x.fillRect(0, 0, w, h); yazi(x, 'BİLGİ · PASAPORT', 62, '800', h / 2, w, '#14263F'); }) }));
    bt.position.set(-12, 2.2, -6); this.sahne.add(bt);
    // dinlenme alanı
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .08, 20), M(0xffffff)); t.position.set(-32 + i * 3.2 + (i % 2) * .6, .75, -7 + (i % 2 ? 1.6 : -1.6)); t.castShadow = true; this.sahne.add(t);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .72, 6), M(0x888888)); a.position.set(t.position.x, .36, t.position.z); this.sahne.add(a); }
    // tadım tezgâhları
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(4, .9, 1), M(0xA0784E)); m.position.set(22 + i * 5, .45, -7); m.castShadow = m.receiveShadow = true; this.sahne.add(m); }
    const tt = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, .1), new THREE.MeshBasicMaterial({ map: tuval(800, 120, (x, w, h) => { x.fillStyle = '#5E8C4A'; x.fillRect(0, 0, w, h); yazi(x, 'TADIM ALANI', 64, '800', h / 2, w); }) }));
    tt.position.set(29.5, 2.2, -6); this.sahne.add(tt);
  }
  insanlar() {
    const n = this.o.insan, { x0, x1 } = this.o.plan.sinir;
    this.alan = [[x0 + 3, x1 - 3, -10.5, -3.5], [1.5, 17, 10.5, 19.5], [-28.4, -24.6, -12, 25], [-5.2, -.9, -30, 25], [18.8, 23.2, -30, 25], [x0 + 3, x1 - 3, 30, 31.4]];
    const gov = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.2, .55, 4, 8), M(0xffffff), n), bas = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 10, 8), M(0xffffff), n);
    gov.castShadow = true; bas.castShadow = true; this.sahne.add(gov, bas); this.gov = gov; this.basM = bas;
    const renk = [0x1F3A5F, 0x4A6484, 0x7F93AE, 0xA8B6C7, 0xC9A227, 0x5B6B82, 0x8DA3BC, 0x33507A, 0xB9AE95], ten = [0xE8C5A0, 0xC99A72, 0x9C6B48, 0xF1D4B5];
    this.kisi = [];
    for (let i = 0; i < n; i++) {
      gov.setColorAt(i, new THREE.Color(renk[i % 9])); bas.setColorAt(i, new THREE.Color(ten[i % 4]));
      const a = Math.floor(Math.random() * this.alan.length), p = this.nokta(a);
      this.kisi.push({ p, a, yol: [], hiz: 1 + Math.random() * .8, bekle: Math.random() * 3, faz: Math.random() * 6, yon: 0, b: .85 + Math.random() * .3 });
    }
  }
  nokta(a) { const [x0, x1, z0, z1] = this.alan[a]; return new THREE.Vector3(x0 + Math.random() * (x1 - x0), 0, z0 + Math.random() * (z1 - z0)); }
  yolBul(k) {
    const yeni = Math.random() < .5 ? k.a : Math.floor(Math.random() * this.alan.length), h = this.nokta(yeni), y = [];
    if (yeni !== k.a) { const kz = -7 + (Math.random() - .5) * 6; y.push(new THREE.Vector3(Math.min(Math.max(k.p.x, this.alan[0][0]), this.alan[0][1]), 0, kz), new THREE.Vector3(h.x, 0, kz)); }
    y.push(h); k.yol = y; k.a = yeni;
  }

  /* ---------- Şenlik ---------- */
  senlik() {
    const P = this.o.plan, ekle = (m, x, y, z) => { m.position.set(x, y, z); this.sahne.add(m); return m; };
    // kilimler: koridor kenarları ve pilot meydanı
    const yer = (w, d, x, z, map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: .95 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return ekle(m, x, .022, z); };
    const kx = (P.sinir.x0 + P.sinir.x1) / 2, kw = P.sinir.x1 - P.sinir.x0;
    [-3.6, -9.6].forEach(z => yer(kw, 1.1, kx, z, kilim('#E9DFCB', '#A9503F', '#1F3A5F', [kw / 1.1, 1])));
    yer(20, 8.4, 9.2, 8.2, kilim('#B4604E', '#E7D3A6', '#27466F', [10, 4.2]));

    // bölge simgeleri: alanın boş ön köşesinde süzülür
    this.simge = P.alanlar.map((a, i) => {
      const s = etiketci(256, 256, x => { x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 128, 116, 0, 7); x.fill(); x.lineWidth = 14; x.strokeStyle = a.renk; x.stroke(); x.font = `130px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(BOLGE_SIMGE[a.bolge] || '★', 128, 138); });
      s.userData = { y: 2.9, faz: i * .9 }; s.scale.setScalar(3.2); return ekle(s, a.x + a.w - 2.1, 2.9, a.z + a.d - 1.2);
    });

    // giriş kapısı (yalnızca kamera alçaktayken görünür)
    const kapi = this.kapi = new THREE.Group(), km = c => new THREE.MeshStandardMaterial({ color: c, roughness: .7, transparent: true }), z = P.sinir.z1 + 3.2;
    [-8.4, 8.4].forEach(x => { const d = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8, 1.5), km(0x1F3A5F)); d.position.set(x, 4, 0); const b = new THREE.Mesh(new THREE.BoxGeometry(1.9, .5, 1.9), km(0xE3B341)); b.position.set(x, 8.2, 0); kapi.add(d, b); });
    const tab = new THREE.Mesh(new THREE.BoxGeometry(18.3, 3.2, .7), [km(0x1F3A5F), km(0x1F3A5F), km(0x1F3A5F), km(0x1F3A5F), new THREE.MeshBasicMaterial({ transparent: true, map: tuval(1400, 245, (x, w, h) => { x.fillStyle = '#1F3A5F'; x.fillRect(0, 0, w, h); x.fillStyle = '#E3B341'; x.fillRect(0, h - 12, w, 12); yazi(x, 'YEGFEST 2027', 118, '800', 92, w); yazi(x, 'Hoş geldiniz', 58, '600', 188, w, '#E3B341'); }) }), km(0x1F3A5F)]);
    tab.position.y = 7; kapi.add(tab); ekle(kapi, -3, 0, z);
    this.kapiMat = []; kapi.traverse(m => m.material && this.kapiMat.push(...[].concat(m.material)));

    // pilot meydanı üstünde ip ışıklar
    const [ax, bx, az, bz] = [-1.2, 19.6, 3.2, 13.6], nokta = [], cizgi = [];
    [[ax, az], [bx, az], [ax, bz], [bx, bz]].forEach(([x, y]) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 6.4, 8), M(0x1F3A5F)); d.castShadow = true; ekle(d, x, 3.2, y); });
    [[ax, az, bx, az], [ax, bz, bx, bz], [ax, az, ax, bz], [bx, az, bx, bz], [ax, az, bx, bz], [ax, bz, bx, az]].forEach(([x1, z1, x2, z2]) => {
      const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / .95); let once = null;
      for (let i = 0; i <= n; i++) { const k = i / n, v = new THREE.Vector3(x1 + (x2 - x1) * k, 6.3 - Math.sin(k * Math.PI) * 1.1, z1 + (z2 - z1) * k); if (once) cizgi.push(once, v); once = v; nokta.push(v); }
    });
    this.sahne.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cizgi), new THREE.LineBasicMaterial({ color: 0x6B7A8F })));
    const amp = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFD98A }), nokta.length), mt = new THREE.Matrix4(); nokta.forEach((v, i) => amp.setMatrixAt(i, mt.makeTranslation(v.x, v.y - .12, v.z))); this.sahne.add(amp);
    const isik = tuval(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    this.hale = new THREE.Points(new THREE.BufferGeometry().setFromPoints(nokta), new THREE.PointsMaterial({ map: isik, color: 0xFFC860, size: 1.7, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.sahne.add(this.hale);

    // akşam aydınlatması
    this.lamba = [[-38, -22], [-14, -22], [10, -22], [34, -22], [-38, 9], [-14, 9], [9.2, 9], [34, 9]].map(([x, z]) => { const p = new THREE.PointLight(0xFFC070, 0, 40, 1.6); p.visible = false; return ekle(p, x, 8, z); });
    this.aksam = 0; this.aksamHedef = 0;

    // halay ekibi
    const sh = P.sahne, G = new THREE.Group(); ekle(G, sh.x, 1, sh.z + .4); this.halay = { G, k: [], el: [] };
    const govG = new THREE.CylinderGeometry(.24, .42, 1.15, 12), kafG = new THREE.SphereGeometry(.24, 14, 10), elG = new THREE.CylinderGeometry(.06, .06, 1, 6); elG.rotateZ(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group(), gv = new THREE.Mesh(govG, M(i % 2 ? 0xB4543F : 0x27466F)), ks = new THREE.Mesh(new THREE.CylinderGeometry(.29, .32, .16, 12), M(0xE3B341)), kf = new THREE.Mesh(kafG, M([0xE8C5A0, 0xC99A72, 0xF1D4B5][i % 3])), fs = new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, .16, 12), M(i % 2 ? 0x27466F : 0xB4543F));
      gv.position.y = .6; ks.position.y = .72; kf.position.y = 1.4; fs.position.y = 1.62; gv.castShadow = true; g.add(gv, ks, kf, fs); G.add(g); this.halay.k.push(g);
      if (i) { const e = new THREE.Mesh(elG, M(0xF1E3CC)); G.add(e); this.halay.el.push(e); }
    }
    this.mendil = new THREE.Mesh(new THREE.PlaneGeometry(.55, .55), new THREE.MeshBasicMaterial({ color: 0xE8E2D4, side: THREE.DoubleSide })); G.add(this.mendil);
    // sahne önündeki seyirciler
    const ns = 27, renk = [0x1F3A5F, 0x5B6B82, 0xC9A227, 0x8DA3BC, 0xA9503F]; this.seyG = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.24, .6, 4, 8), M(0xffffff), ns); this.seyB = new THREE.InstancedMesh(new THREE.SphereGeometry(.2, 10, 8), M(0xffffff), ns); this.seyG.castShadow = true;
    this.sey = Array.from({ length: ns }, (_, i) => { this.seyG.setColorAt(i, new THREE.Color(renk[(i * 7) % 5])); this.seyB.setColorAt(i, new THREE.Color([0xE8C5A0, 0xC99A72, 0x9C6B48, 0xF1D4B5][i % 4])); return { x: sh.x - 6.4 + (i % 9) * 1.6 + (Math.floor(i / 9) % 2) * .8 - .4, z: 26.8 + Math.floor(i / 9) * .95, f: (i * 2.4) % 6 }; });
    this.sahne.add(this.seyG, this.seyB);
    // sahneden yükselen notalar
    this.nota = [0, 1, 2, 3].map(i => { const s = etiketci(128, 128, x => { x.font = `800 100px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = i % 2 ? '#C9A227' : '#2E78C7'; x.fillText(i % 2 ? '♪' : '♫', 64, 68); }); s.scale.setScalar(1.3); return ekle(s, sh.x, 5, sh.z); });

    // ziyaretçilerin üstünde beliren küçük balonlar
    this.balonDoku = ['📱 QR okuttu', '✓ Damga aldı', '🧺 Alışverişte', '😊 Tadımda'].map(m => tuval(420, 120, (x, w, h) => { x.fillStyle = '#fff'; x.strokeStyle = 'rgba(31,58,95,.25)'; x.lineWidth = 4; x.beginPath(); x.roundRect(6, 6, w - 12, h - 26, 44); x.fill(); x.stroke(); x.beginPath(); x.moveTo(w / 2 - 14, h - 22); x.lineTo(w / 2, h - 2); x.lineTo(w / 2 + 14, h - 22); x.fill(); yazi(x, m, 46, '800', 54, w, '#1F3A5F'); }));
    this.balon = Array.from({ length: 5 }, () => { const s = etiketci(4, 4, () => { }); s.material.map = this.balonDoku[0]; s.visible = false; this.sahne.add(s); return { s, t0: -99, k: null }; }); this.balonSon = 0;

    // havai fişek
    this.fisek = [0, 1, 2, 3, 4].map(() => { const n = 90, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ map: isik, size: 2.6, transparent: true, opacity: 0, depthWrite: false, fog: false })); p.frustumCulled = false; p.visible = false; this.sahne.add(p); return { p, n, v: Array.from({ length: n }, () => new THREE.Vector3()), t0: -99 }; }); this.fisekSon = 0;
  }
  senlikKare(z, dt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.simge.forEach(x => { x.position.y = x.userData.y + Math.sin(z * 1.1 + x.userData.faz) * .28; });
    // halay: sağa iki adım, sola bir adım; el ele
    const H = this.halay, yur = Math.sin(z * .55) * 1.6, tempo = z * 4.4;
    H.k.forEach((g, i) => { g.position.set((i - 3.5) * 1.15 + yur, Math.abs(Math.sin(tempo + i * .12)) * .22, Math.sin(z * 1.1 + i * .35) * .35); g.rotation.z = Math.sin(tempo / 2) * .1; });
    H.el.forEach((e, i) => { const a = H.k[i].position, b = H.k[i + 1].position; e.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .98 + Math.sin(tempo) * .06, (a.z + b.z) / 2); e.scale.x = .72; });
    const son = H.k[7].position; this.mendil.position.set(son.x + .55, son.y + 1.75 + Math.sin(tempo) * .15, son.z); this.mendil.rotation.set(Math.sin(tempo * 1.4) * .5, z * 3, Math.sin(tempo) * .5);
    this.sey.forEach((k, i) => { const y = Math.abs(Math.sin(tempo / 2 + k.f * .3)) * .1; q.setFromAxisAngle(up, Math.PI); p.set(k.x, .56 + y, k.z); this.seyG.setMatrixAt(i, m.compose(p, q, s)); p.y = 1.25 + y; this.seyB.setMatrixAt(i, m.compose(p, q, s)); });
    this.seyG.instanceMatrix.needsUpdate = this.seyB.instanceMatrix.needsUpdate = true;
    this.nota.forEach((n, i) => { const f = (z * .22 + i * .25) % 1, sh = this.o.plan.sahne; n.position.set(sh.x - 5 + i * 3.3 + Math.sin(f * 6 + i) * .6, 5.4 + f * 4.5, sh.z); n.material.opacity = Math.sin(f * Math.PI) * .9; });
    // balonlar: aynı anda en fazla birkaç tane
    if (z - this.balonSon > 1.5) { this.balonSon = z; const b = this.balon.find(x => z - x.t0 > 2.6), u = this.kisi.filter(k => k.bekle > .8 && !this.balon.some(x => x.k === k && z - x.t0 < 2.6)); if (b && u.length) { b.k = u[Math.floor(Math.random() * u.length)]; b.t0 = z; b.k.bekle = Math.max(b.k.bekle, 2.6); b.s.material.map = this.balonDoku[Math.floor(Math.random() * 4)]; } }
    const bo = Math.min(1.5, Math.max(.45, this.kam.position.distanceTo(this.kontrol.target) / 60));
    this.balon.forEach(b => { const f = (z - b.t0) / 2.6; b.s.visible = f < 1; if (f >= 1) return; const a = zipla(Math.min(1, f * 6)) * (f > .88 ? (1 - f) / .12 : 1); b.s.scale.set(4.6 * a * bo, 1.31 * a * bo, 1); b.s.position.set(b.k.p.x, 1.5 + 1.1 * bo + f * .4, b.k.p.z); });
    // kapı: kamera yükselince silinir
    const ko = this.turAcik ? 0 : Math.max(0, Math.min(1, (26 - this.kam.position.y) / 10, (this.kam.position.z - 34) / 4)); this.kapi.visible = ko > .01; this.kapiMat.forEach(x => x.opacity = ko);
    // gündüz / akşam geçişi
    if (Math.abs(this.aksamHedef - this.aksam) > .001) {
      const a = this.aksam += (this.aksamHedef - this.aksam) * (1 - Math.exp(-dt * 2.2)), k = (x, y) => x + (y - x) * a;
      this.gok.intensity = k(2.1, 1.25); this.gok.color.set(0xffffff).lerp(new THREE.Color(0xA9BBE8), a); this.gok.groundColor.set(0xE9E2D2).lerp(new THREE.Color(0x6A5A58), a);
      this.gunes.intensity = k(1.25, .3); this.gunes.color.set(0xFFF8EC).lerp(new THREE.Color(0x9DB6E8), a); this.lamba.forEach(l => { l.visible = a > .01; l.intensity = 200 * a; });
      this.sahne.fog.color.set(0xE6ECF2).lerp(new THREE.Color(0x16243D), a);
    }
    this.hale.material.opacity = this.aksam * (.75 + Math.sin(z * 2.2) * .12);
    // havai fişek yalnızca akşam
    if (this.aksamHedef && this.aksam > .7 && z - this.fisekSon > 1.3) { const f = this.fisek.find(x => z - x.t0 > 2.6); if (f) { this.fisekSon = z; f.t0 = z; f.o = new THREE.Vector3(-3 + (Math.random() - .5) * 84, 15 + Math.random() * 9, -44); f.p.material.color.set([0xE3B341, 0xFF8A6B, 0x8EC3F0, 0x9FE0A0, 0xE6A8F0][Math.floor(Math.random() * 5)]); const g = 6 + Math.random() * 3; f.v.forEach(v => v.randomDirection().multiplyScalar(g * (.75 + Math.random() * .25))); } }
    this.fisek.forEach(f => { const y = (z - f.t0) / 2.4; f.p.visible = y < 1; if (y >= 1) return; const e = 1 - Math.pow(1 - y, 3), po = f.p.geometry.attributes.position; f.v.forEach((v, i) => po.setXYZ(i, f.o.x + v.x * e, f.o.y + v.y * e - y * y * 3.5, f.o.z + v.z * e)); po.needsUpdate = true; f.p.material.opacity = Math.min(1, (1 - y) * 1.8) * this.aksam; });
    // stant hareketleri (yükselme ve dalga)
    if (this.oynak?.size) {
      this.oynak.forEach((o, i) => { const f = (z - o.t0) / o.sure; if (f < 0) return; if (f >= 1) { this.stantKoy(i); this.oynak.delete(i); return; } o.tip === 'kur' ? this.stantKoy(i, zipla(f)) : this.stantKoy(i, 1, Math.sin(f * Math.PI) * 1.1); });
      ['taban', 'arka', 'yan', 'fas', 'tez', 'urun'].forEach(a => this.ins[a].instanceMatrix.needsUpdate = true);
    }
  }
  /* Kapıdan girip salona yükselen açılış; stantlar arkadan öne sırayla kurulur */
  acilisBaslat() {
    this.genel(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const son = this.genelPoz(); this.kamHedef = null;
    this.acilis = { t0: this.zaman, sure: 6, yol: new THREE.CatmullRomCurve3([new THREE.Vector3(-3, 3.6, 62), new THREE.Vector3(-3, 3.2, 45), new THREE.Vector3(-3, 3.4, 29), new THREE.Vector3(-3, 17, 25), son]), bak: new THREE.CatmullRomCurve3([new THREE.Vector3(-3, 6.5, 20), new THREE.Vector3(-3, 4, 5), new THREE.Vector3(-3, 1, -8), new THREE.Vector3(-3, 0, -3.5)]) };
    this.oynak = new Map(); this.o.plan.slotlar.forEach((s, i) => { this.stantKoy(i, .001); this.oynak.set(i, { tip: 'kur', sure: .7, t0: this.zaman + 1.3 + (18 - s.z) * .035 + Math.abs(s.x + 3) * .014 }); });
    ['arka', 'yan', 'fas', 'tez', 'urun'].forEach(a => this.ins[a].instanceMatrix.needsUpdate = true);
  }
  /* Seçilen bölgenin stantları soldan sağa dalgalanır */
  dalga(b) { this.oynak ??= new Map(); this.o.plan.slotlar.forEach((s, i) => { if (s.bolge === b && !this.oynak.has(i)) this.oynak.set(i, { tip: 'dalga', sure: .6, t0: this.zaman + .7 + (s.x - this.o.plan.alanlar.find(a => a.bolge === b).x) * .05 }); }); }
  aksamModu(acik) { this.aksamHedef = acik ? 1 : 0; if (this.genelde) this.genel(); }

  /* ---------- Etkileşim ---------- */
  isin(e) {
    const r = this.rd.domElement.getBoundingClientRect();
    this.fare.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.fare, this.kam);
    const h = this.ray.intersectObjects([this.ins.sec, ...this.pilot.map(p => p.sec)], false)[0];
    if (!h) return null;
    if (h.object.userData.pilot) return { pilot: h.object.userData.pilot };
    return { i: h.instanceId, slot: this.o.plan.slotlar[h.instanceId] };
  }
  hover(i) { if (this.hoverI === i) return; this.hoverI = i; this.renkle(); }
  uzerinde(e) {
    const h = this.isin(e); this.rd.domElement.style.cursor = h ? 'pointer' : 'grab';
    this.hover(h?.slot ? h.i : -1);
    if (!h) { this.ipucu.classList.remove('on'); return; }
    const r = this.kok.getBoundingClientRect();
    this.ipucu.innerHTML = h.pilot ? `<b>${this.o.ilce[h.pilot].name}</b><span>Pilot stant · QR'ı okutabilirsiniz</span>` : (() => { const y = this.o.slotYeg(h.slot.id); return `<b>${y ? y.ad : 'Boş stant'}</b><span>${h.slot.id} · ${h.slot.bolge}${y?.il ? ' · ' + y.il : ''}</span>`; })();
    this.ipucu.style.left = (e.clientX - r.left) + 'px'; this.ipucu.style.top = (e.clientY - r.top) + 'px'; this.ipucu.classList.add('on');
  }
  tikla(e) {
    const h = this.isin(e); if (!h) return;
    if (h.pilot) { this.odakPilot(h.pilot); this.o.onPilot?.(h.pilot, e); }
    else { this.odakSlot(h.slot.id); this.o.onSlot?.(h.slot, e); }
  }
  odakSlot(id, uzak = 9) {
    const s = this.o.plan.slotlar.find(x => x.id === id); if (!s) return; this.turDur(); this.seciliSlot = id; this.renkle();
    this.kamHedef = { poz: new THREE.Vector3(s.x + 2, uzak * .7, s.z + s.yon * uzak), bak: new THREE.Vector3(s.x, 1, s.z), hiz: 2.2 };
  }
  odakPilot(k, yakin = false) {
    const p = this.pilot.find(x => x.k === k); if (!p) return; this.turDur(); this.seciliSlot = null; this.renkle();
    const kay = this.kam.aspect > 1.2 ? -1.1 : .55, geri = kay > 0 ? 2.6 : 0; // geniş ekranda bilgi kutusuna yer bırak, telefonda QR'ı ortala
    this.kamHedef = yakin ? { poz: new THREE.Vector3(p.x + .8 + kay, 2.7, p.z + 6.6 + geri), bak: new THREE.Vector3(p.x + .6 + kay, geri ? 1.1 : 1.9, p.z), hiz: 2.4 } : { poz: new THREE.Vector3(p.x + 1.5, 6.5, p.z + 11), bak: new THREE.Vector3(p.x, 1.6, p.z), hiz: 2.2 };
  }
  odakBolge(b) {
    const a = this.o.plan.alanlar.find(x => x.bolge === b); if (!a) return; this.turDur();
    this.dalga(b); const cx = a.x + a.w / 2, cz = a.z + a.d / 2; this.kamHedef = { poz: new THREE.Vector3(cx, 20, cz + 22), bak: new THREE.Vector3(cx, 0, cz), hiz: 2 };
  }
  odakNokta(x, z) { this.turDur(); this.kamHedef = { poz: new THREE.Vector3(x, 22, z + 24), bak: new THREE.Vector3(x, 0, z), hiz: 2 }; }
  /* Salonun tamamını düz karşıdan, ekran oranına göre kadraja sığdırır */
  genelPoz() {
    const f = Math.tan(this.kam.fov * Math.PI / 360), d = Math.min(125, Math.max(56 / (f * this.kam.aspect), 38 / f));
    return this.aksamHedef ? new THREE.Vector3(-3, d * .5, d * .84) : new THREE.Vector3(-3, d * .79, d * .62);
  }
  genelBak() { return this.aksamHedef ? new THREE.Vector3(-3, 4, 0) : new THREE.Vector3(-3, 0, -.5); }
  genel() { this.turDur(); this.genelde = true; this.seciliSlot = null; this.renkle(); this.kamHedef = { poz: this.genelPoz(), bak: this.genelBak(), hiz: 1.8 }; }
  tur() {
    this.turDur(); const V = (x, y, z) => new THREE.Vector3(x, y, z), sh = this.o.plan.sahne;
    const P = this.pilot.map(p => [V(p.x + 2, 5, p.z + 10), V(p.x, 1.5, p.z), this.o.ilce[p.k].name, this.o.ilce[p.k].tl]);
    const A = this.o.plan.alanlar.map(a => [V(a.x + a.w / 2 - 6, 11, a.z + a.d + 12), V(a.x + a.w / 2, 0, a.z + a.d / 2), a.bolge, this.o.plan.slotlar.filter(s => s.bolge === a.bolge).length + ' stant', a.bolge]);
    this.turL = [[this.genelPoz(), this.genelBak(), 'YEGFEST 2027', 'Durdurmak için salonu sürükleyin'], ...P, [V(sh.x - 4, 5.5, sh.z + 13), V(sh.x, 2.6, sh.z), 'Festival sahnesi', 'Halay ve yöresel gösteriler'], ...A];
    this.turAcik = true; this.turI = 0; this.turT = this.zaman - 10;
  }
  turDur() { if (this.turAcik) this.o.onTur?.(null); this.turAcik = false; this.genelde = false; this.acilis = null; }
  yerlesimGuncelle() { this.renkle(); }
  stantVurgula(id) {
    const s = this.o.plan.slotlar.find(x => x.id === id); if (!s) return;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 10, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xFFD45E, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    h.position.set(s.x, 5, s.z); this.sahne.add(h);
    this.anim.push({ t0: this.zaman, sure: 2.4, f: p => { h.material.opacity = Math.sin(p * Math.PI) * .4; if (p >= 1) { this.sahne.remove(h); h.geometry.dispose(); } } });
  }

  /* ---------- Döngü ---------- */
  boyut() { const w = this.kok.clientWidth || 1, h = this.kok.clientHeight || 1; this.rd.setSize(w, h, false); this.kam.aspect = w / h; this.kam.updateProjectionMatrix(); if (this.genelde) this.kamHedef = { poz: this.genelPoz(), bak: this.genelBak(), hiz: 3 }; }
  baslat() { if (this.raf || this.yok) return; this.saat.getDelta(); const d = () => { this.raf = requestAnimationFrame(d); this.kare(); }; this.raf = requestAnimationFrame(d); }
  durdur() { cancelAnimationFrame(this.raf); this.raf = null; }
  tasi(kap) { if (this.kok.parentNode !== kap) kap.appendChild(this.kok); this.boyut(); this.io.unobserve(this.kok); this.io.observe(this.kok); this.baslat(); }
  kare() {
    if (!this.kok.isConnected) { this.durdur(); return; }
    if (this.gorunur === false || document.hidden) return;
    const dt = Math.min(this.saat.getDelta(), .05); this.zaman += dt; const z = this.zaman;
    if (this.turAcik && z - this.turT > 5) { this.turT = z; const [p, b, bas, alt, bolge] = this.turL[this.turI++ % this.turL.length]; this.kamHedef = { poz: p.clone(), bak: b.clone(), hiz: 1.1, tur: true }; this.o.onTur?.(bas, alt); if (bolge) this.dalga(bolge); }
    if (this.acilis) {
      const a = this.acilis, f = Math.min(1, (z - a.t0) / a.sure), e = yumusak(f); this.kamHedef = null;
      this.kam.position.copy(a.yol.getPoint(e)); this.kontrol.target.copy(a.bak.getPoint(e)); if (f >= 1) this.acilis = null;
    }
    if (this.kamHedef) {
      if (this.kamHedef.tur) this.kamHedef.poz.x += dt * .45; // durakta yavaşça süzül
      const k = 1 - Math.exp(-dt * this.kamHedef.hiz); this.kam.position.lerp(this.kamHedef.poz, k); this.kontrol.target.lerp(this.kamHedef.bak, k);
      if (!this.kamHedef.tur && this.kam.position.distanceTo(this.kamHedef.poz) < .04) this.kamHedef = null;
    }
    this.kontrol.maxPolarAngle = this.acilis ? 1.62 : 1.36; this.kontrol.update(); this.senlikKare(z, dt);
    // ziyaretçiler
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pz = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.kisi.forEach((k, i) => {
      if (k.bekle > 0) k.bekle -= dt;
      else {
        if (!k.yol.length) this.yolBul(k);
        const h = k.yol[0], d = h.clone().sub(k.p), L = d.length();
        if (L < .05) { k.yol.shift(); if (!k.yol.length) k.bekle = 1 + Math.random() * 4; }
        else { d.normalize(); k.p.addScaledVector(d, Math.min(L, k.hiz * dt)); k.yon = Math.atan2(d.x, d.z); }
      }
      const zip = k.bekle > 0 ? 0 : Math.abs(Math.sin(z * 9 + k.faz)) * .06;
      q.setFromAxisAngle(up, k.yon); s.setScalar(k.b);
      pz.set(k.p.x, (.48 + zip) * k.b, k.p.z); m.compose(pz, q, s); this.gov.setMatrixAt(i, m);
      pz.set(k.p.x, (1.08 + zip) * k.b, k.p.z); m.compose(pz, q, s); this.basM.setMatrixAt(i, m);
    });
    this.gov.instanceMatrix.needsUpdate = true; this.basM.instanceMatrix.needsUpdate = true;
    this.pilot?.forEach((p, i) => { const f = (z * .8 + i * .3) % 1; p.qrHalka.scale.setScalar(1 + f * .5); p.qrHalka.material.opacity = (1 - f) * .9; });
    if (Math.floor(z * 20) !== this._l) { this._l = Math.floor(z * 20); this.ledCiz(z); }
    this.anim = this.anim.filter(a => { const p = Math.min(1, (z - a.t0) / a.sure); a.f(p, dt); return p < 1; });
    this.rd.render(this.sahne, this.kam);
    if (this.o.onKamera && Math.floor(z * 8) !== this._k) { this._k = Math.floor(z * 8); this.o.onKamera(this.kam.position, this.kontrol.target); }
  }
  yokEt() { this.yok = true; this.durdur(); this.ro.disconnect(); this.io.disconnect(); this.kontrol.dispose(); this.rd.dispose(); this.kok.remove(); }
}
