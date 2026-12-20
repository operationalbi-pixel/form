/* Simulasi Beranda 3D (dipakai simulasi-beranda.html saja).
   Setelah Beranda digambar (data asli dari home-tasks.js dan home-calendar.js), kartu Informasi, Tasks dan Kalender
   dipindahkan ke panggung 3D: kartu aktif di tengah menghadap depan, kartu kiri dan kanan miring ke tengah dan mundur.
   Setiap kartu punya pantulan (salinan kartu yang dibalik) yang ikut bergerak bersama kartunya.
   Geser dengan klik di kiri atau kanan kotak utama (termasuk kartu samping), panah kiri/kanan, atau swipe sentuh.
   Logo header pindah ke atas ucapan selamat, menu header lurus di atas kotak utama, dan header menyatu dengan latar.
   Kotak ucapan berjarak 1 cm dari header, kiri dan bawah layar.
   Di ponsel dan tablet tidak ada perubahan (sama seperti Beranda asli). */
(function () {
  'use strict';
  const SEMPIT = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');
  const JENIS = ['bento-news', 'bento-task', 'kal'];
  let aktif = 'bento-task', panggung = null, pengamat = [];

  const slot = () => panggung ? [...panggung.querySelectorAll('.sim-slot')] : [];
  const jenis = s => JENIS.find(c => s.firstElementChild.classList.contains(c));
  function susun() {
    const list = slot(), n = list.length; if (!n) return;
    let a = list.findIndex(s => jenis(s) === aktif); if (a < 0) { a = 0; aktif = jenis(list[0]); }
    list.forEach((s, i) => { s.dataset.pos = n === 2 ? (i === a ? 0 : 1) : ((i - a + n + 1) % n) - 1; });
    /* Kartu utama menentukan seberapa jauh kartu samping digeser (kartu lebar butuh jarak lebih besar). */
    if (list[a].parentElement) list[a].parentElement.dataset.utama = aktif;
  }
  function langkah(arah) {
    const list = slot(), n = list.length; if (!n) return;
    const a = Math.max(0, list.findIndex(s => jenis(s) === aktif));
    aktif = jenis(list[(a + arah + n) % n]); susun();
  }

  /* Pantulan: salinan kartu yang diperbarui setiap kali isi kartunya berubah. Kartu asli ada lebih dulu di halaman,
     jadi kode yang mencari elemen lewat id tetap menemukan kartu asli. */
  function salin(s) {
    const asli = s.firstElementChild, c = asli.cloneNode(true);
    c.classList.remove('sim-kartu');
    c.querySelectorAll('dialog,[popover]').forEach(x => x.remove());
    c.querySelectorAll('input,textarea,select,button,a').forEach(x => x.setAttribute('tabindex', '-1'));
    s.lastElementChild.replaceChildren(c);
  }
  function pantulkan(s) {
    salin(s);
    let jalan = 0;
    const o = new MutationObserver(() => { clearTimeout(jalan); jalan = setTimeout(() => salin(s), 150); });
    o.observe(s.firstElementChild, { subtree: true, childList: true, characterData: true, attributes: true });
    pengamat.push(o);
  }

  /* Kotak ucapan disembunyikan. Panggung berada di tengah layar, 1 cm di bawah header; menu cepat (ikon saja)
     berada tepat di bawah panggung, jadi tidak menindih kartu. Menu modul di header juga di tengah layar. */
  const CM = 37.8, CELAH = 16;
  function pasangGaya(el, nama, nilai) { if (el.style.getPropertyValue(nama) !== nilai) el.style.setProperty(nama, nilai); }
  function ukur() {
    if (!panggung || !panggung.isConnected) return;
    const ws = document.getElementById('workspace'), app = document.getElementById('app'), header = document.querySelector('#app .app-header');
    if (!header) return;
    const lebar = document.documentElement.clientWidth || innerWidth;
    const p = panggung.getBoundingClientRect(), ml = parseFloat(ws.style.marginLeft) || 0, mt = parseFloat(ws.style.marginTop) || 0;
    const atas = Math.round(header.getBoundingClientRect().bottom + CM);
    const bar = ws.querySelector(':scope > #bentoQuick'), tb = bar ? Math.round(bar.getBoundingClientRect().height) : 0; /* tanpa menu cepat: tetap sisakan 74 px untuk pantulan, sama seperti sebelumnya */
    pasangGaya(ws, 'margin-left', Math.round(lebar / 2 - (p.left - ml + p.width / 2)) + 'px');
    pasangGaya(ws, 'margin-top', Math.round(atas - (p.top - mt)) + 'px');
    pasangGaya(ws, '--sim-h', Math.max(360, Math.round(innerHeight - atas - (tb ? tb + CELAH * 2 : 74))) + 'px');
    const nav = document.querySelector('#app .app-header .module-navigation');
    if (nav) {
      /* Posisi menu tanpa geseran yang sedang berjalan, supaya hitungannya tepat walau transisi belum selesai. */
      const t = getComputedStyle(nav).transform, geser = t && t !== 'none' && window.DOMMatrixReadOnly ? new DOMMatrixReadOnly(t).m41 : 0;
      const n = (nav.querySelector('.module-capsule') || nav).getBoundingClientRect();
      pasangGaya(app, '--sim-nav-x', Math.round(lebar / 2 - (n.left - geser + n.width / 2)) + 'px');
    }
  }
  /* Ukur ulang di frame berikutnya, bukan di dalam callback ResizeObserver, supaya tidak memicu
     galat "ResizeObserver loop completed with undelivered notifications". */
  let antre = 0;
  function jadwalUkur() { if (antre) return; antre = requestAnimationFrame(() => { antre = 0; ukur(); }); }
  /* Menu cepat ikon saja: nama menu tetap terbaca lewat tooltip dan pembaca layar. */
  function beriJudul(bar) {
    bar.querySelectorAll('.qm-item').forEach(b => {
      const l = b.querySelector('.qm-label'), t = l ? l.textContent.trim() : '';
      if (t && b.title !== t) { b.title = t; b.setAttribute('aria-label', t); }
    });
  }
  let ro = null;
  addEventListener('resize', jadwalUkur);

  /* Kanan header: ikon akun; diklik membuka Nama dan Logout (Logout memakai tombol keluar asli). */
  function akun() {
    const tu = document.querySelector('#app .app-header .top-user');
    if (!tu || tu.querySelector('.sim-akun')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sim-akun'; b.title = 'Akun';
    b.setAttribute('aria-label', 'Akun'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">person</span>';
    const m = document.createElement('div'); m.className = 'sim-akun-menu'; m.hidden = true; m.setAttribute('role', 'menu');
    const nama = document.createElement('div'); nama.className = 'sim-akun-nama';
    const keluar = document.createElement('button');
    keluar.type = 'button'; keluar.className = 'sim-akun-keluar'; keluar.setAttribute('role', 'menuitem');
    keluar.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">logout</span><span>Logout</span>';
    m.append(nama, keluar); tu.append(b, m);
    const tutup = () => { m.hidden = true; b.setAttribute('aria-expanded', 'false'); };
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (!m.hidden) return tutup();
      const n = document.getElementById('sideName'); nama.textContent = n ? n.textContent.trim() : '';
      m.hidden = false; b.setAttribute('aria-expanded', 'true');
    });
    keluar.addEventListener('click', () => { tutup(); const asli = tu.querySelector('.logout-icon-button'); if (asli) asli.click(); });
    document.addEventListener('click', e => { if (!m.hidden && !tu.contains(e.target)) tutup(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { tutup(); b.focus(); } });
  }

  function pasang() {
    pengamat.forEach(o => o.disconnect()); pengamat = [];
    panggung = null;
    if (SEMPIT.matches) return;
    const ws = document.getElementById('workspace'), rail = ws && ws.querySelector('.dash-bento.rail');
    if (!rail) return;
    const list = JENIS.map(c => rail.querySelector(':scope > .' + c)).filter(Boolean);
    if (!list.length) return;
    panggung = document.createElement('section');
    panggung.className = 'sim-panggung'; panggung.tabIndex = 0;
    panggung.setAttribute('aria-roledescription', 'carousel'); panggung.setAttribute('aria-label', 'Kartu Beranda');
    const rel = document.createElement('div'); rel.className = 'sim-rel';
    list.forEach(k => {
      const s = document.createElement('div'); s.className = 'sim-slot'; s.dataset.jenis = JENIS.find(c => k.classList.contains(c)) || '';
      const p = document.createElement('div'); p.className = 'sim-pantul'; p.setAttribute('aria-hidden', 'true'); p.inert = true;
      k.classList.add('sim-kartu'); s.append(k, p); rel.append(s);
    });
    panggung.append(rel);
    /* Menu cepat keluar dari kotak ucapan (yang disembunyikan) menjadi bar ikon di bawah layar.
       Tetap di dalam #workspace supaya quick-menu.js masih menemukan #bentoQuick. */
    const bar = rail.querySelector('#bentoQuick');
    if (bar) {
      ws.querySelectorAll(':scope > #bentoQuick').forEach(x => { if (x !== bar) x.remove(); });
      bar.classList.add('sim-bar'); beriJudul(bar);
      const ob = new MutationObserver(() => beriJudul(bar)); ob.observe(bar, { childList: true, subtree: true }); pengamat.push(ob);
    }
    /* Kartu yang sudah dipindahkan tidak lagi digeser oleh deretan kartu asli. */
    rail.querySelectorAll('.rail-sep,.rail-edge').forEach(x => x.remove());
    ws.classList.add('sim-ws'); ws.append(panggung); if (bar) ws.append(bar);
    akun();
    slot().forEach(pantulkan);
    /* Kartu yang diganti utuh (misalnya berita lain dipilih lewat outerHTML) diberi lagi gaya kartu simulasi
       dan pantulannya diikat ulang, supaya sudutnya tidak kembali membulat. */
    slot().forEach(s => {
      const o = new MutationObserver(() => {
        const k = s.firstElementChild;
        if (k && !k.classList.contains('sim-kartu') && !k.classList.contains('sim-pantul')) { k.classList.add('sim-kartu'); pantulkan(s); }
      });
      o.observe(s, { childList: true });
      pengamat.push(o);
    });

    /* Klik di kiri kotak utama = sebelumnya, di kanannya = berikutnya. Kartu samping tidak menjalankan isinya. */
    panggung.addEventListener('click', e => {
      const s = e.target.closest('.sim-slot');
      if (s && s.dataset.pos === '0') return;
      const tengah = panggung.querySelector('.sim-slot[data-pos="0"]'); if (!tengah) return;
      const r = tengah.firstElementChild.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || s) { e.preventDefault(); e.stopPropagation(); langkah(s ? +s.dataset.pos : e.clientX < r.left ? -1 : 1); }
    }, true);
    /* Swipe sentuh. Di kartu Informasi dengan beberapa berita, swipe tetap untuk berganti berita. */
    let x0 = null, y0 = 0;
    panggung.addEventListener('pointerdown', e => {
      x0 = null;
      if (e.pointerType === 'mouse') return;
      if (e.target.closest('.bento-news') && panggung.querySelector('.bento-news .bento-dots') && e.target.closest('.sim-slot[data-pos="0"]')) return;
      x0 = e.clientX; y0 = e.clientY;
    });
    panggung.addEventListener('pointerup', e => {
      if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) langkah(dx < 0 ? 1 : -1);
    });
    panggung.addEventListener('pointercancel', () => { x0 = null; });
    susun();
    ukur();
    if (window.ResizeObserver) { if (ro) ro.disconnect(); ro = new ResizeObserver(jadwalUkur); ro.observe(panggung); const nav = document.querySelector('#app .app-header .module-navigation'); if (nav) ro.observe(nav); if (bar) ro.observe(bar); }
  }

  /* Panah kiri/kanan, kecuali saat sedang mengetik atau memakai kartu tengah (misalnya memilih tanggal kalender). */
  document.addEventListener('keydown', e => {
    if (!panggung || !panggung.isConnected || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement;
    if (a && a !== document.body && (!panggung.contains(a) || a.closest('.sim-kartu'))) return;
    e.preventDefault(); langkah(e.key === 'ArrowRight' ? 1 : -1);
  });

  window.SIM_BERANDA = { pasang: pasang };
}());
