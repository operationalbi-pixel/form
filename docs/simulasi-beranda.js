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

  /* Kotak ucapan disembunyikan. Panggung berada di tengah layar, 1 cm di bawah header (header asli tidak diubah). */
  const CM = 37.8;
  function pasangGaya(el, nama, nilai) { if (el.style.getPropertyValue(nama) !== nilai) el.style.setProperty(nama, nilai); }
  function ukur() {
    if (!panggung || !panggung.isConnected) return;
    const ws = document.getElementById('workspace'), header = document.querySelector('#app .app-header');
    if (!header) return;
    const lebar = document.documentElement.clientWidth || innerWidth;
    const p = panggung.getBoundingClientRect(), ml = parseFloat(ws.style.marginLeft) || 0, mt = parseFloat(ws.style.marginTop) || 0;
    const atas = Math.round(header.getBoundingClientRect().bottom + CM);
    pasangGaya(ws, 'margin-left', Math.round(lebar / 2 - (p.left - ml + p.width / 2)) + 'px');
    pasangGaya(ws, 'margin-top', Math.round(atas - (p.top - mt)) + 'px');
    /* Menu cepat ada di tepi kanan, jadi di bawah kartu hanya disisakan 74 px untuk pantulan. */
    pasangGaya(ws, '--sim-h', Math.max(360, Math.round(innerHeight - atas - 74)) + 'px');
  }
  /* Ukur ulang di frame berikutnya, bukan di dalam callback ResizeObserver, supaya tidak memicu
     galat "ResizeObserver loop completed with undelivered notifications". */
  let antre = 0;
  function jadwalUkur() { if (antre) return; antre = requestAnimationFrame(() => { antre = 0; ukur(); }); }
  /* Menu cepat ikon saja: nama menu tetap terbaca lewat tooltip dan pembaca layar. */
  /* Ikon pengganti di simulasi: Analisa Sales Overview dan Analisa Sales Harian memakai ikon yang sama,
     jadi Overview memakai ikon dashboard. (Di aplikasi asli ikon ini berasal dari data task.) */
  const IKON_GANTI = [[/sales.*overview|overview.*sales/i, 'dashboard']];
  function beriJudul(bar) {
    bar.querySelectorAll('.qm-item').forEach(b => {
      const l = b.querySelector('.qm-label'), t = l ? l.textContent.trim() : '';
      if (t && b.title !== t) { b.title = t; b.setAttribute('aria-label', t); }
      const ganti = IKON_GANTI.find(([re]) => re.test(t)), ik = b.querySelector('.qm-icon');
      if (ganti && ik && ik.textContent.trim() !== ganti[1]) ik.textContent = ganti[1];
    });
  }
  let ro = null;
  addEventListener('resize', jadwalUkur);


  function pasang() {
    sambut();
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
    /* Menu cepat keluar dari kotak ucapan (yang disembunyikan) menjadi deretan ikon di tepi kanan layar.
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
    slot().forEach(pantulkan);
    pasangLihat();
    ['homeCalendar', 'homeTasks'].forEach(id => {
      const k = document.getElementById(id);
      if (k) { const ol = new MutationObserver(pasangLihat); ol.observe(k, { childList: true, subtree: true }); pengamat.push(ol); }
    });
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
    if (window.ResizeObserver) { if (ro) ro.disconnect(); ro = new ResizeObserver(jadwalUkur); ro.observe(panggung); }
  }

  /* Panah kiri/kanan, kecuali saat sedang mengetik atau memakai kartu tengah (misalnya memilih tanggal kalender). */
  document.addEventListener('keydown', e => {
    if (!panggung || !panggung.isConnected || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement;
    if (a && a !== document.body && (!panggung.contains(a) || a.closest('.sim-kartu'))) return;
    e.preventDefault(); langkah(e.key === 'ArrowRight' ? 1 : -1);
  });

  /* Header diam: .main dibungkus .sim-gulir, satu-satunya area yang bisa digulir (gaya di simulasi-beranda.css).
     Saat pindah halaman, posisi gulir kembali ke atas; saat halaman yang sama digambar ulang, posisinya dibiarkan. */
  function bungkusGulir() {
    const app = document.getElementById('app'), main = app && app.querySelector(':scope > .main');
    if (!main || app.querySelector(':scope > .sim-gulir')) return;
    const g = document.createElement('div'); g.className = 'sim-gulir';
    main.before(g); g.append(main);
    const ws = document.getElementById('workspace');
    let halaman = window.BAKERZIN_STATE && BAKERZIN_STATE.page;
    if (ws) new MutationObserver(() => {
      const kini = window.BAKERZIN_STATE && BAKERZIN_STATE.page;
      if (kini !== halaman) { halaman = kini; g.scrollTop = 0; }
    }).observe(ws, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bungkusGulir); else bungkusGulir();

  /* Siapa yang bisa melihat memo, acara dan Task. Menu: Only Me (bawaan), Your Location, All, dan untuk akun BIHQ
     Specified Store yang membuka daftar outlet di kanan untuk dicentang. Menu memakai popover supaya tidak terpotong kartu.
     home-calendar.js dan home-tasks.js membaca pilihan lewat window.BI_CAL_VISIBILITY / window.BI_TASK_VISIBILITY saat Simpan;
     form.reset() mengembalikannya ke Only Me. */
  const PILIH_LIHAT = [['ONLY_ME', 'Only Me'], ['ONLY_LOC', 'Your Location'], ['ALL', 'All']];
  const LIHAT = new WeakMap();
  const isHQ = () => ((window.BAKERZIN_STATE && BAKERZIN_STATE.user) || {}).outlet === 'BIHQ';
  const outletAktif = () => {
    const a = window.BI_HOME_TASKS && BI_HOME_TASKS.outlets ? BI_HOME_TASKS.outlets() : [];
    const b = window.BI_HOME_CALENDAR && BI_HOME_CALENDAR.outlets ? BI_HOME_CALENDAR.outlets() : [];
    return [...new Set(a.concat(b))].filter(o => o && o !== 'BIHQ').sort();
  };
  const PANAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function buatLihat() {
    const st = { v: 'ONLY_ME', o: [] };
    const wrap = document.createElement('div'); wrap.className = 'sim-lihat';
    const tombol = document.createElement('button'); tombol.type = 'button'; tombol.className = 'sim-lihat-btn';
    tombol.setAttribute('aria-haspopup', 'menu'); tombol.setAttribute('aria-expanded', 'false'); tombol.title = 'Siapa yang bisa melihat';
    const menu = document.createElement('div'); menu.className = 'sim-lihat-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('popover', 'auto');
    const sub = document.createElement('div'); sub.className = 'sim-lihat-sub'; sub.setAttribute('role', 'group'); sub.setAttribute('aria-label', 'Pilih outlet'); sub.setAttribute('popover', 'auto');
    wrap.append(tombol, menu);
    const teks = () => {
      if (st.v !== 'STORES') return (PILIH_LIHAT.find(p => p[0] === st.v) || PILIH_LIHAT[0])[1];
      return 'Specified Store: ' + (st.o.length <= 2 ? st.o.join(', ') : st.o.length + ' outlet');
    };
    const tulis = () => { tombol.innerHTML = '<span></span>' + PANAH; tombol.firstChild.textContent = teks(); tombol.setAttribute('aria-label', 'Siapa yang bisa melihat: ' + teks()); };
    const tutup = () => { [sub, menu].forEach(p => { if (typeof p.hidePopover === 'function') { try { if (p.matches(':popover-open')) p.hidePopover(); } catch (e) {} } else p.hidden = true; }); tombol.setAttribute('aria-expanded', 'false'); };
    const buka = (p, x, y) => { if (typeof p.showPopover === 'function') { try { p.showPopover(); } catch (e) {} } else p.hidden = false; p.style.left = Math.round(x) + 'px'; p.style.top = Math.round(y) + 'px'; };
    const pilih = (v, o) => { st.v = v; st.o = o || []; tulis(); tutup(); tombol.focus(); };
    function bukaSub(dari) {
      const daftar = outletAktif(), dipilih = new Set(st.v === 'STORES' ? st.o : []);
      const isi = document.createElement('div'); isi.className = 'sim-lihat-list';
      const pakai = document.createElement('button'); pakai.type = 'button'; pakai.className = 'sim-lihat-pakai'; pakai.textContent = 'Pakai';
      const cek = () => { pakai.disabled = !dipilih.size; };
      daftar.forEach(o => {
        const l = document.createElement('label'), c = document.createElement('input');
        c.type = 'checkbox'; c.checked = dipilih.has(o); c.onchange = () => { if (c.checked) dipilih.add(o); else dipilih.delete(o); cek(); };
        l.append(c, document.createTextNode(o)); isi.append(l);
      });
      if (!daftar.length) isi.textContent = 'Daftar outlet belum termuat.';
      pakai.onclick = () => pilih('STORES', daftar.filter(o => dipilih.has(o)));
      cek(); sub.replaceChildren(isi, pakai);
      const r = dari.getBoundingClientRect(), m = menu.getBoundingClientRect();
      buka(sub, m.right + 4, r.top);
      const s = sub.getBoundingClientRect();
      if (s.right > innerWidth - 8) sub.style.left = Math.round(m.left - s.width - 4) + 'px';
      if (s.bottom > innerHeight - 8) sub.style.top = Math.max(8, Math.round(innerHeight - 8 - s.height)) + 'px';
      const c = sub.querySelector('input'); if (c) c.focus();
    }
    function isiMenu() {
      const isi = PILIH_LIHAT.map(([v, t]) => {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(st.v === v));
        b.textContent = t; b.onclick = () => pilih(v); return b;
      });
      if (isHQ()) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sim-lihat-lanjut'; b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', String(st.v === 'STORES')); b.setAttribute('aria-haspopup', 'true'); b.textContent = 'Specified Store';
        b.onclick = () => bukaSub(b); isi.push(b);
      }
      menu.replaceChildren(...isi, sub);
      const r = tombol.getBoundingClientRect();
      menu.style.left = Math.round(r.left) + 'px'; menu.style.top = Math.round(r.bottom + 6) + 'px';
    }
    function rapikanMenu() {
      const r = tombol.getBoundingClientRect(), m = menu.getBoundingClientRect();
      if (m.bottom > innerHeight - 8) menu.style.top = Math.max(8, Math.round(r.top - m.height - 6)) + 'px';
      if (m.right > innerWidth - 8) menu.style.left = Math.round(innerWidth - 8 - m.width) + 'px';
      const pertama = menu.querySelector('[aria-checked="true"]') || menu.querySelector('button'); if (pertama) pertama.focus();
    }
    const adaPopover = typeof tombol.showPopover === 'function' && 'popoverTargetElement' in tombol;
    if (adaPopover) {
      /* popovertarget: klik tombol membuka dan menutup menu tanpa bentrok dengan tutup-otomatis popover. */
      tombol.popoverTargetElement = menu;
      menu.addEventListener('beforetoggle', e => { if (e.newState === 'open') isiMenu(); });
      menu.addEventListener('toggle', e => { tombol.setAttribute('aria-expanded', String(e.newState === 'open')); if (e.newState === 'open') rapikanMenu(); });
    } else {
      menu.hidden = sub.hidden = true;
      tombol.onclick = () => { if (!menu.hidden) { tutup(); return; } isiMenu(); menu.hidden = false; tombol.setAttribute('aria-expanded', 'true'); rapikanMenu(); };
    }
    tulis();
    const api = { node: wrap, value: () => ({ visibility: st.v, outlets: st.o.slice() }), reset: () => { st.v = 'ONLY_ME'; st.o = []; tulis(); tutup(); } };
    LIHAT.set(wrap, api);
    return api;
  }
  function pasangSatu(sel, depan) {
    const box = document.querySelector(sel);
    if (!box || box.querySelector(':scope > .sim-lihat')) return;
    const x = buatLihat(); if (depan) box.prepend(x.node); else box.append(x.node);
    const form = box.closest('form'); if (form) form.addEventListener('reset', () => x.reset());
  }
  function pasangLihat() {
    pasangSatu('#homeCalendar #ev-add .ev-act', true);
    pasangSatu('#homeTasks #ht-add .nf-c', false);
  }
  const nilaiDari = sel => { const n = document.querySelector(sel + ' .sim-lihat'), x = n && LIHAT.get(n); return x ? x.value() : null; };
  window.BI_CAL_VISIBILITY = () => nilaiDari('#homeCalendar #ev-add');
  window.BI_TASK_VISIBILITY = () => nilaiDari('#homeTasks #ht-add');

  /* "ResizeObserver loop completed with undelivered notifications" hanya peringatan browser yang tidak merusak apa pun.
     Di simulasi, deretan kartu asli disembunyikan, tetapi pengamat ukuran milik home-calendar.js masih menyetel
     --tepi pada deretan itu setiap kali ukurannya berubah, sehingga browser melaporkannya. Pesan ini disaring sebelum
     sampai ke kotak "JavaScript Error" (pendengar fase capture berjalan lebih dulu); galat lain tetap tampil. */
  addEventListener('error', e => {
    if (e && typeof e.message === 'string' && /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/.test(e.message)) {
      e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);

  /* Sambutan setelah login: teks "Welcome" lalu nama lengkap, tanpa kotak, dengan foto user bulat miring di kanan atas
     (inisial bila belum ada foto). Sekitar 2 detik: muncul 0,4 detik, diam 1 detik, lalu memudar saat carousel tampil.
     Hanya sekali per login (ditandai dengan token sesi), bukan setiap muat ulang atau pindah halaman. Klik di mana saja
     untuk melewati. */
  const KUNCI_SAMBUT = 'sim_sambutan_token';
  function sambut() {
    const st = window.BAKERZIN_STATE || {}, u = st.user || {}, token = st.token || '';
    const nama = String(u.name || '').trim();
    if (!token || !nama || document.getElementById('simSambut')) return;
    try { if (localStorage.getItem(KUNCI_SAMBUT) === token) return; localStorage.setItem(KUNCI_SAMBUT, token); } catch (e) { return; }
    const el = document.createElement('div'); el.id = 'simSambut'; el.className = 'sim-sambut'; el.setAttribute('role', 'status');
    const isi = document.createElement('div'); isi.className = 'sim-sambut-isi';
    const w = document.createElement('p'); w.className = 'sim-sambut-hai'; w.textContent = 'Welcome';
    const n = document.createElement('p'); n.className = 'sim-sambut-nama'; n.textContent = nama;
    const f = document.createElement('div'); f.className = 'sim-sambut-foto'; f.setAttribute('aria-hidden', 'true');
    const foto = String(u.photo || u.photoUrl || '');
    if (/^https:\/\//i.test(foto)) { const img = document.createElement('img'); img.src = foto; img.alt = ''; f.append(img); }
    else f.textContent = nama.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    isi.append(f, w, n); el.append(isi); document.body.append(el);
    let selesai = false;
    const tutup = () => {
      if (selesai) return; selesai = true;
      el.classList.add('keluar');
      setTimeout(() => el.remove(), 600);
    };
    el.addEventListener('click', tutup);
    addEventListener('keydown', function lewati(e) { if (e.key === 'Escape') { removeEventListener('keydown', lewati); tutup(); } });
    setTimeout(tutup, 1400);
  }

  window.SIM_BERANDA = { pasang: pasang };
}());
