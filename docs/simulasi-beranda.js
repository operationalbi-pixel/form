/* Simulasi Beranda 3D (dipakai simulasi-beranda.html saja).
   Setelah Beranda digambar (data asli dari home-tasks.js dan home-calendar.js), kartu Informasi, Tasks dan Kalender
   dipindahkan ke panggung 3D: kartu aktif di tengah menghadap depan, kartu kiri dan kanan miring ke tengah dan mundur.
   Geser dengan klik kartu samping, tombol Sebelumnya/Berikutnya, panah kiri/kanan, atau swipe sentuh.
   Di ponsel dan tablet tidak ada perubahan (sama seperti Beranda asli). */
(function () {
  'use strict';
  const SEMPIT = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');
  const JENIS = [['bento-news', 'Informasi'], ['bento-task', 'Tasks'], ['kal', 'Kalender']];
  const panah = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  let aktif = 'bento-task', panggung = null;

  const kartu = () => panggung ? [...panggung.querySelectorAll('.sim-kartu')] : [];
  const jenis = k => JENIS.find(([c]) => k.classList.contains(c))[0];
  function susun() {
    const list = kartu(), n = list.length; if (!n) return;
    let a = list.findIndex(k => jenis(k) === aktif); if (a < 0) { a = 0; aktif = jenis(list[0]); }
    list.forEach((k, i) => { k.dataset.pos = n === 2 ? (i === a ? 0 : 1) : ((i - a + n + 1) % n) - 1; });
    panggung.querySelectorAll('[data-ke]').forEach(b => b.setAttribute('aria-current', b.dataset.ke === aktif));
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
    const ada = JENIS.filter(([c]) => list.some(k => k.classList.contains(c)));
    panggung.innerHTML = '<span class="sim-lencana">Simulasi 3D</span><div class="sim-kendali">' +
      '<button type="button" data-arah="-1" aria-label="Kartu sebelumnya">' + panah('M14.5 6 8.5 12l6 6') + 'Sebelumnya</button>' +
      ada.map(([c, nama]) => '<button type="button" data-ke="' + c + '">' + nama + '</button>').join('') +
      '<button type="button" data-arah="1" aria-label="Kartu berikutnya">Berikutnya' + panah('m9.5 6 6 6-6 6') + '</button></div>';
    panggung.prepend(rel);
    /* Kartu yang sudah dipindahkan tidak lagi digeser oleh deretan kartu asli. */
    rail.querySelectorAll('.rail-sep,.rail-edge').forEach(x => x.remove());
    ws.classList.add('sim-ws'); ws.append(panggung);

    /* Klik kartu samping: bawa ke tengah tanpa menjalankan isinya. */
    panggung.addEventListener('click', e => {
      const b = e.target.closest('.sim-kendali button');
      if (b) { if (b.dataset.arah) langkah(+b.dataset.arah); else { aktif = b.dataset.ke; susun(); } return; }
      const k = e.target.closest('.sim-kartu');
      if (k && k.dataset.pos !== '0') { e.preventDefault(); e.stopPropagation(); aktif = jenis(k); susun(); }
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
