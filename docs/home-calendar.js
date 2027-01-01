/* Kalender di Beranda (kartu ketiga yang bisa digeser) dan pengatur geser kartu Beranda.
   Isi kalender: Acara dan Memo (aksi calendar* di Code.gs), kegiatan Project Timeline yang di-Publish,
   dan Task Beranda yang punya tanggal dikerjakan atau deadline (dibaca dari home-tasks.js). */
(function () {
  'use strict';
  const HQ = 'BIHQ', WIB = 7 * 36e5, DAY = 864e5, HOLD = 5000;
  /* Kartu Kalender dibuat sekali dan dilepas dari halaman saat pindah dari Beranda (misalnya ke Project Timeline).
     Pencarian elemen kartu tetap ke kartu itu sendiri, jadi balasan server yang datang terlambat tidak membuat error. */
  const $ = id => board && !board.isConnected ? board.querySelector('#' + id) : document.getElementById(id);
  const $$ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const ic = name => { const s = el('span', 'material-symbols-rounded', name); s.setAttribute('aria-hidden', 'true'); return s; };
  const btn = (cls, label, fn, text) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const clean = v => String(v || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const hex = n => [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  const uid = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : [hex(8), hex(4), '4' + hex(3), '8' + hex(3), hex(12)].join('-');
  const today = () => new Date(Date.now() + WIB).toISOString().slice(0, 10);
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10), day = v => Date.parse(v + 'T00:00:00Z') / DAY;
  const tglPanjang = (v, o) => new Date(v + 'T00:00:00Z').toLocaleDateString('id-ID', Object.assign({}, o, { timeZone: 'UTC' }));
  const pendek = v => tglPanjang(v, { day: 'numeric', month: 'short' });
  const rentang = (a, b) => a === b ? pendek(a) : a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) + '–' + pendek(b) : pendek(a) + ' – ' + pendek(b);
  const pukul = v => String(v || '').replace(':', '.');
  const diam = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* SEMPIT: ponsel dan tablet. Beranda tersusun ke bawah tanpa Kalender, jadi kalender tidak dibuat dan tidak memuat data.
     Batasnya sama dengan home-calendar.css. */
  const hp = matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)');

  /* ---------- Data ---------- */
  const IKON = [['👥', 'Meeting'], ['🎂', 'Ulang Tahun'], ['🎓', 'Training'], ['📹', 'Zoom'], ['🚀', 'Launching'], ['📣', 'Pengumuman'], ['🧹', 'General Cleaning'], ['⭐', 'Star']];
  const IKON_AWAL = '👥';
  const WARNA = ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0d9488', '#db2777'];
  let nik = '', me = '', OUT = [], items = [], status = 'loading', loading = false, lastLoad = 0;
  /* Perubahan yang belum dikonfirmasi server: tetap tampil walau data server datang lebih dulu. */
  const pending = new Map();
  let TODAY = today(), pilih = TODAY, bln = TODAY.slice(0, 7), board = null, agA = null, agB = null;
  /* awal: Beranda baru dibuka dan pengguna belum menggeser kalender. Selama itu kalender dan daftar
     selalu dikembalikan ke tanggal terpilih (hari ini) setiap kali digambar ulang, misalnya saat data
     server tiba atau saat Beranda digambar ulang dan kartu Kalender dipasang lagi (posisi gulir hilang). */
  let awal = false;
  const store = value => { const id = 'bi_home_calendar:' + nik; try { if (value === undefined) return JSON.parse(localStorage.getItem(id) || 'null'); localStorage.setItem(id, JSON.stringify(value)); } catch (error) { /* penyimpanan penuh atau diblokir */ } return null; };
  const api = (action, args) => BAKERZIN_API.call(action, [BAKERZIN_STATE.token].concat(args || [])).then(r => {
    if (r && r.ok) return r.data;
    throw new Error(r && r.error || 'Server tidak merespons.');
  });
  const isHQ = () => me === HQ;
  const semua = () => { const map = new Map(items.map(x => [x.id, x])); pending.forEach((op, id) => { if (op.type === 'delete') map.delete(id); else map.set(id, op.item); }); return [...map.values()]; };
  const acara = () => semua().filter(x => x.kind === 'EVENT');
  const memo = () => semua().filter(x => x.kind === 'MEMO');
  const proyek = () => semua().filter(x => x.kind === 'PROJECT');
  const warna = p => { let h = 0; for (const c of String(p.project || p.title)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return WARNA[h % WARNA.length]; };
  const statusPT = p => p.status === 'Done' ? ['Selesai', 'ok'] : p.status === 'Cancel' ? ['Batal', 'batal'] : p.end < TODAY ? ['Terlambat', 'late'] : p.status === 'On Progress' ? ['Berjalan', 'jalan'] : ['Pending', ''];
  const tugas = () => window.BI_HOME_TASKS && BI_HOME_TASKS.forCalendar ? BI_HOME_TASKS.forCalendar() : [];
  /* Task tampil di tanggal dikerjakan (titik, garis merah) dan di tanggal deadline (ikon target). */
  const taskDi = (tks, x) => tks.filter(t => t.start === x || t.due === x);

  function load(force) {
    if (!nik || loading || !force && Date.now() - lastLoad < 30000) return;
    loading = true; lastLoad = Date.now();
    const owner = nik;
    api('calendar').then(data => {
      if (owner !== nik) return;
      items = data.items || []; OUT = data.outlets || OUT; status = 'ready'; store({ items: items, outlets: OUT });
      if (!using()) draw();
      if (hp.matches) window.dispatchEvent(new CustomEvent('bi:home-calendar'));
    }).catch(error => {
      if (owner === nik && status !== 'ready') { status = 'error'; draw(); }
      console.warn('Kalender Beranda: ' + error.message);
    }).then(() => { loading = false; });
  }
  const using = () => !!board && $('ev-add').classList.contains('on');

  /* ---------- Kalender bertumpuk per bulan, bergulir ke atas-bawah mengikuti daftar di sampingnya ---------- */
  function rentangSiap() {
    if (agA == null || day(pilih) < agA || day(pilih) > agB) { agA = day(pilih) - 14; agB = day(pilih) + 45; return true; }
    /* Sisakan bulan sesudah tanggal terpilih, supaya bulan itu selalu bisa digulir sampai paling atas. */
    agB = Math.max(agB, day(pilih) + 45); return false;
  }
  const blnDari = n => iso(n).slice(0, 7), blnTambah = (m, k) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + k, 1)).toISOString().slice(0, 7);
  function bulanNode(mb, pts, tks, evs, mms) {
    const y = +mb.slice(0, 4), m = +mb.slice(5), awal = day(mb + '-01'), akhir = awal + new Date(Date.UTC(y, m, 0)).getUTCDate() - 1, mulai = awal - new Date(awal * DAY).getUTCDay(), minggu = Math.ceil((akhir - mulai + 1) / 7), cap = 3;
    const blok = el('section', 'kal-m'); blok.dataset.m = mb; blok.append(el('h3', 'kal-mh', tglPanjang(mb + '-01', { month: 'long', year: 'numeric' })));
    for (let w = 0; w < minggu; w++) {
      const d0 = mulai + w * 7, a0 = Math.max(d0, awal), a6 = Math.min(d0 + 6, akhir), wk = el('div', 'kal-wk'), bars = el('div', 'kal-bars'), lajur = [];
      const seg = pts.filter(x => day(x.date) <= a6 && day(x.end) >= a0).map(x => ({ x: x, a: Math.max(day(x.date), a0) - d0, b: Math.min(day(x.end), a6) - d0 })).sort((p, q) => p.a - q.a || (q.b - q.a) - (p.b - p.a));
      seg.forEach(g => { let l = lajur.findIndex(z => z < g.a); if (l < 0) { l = lajur.length; lajur.push(-1); } lajur[l] = g.b; g.l = l; });
      seg.forEach(g => {
        if (g.l >= cap) return;
        const b = el('div', 'kal-bar' + (day(g.x.date) < d0 + g.a ? ' cl' : '') + (day(g.x.end) > d0 + g.b ? ' cr' : '') + (/^(Done|Cancel)$/.test(g.x.status) ? ' ok' : ''));
        b.style.cssText += ';--pt:' + warna(g.x) + ';grid-column:' + (g.a + 1) + ' / span ' + (g.b - g.a + 1) + ';grid-row:' + (g.l + 1);
        bars.append(b);
      });
      for (let i = 0; i < 7; i++) {
        const n = d0 + i;
        if (n < awal || n > akhir) { wk.append(el('span', 'kal-e')); continue; }
        const x = iso(n), mm = mms.filter(q => q.date === x), ev = evs.filter(e => e.date === x), tk = taskDi(tks, x), pt = pts.filter(p => p.date <= x && p.end >= x);
        const jumlah = mm.length + ev.length + tk.length + pt.length, c = btn('kal-d' + (x === TODAY ? ' kini' : '') + (x === pilih ? ' pilih' : ''), tglPanjang(x, { dateStyle: 'full' }) + (jumlah ? ', ' + jumlah + ' jadwal' : ''), () => pilihTgl(x));
        c.dataset.d = x; c.tabIndex = x === pilih ? 0 : -1; if (x === TODAY) c.setAttribute('aria-current', 'date'); c.setAttribute('aria-pressed', x === pilih);
        c.append(el('span', 'kal-n', +x.slice(8)));
        if (ev.length) { const g = el('span', 'kal-bdg'); ev.slice(-2).forEach(e => { const k = el('span', '', e.icon); k.dataset.ev = e.id; g.append(k); }); c.append(g); }
        if (tk.length || mm.length) { const d = el('span', 'kal-dots'); if (mm.length) d.append(el('i', 'memo')); tk.filter(t => t.due !== x).slice(0, 3).forEach(t => d.append(el('i', t.done ? 'ok' : ''))); const dl = tk.filter(t => t.due === x), sisa = dl.filter(t => !t.done).length, n = sisa || dl.length; /* Satu ikon target; angkanya deadline yang belum selesai. */ if (n) { const k = el('span', 'kal-dl' + (sisa ? '' : ' ok')); k.append(ic('target')); if (n > 1) k.append(el('b', '', n)); d.append(k); } c.append(d); }
        wk.append(c);
      }
      wk.append(bars); blok.append(wk);
    }
    return blok;
  }
  function gambar(fokus) {
    if (!board || !board.isConnected || hp.matches) return;
    TODAY = today(); rentangSiap();
    const G = $('kal-grid'), pts = proyek(), tks = tugas(), evs = acara(), mms = memo(), blok = [];
    /* Simpan posisi: bulan dan jarak di dalamnya, supaya kalender tidak meloncat saat digambar ulang. */
    const atas = [...G.querySelectorAll('.kal-m')].find(m => m.offsetTop + m.offsetHeight > G.scrollTop), jangkar = atas ? [atas.dataset.m, G.scrollTop - atas.offsetTop] : null;
    for (let mb = blnDari(agA - 7); mb <= blnDari(agB + 7); mb = blnTambah(mb, 1)) blok.push(bulanNode(mb, pts, tks, evs, mms));
    G.replaceChildren(...blok);
    if (jangkar) { const m = G.querySelector('.kal-m[data-m="' + jangkar[0] + '"]'); if (m) G.scrollTop = m.offsetTop + jangkar[1]; }
    judulBulan(); kepala(); hitungMundur(); agenda(true);
    window.dispatchEvent(new CustomEvent('bi:home-calendar'));
    if (fokus) { const f = G.querySelector('[tabindex="0"]'); if (f) f.focus(); }
  }
  /* Daftar dan kalender digulir ke tanggal terpilih. */
  function tampilPilih() { keTgl(pilih, false); const y = yMinggu(pilih); if (y != null) kalKe(y - 24, true); }
  const draw = () => { gambar(); if (awal && board && board.isConnected && !hp.matches) tampilPilih(); };

  /* ---------- Panel samping: tanggal terpilih, form, lalu daftar tanggal yang terus bergulir ---------- */
  function kepala() {
    $('ks-day').textContent = (pilih === TODAY ? 'Hari ini, ' : '') + tglPanjang(pilih, { weekday: 'long' });
    $('ks-date').textContent = tglPanjang(pilih, { day: 'numeric', month: 'long', year: 'numeric' });
  }
  /* Acara terdekat sesudah hari ini, paling jauh 30 hari. Tampil selama tanggal terpilih masih hari ini. */
  function hitungMundur() {
    const b = $('ks-maju'), e = acara().filter(x => x.date > TODAY && day(x.date) - day(TODAY) <= 30).sort((p, q) => p.date.localeCompare(q.date))[0];
    b.hidden = !e || pilih !== TODAY; if (b.hidden) return;
    const n = day(e.date) - day(TODAY);
    b.replaceChildren(el('span', 'ks-maju-n', e.title), el('b', '', n === 1 ? 'besok' : n + ' hari lagi'));
    b.title = 'Lihat ' + e.title; b.onclick = () => pilihTgl(e.date);
  }
  const thn = x => x.slice(0, 4) !== TODAY.slice(0, 4) ? { year: 'numeric' } : {};
  function hariNode(x, data) {
    const d = { memo: data.mms.filter(m => m.date === x), ev: data.evs.filter(e => e.date === x), pt: data.pts.filter(p => p.date === x || p.end === x), tk: taskDi(data.tks, x) };
    const n = d.memo.length + d.ev.length + d.pt.length + d.tk.length;
    /* Tanggal terpilih selalu tampil (kosong pun), tanpa judul hari dan tanggal karena sudah ada di atas panel.
       Tanggal lain, termasuk hari ini saat tanggal lain dipilih, hanya tampil bila ada kegiatan. */
    if (!n && x !== pilih) return null;
    const sec = el('section', 'ag-d isi' + (x === pilih ? ' pilih' : '')); sec.dataset.d = x;
    if (x !== pilih) {
      const h = btn('ag-h', 'Pilih ' + tglPanjang(x, { dateStyle: 'full' }), () => pilihTgl(x, false, true));
      h.append(el('b', '', tglPanjang(x, Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, thn(x)))));
      if (x === TODAY) h.append(el('em', '', 'Hari ini'));
      sec.append(h);
    }
    if (!n) { sec.append(el('p', 'ks-none', status === 'loading' && !items.length ? 'Memuat kalender...' : status === 'error' && !items.length ? 'Kalender belum bisa dimuat.' : x === TODAY ? 'Belum ada kegiatan hari ini.' : 'Belum ada kegiatan di tanggal ini.')); return sec; }
    const u = el('ul', 'ks-list');
    d.memo.forEach(m => {
      const li = el('li', 'ks-i' + (pending.has(m.id) ? ' kirim' : '')), k = el('span', 'ks-memo', '📝'), t = el('div');
      t.append(el('b', '', m.title)); if (m.byName) t.append(el('small', '', m.byName)); li.append(k, t);
      if (m.canDelete) { const hx = btn('ks-x', 'Hapus memo', () => hapus(m)); hx.append(ic('delete')); hx.title = 'Hapus'; li.append(hx); }
      u.append(li);
    });
    d.ev.forEach(e => {
      const li = el('li', 'ks-i' + (pending.has(e.id) ? ' kirim' : '')), k = btn('ks-emo', 'Putar animasi ' + e.title, () => terbang(e), e.icon), t = el('div'); k.title = 'Putar animasi';
      t.append(el('b', '', e.title)); if (e.byName) t.append(el('small', '', e.byName)); li.append(k, t);
      if (e.canDelete) { const hx = btn('ks-x', 'Hapus acara ' + e.title, () => hapus(e)); hx.append(ic('delete')); hx.title = 'Hapus'; li.append(hx); }
      u.append(li);
    });
    d.pt.forEach(p => {
      const li = el('li', 'ks-i'), t = el('div'), st = statusPT(p), g = el('span', 'ks-pt'); g.style.setProperty('--pt', warna(p));
      const info = [p.date === p.end ? 'Sehari' : p.date === x ? 'Mulai' : 'Selesai', p.project, p.outlet, p.pic ? 'PIC ' + p.pic : '', rentang(p.date, p.end)].filter(Boolean);
      t.append(el('b', '', p.title), el('small', '', info.join(' · '))); li.append(g, t, el('span', 'ks-st ' + st[1], st[0])); u.append(li);
    });
    d.tk.filter(t => t.due !== x).forEach(t => {
      const li = el('li', 'ks-i' + (t.done ? ' ok' : '')), b = el('div'), info = [];
      if (t.to) info.push(t.to);
      if (t.start === x && t.time) info.push('Jam ' + pukul(t.time));
      if (t.due) info.push('Deadline ' + pendek(t.due));
      if (t.late && !t.done) info.push('Terlambat');
      if (!info.length) info.push('Dikerjakan');
      b.append(el('b', '', t.title), el('small', '', info.join(' · '))); li.append(el('span', 'ks-tk' + (t.done ? ' ok' : '')), b); u.append(li);
    });
    /* Semua deadline tanggal ini dalam satu kelompok: judul Deadline, lalu daftar kegiatannya. */
    const dl = d.tk.filter(t => t.due === x);
    if (dl.length) {
      const li = el('li', 'ks-i ks-dl'), b = el('div'), isi = el('ul');
      dl.forEach(t => {
        const k = el('li', t.done ? 'ok' : ''), info = [t.to, t.start === x && t.time ? 'Jam ' + pukul(t.time) : '', t.late && !t.done ? 'Terlambat' : ''].filter(Boolean);
        k.append(el('span', '', t.title)); if (info.length) k.append(el('small', '', info.join(' · '))); isi.append(k);
      });
      b.append(el('b', '', 'Deadline'), isi); li.append(ic('target'), b); u.append(li);
    }
    sec.append(u);
    return sec;
  }
  function agenda(jaga) {
    const L = $('ks-list'), y = L.scrollTop, fr = document.createDocumentFragment(), data = { mms: memo(), evs: acara(), pts: proyek(), tks: tugas() };
    for (let i = agA; i <= agB; i++) { const n = hariNode(iso(i), data); if (n) fr.append(n); }
    if (!fr.childNodes.length) fr.append(el('p', 'ks-none', status === 'loading' && !items.length ? 'Memuat kalender...' : status === 'error' && !items.length ? 'Kalender belum bisa dimuat.' : 'Belum ada kegiatan.'));
    /* Ruang kosong di ujung daftar supaya tanggal terpilih tetap bisa berada paling atas walau sesudahnya tidak ada kegiatan. */
    const ujung = el('div', 'ag-sisa'); ujung.style.height = sisa + 'px'; fr.append(ujung);
    L.replaceChildren(fr);
    if (jaga) L.scrollTop = y; else keTgl(pilih, false);
  }
  let agOto = 0, agSibuk = false, sisa = 0;
  function keTgl(x, halus) {
    agOto = Date.now() + 900;
    const L = $('ks-list'), t = [...L.querySelectorAll('.ag-d')].find(s => s.dataset.d >= x), u = L.querySelector('.ag-sisa');
    if (t && u) { u.style.height = '0px'; sisa = Math.max(0, Math.ceil(L.clientHeight - (L.scrollHeight - t.offsetTop) + 2)); u.style.height = sisa + 'px'; }
    /* Langsung, tanpa animasi: gulir halus bisa terhenti di tengah jalan (misalnya saat daftar menambah tanggal),
       sehingga kegiatan tanggal lain masih terlihat di atas tanggal terpilih. */
    if (t) L.scrollTop = Math.max(0, t.offsetTop - 2);
  }
  /* Kalender ikut tergulir bersama daftar: posisinya mengikuti tanggal paling atas di daftar,
     bergerak terus di antara dua tanggal, dan meluncur halus ke tujuannya. */
  const G = () => $('kal-grid');
  const yMinggu = x => { const c = G().querySelector('.kal-d[data-d="' + x + '"]'); return c ? c.parentNode.offsetTop + c.parentNode.parentNode.offsetTop : null; };
  function judulBulan() {
    const g = G(), m = [...g.querySelectorAll('.kal-m')].find(b => b.offsetTop + b.offsetHeight > g.scrollTop + 24);
    if (m) bln = m.dataset.m;
  }
  let kalTuju = null, kalJalan = 0;
  function kalKe(y, langsung) {
    const g = G(); y = Math.max(0, Math.min(g.scrollHeight - g.clientHeight, y));
    if (langsung || diam()) { cancelAnimationFrame(kalJalan); kalJalan = 0; kalTuju = null; g.scrollTop = y; judulBulan(); return; }
    kalTuju = y; if (kalJalan) return;
    const f = () => { const d = kalTuju - g.scrollTop; if (Math.abs(d) < .6) { g.scrollTop = kalTuju; kalJalan = 0; kalTuju = null; judulBulan(); return; } g.scrollTop += d * .16; judulBulan(); kalJalan = requestAnimationFrame(f); };
    kalJalan = requestAnimationFrame(f);
  }
  function tujuanDaftar() {
    const L = $('ks-list'), sec = [...L.querySelectorAll('.ag-d')], i = sec.findIndex(s => s.offsetTop + s.offsetHeight > L.scrollTop);
    if (i < 0) return null;
    const a = sec[i], b = sec[i + 1], ya = yMinggu(a.dataset.d); if (ya == null) return null;
    const yb0 = b ? yMinggu(b.dataset.d) : null, yb = yb0 == null ? ya : yb0;
    const f = Math.max(0, Math.min(1, (L.scrollTop - a.offsetTop) / Math.max(1, b ? b.offsetTop - a.offsetTop : a.offsetHeight)));
    return ya + (yb - ya) * f - 24;
  }
  function pilihTgl(x, fokus, dariDaftar) {
    blnTuju = null; pilih = x; tulisTgl(); const ulang = rentangSiap(); gambar(fokus); if (!dariDaftar) keTgl(x, true);
    const g = G(), y = yMinggu(x);
    if (y != null && (ulang || y < g.scrollTop || y + 56 > g.scrollTop + g.clientHeight)) kalKe(y - 24, ulang);
  }
  /* blnTuju: bulan tujuan tombol panah, supaya klik beruntun tetap maju walau kalender masih bergerak. */
  let blnTuju = null;
  const geser = k => {
    const d = blnTambah(blnTuju || bln, k); blnTuju = d; pilih = d === TODAY.slice(0, 7) ? TODAY : d + '-01'; tulisTgl();
    const ulang = rentangSiap(); gambar(); keTgl(pilih, true);
    const m = G().querySelector('.kal-m[data-m="' + d + '"]'); if (m) kalKe(m.offsetTop, ulang);
  };

  /* ---------- Form Acara dan Memo ---------- */
  let ikon = IKON_AWAL, jenis = 'acara';
  function formAcara() {
    const isMemo = jenis === 'memo';
    $('ev-name').maxLength = isMemo ? 200 : 50;
    $('ev-name').placeholder = isMemo ? 'Tulis memo' : 'Tulis nama acara';
    $('ev-icons').parentNode.hidden = $('ev-ikon').hidden = isMemo;
    $('ev-ikon').textContent = ikon; $('ev-jenis').textContent = IKON.find(([e]) => e === ikon)[1];
    if (!isMemo) $('ev-icons').replaceChildren(...IKON.map(([e, n]) => { const b = btn('', n, () => { ikon = e; formAcara(); $('ev-name').focus(); }, e); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', e === ikon); b.title = n; b.tabIndex = e === ikon ? 0 : -1; return b; }));
    $('ev-ok').disabled = !clean($('ev-name').value); tulisTgl();
  }
  /* Tanggal acara di formulir selalu sama dengan tanggal terpilih di kalender: mengubah salah satunya mengubah keduanya. */
  let blnPilih = '';
  function tulisTgl() {
    const b = $('ev-tgl'); if (!b) return;
    b.querySelector('span').textContent = tglPanjang(pilih, { day: 'numeric', month: 'short' });
    b.setAttribute('aria-label', 'Tanggal: ' + tglPanjang(pilih, { dateStyle: 'full' }) + '. Klik untuk mengubah');
  }
  function gambarTgl(fokus) {
    const m = blnPilih, mulai = day(m + '-01'), kosong = new Date(mulai * DAY).getUTCDay(), n = day(blnTambah(m, 1) + '-01') - mulai;
    $('ev-kal-bln').textContent = tglPanjang(m + '-01', { month: 'long', year: 'numeric' });
    $('ev-kal-isi').replaceChildren(...['M', 'S', 'S', 'R', 'K', 'J', 'S'].map(h => { const s = el('span', 'h', h); s.setAttribute('aria-hidden', 'true'); return s; }), ...Array.from({ length: n }, (_, i) => {
      const x = iso(mulai + i), b = btn((x === TODAY ? 'kini' : '') + (x === pilih ? ' on' : ''), tglPanjang(x, { dateStyle: 'full' }), () => { tutupTgl(); pilihTgl(x); $('ev-tgl').focus(); }, String(i + 1));
      if (!i) b.style.gridColumnStart = kosong + 1;
      b.dataset.t = x; b.tabIndex = x === (fokus || pilih) ? 0 : -1; if (x === pilih) b.setAttribute('aria-current', 'date'); return b;
    }));
    const f = fokus && $('ev-kal').querySelector('[data-t="' + fokus + '"]'); if (f) f.focus();
  }
  function tutupTgl() { const k = $('ev-kal'); if (k.matches(':popover-open')) k.hidePopover(); }
  function bukaTgl() {
    const k = $('ev-kal'); blnPilih = pilih.slice(0, 7); k.showPopover(); gambarTgl(pilih);
    const r = $('ev-tgl').getBoundingClientRect(), t = k.getBoundingClientRect(), atas = r.top - t.height - 6;
    k.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - 8 - t.width))) + 'px';
    k.style.top = Math.round(r.bottom + 6 + t.height > innerHeight - 8 && atas >= 8 ? atas : Math.max(8, Math.min(r.bottom + 6, innerHeight - 8 - t.height))) + 'px';
  }
  function bukaForm(k) {
    jenis = k; tutupMenu(); const form = $('ev-add'); form.hidden = false; form.classList.add('on'); formAcara(); $('ev-name').focus();
  }
  function tutupForm() { const form = $('ev-add'); form.reset(); form.classList.remove('on'); form.hidden = true; ikon = IKON_AWAL; jenis = 'acara'; formAcara(); }
  function bukaMenu() { $('ev-menu').hidden = false; $('ev-plus').setAttribute('aria-expanded', 'true'); const b = $('ev-menu').querySelector('button'); if (b) b.focus(); }
  function tutupMenu() { $('ev-menu').hidden = true; $('ev-plus').setAttribute('aria-expanded', 'false'); }
  function simpan(e) {
    e.preventDefault();
    const name = clean($('ev-name').value); if (!name) return;
    const isMemo = jenis === 'memo';
    const user = BAKERZIN_STATE.user || {};
    const item = { id: uid(), kind: isMemo ? 'MEMO' : 'EVENT', title: name, date: pilih, end: pilih, icon: isMemo ? '' : ikon, audience: 'ALL', outlets: [], byName: user.name || '', byOutlet: me, canDelete: true };
    const payload = { id: item.id, kind: item.kind, title: item.title, date: item.date, icon: item.icon };
    /* Pilihan siapa yang bisa melihat, bila halaman menyediakannya (home-carousel.js). */
    const vis = typeof window.BI_CAL_VISIBILITY === 'function' ? window.BI_CAL_VISIBILITY() : null;
    if (vis && vis.visibility) { payload.visibility = item.visibility = vis.visibility; payload.outlets = item.outlets = (vis.outlets || []).slice(); }
    tutupForm(); $('ev-name').blur();
    pending.set(item.id, { type: 'save', item: item }); gambar(); keTgl(pilih, true);
    kabar(isMemo ? 'Memo tersimpan.' : 'Acara tersimpan.');
    if (!isMemo) terbang(item);
    const owner = nik;
    api('calendarSave', [payload]).then(data => {
      if (owner !== nik) return;
      items = items.filter(x => x.id !== item.id).concat(data && data.item ? [data.item] : [item]);
    }).catch(error => {
      if (owner !== nik) return;
      kabar((isMemo ? 'Memo' : 'Acara') + ' belum tersimpan: ' + error.message, null, true);
    }).then(() => { if (owner !== nik) return; pending.delete(item.id); store({ items: items, outlets: OUT }); gambar(); });
  }
  /* Hapus menunggu beberapa detik supaya masih bisa diurungkan. */
  function hapus(x) {
    const owner = nik;
    const op = { type: 'delete', item: x };
    pending.set(x.id, op); gambar();
    const jalan = setTimeout(() => {
      api('calendarDelete', [x.id]).then(() => {
        if (owner !== nik) return;
        items = items.filter(y => y.id !== x.id); store({ items: items, outlets: OUT });
      }).catch(error => { if (owner === nik) kabar('Belum bisa menghapus: ' + error.message, null, true); })
        .then(() => { if (owner !== nik || pending.get(x.id) !== op) return; pending.delete(x.id); gambar(); });
    }, HOLD);
    kabar(x.kind === 'MEMO' ? 'Memo dihapus.' : '"' + x.title + '" dihapus.', () => { clearTimeout(jalan); if (pending.get(x.id) === op) pending.delete(x.id); gambar(); });
  }

  /* Pemberitahuan kecil di bawah layar, dengan Urungkan bila ada. */
  let kabarNode = null, kabarJalan = 0;
  function kabar(text, urung, salah) {
    if (!kabarNode) { kabarNode = el('div', 'kal-toast'); kabarNode.setAttribute('role', 'status'); document.body.append(kabarNode); }
    clearTimeout(kabarJalan);
    kabarNode.replaceChildren(el('span', '', text));
    kabarNode.classList.toggle('salah', !!salah);
    if (urung) kabarNode.append(btn('', '', () => { urung(); kabarNode.classList.remove('on'); }, 'Urungkan'));
    kabarNode.classList.add('on');
    kabarJalan = setTimeout(() => kabarNode.classList.remove('on'), salah ? 6000 : HOLD);
  }

  /* ---------- Animasi: ikon melompat keluar dari kotak tanggal, memercikkan confetti, lalu kembali ---------- */
  const WARNA_BIT = ['#c8102e', '#f59e0b', '#2563eb', '#16a34a', '#a855f7', '#ec4899'];
  function terbang(e) {
    const c = G().querySelector('.kal-d[data-d="' + e.date + '"]'); if (!c) return;
    const src = c.querySelector('[data-ev="' + e.id + '"]') || c.querySelector('.kal-n'), r0 = c.getBoundingClientRect();
    if (r0.top < 0 || r0.bottom > innerHeight) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => lompat(c, src, e.icon), 550); return; }
    lompat(c, src, e.icon);
  }
  function lompat(c, src, icon) {
    const r = src.getBoundingClientRect(); if (!r.width || !c.animate) return;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, tenang = diam(), f = el('div', 'ev-fly', icon);
    f.style.left = x + scrollX + 'px'; f.style.top = y + scrollY + 'px'; f.style.fontSize = getComputedStyle(src).fontSize; document.body.append(f); src.style.visibility = 'hidden';
    const selesai = () => { f.remove(); src.style.visibility = ''; if (!tenang) src.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'ease-out' }); };
    c.animate([{ boxShadow: 'inset 0 0 0 0 rgba(200,16,46,.35)' }, { boxShadow: 'inset 0 0 0 40px rgba(200,16,46,.08)', offset: .35 }, { boxShadow: 'inset 0 0 0 0 rgba(200,16,46,0)' }], { duration: 1600, easing: 'ease-out' });
    if (tenang) { f.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(1.5)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 800 }).onfinish = selesai; return; }
    const naik = -Math.max(24, Math.min(76, y - 30));
    f.animate([
      { transform: 'translate(-50%,-50%) scale(.6)', opacity: .4 },
      { transform: 'translate(-50%,calc(-50% + ' + naik + 'px)) scale(2.7) rotate(-12deg)', opacity: 1, offset: .3, easing: 'ease-in-out' },
      { transform: 'translate(-50%,calc(-50% + ' + (naik - 6) + 'px)) scale(2.4) rotate(9deg)', offset: .48, easing: 'ease-in-out' },
      { transform: 'translate(-50%,calc(-50% + ' + naik + 'px)) scale(2.5) rotate(-4deg)', offset: .64, easing: 'cubic-bezier(.55,0,.8,.2)' },
      { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 }
    ], { duration: 1700, easing: 'cubic-bezier(.2,.85,.25,1)' }).onfinish = selesai;
    setTimeout(() => percik(x, y + naik), 430);
  }
  function percik(x, y) {
    for (let i = 0; i < 16; i++) {
      const p = el('i', 'ev-bit'), a = i / 16 * Math.PI * 2 + Math.random() * .35, d = 44 + Math.random() * 44;
      p.style.left = x + scrollX + 'px'; p.style.top = y + scrollY + 'px'; p.style.background = WARNA_BIT[i % WARNA_BIT.length];
      if (i % 3 === 0) { p.style.width = p.style.height = '7px'; p.style.borderRadius = '50%'; }
      document.body.append(p);
      p.animate([{ transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + (Math.cos(a) * d).toFixed(1) + 'px),calc(-50% + ' + (Math.sin(a) * d + 22).toFixed(1) + 'px)) rotate(' + (180 + Math.random() * 240 | 0) + 'deg)', opacity: 0 }], { duration: 900 + Math.random() * 350, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => p.remove();
    }
  }

  /* ---------- Pasang kartu Kalender ---------- */
  const garis = d => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const panah = d => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  function build() {
    board = el('div', 'kal-board'); board.id = 'kal-board';
    board.innerHTML = '<div class="kal-main"><div class="kal-top"><h2>Calendar</h2><button type="button" id="kal-today">Hari ini</button>' +
      '<button type="button" id="kal-prev" aria-label="Bulan sebelumnya" title="Bulan sebelumnya">' + panah('M14.5 6 8.5 12l6 6') + '</button><button type="button" id="kal-next" aria-label="Bulan berikutnya" title="Bulan berikutnya">' + panah('m9.5 6 6 6-6 6') + '</button></div>' +
      '<div class="kal-hd" aria-hidden="true"><span title="Minggu">M</span><span title="Senin">S</span><span title="Selasa">S</span><span title="Rabu">R</span><span title="Kamis">K</span><span title="Jumat">J</span><span title="Sabtu">S</span></div>' +
      '<div id="kal-grid" class="kal-grid" role="group" aria-label="Tanggal"></div></div>' +
      '<aside class="kal-side" aria-labelledby="ks-date"><div class="ks-head"><div class="ks-when"><p id="ks-day" class="ks-day"></p><h3 id="ks-date"></h3><button type="button" id="ks-maju" class="ks-maju" hidden></button></div>' +
      '<button type="button" id="ev-plus" class="ev-plus" aria-label="Tambah acara atau memo di tanggal ini" title="Tambah acara atau memo" aria-haspopup="menu" aria-expanded="false">' + garis('M12 5v14M5 12h14') + '</button>' +
      '<div id="ev-menu" class="ev-menu" role="menu" hidden><button type="button" role="menuitem" data-j="acara">' + garis('M4 7h16v13H4zM4 11h16M8 3v4M16 3v4') + 'Acara</button><button type="button" role="menuitem" data-j="memo">' + garis('M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5') + 'Memo</button></div></div>' +
      '<form id="ev-add" class="ev-add" autocomplete="off" hidden><label class="kal-sr" for="ev-name">Nama acara atau memo</label><label class="ev-isi"><span id="ev-ikon" aria-hidden="true"></span><input id="ev-name" maxlength="50" enterkeyhint="done" placeholder="Tulis nama acara"></label>' +
      '<div class="ev-more"><div><p class="ev-jenis" aria-live="polite">Jenis: <b id="ev-jenis"></b></p><div id="ev-icons" class="ev-icons" role="radiogroup" aria-label="Jenis acara"></div></div>' +
      '<div class="ev-bar"><button type="button" id="ev-tgl" class="ev-tgl" title="Ubah tanggal" aria-haspopup="dialog">' + garis('M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4') + '<span></span></button>' +
      '<div id="ev-kal" class="ev-kal" popover="auto" role="dialog" aria-label="Pilih tanggal"><div class="ev-kal-top"><b id="ev-kal-bln" aria-live="polite"></b><button type="button" data-g="-1" aria-label="Bulan sebelumnya">' + panah('M14.5 6 8.5 12l6 6') + '</button><button type="button" data-g="1" aria-label="Bulan berikutnya">' + panah('m9.5 6 6 6-6 6') + '</button></div><div id="ev-kal-isi" class="ev-kal-isi"></div></div>' +
      '<div class="ev-act"><button type="button" id="ev-no" aria-label="Batal" title="Batal">' + garis('M6 6l12 12M18 6 6 18') + '</button><button type="submit" id="ev-ok" aria-label="Simpan" title="Simpan">' + garis('M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 4v5h7V4M7.5 20v-6h9v6') + '</button></div></div></div></form><div id="ks-list"></div></aside>';
  }
  function wire() {
    const form = $('ev-add'), L = $('ks-list'), g = G();
    $('ev-plus').onclick = () => { if ($('ev-menu').hidden) bukaMenu(); else tutupMenu(); };
    $('ev-menu').addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (b) bukaForm(b.dataset.j); });
    $('ev-menu').addEventListener('keydown', e => {
      const list = [...$('ev-menu').querySelectorAll('button')], i = list.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); tutupMenu(); $('ev-plus').focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus(); }
    });
    document.addEventListener('pointerdown', e => { if (board.isConnected && !$('ev-menu').hidden && !e.target.closest('#ev-menu,#ev-plus')) tutupMenu(); });
    $('ev-name').oninput = () => formAcara();
    $('ev-no').onclick = () => { tutupForm(); $('ev-plus').focus(); };
    form.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); tutupForm(); if (document.activeElement) document.activeElement.blur(); } };
    form.onsubmit = simpan;
    /* Klik tombol saat kalender kecil terbuka: popover sudah tertutup sendiri di pointerdown, jadi jangan dibuka lagi. */
    let tadiBuka = false;
    $('ev-tgl').addEventListener('pointerdown', () => { tadiBuka = $('ev-kal').matches(':popover-open'); });
    $('ev-tgl').onclick = () => { const b = tadiBuka; tadiBuka = false; if (b) tutupTgl(); else bukaTgl(); };
    $('ev-kal').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { blnPilih = blnTambah(blnPilih, +b.dataset.g); gambarTgl(); if (!$('ev-kal-isi').querySelector('[tabindex="0"]')) $('ev-kal-isi').querySelector('button').tabIndex = 0; } });
    $('ev-kal').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); tutupTgl(); $('ev-tgl').focus(); return; }
      const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], t = e.target.dataset.t; if (!k || !t) return;
      e.preventDefault(); const x = iso(day(t) + k); blnPilih = x.slice(0, 7); gambarTgl(x);
    });
    $('ev-icons').addEventListener('keydown', e => {
      const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!k) return; e.preventDefault();
      const i = IKON.findIndex(([x]) => x === ikon); ikon = IKON[(i + k + IKON.length) % IKON.length][0]; formAcara(); $('ev-icons').querySelector('[aria-checked=true]').focus();
    });
    $('kal-prev').onclick = () => geser(-1); $('kal-next').onclick = () => geser(1); $('kal-today').onclick = () => pilihTgl(today());
    g.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!k || !e.target.dataset || !e.target.dataset.d) return; e.preventDefault(); pilihTgl(iso(day(pilih) + k), true); });
    let ikut = 0;
    const ikutDaftar = () => { ikut = 0; if (Date.now() < agOto) return; blnTuju = null; const y = tujuanDaftar(); if (y != null) kalKe(y); };
    L.addEventListener('scroll', () => { if (!ikut) ikut = requestAnimationFrame(ikutDaftar); }, { passive: true });
    /* Gulir tanpa batas: tambah tanggal di atas atau di bawah saat mendekati ujung daftar. */
    L.addEventListener('scroll', () => {
      /* Jangan menambah tanggal selagi daftar sedang dibawa ke tanggal terpilih. */
      if (agSibuk || Date.now() < agOto) return;
      if (L.scrollTop < 120 && L.scrollHeight > L.clientHeight) { agSibuk = true; const h = L.scrollHeight, y = L.scrollTop; agA -= 21; gambar(); L.scrollTop = y + (L.scrollHeight - h); agSibuk = false; }
      else if (L.scrollHeight - L.scrollTop - L.clientHeight < 200) { agSibuk = true; agB += 30; gambar(); agSibuk = false; }
    }, { passive: true });
    /* Menggulir di atas kalender ikut menggulir daftar, jadi keduanya selalu bergerak bersama. */
    g.addEventListener('wheel', e => { if (e.ctrlKey) return; e.preventDefault(); L.scrollTop += e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY; }, { passive: false });
    let yy = null;
    g.addEventListener('touchstart', e => { yy = e.touches[0].clientY; }, { passive: true });
    g.addEventListener('touchmove', e => { if (yy == null) return; const y = e.touches[0].clientY; L.scrollTop += yy - y; yy = y; e.preventDefault(); }, { passive: false });
    g.addEventListener('touchend', () => { yy = null; });
    /* Begitu pengguna menyentuh, menggulir atau memakai keyboard di kalender, posisinya tidak lagi dikembalikan. */
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(t => board.addEventListener(t, () => { awal = false; }, { capture: true, passive: true }));
    window.addEventListener('bi:home-tasks', () => { if (board.isConnected) draw(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && board.isConnected && !hp.matches) load(); });
    setInterval(() => { if (board.isConnected && !document.hidden && !hp.matches && BAKERZIN_STATE.token) load(); }, 120000);
  }

  /* ---------- Kartu Beranda yang bisa digeser: tarik dengan mouse, swipe, trackpad, atau klik tepi ---------- */
  let rel = null, terlihat = false, amati = null;
  const maks = () => rel ? rel.scrollWidth - rel.clientWidth : 0;
  /* Deretan kartu memanjang sampai menyentuh tepi kanan layar, berapa pun lebar isi halaman. */
  const tepi = () => { const p = rel.parentElement, x = document.documentElement.clientWidth - p.getBoundingClientRect().right + parseFloat(getComputedStyle(p).paddingRight); rel.style.setProperty('--tepi', Math.max(0, x) + 'px'); };
  const cek = () => { if (!rel || !rel.isConnected) return; tepi(); const kanan = $$('rail-edge'), kiri = $$('rail-edge-l'); if (kanan) kanan.classList.toggle('ujung', rel.scrollLeft >= maks() - 2); if (kiri) kiri.classList.toggle('ujung', rel.scrollLeft <= 2); };
  const tengahTask = () => {
    const garis = rel.querySelector('.rail-sep'), task = rel.querySelector('.bento-task'); if (!task) return 0;
    const r = rel.getBoundingClientRect(), gr = garis ? garis.getBoundingClientRect() : { width: 0 }, t = task.getBoundingClientRect(), awal = gr.width ? gr.right - r.left + 12 : 0, x = t.left - r.left + rel.scrollLeft;
    return Math.max(0, Math.min(maks(), Math.round(x + t.width / 2 - (awal + rel.clientWidth) / 2)));
  };
  /* Geser halus. Ke posisi tengah ada sedikit pantulan; ke ujung kiri atau kanan berhenti lembut tanpa pantulan. */
  let anim = 0, tujuAkhir = null;
  const lenting = t => { const c = 1.15, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
  function gulir(tuju) {
    cancelAnimationFrame(anim); if (diam()) { rel.scrollLeft = tuju; return; }
    const dari = rel.scrollLeft, jarak = tuju - dari, lama = Math.min(900, Math.max(560, Math.abs(jarak) * .9)), t0 = performance.now(), ujung = tuju <= 0 || tuju >= maks() - 1;
    tujuAkhir = tuju;
    const f = now => { const t = Math.min(1, (now - t0) / lama); rel.scrollLeft = dari + jarak * (ujung ? 1 - Math.pow(1 - t, 3) : lenting(t)); if (t < 1) anim = requestAnimationFrame(f); else { anim = 0; tujuAkhir = null; rel.scrollLeft = tuju; } };
    anim = requestAnimationFrame(f);
  }
  const henti = () => { if (anim) { cancelAnimationFrame(anim); anim = 0; tujuAkhir = null; } };
  /* Panah kanan: klik 1 = Task di tengah, klik 2 = mentok kanan. Panah kiri kebalikannya. */
  const langkah = k => {
    const p = [0, tengahTask(), maks()], s = tujuAkhir != null ? tujuAkhir : rel.scrollLeft;
    const tuju = k > 0 ? p.find(x => x > s + 2) : p.slice().reverse().find(x => x < s - 2);
    if (tuju != null) gulir(tuju);
  };
  /* Posisi kartu yang sedang dilihat, dibaca sebelum Beranda digambar ulang (misalnya saat data dari server tiba
     setelah tampilan dari cache). Disimpan sebagai kartu (tengah = Tasks, akhir = Kalender), bukan piksel,
     karena lebar kartu bisa berubah setelah data termuat. */
  function posisiGeser() {
    if (!rel || !rel.isConnected || maks() <= 0) return null;
    const x = tujuAkhir != null ? tujuAkhir : rel.scrollLeft;
    if (x <= 2) return null;
    if (x >= maks() - 2) return { ke: 'akhir' };
    return Math.abs(x - tengahTask()) <= 4 ? { ke: 'tengah' } : { ke: 'x', x: x };
  }
  function pulihkanGeser(p) {
    if (!p || !rel || !rel.isConnected) return;
    henti(); rel.scrollLeft = p.ke === 'akhir' ? maks() : p.ke === 'tengah' ? tengahTask() : Math.min(p.x, maks()); cek();
  }
  const CM = 40;
  const zona = (x, y) => {
    if (!rel || !rel.isConnected || hp.matches) return 0;
    const r = rel.getBoundingClientRect(); if (y < r.top || y > r.bottom || maks() <= 0) return 0;
    if (x >= r.right - CM && rel.scrollLeft < maks() - 1) return 1;
    const garis = rel.querySelector('.rail-sep'), g = garis ? garis.getBoundingClientRect() : { width: 0 };
    if (g.width && x >= g.left - CM / 2 && x <= g.left + CM && rel.scrollLeft > 1) return -1;
    return 0;
  };
  let x0 = 0, s0 = 0, tarik = false, turun = false;
  function pasangRel() {
    const r = document.querySelector('.dash-bento.rail');
    if (!r || r === rel) return;
    rel = r;
    rel.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('input,textarea,select,[contenteditable],.bento-side,.kal,#ht-board')) return; turun = true; tarik = false; x0 = e.clientX; s0 = rel.scrollLeft; });
    rel.addEventListener('wheel', henti, { passive: true }); rel.addEventListener('pointerdown', henti);
    rel.addEventListener('scroll', cek, { passive: true });
    [['rail-edge', 1], ['rail-edge-l', -1]].forEach(([id, k]) => { const t = $$(id); if (t) t.addEventListener('click', e => { if (e.pointerType === 'mouse') return; langkah(k); }); });
    /* Diukur di frame berikutnya, bukan di dalam callback ResizeObserver: cek() mengubah gaya deretan kartu, dan bila itu
       terjadi di dalam callback, browser melaporkan "ResizeObserver loop completed with undelivered notifications".
       Peringatan itu tidak merusak apa pun, tetapi muncul sebagai kotak merah JavaScript Error di Beranda. */
    if (window.ResizeObserver) { let rf = 0; new ResizeObserver(() => { cancelAnimationFrame(rf); rf = requestAnimationFrame(cek); }).observe(rel); }
    /* Di hari acara, ikonnya melompat saat kartu Kalender mulai terlihat penuh. */
    if (amati) amati.disconnect();
    const kartu = $$('homeCalendar');
    if (window.IntersectionObserver && kartu) {
      terlihat = false;
      amati = new IntersectionObserver(([en]) => {
        const kini = en.intersectionRatio >= .6;
        if (kini && !terlihat && bln === TODAY.slice(0, 7)) acara().filter(e => e.date === TODAY).forEach((e, i) => setTimeout(() => terbang(e), 350 + i * 500));
        terlihat = kini;
      }, { root: rel, threshold: [0, .6] });
      amati.observe(kartu);
    }
    cek();
  }
  window.addEventListener('pointermove', e => {
    if (!turun) return; const dx = e.clientX - x0;
    if (!tarik && Math.abs(dx) > 6) { tarik = true; rel.classList.add('tarik'); }
    if (tarik) { rel.scrollLeft = s0 - dx; e.preventDefault(); }
  });
  window.addEventListener('pointerup', () => {
    if (!turun) return; turun = false; if (!tarik) return; rel.classList.remove('tarik');
    /* Klik setelah menarik tidak dihitung sebagai klik. */
    window.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true }); setTimeout(() => { tarik = false; }, 0);
  });
  window.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button !== 0) return; const k = zona(e.clientX, e.clientY); if (!k) return; e.preventDefault(); e.stopPropagation(); langkah(k); }, { capture: true });
  window.addEventListener('resize', cek);

  function akun(u) {
    const id = String(u.nik || '').trim().toUpperCase();
    if (nik === id) return false;
    nik = id; me = String(u.outlet || '').trim().toUpperCase();
    const saved = store();
    items = saved && saved.items || []; OUT = saved && saved.outlets || (isHQ() ? [] : [me]); status = saved ? 'ready' : 'loading';
    pending.clear(); lastLoad = 0; TODAY = today(); pilih = TODAY; agA = agB = null;
    return true;
  }
  /* Ponsel dan tablet tidak menampilkan kalender. Acaranya tetap dimuat, paling sering 10 menit sekali, untuk sapaan SOPi. */
  function ringan(u) { if (akun(u)) load(true); else if (Date.now() - lastLoad > 6e5) load(); }
  function mount(geser) {
    const slot = $$('homeCalendar'), state = window.BAKERZIN_STATE, u = state && state.user;
    if (!slot || !u || !state.token) return;
    if (hp.matches) { ringan(u); return; }
    const pasangLagi = !!board && !slot.contains(board);
    if (!board) { build(); slot.append(board); wire(); } else if (pasangLagi) slot.append(board);
    if (akun(u)) {
      tutupForm();
      awal = true; draw();
      load(true);
    } else if (pasangLagi) {
      /* Beranda digambar ulang (misalnya data aplikasi dari server tiba setelah tampilan dari cache, atau kembali
         dari halaman lain). Kartu dipasang lagi dengan posisi gulir kosong, jadi buka lagi di hari ini. */
      TODAY = today(); pilih = TODAY; agA = agB = null; awal = true; draw(); load();
    } else { draw(); load(); }
    pasangRel(); pulihkanGeser(geser);
  }
  /* Jendela dilebarkan atau tablet diputar: pasang kalender begitu tampilannya kembali melebar. */
  hp.addEventListener('change', () => { if (hp.matches) return; awal = true; mount(); });
  window.BI_HOME_CALENDAR = { mount: mount, posisiGeser: posisiGeser, tampil: () => { if (awal && board && board.isConnected && !hp.matches) tampilPilih(); }, hariIni: () => acara().concat(memo()).filter(e => e.date === today()).map(e => ({ id: e.id, judul: e.title, ikon: e.icon, memo: e.kind === 'MEMO' })) };
  /* Outlet aktif yang boleh dipilih akun ini (BIHQ: semua outlet). */
  window.BI_HOME_CALENDAR.outlets = () => OUT.slice();
  mount();
}());
