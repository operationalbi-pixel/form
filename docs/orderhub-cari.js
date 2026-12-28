/* OrderHub Admin · cari per kolom. Satu aturan untuk tabel pesanan, Delivery Set dan Pickup Set For Kurir:
   ikon di header melebar ke kiri menjadi kapsul isian, dan tetap terbuka selama masih ada isinya. */
(function (global) {
  'use strict';
  var esc = function (v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); };
  var icon = function (n) { return '<span class="material-icons" aria-hidden="true">' + n + '</span>'; };
  var fieldOf = function (box) { return box.querySelector('input,select'); };
  var picks = function (field) { return field.type === 'date' || field.tagName === 'SELECT'; };

  // label = keterangan di dalam kapsul; control = HTML input atau select.
  function html(label, control) {
    return '<span class="oh-f">' + control + (/^<select|type="date"/.test(control) ? '<span class="oh-f-text" data-ph="' + esc(label) + '" aria-hidden="true">' + esc(label) + '</span>' : '')
      + '<button type="button" class="oh-f-btn" title="' + esc(label) + '" aria-label="' + esc(label) + '" aria-expanded="false">' + icon('search') + '</button></span>';
  }
  function sync(box) {
    var field = fieldOf(box); if (!field) return;
    var button = box.querySelector('.oh-f-btn'), text = box.querySelector('.oh-f-text'), open = !!field.value || box.classList.contains('is-active');
    var name = open ? 'Hapus dan tutup pencarian' : field.getAttribute('aria-label');
    box.classList.toggle('is-open', open); box.classList.toggle('has-value', !!field.value);
    button.setAttribute('aria-expanded', open); button.setAttribute('aria-label', name); button.title = name;
    button.firstElementChild.textContent = open ? 'close' : 'search';
    if (!text) return;
    if (!field.value) text.textContent = text.dataset.ph;
    else if (field.tagName === 'SELECT') text.textContent = field.options[field.selectedIndex].text;
    else { var d = new Date(field.value + 'T00:00:00'), o = { day: 'numeric', month: 'short' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; text.textContent = d.toLocaleDateString('id-ID', o); }
  }
  function syncAll(root) { (root || document).querySelectorAll('.oh-f').forEach(sync); }
  function pick(field) { try { field.showPicker(); } catch (e) { /* peramban lama: tetap bisa diklik */ } }
  function close(box) {
    var field = fieldOf(box); box.classList.remove('is-active');
    if (field.value) { field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); }
    sync(box);
  }
  var boxOf = function (e) { var box = e.target.closest && e.target.closest('.oh-f'); return box && fieldOf(box) ? box : null; };

  document.addEventListener('mousedown', function (e) { if (e.target.closest('.oh-f-btn')) e.preventDefault(); });
  document.addEventListener('click', function (e) {
    var box = boxOf(e); if (!box) return;
    var field = fieldOf(box);
    if (!e.target.closest('.oh-f-btn')) { if (e.target === field && field.type === 'date') pick(field); return; }
    if (box.classList.contains('is-open')) { close(box); field.blur(); return; }
    box.classList.add('is-active'); sync(box); field.focus({ preventScroll: true });
    // Daftar pilihan dan tanggal langsung terbuka setelah kapsulnya selesai melebar.
    if (picks(field)) setTimeout(function () { if (document.activeElement === field) pick(field); }, 280);
  });
  document.addEventListener('focusin', function (e) { var box = boxOf(e); if (box && e.target === fieldOf(box)) { box.classList.add('is-active'); sync(box); } });
  document.addEventListener('focusout', function (e) { var box = boxOf(e); if (box && e.target === fieldOf(box)) { box.classList.remove('is-active', 'is-typing'); sync(box); } });
  document.addEventListener('keydown', function (e) {
    var box = boxOf(e); if (!box || e.target !== fieldOf(box)) return;
    if (e.key === 'Escape') { e.preventDefault(); close(box); box.querySelector('.oh-f-btn').focus(); }
    else if (e.target.type === 'date' && e.key !== 'Tab') box.classList.add('is-typing');
  });
  ['input', 'change'].forEach(function (n) { document.addEventListener(n, function (e) { var box = boxOf(e); if (box) sync(box); }); });

  global.OH_CARI = { html: html, sync: syncAll };
})(window);
