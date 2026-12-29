/*
 * Delivery Partner Portal: halaman Pickup Set For Kurir untuk mitra ekspedisi, tanpa login.
 * Terpisah dari order-hampers-admin.html dan orderhub-pickup.js; tidak memakai sesi admin.
 *
 * Kode rahasia dibaca dari alamat (#k=KODE) dan dikirim ke server di setiap panggilan.
 * Server OrderHub (Apps Script, doPost { fn, args }) yang memutuskan kode itu berlaku atau tidak:
 *   partnerGetPickupSet(kode)                          -> { rows, orders, defaultH }
 *   partnerSavePickupAwb(kode, order, ids, awb)        -> { success }
 *   partnerSavePickupStatus(kode, order, ids, payload) -> { success, proof, notePhoto }
 * Baris data sama dengan Pickup Set For Kurir (lihat orderhub-pickup.js); kolom yang tidak
 * perlu dilihat ekspedisi (telp pengirim, kartu ucapan) sudah dikosongkan oleh server.
 */
(function (global) {
  'use strict';
  var WAIT = 'Menunggu Pickup', OTHER = 'Other Status', DAY = 86400000;
  var STATUS = [['With Delivery Courier', 's-cou'], ['Departed From Sort Facility', 's-dep'], ['Arrived At Sort Facility', 's-arr'], ['Delivered', 's-del'], ['Return', 's-ret']];
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var config = global.BAKERZIN_CONFIG || {};
  var API_URL = config.ORDERHUB_API_URL || '';
  var S = { key: '', data: null, items: [], month: '', day: '', q: '', error: '', busy: {}, editing: '', loadedAt: 0, pending: false };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var t = function (v) { return String(v == null ? '' : v).trim(); };
  var icon = function (n) { return '<span class="material-icons" aria-hidden="true">' + n + '</span>'; };
  function shift(key, days) { return key ? new Date(Date.parse(key + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10) : ''; }
  function today() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }
  function long(key) { return HARI[new Date(key + 'T00:00:00Z').getUTCDay()] + ', ' + Number(key.slice(8)) + ' ' + BULAN[key.slice(5, 7) - 1] + ' ' + key.slice(0, 4); }
  function cls(st) { if (!st || st === WAIT) return 's-wait'; var f = STATUS.find(function (s) { return s[0] === st; }); return f ? f[1] : 's-oth'; }
  function link(url) { return /^(https?:|data:image\/)/i.test(url) ? url : ''; }

  // Kode dibaca dari bagian # supaya tidak ikut terkirim ke server GitHub Pages atau ke situs lain.
  function readKey() {
    var m = /(?:^|[#&])k=([A-Za-z0-9_-]{24,128})(?:&|$)/.exec(location.hash || '');
    return m ? m[1] : '';
  }

  function call(fn) {
    var args = [S.key].concat([].slice.call(arguments, 1));
    if (!API_URL) return Promise.reject(new Error('Alamat server belum diatur.'));
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args }),
      redirect: 'follow'
    }).then(function (r) {
      if (!r.ok) throw new Error('Server membalas HTTP ' + r.status + '.');
      return r.text();
    }).then(function (text) {
      var d; try { d = JSON.parse(text); } catch (e) { throw new Error('Balasan server tidak terbaca.'); }
      if (!d || d.ok !== true) throw new Error((d && d.error) || 'Server gagal memproses permintaan.');
      var res = d.result;
      if (res && res.success === false) throw new Error(res.message || 'Permintaan ditolak.');
      return res;
    });
  }

  // Satu baris di sini = satu alamat, sama seperti Pickup Set For Kurir.
  function statusOf(r) { return t(r[15]).toLowerCase() === 'selesai' ? 'Delivered' : t(r[23]) || WAIT; }
  function build() {
    var map = new Map();
    (S.data.rows || []).forEach(function (r) {
      var addr = t(r[11]), key = addr ? [r[0], t(r[7]).toLowerCase(), addr.toLowerCase()].join('|') : r[0] + '|' + r[1];
      var it = map.get(key);
      if (!it) {
        it = { key: key, order: t(r[0]), ids: [], kirim: r[21] || '', nama: t(r[7]), company: t(r[8]), telp: t(r[9]), alamat: addr, pengirim: t(r[2]) || t(r[3]), dari: t(r[2]) ? t(r[3]) : '', awb: '', st: '', ket: '', fotoKet: '', oleh: '', tgl: '', jam: '', foto: '', fix: '', barang: [] };
        map.set(key, it);
      }
      it.ids.push(t(r[1]));
      it.barang.push(t(r[5]) + ' × ' + (Number(r[6]) || 1));
      it.awb = it.awb || t(r[22]); it.ket = it.ket || t(r[24]); it.fotoKet = it.fotoKet || t(r[25]); it.fix = it.fix || t(r[26]);
      it.oleh = it.oleh || t(r[18]); it.tgl = it.tgl || t(r[16]); it.jam = it.jam || t(r[17]); it.foto = it.foto || t(r[19]);
      var st = statusOf(r); it.st = !it.st ? st : it.st === 'Delivered' ? st : it.st;
    });
    S.items = Array.from(map.values());
    S.items.forEach(function (it) {
      var own = (S.data.orders || {})[it.order], h = Number(own != null ? own : S.data.defaultH) || 1;
      it.pickup = it.st === 'Delivered' && it.fix ? it.fix : shift(it.kirim, -h);
    });
    S.items.sort(function (a, b) { return (a.pickup || '9').localeCompare(b.pickup || '9') || a.nama.localeCompare(b.nama); });
  }
  function find(key) { return S.items.find(function (i) { return i.key === key; }); }
  function patch(it, change) {
    S.data.rows.forEach(function (r) { if (t(r[0]) === it.order && it.ids.indexOf(t(r[1])) >= 0) Object.keys(change).forEach(function (c) { r[c] = change[c]; }); });
    build();
  }

  function load(force) {
    if (S.pending || (!force && S.loadedAt && Date.now() - S.loadedAt < 15000)) return;
    S.pending = true;
    call('partnerGetPickupSet').then(function (data) {
      S.pending = false; S.error = ''; S.loadedAt = Date.now();
      S.data = { rows: (data && data.rows) || [], orders: (data && data.orders) || {}, defaultH: (data && data.defaultH) || 1 };
      build();
      if (!S.day) pickDay();
      if (!S.editing && !$('dp-dialog').open) render();
    }, function (e) {
      S.pending = false; S.error = e.message || String(e);
      if (!S.data) render(); else toast('Belum diperbarui: ' + S.error);
    });
  }
  // Tanggal pertama yang dibuka: hari ini, atau tanggal pickup terdekat yang masih punya alamat.
  function pickDay() {
    var now = today(), open = S.items.filter(function (i) { return i.pickup && i.st !== 'Delivered'; });
    var next = open.find(function (i) { return i.pickup >= now; }) || open[open.length - 1];
    S.day = open.some(function (i) { return i.pickup === now; }) || !next ? now : next.pickup;
    S.month = S.day.slice(0, 7);
  }

  function stats() {
    if (!S.data) { $('dp-stat').innerHTML = ''; return; }
    var inMonth = S.items.filter(function (i) { return i.pickup && i.pickup.slice(0, 7) === S.month; });
    var done = inMonth.filter(function (i) { return i.st === 'Delivered'; }).length;
    var late = inMonth.filter(function (i) { return i.st !== 'Delivered' && i.kirim && i.kirim < today(); }).length;
    $('dp-stat').innerHTML = '<div><b>' + inMonth.length + '</b><span>alamat bulan ini</span></div><div><b>' + done + '</b><span>delivered</span></div><div class="dp-late"><b>' + late + '</b><span>terlambat</span></div>';
  }

  function calendar() {
    var y = Number(S.month.slice(0, 4)), m = Number(S.month.slice(5)) - 1, first = S.month + '-01';
    var lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var by = {};
    S.items.forEach(function (i) { if (!i.pickup) return; var d = by[i.pickup] || (by[i.pickup] = { a: 0, done: 0 }); d.a++; if (i.st === 'Delivered') d.done++; });
    var cells = '', start = shift(first, -lead), n = Math.ceil((lead + days) / 7) * 7, now = today();
    for (var k = 0; k < n; k++) {
      var key = shift(start, k), d = by[key], out = key.slice(0, 7) !== S.month;
      cells += '<button type="button" class="dp-day' + (out ? ' is-out' : '') + (key === now ? ' is-today' : '') + (key === S.day ? ' is-on' : '') + '" data-do="day" data-day="' + key + '" aria-pressed="' + (key === S.day) + '" aria-label="' + long(key) + (d ? ', ' + d.done + ' dari ' + d.a + ' alamat delivered' : ', tidak ada pickup') + '"><span class="dp-n">' + Number(key.slice(8)) + '</span>'
        + (d ? '<span class="dp-c"><b>' + d.done + '/' + d.a + '</b> alamat</span><span class="dp-prog" aria-hidden="true"><span style="width:' + d.done / d.a * 100 + '%"></span></span>' : '') + '</button>';
    }
    return '<section class="dp-card dp-cal" aria-label="Kalender pickup"><div class="dp-cal-h"><h2>' + BULAN[m] + ' <span>' + y + '</span></h2>'
      + '<button type="button" class="dp-ib" data-do="today" title="Hari ini" aria-label="Hari ini">' + icon('today') + '</button>'
      + '<button type="button" class="dp-ib" data-do="prev" aria-label="Bulan sebelumnya">' + icon('chevron_left') + '</button>'
      + '<button type="button" class="dp-ib" data-do="next" aria-label="Bulan berikutnya">' + icon('chevron_right') + '</button></div>'
      + '<div class="dp-week">' + ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(function (h) { return '<span>' + h + '</span>'; }).join('') + '</div><div class="dp-grid">' + cells + '</div></section>';
  }

  function awbHtml(it) {
    if (it.st === 'Delivered') return it.awb ? '<span class="dp-awb is-set">' + icon('qr_code_2') + '<b>' + esc(it.awb) + '</b></span>' : '';
    if (S.editing === it.key) return '<span class="dp-awb is-edit">' + icon('qr_code_2') + '<input data-awb="' + esc(it.key) + '" value="' + esc(it.awb) + '" maxlength="60" placeholder="Ketik No AWB" aria-label="No AWB ' + esc(it.nama) + '" autocomplete="off"><button type="button" data-do="awb-save" data-key="' + esc(it.key) + '">Simpan</button></span>';
    return '<button type="button" class="dp-awb' + (it.awb ? ' is-set' : ' is-empty') + '" data-do="awb" data-key="' + esc(it.key) + '" title="' + (it.awb ? 'Ubah' : 'Isi') + ' No AWB">' + icon(it.awb ? 'qr_code_2' : 'add') + (it.awb ? '<b>' + esc(it.awb) + '</b>' + icon('edit') : '<span>Isi No AWB</span>') + '</button>';
  }
  function stHtml(it) {
    if (S.busy[it.key]) return '<span class="dp-st ' + cls(it.st) + '">Menyimpan…</span>';
    if (it.st === 'Delivered') return '<span class="dp-st s-del" title="Delivered sudah final">' + icon('lock') + 'Delivered</span>';
    var known = it.st === WAIT || STATUS.some(function (s) { return s[0] === it.st; });
    var opts = '<option value="' + WAIT + '"' + (it.st === WAIT ? ' selected' : '') + ' disabled>' + WAIT + '</option>'
      + STATUS.map(function (s) { return '<option' + (s[0] === it.st ? ' selected' : '') + '>' + s[0] + '</option>'; }).join('')
      + (known ? '' : '<option selected disabled>' + esc(it.st) + '</option>') + '<option value="' + OTHER + '">' + OTHER + '…</option>';
    return '<select class="dp-st ' + cls(it.st) + '" data-st="' + esc(it.key) + '" aria-label="Status ' + esc(it.nama) + '">' + opts + '</select>';
  }
  function photo(url, label) { url = link(url); return url ? '<a class="dp-photo" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + icon('photo') + label + '</a>' : ''; }
  function rowHtml(it) {
    var note = it.st === 'Delivered' ? '<div class="dp-note is-ok">' + icon('how_to_reg') + '<span>Diterima oleh <b>' + esc(it.oleh || '-') + '</b>' + (it.tgl ? ' · ' + esc(it.tgl + ' ' + it.jam) : '') + '</span>' + photo(it.foto, 'Foto') + '</div>'
      : it.ket ? '<div class="dp-note">' + icon('notes') + '<span>' + esc(it.ket) + '</span>' + photo(it.fotoKet, 'Foto') + '</div>' : '';
    return '<article class="dp-row"><div class="dp-who"><h4>' + esc(it.nama || 'Penerima belum diisi') + '</h4>' + (it.company ? '<p class="dp-co">' + esc(it.company) + '</p>' : '')
      + '<p class="dp-ad">' + esc(it.alamat || 'Alamat belum diisi') + '</p>' + (it.telp ? '<p class="dp-tel">' + icon('call') + '<a href="tel:' + esc(it.telp.replace(/[^\d+]/g, '')) + '">' + esc(it.telp) + '</a></p>' : '') + '</div>'
      + '<div class="dp-side">' + stHtml(it) + '</div>'
      + '<div class="dp-meta">' + awbHtml(it) + '<span class="dp-items">' + esc(it.barang.join(', ')) + '</span></div>' + note + '</article>';
  }
  function matches(it) {
    var q = S.q.toLowerCase().split(/\s+/).filter(Boolean), hay = [it.awb, it.pengirim, it.dari, it.nama, it.company, it.telp, it.alamat, it.order, it.st, it.oleh, it.ket].join(' ').toLowerCase();
    return q.every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function dayRows() {
    var all = S.items.filter(function (i) { return i.pickup === S.day; }), rows = all.filter(matches), map = new Map();
    rows.forEach(function (i) { var k = (i.pengirim + '|' + i.dari).toLowerCase(); if (map.has(k)) map.get(k).push(i); else map.set(k, [i]); });
    return Array.from(map.values()).sort(function (a, b) { return a[0].pengirim.localeCompare(b[0].pengirim); }).map(function (g) {
      return '<section class="dp-group"><div class="dp-from">' + icon('storefront') + '<span><b>' + esc(g[0].pengirim || 'Pengirim belum diisi') + '</b>' + (g[0].dari ? '<small>' + esc(g[0].dari) + '</small>' : '') + '</span><span class="dp-cnt">' + g.length + ' alamat</span></div>' + g.map(rowHtml).join('') + '</section>';
    }).join('') || '<div class="dp-none">' + icon(all.length ? 'search_off' : 'event_available') + (all.length ? 'Tidak ditemukan' : 'Tidak ada pickup di tanggal ini') + '</div>';
  }
  function dayList() {
    var d = new Date(S.day + 'T00:00:00Z');
    return '<section class="dp-list" aria-label="Daftar alamat"><div class="dp-list-h"><h2>' + d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + ' <span>' + HARI[d.getUTCDay()] + '</span></h2>'
      + '<label class="dp-search">' + icon('search') + '<input type="search" id="dp-q" value="' + esc(S.q) + '" placeholder="Cari nama, alamat, AWB" aria-label="Cari nama, alamat atau No AWB"></label>'
      + '<button type="button" class="dp-ib" data-do="reload" title="Muat ulang" aria-label="Muat ulang">' + icon('refresh') + '</button></div><div id="dp-rows">' + dayRows() + '</div></section>';
  }

  function render() {
    var app = $('dp-app');
    app.setAttribute('aria-busy', String(!S.data && !S.error));
    if (!S.key) { app.innerHTML = message('link_off', 'Link belum lengkap', 'Buka halaman ini dari link yang diberikan Bakerzin.'); stats(); return; }
    if (!S.data) {
      app.innerHTML = S.error ? message('error_outline', 'Halaman belum bisa dibuka', esc(S.error) + '<br><button type="button" class="dp-btn" data-do="reload">Coba lagi</button>') : message('hourglass_empty', 'Memuat jadwal pickup…', '');
      stats(); return;
    }
    var act = document.activeElement, q = act && act.id === 'dp-q' ? act.selectionStart : null;
    app.innerHTML = '<div class="dp-split">' + calendar() + dayList() + '</div>';
    stats();
    if (q !== null) { var s = $('dp-q'); s.focus(); try { s.setSelectionRange(q, q); } catch (e) { /* tidak didukung */ } }
    if (S.editing) { var inp = app.querySelector('[data-awb]'); if (inp) { inp.focus(); inp.select(); } }
  }
  function message(ic, title, body) { return '<div class="dp-card dp-msg">' + icon(ic) + '<h2>' + title + '</h2>' + (body ? '<p>' + body + '</p>' : '') + '</div>'; }

  function toast(text) { var e = $('dp-toast'); e.textContent = text; e.classList.add('is-on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('is-on'); }, 3200); }

  function saveAwb(key) {
    var it = find(key), input = document.querySelector('[data-awb="' + CSS.escape(key) + '"]'); if (!it || !input) return;
    var v = input.value.trim().replace(/\s+/g, ' '); S.editing = '';
    if (v === it.awb) { render(); return; }
    var old = it.awb; patch(it, { 22: v }); render();
    call('partnerSavePickupAwb', it.order, it.ids, v).then(function () { toast(v ? 'No AWB tersimpan' : 'No AWB dikosongkan'); }, function (e) { patch(it, { 22: old }); render(); toast('No AWB belum tersimpan: ' + (e.message || e)); });
  }
  function send(it, p) {
    S.busy[it.key] = true; render();
    return call('partnerSavePickupStatus', it.order, it.ids, p).then(function (res) {
      delete S.busy[it.key];
      var c = { 23: p.status, 24: p.note || '', 25: (res && res.notePhoto) || '' };
      if (p.status === 'Delivered') Object.assign(c, { 15: 'Selesai', 16: p.date.split('-').reverse().join('/'), 17: p.time, 18: p.receiver, 19: (res && res.proof) || '', 26: it.pickup });
      patch(it, c); render(); toast('Status tersimpan: ' + p.status);
    }, function (e) { delete S.busy[it.key]; render(); throw e; });
  }

  // Foto dikecilkan dulu supaya unggah dari HP cepat.
  function readPhoto(input) {
    var file = input.files[0]; if (!file) return Promise.resolve(null);
    if (!/^image\//.test(file.type)) return Promise.reject(new Error('File harus berupa foto.'));
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('Foto tidak bisa dibaca. Pilih foto JPG atau PNG.')); };
      img.onload = function () { var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], mimeType: 'image/jpeg' }); };
      img.src = url;
    });
  }
  function need(input, msg) { if (input.value.trim()) return input.value.trim(); var e = new Error(msg); e.field = input; throw e; }
  function ask(it, status) {
    var d = $('dp-dialog'), now = new Date(Date.now() + 7 * 3600000).toISOString(), other = status === OTHER;
    var who = '<p class="dp-lead">' + esc(it.nama || 'Penerima belum diisi') + (it.awb ? ' · AWB ' + esc(it.awb) : '') + '</p>';
    var drop = function (label) { return '<label class="dp-drop">' + icon('photo_camera') + '<span>' + label + '</span><input type="file" name="foto" accept="image/*"></label>'; };
    var body = status === 'Delivered'
      ? '<h2>Paket diterima</h2>' + who + '<label>Nama penerima<input name="nama" maxlength="120" autocomplete="off"></label><div class="dp-two"><label>Tanggal terima<input type="date" name="tgl" value="' + now.slice(0, 10) + '"></label><label>Jam terima (WIB)<input type="time" name="jam" value="' + now.slice(11, 16) + '"></label></div>' + drop('Foto bukti terima (wajib)')
      : '<h2>' + (other ? 'Status lain' : 'Paket kembali') + '</h2>' + who + (other ? '<label>Status<input name="st" maxlength="60" autocomplete="off" placeholder="Contoh: Alamat Tidak Ditemukan"></label>' : '') + '<label>Keterangan<textarea name="ket" maxlength="500"></textarea></label>' + drop('Foto <em>(boleh kosong)</em>');
    d.innerHTML = '<form class="dp-form" novalidate>' + body + '<p class="dp-err" role="alert"></p><div class="dp-act"><button type="button" data-x>Batal</button><button type="submit">Simpan</button></div></form>';
    var f = d.firstChild, err = f.querySelector('.dp-err'), el = function (n) { return f.elements.namedItem(n); };
    f.querySelector('[data-x]').onclick = function () { d.close(); };
    el('foto').onchange = function () { var file = this.files[0]; if (file) this.parentNode.querySelector('span').textContent = 'Foto terpilih: ' + file.name; };
    f.onsubmit = function (e) {
      e.preventDefault(); var b = f.querySelector('[type=submit]'); if (b.disabled) return; err.textContent = '';
      Promise.resolve().then(function () {
        var p;
        if (status === 'Delivered') {
          p = { status: status, receiver: need(el('nama'), 'Isi nama penerima.'), date: need(el('tgl'), 'Isi tanggal terima.'), time: need(el('jam'), 'Isi jam terima.') };
          if (!el('foto').files[0]) { var x = new Error('Tambahkan foto bukti terima.'); x.field = el('foto'); throw x; }
        } else {
          p = { status: other ? need(el('st'), 'Isi nama status.') : status, note: need(el('ket'), 'Isi keterangan.') };
          if (other && [WAIT, OTHER].concat(STATUS.map(function (s) { return s[0]; })).some(function (s) { return s.toLowerCase() === p.status.toLowerCase(); })) { var y = new Error('Status itu sudah ada di pilihan. Pilih langsung dari daftar.'); y.field = el('st'); throw y; }
        }
        b.disabled = true; b.textContent = 'Menyimpan…';
        return readPhoto(el('foto')).then(function (ph) { p.photo = ph; return send(it, p); });
      }).then(function () { if (d.open) d.close(); }, function (x) { b.disabled = false; b.textContent = 'Simpan'; err.textContent = x.message || String(x); if (x.field) x.field.focus(); });
    };
    d.showModal(); f.querySelector('input,textarea').focus();
  }

  function move(n) { var y = Number(S.month.slice(0, 4)), m = Number(S.month.slice(5)) - 1 + n; S.month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); render(); }

  function start() {
    S.key = readKey();
    S.month = today().slice(0, 7);
    var app = $('dp-app');
    app.addEventListener('click', function (e) {
      var b = e.target.closest('[data-do]'); if (!b) return;
      var a = b.dataset.do, it = b.dataset.key && find(b.dataset.key);
      if (a === 'day') { S.day = b.dataset.day; S.month = S.day.slice(0, 7); S.q = ''; render(); if (innerWidth < 860) { var l = app.querySelector('.dp-list'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
      else if (a === 'today') { S.day = today(); S.month = S.day.slice(0, 7); render(); }
      else if (a === 'prev') move(-1); else if (a === 'next') move(1);
      else if (a === 'reload') { S.error = ''; if (!S.data) render(); load(true); }
      else if (a === 'awb' && it) { S.editing = it.key; render(); }
      else if (a === 'awb-save' && it) saveAwb(it.key);
    });
    app.addEventListener('change', function (e) {
      var s = e.target.closest('[data-st]'); if (!s) return;
      var it = find(s.dataset.st), v = s.value; if (!it) return;
      if (v === 'Delivered' || v === 'Return' || v === OTHER) { render(); ask(it, v); return; }
      if (v !== it.st) send(it, { status: v }).catch(function (x) { toast('Status belum tersimpan: ' + (x.message || x)); });
    });
    app.addEventListener('input', function (e) { if (e.target.id === 'dp-q') { S.q = e.target.value; $('dp-rows').innerHTML = dayRows(); } });
    app.addEventListener('keydown', function (e) {
      if (!e.target.dataset || !e.target.dataset.awb) return;
      if (e.key === 'Enter') { e.preventDefault(); saveAwb(e.target.dataset.awb); }
      else if (e.key === 'Escape') { S.editing = ''; render(); }
    });
    addEventListener('hashchange', function () { var k = readKey(); if (k !== S.key) { S.key = k; S.data = null; S.day = ''; S.error = ''; render(); if (k) load(true); } });
    var again = function () { if (S.key && document.visibilityState === 'visible' && !S.editing && !$('dp-dialog').open && !Object.keys(S.busy).length) load(); };
    setInterval(again, 60000); document.addEventListener('visibilitychange', again);
    render();
    if (S.key) load(true);
  }
  global.DP_PORTAL = { state: S, build: build, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
