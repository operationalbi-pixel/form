/* SOPi menyapa di Home lewat balon chat: task yang harus dikerjakan hari ini, deadline hari ini, lalu kata semangat.
   Ulang tahun, acara, hari raya dan cuaca disampaikan lebih dulu, masing-masing sekali sehari di perangkat ini.
   Sesudah dibaca, balon mengecil menjadi tiga titik yang bisa diklik untuk membacanya lagi. */
(function () {
  'use strict';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const diam = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  const SEMPIT = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');
  const AWAL = 1600, KETIK = 1100, PEGAS = 'cubic-bezier(.34,1.45,.5,1)';
  /* Mulai 4 task dianggap banyak. Paling banyak 5 baris yang ditulis, sisanya dijumlahkan. */
  const BANYAK = 4, BARIS = 5;
  const SEMANGAT = ['Lumayan banyak, tapi kamu pasti bisa. Semangat! 💪', 'Pelan-pelan saja, pasti beres semua. Semangat! 💪', 'Satu per satu, kamu pasti bisa. Semangat! 💪'];
  const DEKAT = ['Yuk, pasti keburu! 💪', 'Kamu pasti bisa! 💪', 'Sedikit lagi beres, semangat! 💪'];
  let wadah = null, balon, kecil, jam = 0, antre = 0, tunggu = 0, sela = 0, siap = false, sibuk = false, pemilik = '';
  let dikenal = new Set(), adaTask = null, antrean = [], sudahBuka = false, tertunda = false, acaraDulu = '';

  const user = () => window.BAKERZIN_STATE && BAKERZIN_STATE.user || {};
  const hariIni = () => new Date(Date.now() + 252e5).toISOString().slice(0, 10);
  const diHome = () => { const h = document.getElementById('homeTasks'), a = document.getElementById('app'); return !!h && !!window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard' && !(a && a.classList.contains('report-open')); };
  const pendek = s => s.length > 34 ? s.slice(0, 33).trim() + '…' : s;
  const salam = () => dashboardGreeting()[0] + ', ' + dashboardFirstName(user().name) + '!';

  /* ---------- Isi ---------- */
  const ringkas = () => window.BI_HOME_TASKS && BI_HOME_TASKS.ringkas ? BI_HOME_TASKS.ringkas() : null;
  function pesanTask() {
    const t = ringkas(); if (!t) return null;
    const h = t.hariIni, n = h.length, pilih = a => a[new Date().getDate() % a.length];
    if (n) {
      /* Deadline hari ini disebut di kalimat sendiri, jadi tidak ikut daftar. */
      const dl = h.filter(x => x.deadline), kerja = h.filter(x => !x.deadline);
      return { teks: kerja.length ? 'Hari ini ada ' + kerja.length + ' task:' : '', daftar: kerja, deadline: dl, tutupan: n >= BANYAK ? pilih(SEMANGAT) : n === 1 ? 'Satu saja, pasti cepat beres.' : dl.length ? pilih(DEKAT) : 'Yuk, kita cicil satu-satu.' };
    }
    if (t.jumlah) return { teks: 'Tidak ada task untuk hari ini. Boleh sedikit lebih santai.' };
    return { teks: t.selesai ? 'Semua task hari ini sudah beres. Terima kasih, ya!' : 'Belum ada task hari ini. Semoga harimu menyenangkan!' };
  }
  /* "A", "A dan B", atau "A, B, dan 2 lainnya". */
  function kalimatDeadline(dl, juga) {
    const p = el('span', 'sb-isi sb-dl', juga ? 'Hari ini juga kamu ada deadline untuk ' : 'Hari ini kamu ada deadline untuk '), sisa = dl.length - 2;
    dl.slice(0, 2).forEach((t, i) => { if (i) p.append(sisa > 0 ? ', ' : ' dan '); p.append(el('span', 'sb-judul', pendek(t.judul))); });
    if (sisa > 0) p.append(', dan ' + sisa + ' lainnya');
    p.append(', ya.'); return p;
  }
  function susun(m, judul) {
    const isi = judul ? [el('b', '', judul)] : [];
    if (m.teks) { const p = el('span', 'sb-isi', m.teks); if (m.ikon) p.append(' ', el('span', 'sb-kue', m.ikon)); isi.push(p); }
    if (m.daftar && m.daftar.length) {
      const d = el('ul', 'sb-daftar'), muat = m.daftar.length > BARIS ? BARIS - 1 : BARIS;
      m.daftar.slice(0, muat).forEach(t => { const li = el('li'); li.append(el('span', 'sb-nama', t.judul)); if (t.ket) li.append(el('span', 'sb-ket', t.ket)); d.append(li); });
      if (m.daftar.length > muat) d.append(el('li', 'sb-sisa', m.daftar.length - muat + ' task lainnya'));
      isi.push(d);
    }
    if (m.deadline && m.deadline.length) isi.push(kalimatDeadline(m.deadline, m.daftar.length > 0));
    if (m.tutupan) isi.push(el('span', 'sb-isi', m.tutupan));
    if (m.sumber) isi.push(el('small', 'sb-dari', m.sumber));
    return isi;
  }

  /* ---------- Balon ---------- */
  /* SOPi bisa digeser ke tepi mana pun: balon membuka ke arah layar yang lapang. */
  function sisi() {
    const r = document.getElementById('biSopiFloat').getBoundingClientRect();
    wadah.classList.toggle('kanan', r.left + r.width / 2 > innerWidth / 2); wadah.classList.toggle('bawah', r.top < innerHeight / 2);
  }
  const berikut = () => { clearTimeout(jam); const f = antrean.shift(); if (f) { f(); return; } tutup(); if (tertunda) { tertunda = false; setTimeout(cekKabar, 1500); } };
  function tutup() {
    clearTimeout(jam); clearTimeout(antre); antrean = [];
    if (!wadah || balon.hidden) return;
    const selesai = () => { balon.hidden = true; kecil.hidden = false; if (!diam()) kecil.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: PEGAS }); };
    sibuk = false;
    if (diam()) selesai(); else balon.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.5)', opacity: 0 }], { duration: 200, easing: 'ease-in' }).onfinish = () => { if (!sibuk) selesai(); };
  }
  /* Daftar perlu waktu baca lebih lama; kabar yang masih ada lanjutannya lebih singkat. */
  /* Memo bisa sampai 200 huruf: tambah waktu baca untuk isi yang panjang. */
  const baca = () => balon.classList.contains('panjang') ? 0 : Math.max(0, balon.textContent.length - 80) * 45;
  const hitung = () => { clearTimeout(jam); jam = setTimeout(berikut, baca() + (antrean.length ? 6000 : (SEMPIT.matches ? 7000 : 10000) + balon.querySelectorAll('li,.sb-judul').length * 1200)); };
  function bicara(m, judul) {
    clearTimeout(antre); clearTimeout(jam); sibuk = true; sisi(); kecil.hidden = true; balon.hidden = false;
    balon.classList.remove('panjang'); balon.classList.add('ketik'); balon.replaceChildren(el('i'), el('i'), el('i'));
    if (!diam()) {
      balon.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: PEGAS });
      const orang = document.querySelector('#biSopiFloat img');
      if (orang) orang.animate([{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'none' }], { duration: 900, delay: KETIK, easing: 'ease-in-out' });
    }
    antre = setTimeout(() => {
      balon.classList.remove('ketik'); balon.classList.toggle('panjang', !!m.daftar);
      balon.replaceChildren(...susun(m, judul));
      if (!diam()) {
        balon.animate([{ transform: 'scale(.72,.6)' }, { transform: 'none' }], { duration: 380, easing: PEGAS });
        [...balon.children].forEach((x, i) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 120 + i * 140, fill: 'backwards' }));
        const k = balon.querySelector('.sb-kue'); if (k) k.animate([{ transform: 'none' }, { transform: 'translateY(-6px) rotate(-14deg) scale(1.25)' }, { transform: 'rotate(10deg) scale(1.1)' }, { transform: 'none' }], { duration: 1000, delay: 700, easing: 'ease-in-out' });
      }
      hitung();
    }, diam() ? 0 : KETIK);
  }
  /* Di layar kecil pemberitahuan "Urungkan" muncul di tempat yang sama: SOPi menunggu sampai hilang. */
  function giliran(fn, n) {
    clearTimeout(tunggu); const t = document.getElementById('ht-toast');
    if (SEMPIT.matches && t && t.classList.contains('on') && (n || 0) < 40) { if (!n) tutup(); tunggu = setTimeout(() => giliran(fn, (n || 0) + 1), 200); } else if (diHome()) fn();
  }

  /* ---------- Kapan berbicara ---------- */
  const kunciHari = () => 'bi_sopi_sapa:' + pemilik;
  const catatan = () => { let c = null; try { c = JSON.parse(localStorage.getItem(kunciHari()) || 'null'); } catch (error) { /* abaikan */ } return c && c.hari === hariIni() ? c : { hari: hariIni(), sudah: [] }; };
  const tandai = k => { const c = catatan(); if (!c.sudah.includes(k)) c.sudah.push(k); try { localStorage.setItem(kunciHari(), JSON.stringify(c)); } catch (error) { /* penyimpanan penuh */ } };
  /* Daftar yang sama tidak diulang setiap kembali ke Home di tab ini. */
  const jejak = v => { const k = 'bi_sopi_daftar:' + pemilik; try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (error) { /* abaikan */ } return null; };
  const cap = t => hariIni() + '|' + t.jumlah + '|' + t.hariIni.map(x => x.id).join();

  function acara() {
    const a = window.BI_HOME_CALENDAR && BI_HOME_CALENDAR.hariIni ? BI_HOME_CALENDAR.hariIni() : [];
    return a.map(e => {
      if (e.memo) return { kunci: 'memo:' + e.id, mendesak: false, m: { teks: 'Hari ini kamu ada memo: ' + e.judul } };
      const kue = e.ikon === '🎂', ultah = /^ulang tahun\b/i.test(e.judul);
      return { kunci: 'acara:' + e.id, mendesak: kue, m: { teks: 'Hari ini ' + (ultah ? 'ulang tahun' + e.judul.slice(11) : 'ada ' + e.judul) + '. ' + (kue ? 'Jangan lupa ucapkan selamat, ya!' : 'Semoga lancar, ya!'), ikon: e.ikon } };
    }).sort((x, y) => y.mendesak - x.mendesak);
  }
  /* Satu kabar yang belum disampaikan hari ini. */
  function kabar() {
    const sudah = catatan().sudah, a = acara();
    return (window.BI_HOME_PEDULI ? BI_HOME_PEDULI.cari(String(user().outlet || '').trim().toUpperCase()) : Promise.resolve([])).then(p => {
      const x = p.map(y => ({ kunci: y.kunci, m: { teks: y.isi[0], ikon: y.isi[1], sumber: y.isi[2] } }));
      /* Peringatan cuaca, ulang tahun, hari raya, cuaca biasa, lalu acara lain dan memo. */
      const dini = x.filter(y => y.kunci.startsWith('dini:')), sisa = x.filter(y => !y.kunci.startsWith('dini:'));
      return dini.concat(a.filter(y => y.mendesak), sisa, a.filter(y => !y.mendesak)).find(y => !sudah.includes(y.kunci)) || null;
    });
  }
  const batas = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
  /* Memo hari ini yang belum disampaikan langsung menyusul, tidak menunggu pemeriksaan berikutnya. */
  const memoLain = () => { const sudah = catatan().sudah; return acara().filter(x => x.kunci.startsWith('memo:') && !sudah.includes(x.kunci)).map(x => () => { tandai(x.kunci); bicara(x.m, ''); }); };
  const sampaikan = (k, lanjut, judul) => { tandai(k.kunci); antrean = memoLain().concat(lanjut || []); bicara(k.m, judul); };
  const catat = t => { t.hariIni.forEach(x => dikenal.add(x.id)); adaTask = t.jumlah > 0; jejak(cap(t)); };

  function buka() {
    const t = ringkas(); if (!t || sudahBuka) return;
    sudahBuka = true;
    batas(kabar().catch(() => null), 2500).then(k => {
      const t = ringkas(); if (!t || !diHome()) { sudahBuka = false; return; }
      const sama = jejak() === cap(t); catat(t);
      const daftar = j => { const m = pesanTask(); if (m) bicara(m, j); };
      if (k) giliran(() => sampaikan(k, sama ? null : () => daftar(''), salam()));
      else if (sama) kecil.hidden = false; else giliran(() => daftar(salam()));
    });
  }
  /* Sesudah menyapa, SOPi hanya berbicara lagi bila ada task baru dari orang lain atau semuanya beres. */
  function perbarui() {
    if (!wadah || !siap || !diHome()) return;
    if (!sudahBuka) { buka(); return; }
    clearTimeout(sela); sela = setTimeout(() => {
      const t = ringkas(); if (!t || adaTask === null) return;
      const baru = t.hariIni.some(x => !dikenal.has(x.id) && !x.sendiri), beres = adaTask && !t.jumlah && t.selesai;
      catat(t);
      if (baru || beres) giliran(() => { antrean = []; bicara(pesanTask(), baru ? 'Ada task baru, ' + dashboardFirstName(user().name) + '!' : ''); });
    }, 350);
  }
  const cekKabar = () => { if (document.hidden || !wadah || !sudahBuka || !diHome()) return; if (sibuk) { tertunda = true; return; } kabar().then(k => { if (k && !sibuk && diHome()) giliran(() => sampaikan(k, null, '')); }).catch(() => {}); };

  /* ---------- Pasang ---------- */
  function tampil() {
    if (!wadah) return;
    const ada = diHome(); if (wadah.hidden !== ada) return;
    wadah.hidden = !ada;
    if (!ada) { tutup(); clearTimeout(tunggu); }
  }
  function build(dock) {
    wadah = el('div', 'sb'); wadah.id = 'homeSapa';
    balon = el('button', 'sb-balon'); balon.type = 'button'; balon.title = 'Kecilkan'; balon.setAttribute('aria-live', 'polite'); balon.hidden = true; balon.onclick = berikut;
    kecil = el('button', 'sb-kecil'); kecil.type = 'button'; kecil.title = 'Baca pesan SOPi'; kecil.setAttribute('aria-label', 'Baca pesan SOPi'); kecil.hidden = true; kecil.append(el('i'), el('i'), el('i'));
    kecil.onclick = () => { const m = pesanTask(); if (m) { antrean = []; bicara(m, salam()); } };
    wadah.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') clearTimeout(jam); });
    wadah.addEventListener('pointerleave', () => { if (sibuk && !balon.classList.contains('ketik')) hitung(); });
    wadah.append(balon, kecil); dock.append(wadah);
    /* SOPi selesai digeser dan menempel ke tepi. */
    document.getElementById('biSopiFloat').addEventListener('pointerup', () => setTimeout(sisi, 450));
    addEventListener('resize', () => { if (wadah.isConnected) sisi(); });
    const app = document.getElementById('app'), ws = document.getElementById('workspace');
    if (app) new MutationObserver(tampil).observe(app, { attributes: true, attributeFilter: ['class'] });
    if (ws) new MutationObserver(tampil).observe(ws, { childList: true });
    setInterval(cekKabar, 6e5);
  }
  let cari = 0;
  function pasang() {
    const id = String(user().nik || '').trim().toUpperCase(); if (!id) return;
    if (id !== pemilik) { pemilik = id; sudahBuka = false; adaTask = null; dikenal = new Set(); }
    if (wadah) { tampil(); perbarui(); return; }
    /* SOPi dipasang belakangan oleh api-client.js: tunggu sampai ada. */
    const dock = document.getElementById('biSopiDock');
    if (!dock || !document.getElementById('biSopiFloat')) { clearTimeout(cari); cari = setTimeout(pasang, 300); return; }
    build(dock); setTimeout(() => { siap = true; perbarui(); }, AWAL);
  }
  window.addEventListener('bi:home-tasks', perbarui);
  /* Kalender digambar ulang berkali-kali; yang diperiksa hanya bila acara hari ini berubah. */
  window.addEventListener('bi:home-calendar', () => { const a = acara().map(x => x.kunci).join(); if (a !== acaraDulu) { acaraDulu = a; cekKabar(); } });
  /* Di layar kecil balon menutupi Tasks: menepi begitu ada task dicentang. Daftarnya juga sudah tidak sesuai. */
  window.addEventListener('bi:task-selesai', () => { if (wadah && (SEMPIT.matches || balon.classList.contains('panjang'))) tutup(); });
  window.BI_HOME_SAPAAN = { pasang: pasang };
  if (window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard') pasang();
}());
