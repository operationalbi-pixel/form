/* Kartu Beranda (carousel 3D) dan pilihan siapa yang bisa melihat memo, acara dan Task.
   Setelah Beranda digambar (data asli dari home-tasks.js dan home-calendar.js), kartu Informasi, Tasks dan Kalender
   dipindahkan ke panggung 3D: kartu aktif di tengah menghadap depan, kartu kiri dan kanan miring ke tengah dan mundur.
   Setiap kartu punya pantulan (salinan kartu yang dibalik) yang ikut bergerak bersama kartunya.
   Geser dengan klik di kiri atau kanan kotak utama (termasuk kartu samping), panah kiri/kanan, atau swipe sentuh.
   Kotak ucapan disembunyikan dan menu cepat menjadi ikon di tepi kanan layar.
   Di ponsel dan tablet kartu tetap tersusun ke bawah tanpa carousel; hanya pilihan siapa yang melihat yang dipasang. */
(function () {
  'use strict';
  const SEMPIT = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');
  const JENIS = ['bento-news', 'bento-task', 'kal'];
  /* aktif = kunci kartu tengah. Kartu Informasi bisa lebih dari satu, jadi kuncinya memakai id berita. */
  let aktif = 'bento-task', panggung = null, pengamat = [], geserInfo = 0;

  const slot = () => panggung ? [...panggung.querySelectorAll('.hc-slot')] : [];
  const jenis = s => JENIS.find(c => s.firstElementChild.classList.contains(c));
  const kunci = s => { const k = s.firstElementChild; return jenis(s) + (k.dataset.news ? ':' + k.dataset.news : ''); };
  function susun() {
    const list = slot(), n = list.length; if (!n) return;
    let a = list.findIndex(s => kunci(s) === aktif);
    if (a < 0) { a = Math.max(0, list.findIndex(s => jenis(s) === 'bento-task')); aktif = kunci(list[a]); }
    /* Jarak melingkar dari kartu tengah. Paling banyak lima kartu terlihat (-2 sampai 2); sisanya (-3 dan 3) bersembunyi di belakang. */
    list.forEach((s, i) => { let d = (i - a + n) % n; if (d > n / 2) d -= n; s.dataset.pos = Math.max(-3, Math.min(3, d)); });
    jarak();
    /* Kartu utama menentukan seberapa jauh kartu samping digeser (kartu lebar butuh jarak lebih besar). */
    if (list[a].parentElement) list[a].parentElement.dataset.utama = jenis(list[a]);
  }
  /* Sampai tiga kartu, jaraknya dari CSS. Lebih dari itu dirapatkan (semakin banyak semakin rapat): tepi luar kartu 1 dan 2
     diletakkan berurutan di ruang di samping kartu tengah, jadi kartu sempit seperti Tasks tidak tertutup kartu lebar di depannya.
     Rumusnya kebalikan proyeksi perspektif 1400px untuk kartu yang miring 48 derajat (setengah cos = .3346, setengah sin = .3716). */
  function jarak() {
    const list = slot(), n = list.length, t = list.find(s => s.dataset.pos === '0'), info = list.find(s => jenis(s) === 'bento-news');
    if (!t) return;
    if (n <= 3 || !info) { list.forEach(s => s.style.removeProperty('--x')); return; }
    const tengah = t.offsetWidth / 2, rapat = Math.max(.8, Math.min(1, 1 - (n - 5) * .05));
    /* Berhenti sebelum menu cepat di tepi kanan layar. */
    const ruang = Math.min((info.offsetWidth * .64 - tengah * .6) * rapat, innerWidth / 2 - 75 - tengah);
    list.forEach(s => {
      const p = Math.abs(+s.dataset.pos), w = s.offsetWidth; if (!p) return;
      const tepi = tengah + ruang * (p === 1 ? .56 : 1), z = p === 1 ? -300 : -460;
      pasangGaya(s, '--x', Math.round(tepi * (1400 - z - .3716 * w) / 1400 - .3346 * w) + 'px');
    });
  }
  function langkah(arah) {
    const list = slot(), n = list.length; if (!n) return;
    const a = Math.max(0, list.findIndex(s => kunci(s) === aktif));
    aktif = kunci(list[(a + arah + n) % n]); susun();
  }

  /* Pantulan: salinan kartu yang diperbarui setiap kali isi kartunya berubah. Kartu asli ada lebih dulu di halaman,
     jadi kode yang mencari elemen lewat id tetap menemukan kartu asli. */
  const PASANGAN = new WeakMap();
  /* Salinan selalu mulai dari posisi gulir nol, jadi posisinya disamakan dengan kartu asli. */
  function samakanGulir(asli) {
    const c = PASANGAN.get(asli); if (!c || !c.isConnected) return;
    if (c.scrollTop !== asli.scrollTop || c.scrollLeft !== asli.scrollLeft) c.scrollTo({ top: asli.scrollTop, left: asli.scrollLeft, behavior: 'instant' });
  }
  function salin(s) {
    const asli = s.firstElementChild, c = asli.cloneNode(true);
    const dari = [asli, ...asli.querySelectorAll('*')], ke = [c, ...c.querySelectorAll('*')];
    dari.forEach((x, i) => PASANGAN.set(x, ke[i]));
    c.classList.remove('hc-kartu');
    c.querySelectorAll('dialog,[popover]').forEach(x => x.remove());
    c.querySelectorAll('input,textarea,select,button,a').forEach(x => x.setAttribute('tabindex', '-1'));
    s.lastElementChild.replaceChildren(c);
    dari.forEach(x => { if (x.scrollTop || x.scrollLeft) samakanGulir(x); });
  }
  function pantulkan(s) {
    salin(s);
    let jalan = 0;
    /* Tidak menunggu perubahan berhenti: Kalender terus berubah selama digulir, dan pantulannya harus tetap ikut. */
    const o = new MutationObserver(() => { if (!jalan) jalan = setTimeout(() => { jalan = 0; if (s.isConnected) salin(s); }, 120); });
    /* Event scroll tidak naik ke atas, jadi ditangkap di fase capture. */
    s.firstElementChild.addEventListener('scroll', e => { if (e.target instanceof Element) samakanGulir(e.target); }, { capture: true, passive: true });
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
    pasangGaya(ws, '--hc-h', Math.max(360, Math.round(innerHeight - atas - 74)) + 'px');
    jarak();
  }
  /* Ukur ulang di frame berikutnya, bukan di dalam callback ResizeObserver, supaya tidak memicu
     galat "ResizeObserver loop completed with undelivered notifications". */
  let antre = 0;
  function jadwalUkur() { if (antre) return; antre = requestAnimationFrame(() => { antre = 0; ukur(); }); }
  /* Menu cepat ikon saja: nama menu tetap terbaca lewat tooltip dan pembaca layar. */
  /* Ikon menu berasal dari data task. Analisa Sales Overview dan Analisa Sales Harian memakai ikon yang sama,
     jadi Overview diganti ikon dashboard supaya bisa dibedakan tanpa tulisan. */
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


  /* Dipanggil sebelum halaman apa pun digambar: gaya dan posisi Beranda tidak boleh terbawa ke halaman lain. */
  function lepas() {
    pengamat.forEach(o => o.disconnect()); pengamat = [];
    if (ro) { ro.disconnect(); ro = null; }
    panggung = null;
    const ws = document.getElementById('workspace'); if (!ws) return;
    ws.classList.remove('hc-ws');
    ['margin-left', 'margin-top', '--hc-h'].forEach(n => ws.style.removeProperty(n));
  }
  /* Formulir digambar ulang oleh home-tasks.js dan home-calendar.js, jadi pilihannya dipasang lagi bila hilang. */
  function jagaLihat() {
    pasangLihat();
    ['homeCalendar', 'homeTasks'].forEach(id => {
      const k = document.getElementById(id);
      if (k) { const ol = new MutationObserver(pasangLihat); ol.observe(k, { childList: true, subtree: true }); pengamat.push(ol); }
    });
  }
  /* Kartu samping membuka dari belakang kartu tengah, sekali setiap login (penandanya dihapus clearSession di index.html).
     Bila Beranda digambar ulang di tengah gerakan, gerakannya dilanjutkan dari posisi yang sama. */
  const LAMA_BUKA = 700; let mulaiBuka = 0;
  function buka() {
    let sudah = !!mulaiBuka;
    try { sudah = !!sessionStorage.getItem('bi_home_buka'); sessionStorage.setItem('bi_home_buka', '1'); } catch (e) { /* penyimpanan diblokir: cukup sekali per halaman */ }
    if (!sudah) mulaiBuka = performance.now();
    const lewat = performance.now() - mulaiBuka;
    if (!mulaiBuka || lewat >= LAMA_BUKA || !Element.prototype.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    slot().filter(s => s.dataset.pos !== '0').forEach(s => {
      s.animate([{ transform: 'translateX(0) translateZ(-300px) rotateY(0deg) scale(.6)', offset: 0 }], { duration: LAMA_BUKA, easing: 'cubic-bezier(.22,.61,.36,1)' }).currentTime = lewat;
    });
  }
  /* HP dan tablet: beberapa kartu Informasi berjajar dan digeser ke samping, supaya Tasks tidak terdorong jauh ke bawah. */
  function jajarkanInfo() {
    const k = [...document.querySelectorAll('#workspace .dash-bento.rail>.bento-news')]; if (k.length < 2) return;
    const g = document.createElement('div'); g.className = 'bento-info'; g.tabIndex = 0;
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Informasi, geser ke samping');
    k[0].before(g); g.append(...k); g.scrollLeft = geserInfo;
    g.addEventListener('scroll', () => { if (g.isConnected) geserInfo = g.scrollLeft; }, { passive: true });
  }
  function pasang() {
    lepas();
    if (SEMPIT.matches) { jajarkanInfo(); jagaLihat(); return; }
    const ws = document.getElementById('workspace'), rail = ws && ws.querySelector('.dash-bento.rail');
    if (!rail) return;
    /* Kartu Informasi dibalik: yang paling depan menurut Admin berada tepat di samping Tasks. */
    const list = JENIS.flatMap(c => { const k = [...rail.querySelectorAll(':scope > .' + c)]; return c === 'bento-news' ? k.reverse() : k; });
    if (!list.length) return;
    /* Memindahkan kartu melepas fokus. Tanpa ini, ketikan task yang belum selesai dianggap ditinggalkan dan langsung tersimpan. */
    const fokus = document.activeElement;
    panggung = document.createElement('section');
    panggung.className = 'hc-panggung'; panggung.tabIndex = 0;
    panggung.setAttribute('aria-roledescription', 'carousel'); panggung.setAttribute('aria-label', 'Kartu Beranda');
    const rel = document.createElement('div'); rel.className = 'hc-rel';
    list.forEach(k => {
      const s = document.createElement('div'); s.className = 'hc-slot'; s.dataset.jenis = JENIS.find(c => k.classList.contains(c)) || '';
      const p = document.createElement('div'); p.className = 'hc-pantul'; p.setAttribute('aria-hidden', 'true'); p.inert = true;
      k.classList.add('hc-kartu'); s.append(k, p); rel.append(s);
    });
    panggung.append(rel);
    /* Menu cepat keluar dari kotak ucapan (yang disembunyikan) menjadi deretan ikon di tepi kanan layar.
       Tetap di dalam #workspace supaya quick-menu.js masih menemukan #bentoQuick. */
    const bar = rail.querySelector('#bentoQuick');
    if (bar) {
      ws.querySelectorAll(':scope > #bentoQuick').forEach(x => { if (x !== bar) x.remove(); });
      bar.classList.add('hc-bar'); beriJudul(bar);
      const ob = new MutationObserver(() => beriJudul(bar)); ob.observe(bar, { childList: true, subtree: true }); pengamat.push(ob);
    }
    /* Kartu yang sudah dipindahkan tidak lagi digeser oleh deretan kartu asli. */
    rail.querySelectorAll('.rail-sep,.rail-edge').forEach(x => x.remove());
    ws.classList.add('hc-ws'); ws.append(panggung); if (bar) ws.append(bar);
    if (fokus && fokus !== document.activeElement && panggung.contains(fokus)) fokus.focus({ preventScroll: true });
    slot().forEach(pantulkan);
    jagaLihat();
    /* Kartu yang diganti utuh diberi lagi gaya kartu carousel
       dan pantulannya diikat ulang, supaya sudutnya tidak kembali membulat. */
    slot().forEach(s => {
      const o = new MutationObserver(() => {
        const k = s.firstElementChild;
        if (k && !k.classList.contains('hc-kartu') && !k.classList.contains('hc-pantul')) { k.classList.add('hc-kartu'); pantulkan(s); }
      });
      o.observe(s, { childList: true });
      pengamat.push(o);
    });

    /* Klik di kiri kotak utama = sebelumnya, di kanannya = berikutnya. Kartu samping tidak menjalankan isinya. */
    panggung.addEventListener('click', e => {
      const s = e.target.closest('.hc-slot');
      if (s && s.dataset.pos === '0') return;
      const tengah = panggung.querySelector('.hc-slot[data-pos="0"]'); if (!tengah) return;
      const r = tengah.firstElementChild.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || s) { e.preventDefault(); e.stopPropagation(); langkah(s ? +s.dataset.pos : e.clientX < r.left ? -1 : 1); }
    }, true);
    /* Swipe sentuh. */
    let x0 = null, y0 = 0;
    panggung.addEventListener('pointerdown', e => {
      x0 = null;
      if (e.pointerType === 'mouse') return;
      x0 = e.clientX; y0 = e.clientY;
    });
    panggung.addEventListener('pointerup', e => {
      if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) langkah(dx < 0 ? 1 : -1);
    });
    panggung.addEventListener('pointercancel', () => { x0 = null; });
    susun();
    ukur();
    /* Memindahkan kartu menghapus posisi gulir kalender: buka lagi di hari ini. */
    if (window.BI_HOME_CALENDAR && BI_HOME_CALENDAR.tampil) BI_HOME_CALENDAR.tampil();
    buka();
    if (window.ResizeObserver) { ro = new ResizeObserver(jadwalUkur); ro.observe(panggung); }
  }

  /* Jendela melewati batas laptop dan tablet: Beranda digambar ulang dengan susunan yang sesuai. */
  SEMPIT.addEventListener('change', () => {
    const st = window.BAKERZIN_STATE;
    if (st && st.page === 'dashboard' && document.querySelector('#workspace .dash-bento') && typeof window.renderPage === 'function') window.renderPage();
  });

  /* Panah kiri/kanan, kecuali saat sedang mengetik atau memakai kartu tengah (misalnya memilih tanggal kalender). */
  document.addEventListener('keydown', e => {
    if (!panggung || !panggung.isConnected || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement;
    if (a && a !== document.body && (!panggung.contains(a) || a.closest('.hc-kartu'))) return;
    e.preventDefault(); langkah(e.key === 'ArrowRight' ? 1 : -1);
  });

  /* Header diam: .main dibungkus .hc-gulir, satu-satunya area yang bisa digulir (gaya di home-carousel.css).
     Saat pindah halaman, posisi gulir kembali ke atas; saat halaman yang sama digambar ulang, posisinya dibiarkan. */
  function bungkusGulir() {
    const app = document.getElementById('app'), main = app && app.querySelector(':scope > .main');
    if (!main || app.querySelector(':scope > .hc-gulir')) return;
    const g = document.createElement('div'); g.className = 'hc-gulir';
    main.before(g); g.append(main);
    const ws = document.getElementById('workspace');
    let halaman = window.BAKERZIN_STATE && BAKERZIN_STATE.page;
    if (ws) new MutationObserver(() => {
      const kini = window.BAKERZIN_STATE && BAKERZIN_STATE.page;
      if (kini !== halaman) { halaman = kini; g.scrollTop = 0; }
    }).observe(ws, { childList: true });
  }
  /* Langsung, sebelum kartu disusun: membungkus belakangan menghapus posisi gulir kalender. */
  if (document.querySelector('#app > .main') || document.readyState !== 'loading') bungkusGulir(); else document.addEventListener('DOMContentLoaded', bungkusGulir);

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
    const wrap = document.createElement('div'); wrap.className = 'hc-lihat';
    const tombol = document.createElement('button'); tombol.type = 'button'; tombol.className = 'hc-lihat-btn';
    tombol.setAttribute('aria-haspopup', 'menu'); tombol.setAttribute('aria-expanded', 'false'); tombol.title = 'Siapa yang bisa melihat';
    const menu = document.createElement('div'); menu.className = 'hc-lihat-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('popover', 'auto');
    const sub = document.createElement('div'); sub.className = 'hc-lihat-sub'; sub.setAttribute('role', 'group'); sub.setAttribute('aria-label', 'Pilih outlet'); sub.setAttribute('popover', 'auto');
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
      const isi = document.createElement('div'); isi.className = 'hc-lihat-list';
      const pakai = document.createElement('button'); pakai.type = 'button'; pakai.className = 'hc-lihat-pakai'; pakai.textContent = 'Pakai';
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
      /* Di layar sempit tidak ada tempat di kanan maupun kiri menu: daftar menempel di tepi kanan layar. */
      if (s.right > innerWidth - 8) sub.style.left = Math.round(m.left - s.width - 4 >= 8 ? m.left - s.width - 4 : Math.max(8, innerWidth - 8 - s.width)) + 'px';
      if (s.bottom > innerHeight - 8) sub.style.top = Math.max(8, Math.round(innerHeight - 8 - s.height)) + 'px';
      const c = sub.querySelector('input'); if (c) c.focus();
    }
    function isiMenu() {
      const isi = PILIH_LIHAT.map(([v, t]) => {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(st.v === v));
        b.textContent = t; b.onclick = () => pilih(v); return b;
      });
      if (isHQ()) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'hc-lihat-lanjut'; b.setAttribute('role', 'menuitemradio');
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
    if (!box || box.querySelector(':scope > .hc-lihat')) return;
    const x = buatLihat(); if (depan) box.prepend(x.node); else box.append(x.node);
    const form = box.closest('form'); if (form) form.addEventListener('reset', () => x.reset());
  }
  function pasangLihat() {
    pasangSatu('#homeCalendar #ev-add .ev-act', true);
    pasangSatu('#homeTasks #ht-add .nf-c', false);
  }
  const nilaiDari = sel => { const n = document.querySelector(sel + ' .hc-lihat'), x = n && LIHAT.get(n); return x ? x.value() : null; };
  window.BI_CAL_VISIBILITY = () => nilaiDari('#homeCalendar #ev-add');
  window.BI_TASK_VISIBILITY = () => nilaiDari('#homeTasks #ht-add');

  /* "ResizeObserver loop completed with undelivered notifications" hanya peringatan browser yang tidak merusak apa pun.
     Deretan kartu asal disembunyikan, tetapi pengamat ukuran milik home-calendar.js masih menyetel
     --tepi pada deretan itu setiap kali ukurannya berubah, sehingga browser melaporkannya. Pesan ini disaring sebelum
     sampai ke kotak "JavaScript Error" (pendengar fase capture berjalan lebih dulu); galat lain tetap tampil. */
  addEventListener('error', e => {
    if (e && typeof e.message === 'string' && /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/.test(e.message)) {
      e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);

  window.BI_HOME_CAROUSEL = { pasang: pasang, lepas: lepas };
  /* Beranda bisa sudah digambar (dari cache, atau server menjawab cepat) sebelum berkas ini selesai dimuat. */
  if (window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard' && document.querySelector('#workspace > .dash-bento.rail')) pasang();
}());
