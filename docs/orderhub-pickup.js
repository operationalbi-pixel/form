/*
 * OrderHub Admin · tab Pickup Set For Kurir.
 * Tanggal pickup = Tanggal Kirim dikurangi aturan H-1 s/d H-7 (aturan umum, bisa beda per pesanan).
 * Satu baris di sini = satu alamat: barang dari pesanan yang sama untuk penerima dan alamat yang sama digabung.
 * Baris data mengikuti getAdminDeliveryManifest: 0-20 kolom Delivery Set, 21 tanggal kirim yyyy-MM-dd,
 * 22 No AWB, 23 Status Kurir, 24 Keterangan, 25 Foto Keterangan, 26 Tanggal Pickup (dikunci saat Delivered).
 */
(function (global) {
  'use strict';
  var WAIT = 'Menunggu Pickup', OTHER = 'Other Status', DAY = 86400000;
  var STATUS = [['Delivered', 's-del'], ['Arrived At Sort Facility', 's-arr'], ['Departed From Sort Facility', 's-dep'], ['With Delivery Courier', 's-cou'], ['Return', 's-ret']];
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var S = { session: '', data: null, items: [], loadedAt: 0, pending: false, req: 0, view: 'kalender', month: null, day: '', q: '', cari: {}, filter: '', from: '', to: '', hide: {}, editing: '', error: '' };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icon = function (n) { return '<span class="material-icons" aria-hidden="true">' + n + '</span>'; };
  var t = function (v) { return String(v == null ? '' : v).trim(); };
  function shift(key, days) { return key ? new Date(Date.parse(key + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10) : ''; }
  function today() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }
  function short(key) { if (!key) return '-'; var p = key.split('-'); return Number(p[2]) + ' ' + BULAN[p[1] - 1].slice(0, 3) + ' ' + p[0]; }
  function long(key) { return HARI[new Date(key + 'T00:00:00Z').getUTCDay()] + ', ' + Number(key.slice(8)) + ' ' + BULAN[key.slice(5, 7) - 1] + ' ' + key.slice(0, 4); }
  function cls(status) { if (!status || status === WAIT) return 's-wait'; var f = STATUS.find(function (s) { return s[0] === status; }); return f ? f[1] : 's-oth'; }
  function statusOf(row) { return t(row[15]).toLowerCase() === 'selesai' ? 'Delivered' : t(row[23]) || WAIT; }
  function link(url) { return /^(https?:|data:image\/)/i.test(url) ? url : ''; }
  function token() { return typeof adminSessionToken === 'undefined' ? '' : adminSessionToken; }
  function call(fn) {
    var args = [].slice.call(arguments, 1).concat(token());
    return new Promise(function (ok, no) { var run = google.script.run.withSuccessHandler(ok).withFailureHandler(no); run[fn].apply(run, args); });
  }

  function build() {
    var map = new Map();
    S.data.rows.forEach(function (r) {
      var addr = t(r[11]), key = addr ? [r[0], t(r[7]).toLowerCase(), addr.toLowerCase()].join('|') : r[0] + '|' + r[1];
      var it = map.get(key);
      if (!it) {
        it = { key: key, order: t(r[0]), ids: [], kirim: r[21] || '', nama: t(r[7]), company: t(r[8]), telp: t(r[9]), alamat: addr, pengirim: t(r[2]) || t(r[3]), dari: t(r[2]) ? t(r[3]) : '', telpDari: t(r[4]), awb: '', st: '', ket: '', fotoKet: '', oleh: '', tgl: '', jam: '', foto: '', fix: '', barang: [], qty: 0 };
        map.set(key, it);
      }
      it.ids.push(t(r[1])); it.qty += Number(r[6]) || 1;
      it.barang.push(t(r[5]) + ' × ' + (Number(r[6]) || 1));
      it.awb = it.awb || t(r[22]); it.ket = it.ket || t(r[24]); it.fotoKet = it.fotoKet || t(r[25]); it.fix = it.fix || t(r[26]);
      it.oleh = it.oleh || t(r[18]); it.tgl = it.tgl || t(r[16]); it.jam = it.jam || t(r[17]); it.foto = it.foto || t(r[19]);
      // Alamat baru Delivered bila semua barangnya selesai.
      var st = statusOf(r); it.st = !it.st ? st : it.st === 'Delivered' ? st : it.st;
    });
    S.items = Array.from(map.values());
    S.items.forEach(function (it) {
      var own = S.data.orders[it.order]; it.own = own != null; it.h = Number(it.own ? own : S.data.defaultH);
      it.pickup = it.st === 'Delivered' && it.fix ? it.fix : shift(it.kirim, -it.h);
    });
    S.items.sort(function (a, b) { return (a.pickup || '9').localeCompare(b.pickup || '9') || a.nama.localeCompare(b.nama); });
  }

  function load(force) {
    if (!token()) return;
    if (S.session !== token()) S = Object.assign(S, { session: token(), data: null, items: [], loadedAt: 0, pending: false, editing: '', error: '' });
    if (!S.data) { S.error = ''; render(); }
    if (S.pending || (!force && S.loadedAt && Date.now() - S.loadedAt < 15000)) { if (S.data) render(); return; }
    S.pending = true; var req = ++S.req;
    call('getPickupSet').then(function (data) {
      if (req !== S.req) return;
      S.pending = S.spin = false; S.loadedAt = Date.now(); S.error = ''; S.data = data; build();
      if (!S.day) pickDay();
      if (!S.editing) render();
    }, function (e) {
      if (req !== S.req) return;
      S.pending = S.spin = false; S.error = e.message || String(e);
      if (!S.data || !S.editing) render();
      if (!S.data) return; if (force) showNotification('Belum diperbarui', S.error, 'error');
    });
  }
  // Tanggal pertama yang dibuka: hari ini, atau tanggal pickup terdekat yang masih punya alamat.
  function pickDay() {
    var now = today(), open = S.items.filter(function (i) { return i.pickup && i.st !== 'Delivered'; });
    var next = open.find(function (i) { return i.pickup >= now; }) || open[open.length - 1];
    S.day = open.some(function (i) { return i.pickup === now; }) || !next ? now : next.pickup;
    S.month = S.day.slice(0, 7);
  }

  function awbHtml(it) {
    if (S.editing === it.key) return '<input class="pk-awb-in" data-awb="' + esc(it.key) + '" value="' + esc(it.awb) + '" maxlength="60" placeholder="Ketik No AWB" aria-label="No AWB ' + esc(it.nama) + '">';
    return it.awb ? '<button type="button" class="pk-awb" data-do="awb" data-key="' + esc(it.key) + '" title="Ubah No AWB"><span>' + esc(it.awb) + '</span>' + icon('edit') + '</button>'
      : '<button type="button" class="pk-awb is-empty" data-do="awb" data-key="' + esc(it.key) + '" title="Isi No AWB" aria-label="Isi No AWB">' + icon('add') + '<span>AWB</span></button>';
  }
  function stHtml(it) {
    return '<button type="button" class="pk-st ' + cls(it.st) + '" data-do="status" data-key="' + esc(it.key) + '" aria-haspopup="menu"' + (it.busy ? ' disabled' : '') + '><span>' + esc(it.busy ? 'Menyimpan…' : it.st) + '</span>' + icon(it.st === 'Delivered' ? 'lock' : 'expand_more') + '</button>';
  }
  function goHtml(it) { return '<button type="button" class="pk-go" data-do="detail" data-key="' + esc(it.key) + '" aria-label="Buka detail ' + esc(it.nama || it.order) + '" title="Buka detail">' + icon('chevron_right') + '</button>'; }
  function photo(url, label) { url = link(url); return url ? '<a class="pk-photo" href="' + esc(url) + '" target="_blank" rel="noopener">' + (/^data:/.test(url) ? '<img src="' + esc(url) + '" alt="' + label + '">' : icon('photo') + label) + '</a>' : ''; }
  function matches(it) { var q = S.q.toLowerCase().split(/\s+/).filter(Boolean), hay = [it.awb, it.pengirim, it.dari, it.nama, it.company, it.telp, it.alamat, it.order, it.st, it.oleh, it.ket].join(' ').toLowerCase(); return q.every(function (w) { return hay.includes(w); }); }
  // Cari per kolom di tabel Semua alamat; di HP (tanpa header tabel) dipakai satu kolom cari.
  var wide = function () { return innerWidth >= 860; };
  var KOLOM = { awb: function (i) { return i.awb; }, nama: function (i) { return i.nama + ' ' + i.company; }, telp: function (i) { return i.telp; }, alamat: function (i) { return i.alamat; }, oleh: function (i) { return i.oleh; } };
  function found(it) { return wide() ? Object.keys(KOLOM).every(function (k) { return KOLOM[k](it).toLowerCase().includes((S.cari[k] || '').trim().toLowerCase()); }) : matches(it); }
  function headCell(h) {
    if (h[1] === 'status') return '<th scope="col" class="oh-h"><span class="oh-h-t">Status</span><span class="oh-f pk-pick' + (S.filter ? ' is-open has-value ' + cls(S.filter) : '') + '"><button type="button" class="oh-f-text" data-do="filter" tabindex="-1">' + (S.filter || 'Cari status') + '</button><button type="button" class="oh-f-btn" data-do="' + (S.filter ? 'unfilter' : 'filter') + '" aria-haspopup="menu" title="' + (S.filter ? 'Hapus filter status' : 'Cari status') + '" aria-label="' + (S.filter ? 'Hapus filter status, sekarang ' + S.filter : 'Cari status') + '">' + icon(S.filter ? 'close' : 'search') + '</button></span></th>';
    return '<th scope="col" class="oh-h"><span class="oh-h-t">' + h[0] + '</span>' + (h[1] ? OH_CARI.html('Cari ' + h[2], '<input type="search" data-cari="' + h[1] + '" value="' + esc(S.cari[h[1]] || '') + '" placeholder="Cari ' + h[2] + '" aria-label="Cari ' + h[2] + '">') : '') + '</th>';
  }
  function search(ph) { return '<label class="pk-search">' + icon('search') + '<input type="search" id="pk-q" value="' + esc(S.q) + '" placeholder="Cari" aria-label="' + ph + '"></label>'; }

  function ic(n, label, text) { return '<span class="pk-ic" title="' + label + '">' + icon(n) + '<span class="sr-only">' + label + ' </span>' + text + '</span>'; }
  function tools() {
    return '<button type="button" id="pickup-rule-btn" data-do="rule" title="Aturan Pickup" aria-label="Aturan Pickup, sekarang H-' + S.data.defaultH + '">' + icon('event_repeat') + '<b id="pickup-rule-h">H-' + S.data.defaultH + '</b></button>'
      + '<button type="button" class="pk-ib' + (S.spin ? ' is-spin' : '') + '" data-do="reload" title="Muat ulang" aria-label="Muat ulang">' + icon('refresh') + '</button>';
  }

  function calendar() {
    var y = Number(S.month.slice(0, 4)), m = Number(S.month.slice(5)) - 1, first = S.month + '-01';
    var lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var by = {};
    S.items.forEach(function (i) { if (!i.pickup) return; var d = by[i.pickup] || (by[i.pickup] = { a: 0, done: 0 }); d.a++; if (i.st === 'Delivered') d.done++; });
    var cells = '', start = shift(first, -lead), n = Math.ceil((lead + days) / 7) * 7, now = today();
    for (var k = 0; k < n; k++) {
      var key = shift(start, k), d = by[key], out = key.slice(0, 7) !== S.month, done = d && d.done === d.a;
      cells += '<button type="button" class="pk-day' + (out ? ' is-out' : '') + (d ? ' has' : '') + (done ? ' is-done' : '') + (key === now ? ' is-today' : key > now ? ' is-next' : '') + (key === S.day ? ' is-on' : '') + '" data-do="day" data-day="' + key + '" aria-pressed="' + (key === S.day) + '" aria-label="' + long(key) + (d ? ', ' + d.done + ' dari ' + d.a + ' alamat delivered' : ', tidak ada pickup') + '"><span class="pk-num">' + Number(key.slice(8)) + (key.slice(8) === '01' ? ' ' + BULAN[key.slice(5, 7) - 1].slice(0, 3) : '') + '</span>'
        + (d ? '<span class="pk-addr"><b>' + d.done + '/' + d.a + '</b> <i>alamat</i></span>'
          + '<span class="pk-prog" aria-hidden="true"><span style="width:' + d.done / d.a * 100 + '%"></span></span>' : '') + '</button>';
    }
    return '<section class="pk-card" aria-label="Kalender pickup"><div class="pk-head"><h3>' + BULAN[m] + ' <span>' + y + '</span></h3><div class="pk-tools">' + tools() + '</div><button type="button" class="pk-ib" data-do="today" title="Hari ini" aria-label="Hari ini">' + icon('today') + '</button><button type="button" class="pk-ib" data-do="prev" aria-label="Bulan sebelumnya">' + icon('chevron_left') + '</button><button type="button" class="pk-ib" data-do="next" aria-label="Bulan berikutnya">' + icon('chevron_right') + '</button></div>'
      + '<div class="pk-scroll"><div class="pk-week">' + ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(function (h) { return '<span>' + h + '</span>'; }).join('') + '</div><div class="pk-grid" style="--r:' + n / 7 + '">' + cells + '</div></div></section>';
  }
  function shipHtml(it) {
    return '<span class="pk-ship">' + ic('local_shipping', 'Tanggal kirim', short(it.kirim).replace(/ \d{4}$/, '')) + (it.st === 'Delivered' ? '' : '<button type="button" class="pk-h' + (it.own ? ' is-own' : '') + '" data-do="own" data-key="' + esc(it.key) + '" title="Atur pickup pesanan ' + esc(it.order) + '" aria-label="Pickup H-' + it.h + ', atur pesanan ' + esc(it.order) + '">' + icon('event_repeat') + (it.own ? 'H-' + it.h : '') + '</button>') + '</span>';
  }
  // Satu pengirim satu judul; semua penerimanya di tanggal itu bercabang di bawahnya.
  function senderKey(i) { return i.pengirim ? (i.pengirim + '|' + i.telpDari).toLowerCase() : i.order; }
  function groupHtml(list, all) {
    var a = list[0], one = list.every(function (i) { return i.order === a.order; }), open = list.find(function (i) { return i.st !== 'Delivered'; }) || a;
    // Saat mencari, hasil selalu terbuka supaya tidak ada yang tersembunyi.
    var k = senderKey(a), shut = !!S.hide[k] && !S.q, n = all.filter(function (i) { return senderKey(i) === k; });
    return '<section class="pk-group' + (shut ? ' is-shut' : '') + '"><div class="pk-from"><h4><button type="button" data-do="fold" data-k="' + esc(k) + '" aria-expanded="' + !shut + '">' + icon('expand_more') + '<span class="pk-sender"><span class="pk-sname">' + esc(a.pengirim || 'Pengirim belum diisi') + '</span><span class="pk-count"><b>' + n.length + '</b> alamat</span>' + (a.dari ? '<small>' + esc(a.dari) + '</small>' : '') + '</span></button></h4>' + (one ? shipHtml(open) : '') + '</div>'
      + (shut ? '' : '<div class="pk-kids">' + list.map(function (i) { return rowHtml(i, !one); }).join('') + '</div>') + '</section>';
  }
  function rowHtml(it, ship) {
    var note = it.st === 'Delivered' ? ic('how_to_reg', 'Diterima oleh', '<span><b>' + esc(it.oleh || '-') + '</b>' + (it.tgl ? '<small>' + esc(it.tgl + ' ' + it.jam) + '</small>' : '') + '</span>') + photo(it.foto, 'Foto')
      : it.ket ? ic('notes', 'Keterangan', '<span>' + esc(it.ket) + '</span>') + photo(it.fotoKet, 'Foto') : '';
    return '<article class="pk-row"><div class="pk-who" data-open="' + esc(it.key) + '"><div class="pk-grow"><h5 class="pk-name">' + esc(it.nama || 'Penerima belum diisi') + (it.telp ? '<span class="pk-tel"> | ' + esc(it.telp) + '</span>' : '') + '</h5><p class="pk-ad">' + esc(it.alamat || 'Alamat belum diisi') + '</p></div></div><div class="pk-side">' + stHtml(it) + goHtml(it) + '</div>'
      + '<div class="pk-meta">' + awbHtml(it) + '<span>' + esc(it.barang.join(', ')) + '</span>' + (ship ? shipHtml(it) : '') + '</div>'
      + (note ? '<div class="pk-note">' + note + '</div>' : '') + '</article>';
  }
  function longHead(key) { var p = key.split('-'); return Number(p[2]) + ' ' + BULAN[p[1] - 1] + ' <span>' + HARI[new Date(key + 'T00:00:00Z').getUTCDay()] + '</span>'; }
  function dayRows() {
    var all = S.items.filter(function (i) { return i.pickup === S.day; }), rows = all.filter(matches);
    var map = new Map(); rows.forEach(function (i) { var k = senderKey(i); if (map.has(k)) map.get(k).push(i); else map.set(k, [i]); });
    return Array.from(map.values()).sort(function (a, b) { return a[0].pengirim.localeCompare(b[0].pengirim); }).map(function (g) { return groupHtml(g, all); }).join('') || '<div class="pk-none">' + icon(all.length ? 'search_off' : 'event_available') + (all.length ? 'Tidak ditemukan' : 'Tidak ada pickup') + '</div>';
  }
  function dayList() {
    var all = S.items.filter(function (i) { return i.pickup === S.day; });
    return '<section class="pk-card" aria-label="Alamat tanggal terpilih"><div class="pk-head"><h3>' + longHead(S.day) + '</h3>' + (all.length ? '<div class="pk-sum"><span><b>' + all.length + '</b> alamat</span></div>' : '') + '</div>' + (all.length > 4 || S.q ? search('Cari AWB, nama atau alamat') : '') + '<div class="pk-list" id="pk-body">' + dayRows() + '</div></section>';
  }
  var bucket = function (it) { return it.st === WAIT || STATUS.some(function (s) { return s[0] === it.st; }) ? it.st : OTHER; };
  // Tombol filter status: di header kolom Status; di HP (tanpa header tabel) tampil di samping kolom cari.
  function filterBtn(extra) {
    return '<button type="button" class="pk-filter' + extra + (S.filter ? ' is-on ' + cls(S.filter) : '') + '" data-do="filter" aria-haspopup="menu" title="Filter status" aria-label="Filter status' + (S.filter ? ', sekarang ' + S.filter : '') + '"><span>' + (S.filter || 'Status') + '</span>' + icon('arrow_drop_down') + '</button>';
  }
  function inRange(i) { return (!S.from || (i.pickup && i.pickup >= S.from)) && (!S.to || (i.pickup && i.pickup <= S.to)); }
  function rangeHtml() {
    var f = function (w, l) { return '<button type="button" class="pk-date' + (S[w] ? ' is-set' : '') + '" data-do="date" data-w="' + w + '" aria-haspopup="dialog" aria-label="Tanggal pickup ' + l.toLowerCase() + (S[w] ? ', ' + long(S[w]) : '') + '">' + (S[w] ? '' : icon('event')) + '<span>' + (S[w] ? short(S[w]) : l) + '</span></button>'; };
    return '<div class="pk-range" role="group" aria-label="Filter tanggal pickup">' + f('from', 'Dari') + '<i aria-hidden="true"></i>' + f('to', 'Ke') + (S.from || S.to ? '<button type="button" class="pk-ib" data-do="undate" title="Hapus filter tanggal" aria-label="Hapus filter tanggal">' + icon('close') + '</button>' : '') + '</div>';
  }
  function allRows() {
    var rows = S.items.filter(function (i) { return (!S.filter || bucket(i) === S.filter) && inRange(i) && found(i); }).sort(function (a, b) { return (b.pickup || '').localeCompare(a.pickup || '') || a.nama.localeCompare(b.nama); }), td = function (l, h) { return '<td data-l="' + l + '">' + h + '</td>'; }, dash = '<span class="pk-dash">-</span>';
    return rows.map(function (it) {
        return '<tr data-open="' + esc(it.key) + '">' + td('No AWB', '<span>' + awbHtml(it) + '</span>') + td('Nama', '<span><b>' + esc(it.nama || 'Belum diisi') + '</b><span class="pk-sub">' + ic('event', 'Pickup', short(it.pickup)) + '</span></span>') + td('No Telp', '<span>' + (esc(it.telp) || dash) + '</span>') + td('Alamat', '<span>' + (esc(it.alamat) || 'Alamat belum diisi') + '</span>')
          + td('Status', '<span>' + stHtml(it) + (it.ket && it.st !== 'Delivered' ? '<span class="pk-sub">' + esc(it.ket) + '</span>' : '') + '</span>') + td('Received By', '<span>' + (it.oleh ? esc(it.oleh) + '<span class="pk-sub">' + esc(it.tgl + ' ' + it.jam) + '</span>' : dash) + '</span>') + td('Bukti Foto', '<span>' + (photo(it.st === 'Delivered' ? it.foto : it.fotoKet, 'Lihat') || dash) + '</span>') + '<td class="pk-gocell">' + goHtml(it) + '</td></tr>';
      }).join('') || '<tr class="pk-nol"><td colspan="8"><div class="pk-none">' + icon('search_off') + 'Tidak ditemukan</div></td></tr>';
  }
  function allTable() {
    return '<table class="pk-table"><colgroup><col style="width:15%"><col style="width:14%"><col style="width:12.5%"><col style="width:21%"><col style="width:16%"><col style="width:12%"><col style="width:7.5%"><col style="width:44px"></colgroup><thead><tr>' + [['No AWB', 'awb', 'no AWB'], ['Nama', 'nama', 'nama'], ['No Telp', 'telp', 'no telp'], ['Alamat', 'alamat', 'alamat'], ['Status', 'status'], ['Received By', 'oleh', 'penerima'], ['Bukti Foto']].map(headCell).join('') + '<th><span class="sr-only">Detail</span></th></tr></thead><tbody>' + allRows() + '</tbody></table>';
  }
  function fill() { $('pk-body').querySelector('tbody').innerHTML = allRows(); $('pk-body').scrollTop = 0; }
  function allList() {
    return '<section class="pk-card" style="flex:1" aria-label="Semua alamat"><div class="pk-bar"><h3>Semua alamat</h3>' + search('Cari AWB, nama, telp, alamat atau penerima') + rangeHtml() + filterBtn(' is-hp') + '<div class="pk-tools">' + tools() + '</div></div><div class="pk-list" id="pk-body">' + allTable() + '</div></section>';
  }
  // Pra-loading: bulan dan tanggal sudah pasti, jadi langsung tampil; yang berkilau hanya yang menunggu data.
  function skeleton() {
    var month = S.month || today().slice(0, 7), y = Number(month.slice(0, 4)), m = Number(month.slice(5)) - 1, first = month + '-01';
    var lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, n = Math.ceil((lead + new Date(Date.UTC(y, m + 1, 0)).getUTCDate()) / 7) * 7, start = shift(first, -lead), cells = '';
    var w = function (width, height, more) { return '<i class="pk-w' + (more ? ' ' + more : '') + '" style="width:' + width + ';height:' + height + 'px"></i>'; };
    for (var k = 0; k < n; k++) {
      var key = shift(start, k), out = key.slice(0, 7) !== month;
      cells += '<div class="pk-day' + (out ? ' is-out' : '') + (key === today() ? ' is-today' : '') + '"><span class="pk-num">' + Number(key.slice(8)) + (key.slice(8) === '01' ? ' ' + BULAN[key.slice(5, 7) - 1].slice(0, 3) : '') + '</span>' + (out ? '' : w('44%', 8, 'pk-w-n') + w('auto', 6, 'pk-w-b')) + '</div>';
    }
    var row = function (a, b) { return '<div class="pk-row"><div>' + w(a, 12) + w(b, 9) + w('46%', 9) + '</div>' + w('92px', 12) + '</div>'; };
    var group = function (name, rows) { return '<div class="pk-group">' + w(name, 14) + '<div class="pk-kids">' + rows + '</div></div>'; };
    return '<p class="pk-sr" role="status">Memuat data pickup</p><div class="pk-split pk-wait" aria-hidden="true"><div class="pk-card"><div class="pk-head"><h3>' + BULAN[m] + ' <span>' + y + '</span></h3>' + w('150px', 14) + '</div><div class="pk-scroll"><div class="pk-week">' + ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(function (h) { return '<span>' + h + '</span>'; }).join('') + '</div><div class="pk-grid" style="--r:' + n / 7 + '">' + cells + '</div></div></div>'
      + '<div class="pk-card"><div class="pk-head">' + w('190px', 18) + '</div><div class="pk-search"></div><div class="pk-list">' + group('48%', row('34%', '88%') + row('28%', '80%') + row('38%', '84%')) + group('40%', row('30%', '76%') + row('36%', '86%')) + '</div></div></div>';
  }
  // Ganti bulan: bulan lama keluar ke satu sisi, bulan baru masuk dari sisi lain.
  function slide(sc, old, oldTop, dir) {
    var neu = sc.querySelector('.pk-grid');
    if (!old || !neu || !neu.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    old.classList.add('is-old'); old.inert = true; old.setAttribute('aria-hidden', 'true');
    old.style.top = neu.offsetTop + sc.scrollTop - oldTop + 'px'; sc.appendChild(old);
    var o = { duration: 380, easing: 'cubic-bezier(.22,.8,.25,1)', fill: 'forwards' };
    old.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + -100 * dir + '%)', opacity: 0 }], o).onfinish = function () { old.remove(); };
    o.fill = 'none'; neu.animate([{ transform: 'translateX(' + 100 * dir + '%)', opacity: 0 }, { transform: 'none', opacity: 1 }], o);
  }
  // Tanggal yang dimaksud dibawa naik dari balik kapsul.
  function reveal(sc, which) { var on = sc && sc.querySelector('.pk-day' + which); if (sc) sc.scrollTop = on ? Math.max(0, on.offsetTop + on.offsetHeight + 68 - sc.clientHeight) : 0; }
  function render() {
    var root = $('pickup-set'); if (!root) return;
    // Selama layar ditekan jangan digambar ulang: elemen yang ditekan akan hilang dan kliknya tidak terbaca.
    // Begitu juga saat menu terbuka: menggambar ulang menggeser gulir dan menutup menunya.
    if ((S.down || menuOpen()) && S.data) { S.late = true; return; }
    S.late = false;
    if (!S.data) { root.innerHTML = !S.error ? skeleton() : '<div class="pk-card" style="flex:1"><p class="pk-none" role="status">Data pickup gagal dimuat. ' + esc(S.error) + '<br><br><button type="button" class="pk-today" data-do="reload">Coba lagi</button></p></div>'; reveal(root.querySelector('.pk-scroll'), '.is-today'); return; }
    var body = $('pk-body'), keep = body ? body.scrollTop : 0, tag = S.view + S.day + S.filter + S.from + S.to, act = document.activeElement, col = act && act.dataset.cari, q = act && (act.id === 'pk-q' || col) ? act.selectionStart : null;
    var sc = root.querySelector('.pk-scroll'), scTop = sc ? sc.scrollTop : 0, lama = root.querySelector('.pk-grid:not(.is-old)');
    var ketik = root.querySelector('.pk-awb-in'), isi = null;
    if (ketik && !ketik.selesai && ketik.dataset.awb === S.editing) { isi = ketik.value; ketik.selesai = true; }
    root.innerHTML = '<div class="pk-capsule" role="group" aria-label="Tampilan"><button type="button" data-do="view" data-v="kalender" aria-pressed="' + (S.view === 'kalender') + '" title="Kalender" aria-label="Kalender">' + icon('calendar_month') + '</button><button type="button" data-do="view" data-v="semua" aria-pressed="' + (S.view === 'semua') + '" title="Semua alamat" aria-label="Semua alamat">' + icon('format_list_bulleted') + '</button></div><div class="pk-stage">'
      + (S.view === 'kalender' ? '<div class="pk-split">' + calendar() + dayList() + '</div>' : allList()) + '</div>';
    if (S.tag === tag && $('pk-body')) $('pk-body').scrollTop = keep;
    S.tag = tag;
    // Posisi gulir kalender dipertahankan; saat bulan berganti, tanggal terpilih dibawa ke area yang terlihat.
    sc = root.querySelector('.pk-scroll');
    if (sc) {
      if (S.shown === S.month) sc.scrollTop = scTop; else reveal(sc, '.is-on');
      if (S.shown && S.shown !== S.month) slide(sc, lama, scTop, S.month > S.shown ? 1 : -1);
    }
    S.shown = S.view === 'kalender' ? S.month : '';
    OH_CARI.sync(root);
    act = q === null ? null : col ? root.querySelector('[data-cari="' + col + '"]') : $('pk-q');
    if (act) { act.focus(); try { act.setSelectionRange(q, q); } catch (e) { /* tipe search lama */ } }
    if (S.editing) { var inp = root.querySelector('.pk-awb-in'); if (inp) { inp.focus(); if (isi !== null) inp.value = isi; else inp.select(); } }
  }

  function find(key) { return S.items.find(function (i) { return i.key === key; }); }
  function patch(it, change) { S.data.rows.forEach(function (r) { if (r[0] === it.order && it.ids.includes(t(r[1]))) Object.keys(change).forEach(function (c) { r[c] = change[c]; }); }); build(); }
  function others() { S.loadedAt = 0; if (typeof mfLoadedAt !== 'undefined') mfLoadedAt = 0; }

  function saveAwb(input) {
    var it = find(input.dataset.awb), v = input.value.trim().replace(/\s+/g, ' '); if (!it || input.selesai) return;
    input.selesai = true; if (S.editing === it.key) S.editing = '';
    if (v === it.awb) { render(); return; }
    var old = it.awb; patch(it, { 22: v }); S.req++; S.pending = false; render();
    call('savePickupAwb', it.order, it.ids, v).then(others, function (e) { patch(it, { 22: old }); render(); showNotification('No AWB belum tersimpan', e.message || String(e), 'error'); });
  }

  function menuOpen() { var m = $('pk-menu'); return !!m && !m.hidden; }
  function flush() { if (S.late) setTimeout(function () { if (S.late) render(); }, 0); }
  // Kapsul Status melebar selama daftarnya terbuka, sama seperti kolom lain.
  function pickBox(open) { var x = $('pickup-set').querySelector('.pk-pick'); if (x && !S.filter) ['is-open', 'is-active'].forEach(function (c) { x.classList.toggle(c, open); }); }
  function closeMenu() { pickBox(false); if (menuOpen()) { $('pk-menu').hidden = true; if (S.anchor && S.anchor.isConnected) S.anchor.focus(); flush(); } }
  function openMenu(btn, it) {
    if (it.st === 'Delivered') { showNotification('Sudah Delivered', 'Status Delivered sudah final. Nama penerima atau foto bisa diperbaiki lewat tab Delivery Set.', 'info'); return; }
    var m = menu(), known = STATUS.some(function (s) { return s[0] === it.st; }); S.anchor = btn; S.menuKey = it.key;
    m.innerHTML = STATUS.map(function (s) { return '<button type="button" role="menuitem" class="' + s[1] + (s[0] === it.st ? ' is-cur' : '') + '" data-st="' + s[0] + '"><i></i>' + s[0] + '</button>'; }).join('') + '<hr><button type="button" role="menuitem" class="s-oth' + (!known && it.st !== WAIT ? ' is-cur' : '') + '" data-st="' + OTHER + '"><i></i>' + OTHER + '</button>';
    place(btn);
  }
  function openFilter(btn) {
    var m = menu(), count = {}, list = S.items.filter(inRange); S.anchor = btn; list.forEach(function (i) { count[bucket(i)] = (count[bucket(i)] || 0) + 1; });
    m.innerHTML = [''].concat(WAIT, STATUS.map(function (s) { return s[0]; }), OTHER).map(function (s) { return '<button type="button" role="menuitemradio" aria-checked="' + (S.filter === s) + '" class="' + (s ? cls(s) : 's-all') + (S.filter === s ? ' is-cur' : '') + '" data-f="' + s + '"><i></i>' + (s || 'Semua') + '<b>' + (s ? count[s] || 0 : list.length) + '</b></button>'; }).join('');
    if (btn.closest('.pk-pick')) { S.anchor = btn = btn.closest('.pk-pick').querySelector('.oh-f-btn'); pickBox(true); }
    place(btn);
  }
  // Pemilih tanggal dari / ke.
  function openDate(btn) { S.anchor = btn; S.pick = { w: btn.dataset.w, m: (S[btn.dataset.w] || S.from || S.to || today()).slice(0, 7) }; drawDate(); place(btn); }
  function drawDate() {
    var p = S.pick, first = p.m + '-01', start = shift(first, -((new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7)), h = '', now = today();
    for (var k = 0; k < 42; k++) {
      var d = shift(start, k), end = d === S.from || d === S.to;
      h += '<button type="button" data-d="' + d + '" class="' + (d.slice(0, 7) !== p.m ? 'is-out' : '') + (end ? ' is-end' : S.from && S.to && d > S.from && d < S.to ? ' is-mid' : '') + (d === now ? ' is-now' : '') + '" aria-label="' + long(d) + '"' + (d === S[p.w] ? ' aria-current="date"' : '') + (p.w === 'to' && S.from && d < S.from ? ' disabled' : '') + '>' + Number(d.slice(8)) + '</button>';
    }
    var m = $('pk-menu'); m.className = 'is-cal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', p.w === 'from' ? 'Tanggal dari' : 'Tanggal ke');
    m.innerHTML = '<div class="pk-cal-h"><b>' + BULAN[p.m.slice(5) - 1] + ' ' + p.m.slice(0, 4) + '</b><button type="button" data-n="-1" aria-label="Bulan sebelumnya">' + icon('chevron_left') + '</button><button type="button" data-n="1" aria-label="Bulan berikutnya">' + icon('chevron_right') + '</button></div><div class="pk-cal-g">' + ['S', 'S', 'R', 'K', 'J', 'S', 'M'].map(function (x) { return '<span aria-hidden="true">' + x + '</span>'; }).join('') + h + '</div>';
  }
  function pickDate(b) {
    if (b.dataset.n) { var y = S.pick.m.split('-'); S.pick.m = new Date(Date.UTC(y[0], y[1] - 1 + Number(b.dataset.n), 1)).toISOString().slice(0, 7); drawDate(); $('pk-menu').querySelector('[data-n="' + b.dataset.n + '"]').focus(); return; }
    var w = S.pick.w; S[w] = b.dataset.d; if (w === 'from' && S.to && S.to < S.from) S.to = '';
    closeMenu(); render();
    // Setelah Dari dipilih, langsung lanjut ke Ke bila masih kosong.
    var next = $('pickup-set').querySelector('[data-w="' + (w === 'from' && !S.to ? 'to' : w) + '"]'); if (!next) return;
    if (w === 'from' && !S.to) openDate(next); else next.focus();
  }
  function menu() { var m = $('pk-menu'); m.className = ''; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Pilih status'); return m; }
  function place(btn) {
    var m = $('pk-menu'); m.hidden = false;
    var r = btn.getBoundingClientRect(), h = m.offsetHeight, w = m.offsetWidth;
    m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    (m.querySelector('[aria-current],.is-cur') || m.querySelector('.is-now:not(:disabled)') || m.querySelector('button')).focus({ preventScroll: true });
  }
  function choose(status) {
    var it = find(S.menuKey); closeMenu(); if (!it) return;
    if (status === 'Delivered' || status === 'Return' || status === OTHER) return ask(it, status);
    if (status !== it.st) send(it, { status: status });
  }
  function send(it, p) {
    it.busy = true; render(); S.req++; S.pending = false;
    return call('savePickupStatus', it.order, it.ids, p).then(function (res) {
      var c = { 23: p.status, 24: p.note || '', 25: res.notePhoto || '' };
      if (p.status === 'Delivered') Object.assign(c, { 15: 'Selesai', 16: p.date.split('-').reverse().join('/'), 17: p.time, 18: p.receiver, 19: res.proof || '', 26: it.pickup });
      patch(it, c); others(); render(); if (p.status === 'Delivered' && typeof loadOrders === 'function') loadOrders(true);
    }, function (e) { it.busy = false; render(); throw e; });
  }
  function dialog(html, onSubmit) {
    var d = $('pk-dialog'); d.innerHTML = '<form class="pk-form" novalidate>' + html + '</form>';
    var f = d.firstChild, err = f.querySelector('.pk-err');
    f.onsubmit = function (e) {
      e.preventDefault(); var b = f.querySelector('[type=submit]'); if (b.disabled) return;
      var label = b.textContent; err.textContent = '';
      Promise.resolve().then(function () { b.disabled = true; b.textContent = 'Menyimpan…'; return onSubmit(f); }).then(function () { if (f.isConnected) d.close(); }, function (x) { b.disabled = false; b.textContent = label; err.textContent = x.message || String(x); if (x.field) x.field.focus(); });
    };
    f.querySelector('[data-x]').onclick = function () { d.close(); };
    d.showModal(); return f;
  }
  function need(input, msg) { if (input.value.trim()) return input.value.trim(); var e = new Error(msg); e.field = input; throw e; }
  // Foto dikecilkan dulu supaya unggah dari HP cepat.
  function readPhoto(input) {
    var file = input.files[0]; if (!file) return Promise.resolve(null);
    if (!/^image\//.test(file.type)) return Promise.reject(new Error('File harus berupa foto.'));
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('Foto tidak bisa dibaca. Pilih foto JPG atau PNG.')); };
      img.onload = function () { var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok({ data: c.toDataURL('image/jpeg', .82).split(',')[1], mimeType: 'image/jpeg' }); };
      img.src = url;
    });
  }
  var drop = function (label) { return '<label class="pk-drop">' + icon('photo_camera') + '<span>' + label + '</span><input type="file" name="foto" accept="image/*"></label>'; };
  var act = '<p class="pk-err" role="alert"></p><div class="pk-act"><button type="button" data-x>Batal</button><button type="submit">Simpan</button></div>';
  function ask(it, status) {
    var who = '<p class="pk-lead">' + esc(it.nama || 'Penerima belum diisi') + (it.awb ? ', AWB ' + esc(it.awb) : '') + '</p>', now = new Date(Date.now() + 7 * 3600000).toISOString(), f;
    if (status === 'Delivered') {
      f = dialog('<h2>Paket diterima</h2>' + who + '<label>Nama penerima<input name="nama" maxlength="120" autocomplete="off"></label><div class="pk-two"><label>Tanggal terima<input type="date" name="tgl" value="' + now.slice(0, 10) + '"></label><label>Jam terima (WIB)<input type="time" name="jam" value="' + now.slice(11, 16) + '"></label></div>' + drop('Foto bukti terima (wajib)') + act, function (f) {
        var p = { status: status, receiver: need(f.nama, 'Isi nama penerima.'), date: need(f.tgl, 'Isi tanggal terima.'), time: need(f.jam, 'Isi jam terima.') };
        if (!f.foto.files[0]) { var e = new Error('Tambahkan foto bukti terima.'); e.field = f.foto; throw e; }
        return readPhoto(f.foto).then(function (x) { p.photo = x; return send(it, p); });
      });
    } else {
      var other = status === OTHER, own = other && it.st !== WAIT && !STATUS.some(function (s) { return s[0] === it.st; });
      f = dialog('<h2>' + (other ? 'Status lain' : 'Paket kembali') + '</h2>' + who + (other ? '<label>Status<input name="st" maxlength="60" autocomplete="off" placeholder="Contoh: Alamat Tidak Ditemukan" value="' + esc(own ? it.st : '') + '"></label>' : '') + '<label>Keterangan<textarea name="ket" maxlength="500">' + esc(own || it.st === status ? it.ket : '') + '</textarea></label>' + drop('Foto <em>(opsional)</em>') + act, function (f) {
        var p = { status: other ? need(f.st, 'Isi nama status.') : status, note: need(f.ket, 'Isi keterangan.') };
        // Nama status baku tidak boleh diketik di sini, supaya syarat Delivered dan Return tidak terlewat.
        if (other && [WAIT, OTHER].concat(STATUS.map(function (s) { return s[0]; })).some(function (s) { return s.toLowerCase() === p.status.toLowerCase(); })) { var e = new Error('Status itu sudah ada di pilihan. Pilih langsung dari daftar.'); e.field = f.st; throw e; }
        return readPhoto(f.foto).then(function (x) { p.photo = x; return send(it, p); });
      });
    }
    f.foto.onchange = function () { var file = this.files[0], box = this.parentNode, im = box.querySelector('img,.material-icons'); if (!file) return; var img = new Image(); img.alt = ''; img.src = URL.createObjectURL(file); im.replaceWith(img); box.querySelector('span').textContent = 'Foto terpilih'; };
    f.querySelector('input,textarea').focus();
  }
  // Detail memakai popup Delivery Set yang sama; mfRows disamakan dulu dengan data di halaman ini.
  function detail(key) {
    var it = find(key); if (!it) return;
    mfRows = S.data.rows.slice(); mfSession = token(); mfRequest++; mfPending = false; mfLoadedAt = 0; sortManifest(); updateManifestBadge();
    openManifestDetail(mfRows.findIndex(function (r) { return r[0] === it.order && t(r[1]) === it.ids[0]; }), { key: key, order: it.order, ids: it.ids.slice() });
  }
  // Perubahan dari popup detail (edit alamat, penerima, foto) langsung dipakai di kalender dan list.
  function sync() { if (!$('sec-orders').classList.contains('pickup-open') || !S.data || !mfRows.length) return; S.data.rows = mfRows.slice(); S.req++; S.pending = false; build(); render(); load(true); }
  function deliver(key, receiver, date, time, input) {
    var it = find(key); if (!it) return Promise.reject(new Error('Data alamat sudah berubah. Tutup lalu buka lagi detailnya.'));
    if (!input.files[0]) return Promise.reject(new Error('Tambahkan foto bukti terima.'));
    return readPhoto(input).then(function (x) { return send(it, { status: 'Delivered', receiver: receiver, date: date, time: time, photo: x }); });
  }
  function hPicker(cur) { return '<div class="pk-hs" role="group" aria-label="Aturan pickup">' + [1, 2, 3, 4, 5, 6, 7].map(function (n) { return '<button type="button" data-h="' + n + '" aria-pressed="' + (n === cur) + '">H-' + n + '</button>'; }).join('') + '</div>'; }
  function bindH(f, cur, kirim) {
    var set = function (n) { f.dataset.h = n; f.querySelectorAll('[data-h]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.h) === n)); }); f.querySelector('.pk-ex').innerHTML = ic('event_repeat', 'Pickup', '<b>' + short(shift(kirim, -n)) + '</b>') + icon('arrow_forward') + ic('local_shipping', 'Kirim', '<b>' + short(kirim) + '</b>'); };
    f.querySelectorAll('[data-h]').forEach(function (b) { b.onclick = function () { set(Number(b.dataset.h)); }; }); set(cur);
  }
  function rule() {
    if (!S.data) return;
    var f = dialog('<h2>Aturan Pickup</h2><p class="pk-lead">Semua pesanan yang belum Delivered</p>' + hPicker(S.data.defaultH) + '<p class="pk-ex"></p>' + act, function (f) {
      var h = Number(f.dataset.h); return call('savePickupRule', h).then(function () { S.data.defaultH = h; S.req++; S.pending = false; others(); build(); render(); });
    });
    bindH(f, S.data.defaultH, today().slice(0, 4) + '-12-25');
  }
  function ruleOwn(it) {
    var save = function (h) { return call('savePickupOrderRule', it.order, h).then(function () { if (h == null) delete S.data.orders[it.order]; else S.data.orders[it.order] = h; S.req++; S.pending = false; others(); build(); render(); }); };
    var n = S.items.filter(function (i) { return i.order === it.order; }).length;
    var f = dialog('<h2>Pickup ' + esc(it.order) + '</h2><p class="pk-lead">Pesanan ini saja' + (n > 1 ? ', ' + n + ' alamat' : '') + '</p>' + hPicker(it.h) + '<p class="pk-ex"></p>' + (it.own ? '<button type="button" class="pk-link">Kembali ke H-' + S.data.defaultH + '</button>' : '') + act, function (f) { return save(f.dataset.ikut ? null : Number(f.dataset.h)); });
    bindH(f, it.h, it.kirim || today());
    var l = f.querySelector('.pk-link'); if (l) l.onclick = function () { f.dataset.ikut = 1; f.requestSubmit(); };
  }
  function move(n) { var y = Number(S.month.slice(0, 4)), m = Number(S.month.slice(5)) - 1 + n; S.month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); render(); }

  function start() {
    document.body.insertAdjacentHTML('beforeend', '<div id="pk-menu" role="menu" aria-label="Ubah status" hidden></div><dialog id="pk-dialog" aria-label="Pickup kurir"></dialog>');
    var root = $('pickup-set');
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-do]');
      if (!b) { var o = e.target.closest('[data-open]'); if (o && !e.target.closest('a,input,button') && !String(getSelection())) detail(o.dataset.open); return; } var a = b.dataset.do, it = b.dataset.key && find(b.dataset.key);
      if (a === 'day') { S.day = b.dataset.day; S.month = S.day.slice(0, 7); S.q = ''; render(); var c = root.querySelector('.pk-day.is-on'); if (c) c.focus({ preventScroll: true }); if (innerWidth < 860) { var l = root.querySelectorAll('.pk-card')[1]; if (l) l.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
      else if (a === 'today') { S.day = today(); S.month = S.day.slice(0, 7); render(); }
      else if (a === 'prev') move(-1); else if (a === 'next') move(1);
      else if (a === 'view') { S.view = b.dataset.v; S.q = ''; S.cari = {}; render(); }
      else if (a === 'filter') openFilter(b);
      else if (a === 'unfilter') { S.filter = ''; render(); }
      else if (a === 'date') openDate(b);
      else if (a === 'undate') { S.from = S.to = ''; render(); }
      else if (a === 'fold') { var fk = b.dataset.k; S.hide[fk] = !S.hide[fk]; render(); root.querySelectorAll('[data-do=fold]').forEach(function (x) { if (x.dataset.k === fk) x.focus({ preventScroll: true }); }); }
      else if (a === 'reload') { S.error = ''; S.spin = !!S.data; if (S.data) b.classList.add('is-spin'); load(true); }
      else if (a === 'rule') rule();
      else if (a === 'detail' && it) detail(it.key);
      else if (a === 'awb' && it) { S.editing = it.key; render(); }
      else if (a === 'status' && it) openMenu(b, it);
      else if (a === 'own' && it) ruleOwn(it);
    });
    root.addEventListener('input', function (e) { if (e.target.id === 'pk-q') { S.q = e.target.value; if (S.view === 'semua') fill(); else $('pk-body').innerHTML = dayRows(); } else if (e.target.dataset.cari) { S.cari[e.target.dataset.cari] = e.target.value; fill(); } });
    matchMedia('(min-width: 860px)').addEventListener('change', function () { if (S.data) render(); });
    root.addEventListener('keydown', function (e) { if (!e.target.classList.contains('pk-awb-in')) return; if (e.key === 'Enter') { e.preventDefault(); saveAwb(e.target); } else if (e.key === 'Escape') { e.target.selesai = true; S.editing = ''; render(); } });
    root.addEventListener('focusout', function (e) { var x = e.target; if (!x.classList.contains('pk-awb-in') || x.selesai) return;
      // Bila pindah karena klik, tunggu kliknya selesai dulu supaya tombol yang diklik tidak keburu digambar ulang.
      if (S.down) document.addEventListener('pointerup', function () { setTimeout(function () { saveAwb(x); }, 0); }, { once: true }); else saveAwb(x); });
    document.addEventListener('pointerdown', function () { S.down = true; }, true);
    ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { S.down = false; flush(); }, true); });
    $('pk-menu').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.d || b.dataset.n) return pickDate(b); if (b.dataset.st) return choose(b.dataset.st); S.filter = b.dataset.f; closeMenu(); render(); });
    $('pk-menu').addEventListener('keydown', function (e) {
      var l = [].slice.call(this.querySelectorAll('button')), i = l.indexOf(document.activeElement);
      if (this.className === 'is-cal' && /^Arrow/.test(e.key)) {
        e.preventDefault(); var c = document.activeElement.dataset.d; if (!c) return; var to = shift(c, { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]);
        if (S.pick.w === 'to' && S.from && to < S.from) return; if (to.slice(0, 7) !== S.pick.m) { S.pick.m = to.slice(0, 7); drawDate(); } this.querySelector('[data-d="' + to + '"]').focus(); return;
      }
      if (this.className === 'is-cal' && e.key === 'Tab') return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); }
    });
    document.addEventListener('pointerdown', function (e) { var m = $('pk-menu'); if (!m.hidden && !m.contains(e.target)) { m.hidden = true; pickBox(false); } });
    document.addEventListener('scroll', function (e) { if (menuOpen() && !$('pk-menu').contains(e.target)) { $('pk-menu').hidden = true; pickBox(false); flush(); } }, true);
    var again = function () { if (document.visibilityState === 'visible' && $('sec-orders').classList.contains('pickup-open') && !$('sec-orders').classList.contains('oh-show-other') && !$('pk-dialog').open && !$('manifest-detail').open && !S.editing && $('pk-menu').hidden && !S.items.some(function (i) { return i.busy; })) load(); };
    $('manifest-detail').addEventListener('close', sync);
    setInterval(again, 30000); document.addEventListener('visibilitychange', again);
  }
  // Ringkasan kurir untuk tab Delivery Set dan detail pesanan.
  function inline(awb, status) { awb = t(awb); status = t(status); return awb || status ? '<div class="pk-inline">' + (awb ? '<span>AWB <b>' + esc(awb) + '</b></span>' : '') + (status ? '<span class="pk-st ' + cls(status) + '">' + esc(status) + '</span>' : '') + '</div>' : ''; }
  global.OH_PICKUP = { load: load, rule: rule, deliver: deliver, sync: sync, inline: inline, cls: cls };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
