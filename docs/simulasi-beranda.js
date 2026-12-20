/* Simulasi Beranda 3D (dipakai simulasi-beranda.html saja).
   Setelah Beranda digambar (data asli dari home-tasks.js dan home-calendar.js), kartu Informasi, Tasks dan Kalender
   dipindahkan ke panggung 3D: kartu aktif di tengah menghadap depan, kartu kiri dan kanan miring ke tengah dan mundur.
   Geser dengan klik di kiri atau kanan kotak utama (termasuk kartu samping), panah kiri/kanan, atau swipe sentuh.
   Logo header dipindah ke atas ucapan selamat, dan header menyatu dengan latar (simulasi-beranda.css).
   Di ponsel dan tablet tidak ada perubahan (sama seperti Beranda asli). */
(function () {
  'use strict';
  const SEMPIT = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');
  const JENIS = [['bento-news', 'Informasi'], ['bento-task', 'Tasks'], ['kal', 'Kalender']];
  let aktif = 'bento-task', panggung = null;

  const kartu = () => panggung ? [...panggung.querySelectorAll('.sim-kartu')] : [];
  const jenis = k => JENIS.find(([c]) => k.classList.contains(c))[0];
  function susun() {
    const list = kartu(), n = list.length; if (!n) return;
    let a = list.findIndex(k => jenis(k) === aktif); if (a < 0) { a = 0; aktif = jenis(list[0]); }
    list.forEach((k, i) => { k.dataset.pos = n === 2 ? (i === a ? 0 : 1) : ((i - a + n + 1) % n) - 1; });
  }
  function langkah(arah) {
    const list = kartu(), n = list.length; if (!n) return;
    const a = Math.max(0, list.findIndex(k => jenis(k) === aktif));
    aktif = jenis(list[(a + arah + n) % n]); susun();
  }

  function pasang() {
    panggung = null;
    if (SEMPIT.matches) return;
    const ws = document.getElementById('workspace'), rail = ws && ws.querySelector('.dash-bento.rail');
    if (!rail) return;
    const list = JENIS.map(([c]) => rail.querySelector(':scope > .' + c)).filter(Boolean);
    if (!list.length) return;
    panggung = document.createElement('section');
    panggung.className = 'sim-panggung'; panggung.tabIndex = 0;
    panggung.setAttribute('aria-roledescription', 'carousel'); panggung.setAttribute('aria-label', 'Kartu Beranda');
    const rel = document.createElement('div'); rel.className = 'sim-rel';
    list.forEach(k => { k.classList.add('sim-kartu'); rel.append(k); });
    panggung.innerHTML = '<span class="sim-lencana">Simulasi 3D</span>';
    panggung.prepend(rel);
    /* Logo header ikut ke atas ucapan selamat. */
    const logo = document.querySelector('#app .app-header .top-brand'), sisi = rail.querySelector('.bento-side');
    if (logo && sisi && !sisi.querySelector('.sim-logo')) { const c = logo.cloneNode(true); c.classList.remove('top-brand'); c.classList.add('sim-logo'); c.removeAttribute('id'); sisi.prepend(c); }
    /* Kartu yang sudah dipindahkan tidak lagi digeser oleh deretan kartu asli. */
    rail.querySelectorAll('.rail-sep,.rail-edge').forEach(x => x.remove());
    ws.classList.add('sim-ws'); ws.append(panggung);

    /* Klik di kiri kotak utama = sebelumnya, di kanannya = berikutnya. Kartu samping tidak menjalankan isinya. */
    panggung.addEventListener('click', e => {
      const k = e.target.closest('.sim-kartu');
      if (k && k.dataset.pos === '0') return;
      const tengah = panggung.querySelector('.sim-kartu[data-pos="0"]'); if (!tengah) return;
      const r = tengah.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || k) { e.preventDefault(); e.stopPropagation(); langkah(k ? +k.dataset.pos : e.clientX < r.left ? -1 : 1); }
    }, true);
    /* Swipe sentuh. Di kartu Informasi dengan beberapa berita, swipe tetap untuk berganti berita. */
    let x0 = null, y0 = 0;
    panggung.addEventListener('pointerdown', e => {
      x0 = null;
      if (e.pointerType === 'mouse') return;
      if (e.target.closest('.bento-news') && panggung.querySelector('.bento-news .bento-dots') && e.target.closest('.sim-kartu[data-pos="0"]')) return;
      x0 = e.clientX; y0 = e.clientY;
    });
    panggung.addEventListener('pointerup', e => {
      if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) langkah(dx < 0 ? 1 : -1);
    });
    panggung.addEventListener('pointercancel', () => { x0 = null; });
    susun();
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
