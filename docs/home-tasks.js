/* Task di Beranda. Datanya sama dengan tugas di chat (aksi homeTask* di Code.gs).
   Perubahan langsung tampil, lalu dikirim berurutan lewat antrean yang disimpan di perangkat,
   sehingga tidak hilang saat koneksi putus atau halaman ditutup. */
(function () {
  'use strict';
  const HQ = 'BIHQ', HOLD = 5000, DAY = 864e5, WIB = 7 * 36e5, REFRESH = 30000;
  const $ = id => document.getElementById('ht-' + id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const icon = name => { const s = el('span', 'material-symbols-rounded', name); s.setAttribute('aria-hidden', 'true'); return s; };
  const btn = (cls, label, fn, text) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const CLOCK = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 7.2V12l3.2 2';
  const clean = v => String(v || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const hex = n => [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  const uid = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : [hex(8), hex(4), '4' + hex(3), '8' + hex(3), hex(12)].join('-');

  /* ---------- Tanggal (WIB) ---------- */
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10), day = v => Date.parse(v + 'T00:00:00Z') / DAY, today = () => new Date(Date.now() + WIB).toISOString().slice(0, 10);
  const fmt = (v, o) => new Date(v + 'T00:00:00Z').toLocaleDateString('id-ID', Object.assign({ timeZone: 'UTC' }, o));
  const tgl = v => fmt(v, { weekday: 'short', day: 'numeric', month: 'short' }), pendek = v => fmt(v, { day: 'numeric', month: 'short' });
  const kapan = v => { const n = day(v) - day(today()); return n === 0 ? 'Hari ini' : n === 1 ? 'Besok' : n === -1 ? 'Kemarin' : n < 0 ? -n + ' hari lalu' : tgl(v); };
  const pukul = v => v.replace(':', '.'), waktu = t => kapan(t.start) + (t.time ? ', ' + pukul(t.time) : '');
  const wibClock = v => v ? new Date(Date.parse(v) + WIB).toISOString().slice(11, 16) : '';
  const finished = at => { const d = new Date(Date.parse(at) + WIB).toISOString(), v = d.slice(0, 10); return (v === today() ? '' : pendek(v) + ', ') + pukul(d.slice(11, 16)); };
  const JAM = [...Array(48)].map((_, i) => String(i >> 1).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'));
  /* Menerima 9, 930, 9.30, 09:30. */
  const bacaJam = v => { const m = v.trim().match(/^(\d{1,2})(?:[.: ]?(\d{2}))?$/); return m && +m[1] < 24 && +(m[2] || 0) < 60 ? m[1].padStart(2, '0') + ':' + (m[2] || '00') : ''; };

  /* ---------- Data ---------- */
  let nik = '', me = '', name = '', outlets = [], tasks = [], queue = [], status = 'loading';
  let drill = '', sort = 2, openDone = false, showAll = false, adding = '', editing = '', expanded = new Set();
  let board, layer, busy = false, timer = 0, lastLoad = 0, loading = false, waiting = false, changes = 0;
  const store = (key, value) => {
    const id = 'bi_home_' + key + ':' + nik;
    try { if (value === undefined) return JSON.parse(localStorage.getItem(id) || 'null'); localStorage.setItem(id, JSON.stringify(value)); } catch (error) { /* penyimpanan penuh atau diblokir */ }
    return null;
  };
  const hq = () => me === HQ;
  const api = (action, args) => BAKERZIN_API.call(action, [BAKERZIN_STATE.token].concat(args)).then(r => {
    if (r && r.ok) return r.data;
    const e = new Error(r && r.error || 'Server tidak merespons.'); e.server = !!r; throw e;
  });
  const persist = () => { store('tasks', { tasks: tasks, outlets: outlets }); store('queue', queue.filter(op => !op.files)); };

  /* Kunci penerima: kode outlet, atau NIK untuk tugas per orang dari chat. */
  const mineKey = t => t.person ? nik : me, scopeKey = t => hq() ? drill : mineKey(t);
  const inScope = (t, s) => !hq() || !s || t.targets.some(x => x.key === s);
  const left = t => t.targets.filter(x => !x.done), doneIn = (t, k) => { const x = t.targets.find(y => y.key === k); return !!x && x.done; };
  const isDone = t => { const k = scopeKey(t); return k ? doneIn(t, k) : !left(t).length; };
  const onlyHQ = t => t.targets.length === 1 && t.targets[0].key === HQ;
  const late = t => !!t.due && (t.dueAt ? Date.parse(t.dueAt) < Date.now() : t.due < today());
  const list = s => tasks.filter(t => inScope(t, s) && !(s ? doneIn(t, s) : hq() ? !left(t).length : doneIn(t, mineKey(t))));
  const dateKey = t => t.start ? t.start + ' ' + (t.time || '24') : t.due;
  const byDate = k => (a, b) => { const x = dateKey(a), y = dateKey(b); return !x || !y ? (x ? -1 : y ? 1 : b.order - a.order) : k * x.localeCompare(y) || b.order - a.order; };
  const SORTS = [['Lama ke Baru', byDate(1)], ['Baru ke Lama', byDate(-1)], ['Input Terbaru', (a, b) => b.order - a.order], ['Input Paling Lama', (a, b) => a.order - b.order]];

  /* ---------- Antrean ke server ---------- */
  function send(action, args, hold, files) {
    const op = { id: uid(), action: action, args: args, until: hold ? Date.now() + HOLD : 0, tries: 0 };
    if (files) op.files = files;
    changes++; queue.push(op); persist(); run(); return op;
  }
  const patch = (t, change, hold) => send('homeTaskUpdate', [t.id, change], hold);
  function run() {
    clearTimeout(timer);
    const op = queue[0];
    if (busy || !op || !nik) return;
    const wait = op.until - Date.now();
    if (wait > 0) { timer = setTimeout(run, wait); return; }
    busy = true;
    const owner = nik;
    const ready = op.files ? Promise.all(op.files.map(readFile)).then(files => [op.args[0], files], error => { error.server = true; throw error; }) : Promise.resolve(op.args);
    ready.then(args => api(op.action, args)).then(data => { if (op.done && owner === nik) op.done(data); }).catch(error => {
      if (/^Sesi /.test(error.message)) { op.until = Date.now() + 60000; return true; }
      if (!error.server) {
        op.tries++; op.until = Date.now() + Math.min(60000, 4000 * op.tries);
        if (op.tries === 2) toast('Koneksi terputus. Perubahan tersimpan di perangkat dan akan dikirim lagi.');
        return true;
      }
      /* Sudah diselesaikan atau dihapus orang lain: hasilnya sama, cukup muat ulang. */
      if (!(/^chat(Complete|Delete)Task$/.test(op.action) && /sudah (selesai|diselesaikan)/.test(error.message))) toast(error.message);
      return false;
    }).then(again => {
      if (owner !== nik) return;
      busy = false;
      if (!again) { queue = queue.filter(x => x !== op); persist(); }
      if (queue.length) run(); else load(true);
    });
  }
  function cancel(op) {
    if (busy && queue[0] === op || !queue.includes(op)) return false;
    queue = queue.filter(x => x !== op); changes++; persist(); return true;
  }

  /* Data server menunggu bila masih ada perubahan yang belum terkirim, sedang mengetik, atau popup terbuka. */
  const using = () => !!(editing || adding || layer.querySelector('dialog[open]') || isOpen($('menu')));
  function load(force) {
    if (!nik || loading || !force && Date.now() - lastLoad < 4000) return;
    loading = true; lastLoad = Date.now();
    const owner = nik, seen = changes; let again = false;
    api('homeTasks', []).then(data => {
      if (owner !== nik) return;
      if (queue.length || busy) return;
      if (seen !== changes) { again = true; return; }
      if (using()) { waiting = true; return; }
      tasks = data.tasks || []; outlets = data.outlets || []; status = 'ready';
      if (drill && drill !== HQ && !outlets.includes(drill)) drill = '';
      persist(); draw();
    }).catch(error => {
      if (owner === nik && status !== 'ready') { status = 'error'; draw(); }
      console.warn('Task Beranda: ' + error.message);
    }).then(() => { loading = false; if (again) load(true); });
  }
  const settle = () => setTimeout(() => { if (waiting && !using()) { waiting = false; load(true); } }, 0);

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const bad = () => reject(new Error('File "' + file.name + '" tidak bisa dibaca.')), reader = new FileReader();
      const pass = (type, url, label) => resolve({ fileName: label, mimeType: type, base64: String(url).split(',')[1] });
      reader.onerror = bad;
      reader.onload = () => {
        if (!/^image\//.test(file.type)) return pass(file.type || 'application/octet-stream', reader.result, file.name);
        const img = new Image(); img.onerror = bad;
        img.onload = () => {
          const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          pass('image/jpeg', c.toDataURL('image/jpeg', .8), file.name.replace(/\.[^.]+$/, '') + '.jpg');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Popup dan pemberitahuan ---------- */
  /* Browser lama tanpa dukungan popover memakai kelas "on". */
  const native = 'popover' in HTMLElement.prototype, isOpen = p => p.classList.contains('on');
  function openPop(p) { p.classList.add('on'); if (native && !p.matches(':popover-open')) p.showPopover(); }
  function closePop(p) { if (!isOpen(p)) return; if (native && p.matches(':popover-open')) p.hidePopover(); closed(p); }
  function closed(p) {
    p.classList.remove('on');
    if (p.id !== 'ht-toast') document.querySelectorAll('.ht-board [aria-haspopup][aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    settle();
  }
  let toastTimer = 0;
  function toast(text, undo) {
    /* Pemberitahuan baru menggantikan yang lama, jadi yang lama sudah tidak bisa diurungkan. */
    const t = $('toast'), older = undo ? queue.slice(0, -1) : [];
    older.forEach(op => { if (!op.tries) op.until = 0; });
    closePop(t);
    t.replaceChildren(el('span', '', text));
    if (undo) t.append(btn('', '', () => { closePop(t); undo(); }, 'Urungkan'));
    (layer.querySelector('dialog[open]') || layer).append(t); openPop(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => closePop(t), HOLD);
    if (older.length) run();
  }
  /* Tampilkan perubahan lebih dulu, kirim setelah masa Urungkan lewat. */
  function undoable(text, restore, op) {
    draw();
    toast(text, () => { if (cancel(op)) { const ada = new Set([...$('list').children].map(x => x.dataset.id)); restore(); persist(); draw(); [...$('list').children].filter(x => x.dataset.id && !ada.has(x.dataset.id)).forEach(x => masuk(x)); } else toast('Sudah terkirim, tidak bisa diurungkan.'); });
  }
  function place(pop, anchor, start) {
    openPop(pop);
    const r = anchor.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, start ? r.left : r.right - w)) + 'px';
    pop.style.top = Math.max(8, r.bottom + 4 + h > innerHeight - 8 && r.top - h - 4 > 8 ? r.top - h - 4 : Math.min(r.bottom + 4, innerHeight - h - 8)) + 'px';
    anchor.setAttribute('aria-expanded', 'true');
  }
  function openMenu(anchor, items, picked) {
    const m = $('menu'), radio = picked != null;
    m.replaceChildren(...items.map(([ic, text, fn, tone], i) => {
      const b = btn(tone || '', '', () => { closePop(m); fn(); });
      b.setAttribute('role', radio ? 'menuitemradio' : 'menuitem');
      if (radio) { b.setAttribute('aria-checked', i === picked); b.append(el('span', '', text), icon('check')); } else b.append(icon(ic), el('span', '', text));
      return b;
    }));
    place(m, anchor); m.children[picked || 0].focus({ preventScroll: true });
  }
  function ask(title, text, yes, fn) {
    const d = $('ask');
    $('ask-title').textContent = title; $('ask-text').textContent = text; $('ask-yes').textContent = yes;
    $('ask-yes').onclick = () => { d.close(); fn(); }; $('ask-no').onclick = () => d.close(); d.showModal();
  }

  /* ---------- Gerakan kecil ---------- */
  const diam = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
  const HALUS = 'cubic-bezier(.2,.8,.2,1)', baris = id => [...$('list').children].find(x => x.dataset.id === id);
  /* Baris membuka tempatnya sendiri di daftar. */
  function masuk(li, cari) {
    if (!li) return;
    const box = $('list');
    if (cari && box.scrollHeight > box.clientHeight) {
      const a = li.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += (a.top - b.top) - b.height / 3;
    }
    if (diam()) return;
    const h = getComputedStyle(li).height; if (!parseFloat(h)) return;
    li.classList.add('tk-masuk');
    li.animate([{ height: '0px', opacity: 0 }, { height: h, opacity: 1 }], { duration: 250, easing: HALUS }).onfinish = () => li.classList.remove('tk-masuk');
  }
  /* Jempol membal di dekat lingkaran centang, dengan satu kata santai. Satu elemen dipakai ulang, jadi tidak menumpuk.
     Task terakhir: lebih besar, di tengah kartu, lalu disusul centang "Semua beres". */
  const KATA = ['Good job!', 'Mantap!', 'Sip!', 'Keren!', 'Nice!']; let jp = null, kataKe = -1;
  const kartu = () => $('list').closest('#homeTasks'), relatif = r => { const c = kartu().getBoundingClientRect(); return { x: r.left - c.left, y: r.top - c.top, l: r.width, t: r.height }; };
  function jempol(titik, besar) {
    window.dispatchEvent(new CustomEvent('bi:task-selesai'));
    if (diam()) return;
    if (jp) jp.remove();
    kataKe = (kataKe + 1 + Math.floor(Math.random() * (KATA.length - 1))) % KATA.length;
    const n = jp = el('div', 'tk-jempol' + (besar ? ' besar' : '')), t = el('span', 'jp-ikon', '👍'), k = el('span', 'jp-kata', KATA[kataKe]);
    n.setAttribute('aria-hidden', 'true'); n.append(t, k); (matchMedia('(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)').matches ? kartu() : document.body).append(n);
    /* Menempel ke kartu Tasks, bukan ke layar: di ponsel halaman bergeser saat daftar memendek. */
    n.style.left = n.style.top = '0'; const a = n.getBoundingClientRect(), c = kartu().getBoundingClientRect();
    n.style.left = c.left + titik.x - a.left + 'px'; n.style.top = c.top + titik.y - a.top + 'px';
    const z = besar ? 1.5 : 1, y = v => 'translateY(' + v * z + 'px) ';
    t.animate([
      { offset: 0, transform: y(10) + 'scale(.2) rotate(-28deg)', opacity: 0 }, { offset: .15, transform: y(-20) + 'scale(1.22) rotate(6deg)', opacity: 1 },
      { offset: .3, transform: y(0) + 'scale(1.14,.84)' }, { offset: .44, transform: y(-15) + 'scale(.96,1.06) rotate(-5deg)' }, { offset: .57, transform: y(0) + 'scale(1.08,.92)' },
      { offset: .66, transform: y(-4) + 'scale(1)' }, { offset: .78, transform: y(0) + 'scale(1)', opacity: 1 }, { offset: 1, transform: y(-34) + 'scale(.7)', opacity: 0 }
    ], { duration: 1250, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => { n.remove(); if (jp === n) jp = null; };
    k.animate([{ offset: 0, transform: 'scale(.4)', opacity: 0 }, { offset: .14, transform: 'scale(.4)', opacity: 0 }, { offset: .28, transform: 'scale(1.1)', opacity: 1 }, { offset: .36, transform: 'none' }, { offset: .78, transform: 'none', opacity: 1 }, { offset: .95, transform: y(-18), opacity: 0 }, { offset: 1, opacity: 0 }], { duration: 1250, fill: 'both' });
  }
  /* Task selesai: salinan barisnya tinggal sebentar (lingkaran terisi, centang tergambar, judul tercoret), lalu menutup. */
  function pergi(lama, urut) {
    if (!lama || diam()) return;
    const box = $('list'), g = lama.cloneNode(true), c = g.querySelector('.tk-check'), n = g.querySelector('.tk-name');
    g.className = 'tk-pergi'; g.removeAttribute('data-id'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
    g.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    if (c) c.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="m6 12.5 4 4 8-9"/></svg>';
    if (n) n.replaceChildren(el('span', 'tk-coret', n.textContent));
    box.insertBefore(g, box.children[urut] || null);
    if (c) {
      c.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
      c.querySelector('path').animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 180, delay: 40, fill: 'backwards', easing: 'ease-out' });
    }
    if (n) n.firstChild.animate([{ backgroundSize: '0% 1.5px', color: '#1c1917' }, { backgroundSize: '100% 1.5px', color: '#78716c' }], { duration: 200, delay: 120, fill: 'backwards', easing: 'ease-out' });
    g.animate([{ height: getComputedStyle(g).height, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 220, delay: 340, fill: 'forwards', easing: HALUS }).onfinish = () => {
      /* Di ponsel hanya lima task yang tampil: task berikutnya ikut masuk dengan halus. */
      const sembunyi = [...box.children].filter(x => x.dataset.id && !x.offsetHeight);
      g.remove(); masuk(sembunyi.find(x => x.offsetHeight));
    };
  }
  /* Angka bergulir ke nilai baru, hanya bila nilainya berubah. */
  function angka(n, nilai, kata) {
    const v = String(nilai || ''), dulu = n.dataset.v || '';
    if (v && v === dulu) return;
    n.dataset.v = v; if (!v) { n.textContent = ''; return; }
    const r = el('span', 'tk-roll'), baru = el('span', '', v); r.append(baru); n.replaceChildren(r, kata || '');
    if (!dulu || diam()) return;
    const lama = el('span', 'tk-roll-lama', dulu), k = +v > +dulu ? 1 : -1, o = { duration: 320, easing: HALUS }; lama.setAttribute('aria-hidden', 'true'); r.append(lama);
    baru.animate([{ transform: 'translateY(' + 100 * k + '%)' }, { transform: 'none' }], o);
    lama.animate([{ transform: 'none' }, { transform: 'translateY(' + -100 * k + '%)' }], Object.assign({ fill: 'forwards' }, o)).onfinish = () => lama.remove();
  }

  /* ---------- Aksi ---------- */
  function complete(t, keys, only) {
    const before = t.targets.map(x => Object.assign({}, x)), lama = baris(t.id), urut = lama ? [...$('list').children].indexOf(lama) : -1, bulat = lama && relatif(lama.querySelector('.tk-check').getBoundingClientRect());
    t.targets.forEach(x => { if (keys.includes(x.key)) Object.assign(x, { done: true, by: name, at: new Date().toISOString() }); });
    undoable(only && t.targets.length > 1 ? 'Selesai untuk ' + only + '.' : 'Task selesai.', () => { t.targets = before; }, send('chatCompleteTask', only ? [t.id, only] : [t.id], true));
    if (!list(drill).includes(t)) pergi(lama, urut);
    if (!list('').length) { const r = relatif($('list').getBoundingClientRect()); jempol({ x: r.x + r.l / 2 - 48, y: r.y + 52 }, true); }
    else if (bulat) jempol({ x: bulat.x + bulat.l / 2 - 14, y: bulat.y + bulat.t / 2 - 34 });
  }
  function tick(t) {
    const k = scopeKey(t);
    if (!hq()) return complete(t, [k]);
    if (k) return complete(t, [k], k);
    const rest = left(t);
    if (t.targets.length === 1) return complete(t, [rest[0].key]);
    ask('Tutup task ini untuk semua?', rest.length + (t.person ? ' orang' : ' outlet') + ' belum selesai: ' + rest.slice(0, 12).map(x => x.label).join(', ') + (rest.length > 12 ? ', dan lainnya' : '') + '. Semuanya akan ikut ditandai selesai oleh BIHQ.', 'Tutup semua', () => complete(t, rest.map(x => x.key)));
  }
  const takeOut = (box, x) => { const i = box.indexOf(x); box.splice(i, 1); return () => box.splice(i, 0, x); };
  function remove(t) { const back = takeOut(tasks, t); undoable('"' + t.title + '" dihapus.', back, send('chatDeleteTask', [t.id], true)); }
  function removeSub(t, s) { const back = takeOut(t.subs, s); undoable('"' + s.name + '" dihapus.', back, patch(t, { removeSub: s.id }, true)); }
  function removeFile(t, f) { const back = takeOut(t.files, f); undoable('Lampiran dihapus.', back, send('homeTaskDetach', [t.id, f.id], true)); }
  function attach(t) {
    const input = $('file'); input.value = '';
    input.onchange = () => {
      const files = [...input.files]; if (!files.length) return;
      if (files.length > 5) return toast('Maksimal 5 file dalam satu kiriman.');
      const big = files.find(f => !/^image\//.test(f.type) && f.size > 5 * 1024 * 1024);
      if (big) return toast('Ukuran "' + big.name + '" lebih dari 5 MB.');
      const temp = files.map(f => ({ id: '', name: f.name, mimeType: f.type }));
      t.files.push(...temp); draw();
      send('homeTaskAttach', [t.id], false, files).done = data => { t.files = t.files.filter(f => !temp.includes(f)).concat(data.files || []); persist(); draw(); };
    };
    input.click();
  }
  function openFile(f) {
    const d = $('view'), box = $('view-body'), token = uid();
    $('view-title').textContent = f.name; box.replaceChildren(el('p', '', 'Membuka lampiran...')); d.showModal(); d.token = token;
    api('chatAttachment', [f.id]).then(file => {
      if (d.token !== token) return;
      const raw = atob(file.base64), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const type = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.mimeType) ? file.mimeType : 'application/octet-stream';
      const url = d.url = URL.createObjectURL(new Blob([bytes], { type: type })), link = el('a', 'ht-link', 'Unduh');
      link.href = url; link.download = file.name;
      let view;
      if (/^image/.test(type)) { view = el('img'); view.alt = file.name; view.src = url; } else if (/pdf$/.test(type)) { view = el('iframe'); view.title = file.name; view.src = url; } else view = el('p', '', 'File ini dibuka dengan aplikasi lain. Unduh untuk melihat isinya.');
      box.replaceChildren(view, link);
    }).catch(error => { if (d.token === token) box.replaceChildren(el('p', 'bad', error.message)); });
  }
  /* Task untuk beberapa outlet punya kartu di grup tiap outlet. */
  const room = t => t.roomId !== 'MULTI' ? t.roomId : 'OUTLET:' + (hq() ? drill || (left(t)[0] || t.targets[0]).key : me);
  function taskMenu(b, t) {
    const pinned = !!t.pinned, a = [['vertical_align_top', pinned ? 'Batal dari paling atas' : 'Pindah ke atas', () => { t.pinned = pinned ? 0 : Date.now(); patch(t, { pin: pinned ? 0 : 1 }); draw(); if (!pinned) $('list').scrollTop = 0; }]];
    if (t.canManage) {
      if (!t.start) a.push(['calendar_today', 'Tambah tanggal', () => askDate(t, 'start')]);
      a.push(['target', t.due ? 'Ubah deadline' : 'Tambah deadline', () => askDate(t, 'due')], ['subdirectory_arrow_right', 'Tambah subtask', () => { adding = t.id; draw(); $('sub').focus(); }], ['attach_file', 'Tambah lampiran', () => attach(t)]);
    }
    if (t.roomId !== 'HQ' && t.roomId !== 'ME') a.push(['chat', 'Lihat di chat', () => window.dispatchEvent(new CustomEvent('bi:open-chat', { detail: { roomId: room(t) } }))]);
    if (t.canManage) a.push(['delete', 'Hapus', () => t.targets.length > 1 ? ask('Hapus task ini?', 'Task akan hilang dari ' + (t.everyone ? 'semua outlet' : t.person ? 'semua penerimanya' : t.targets.map(x => x.label).join(', ')) + ', juga dari chat.', 'Hapus', () => remove(t)) : remove(t), 'danger']);
    openMenu(b, a);
  }
  function progress(t) {
    const d = $('prog'), n = t.targets.length, ok = n - left(t).length;
    $('prog-title').textContent = t.title; $('prog-text').textContent = ok + ' dari ' + n + (t.person ? ' orang' : ' outlet') + ' selesai'; $('prog-bar').style.width = ok / n * 100 + '%';
    $('prog-list').replaceChildren(...[...t.targets].sort((a, b) => a.done - b.done || a.label.localeCompare(b.label)).map(x => {
      const li = el('li', t.person ? 'person' : ''); li.append(el('b', '', x.label));
      if (x.done) li.append(el('span', 'ok', 'Selesai' + (x.at ? ' ' + finished(x.at) : '') + (x.by && x.by !== x.label ? ', ' + x.by : '')));
      else {
        li.append(el('span', late(t) ? 'bad' : '', late(t) ? 'Terlambat' : 'Belum selesai'));
        if (!t.person) li.append(btn('', 'Tandai selesai untuk ' + x.label, () => { complete(t, [x.key], x.key); progress(t); }, 'Tandai selesai'));
      }
      return li;
    }));
    if (!d.open) d.showModal();
  }

  /* ---------- Kalender dan jam. start = kapan dikerjakan, due = deadline ---------- */
  function askDate(t, f) {
    const d = $('date'), g = $('cal'), ti = $('time'), tl = $('times'), ok = $('date-ok'), work = f === 'start', fresh = t === draft;
    let v = t[f] || (fresh ? today() : ''), jam = work ? t.time : '', focus = v || (!work && t.start > today() ? t.start : today()), month = focus.slice(0, 7);
    /* Tanggal yang tidak masuk akal tidak bisa dipilih. */
    const off = x => work ? !!t.due && x > t.due : !!t.start && x < t.start;
    const paint = grab => {
      const first = day(month + '-01'), from = first - new Date(first * DAY).getUTCDay(), days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate(), n = Math.ceil((first - from + days) / 7) * 7;
      $('month').textContent = fmt(month + '-01', { month: 'long', year: 'numeric' });
      g.replaceChildren(...['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map(x => { const h = el('span', 'cal-h', x[0]); h.title = x; return h; }), ...[...Array(n)].map((_, i) => {
        const x = iso(from + i), b = btn('cal-d' + (x.slice(0, 7) !== month ? ' out' : '') + (x === today() ? ' now' : '') + (x === v ? ' on' : ''), fmt(x, { dateStyle: 'full' }), () => { v = focus = x; month = x.slice(0, 7); paint(true); }, +x.slice(8));
        b.dataset.d = x; b.disabled = off(x); b.tabIndex = x === focus ? 0 : -1; b.setAttribute('aria-pressed', x === v); return b;
      }));
      let b = g.querySelector('[tabindex="0"]:not(:disabled)');
      if (!b && (b = g.querySelector('.cal-d:not(:disabled):not(.out)'))) b.tabIndex = 0;
      if (grab && b) b.focus();
      ok.disabled = !v;
    };
    const turn = k => { focus = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + k, 1)).toISOString().slice(0, 10); month = focus.slice(0, 7); paint(); };
    $('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1);
    g.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!k || !e.target.dataset.d) return; e.preventDefault(); const x = iso(day(e.target.dataset.d) + k); if (off(x)) return; focus = x; month = x.slice(0, 7); paint(true); };

    const write = () => { ti.value = jam ? pukul(jam) : ''; }, shut = () => { tl.hidden = true; ti.setAttribute('aria-expanded', 'false'); }, setJam = x => { jam = x; write(); shut(); };
    const typed = () => { const x = ti.value.trim(); setJam(x ? bacaJam(x) || jam : ''); };
    const times = () => {
      tl.replaceChildren(...[''].concat(JAM).map(x => { const b = btn('', '', () => { setJam(x); ok.focus(); }, x ? pukul(x) : 'Tanpa jam'); b.setAttribute('role', 'option'); b.tabIndex = -1; b.setAttribute('aria-selected', x === jam); b.onmousedown = e => e.preventDefault(); return b; }));
      tl.hidden = false; ti.setAttribute('aria-expanded', 'true'); tl.scrollTop = tl.children[JAM.findIndex(x => x >= (jam || '08:00')) + 1].offsetTop - 6;
    };
    $('time-row').hidden = !work; shut(); write();
    ti.onfocus = ti.onclick = () => { if (tl.hidden) times(); ti.select(); }; ti.onblur = typed;
    ti.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); typed(); ok.focus(); } else if (e.key === 'Escape' && !tl.hidden) { e.preventDefault(); e.stopPropagation(); write(); shut(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = JAM.indexOf(jam); jam = JAM[i < 0 ? 16 : (i + (e.key === 'ArrowDown' ? 1 : 47)) % 48]; write(); times(); }
    };
    const end = x => {
      d.close();
      if (x != null) {
        t[f] = x; if (work) t.time = x ? jam : ''; else t.dueAt = '';
        if (fresh) drawDate(); else { patch(t, work ? { start: t.start, time: t.time } : { due: t.due }); draw(); }
      }
      if (fresh) $('text').focus();
    };
    d.setAttribute('aria-label', work ? 'Tanggal dikerjakan' : 'Deadline');
    $('date-del').hidden = !t[f]; $('date-del').onclick = () => end(''); $('date-no').onclick = () => end();
    d.querySelector('form').onsubmit = e => { e.preventDefault(); typed(); if (v && !off(v)) end(v); };
    paint(); d.showModal(); const b = g.querySelector('[tabindex="0"]'); if (b) b.focus();
  }

  /* ---------- Form tambah: cukup nama lalu Enter, sisanya opsional ---------- */
  let draft = { start: '', time: '' }, picked = new Set(), field = null, leaving = 0, mounted = 0;
  const pickedText = () => !picked.size ? HQ : picked.size === outlets.length ? 'Semua outlet' : picked.size < 3 ? [...picked].join(', ') : picked.size + ' outlet';
  function drawWho() {
    const q = $('who-q').value.trim().toUpperCase(), box = $('who-list'), rows = [];
    const option = (text, note, on, fn) => {
      const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = on;
      c.onchange = () => { const i = rows.indexOf(l); fn(c.checked); drawWho(); drawForm(); (box.children[i] || box.firstChild).querySelector('input').focus(); };
      l.append(c, el('b', '', text), el('span', '', note)); rows.push(l);
    };
    if ('SEMUA OUTLET'.includes(q)) option('Semua outlet', outlets.length + ' outlet', !!outlets.length && picked.size === outlets.length, v => { picked = new Set(v ? outlets : []); });
    outlets.filter(o => o.includes(q)).forEach(o => { const n = list(o).length; option(o, n ? n + ' task berjalan' : 'Tidak ada task', picked.has(o), v => { if (v) picked.add(o); else picked.delete(o); }); });
    box.replaceChildren(...(rows.length ? rows : [el('p', '', 'Outlet tidak ditemukan.')]));
    $('who-n').textContent = picked.size ? pickedText() : 'Tanpa pilihan: BIHQ saja';
  }
  function preset() { picked = new Set(drill && drill !== HQ ? [drill] : []); drawForm(); }
  function drawForm() { const b = $('who-btn'); b.hidden = !hq(); b.title = 'Arrange task for: ' + pickedText(); $('who-text').replaceChildren('Task for: ', el('b', '', pickedText())); }
  function drawDate() {
    const box = $('when'), back = () => { drawDate(); $('text').focus(); };
    if (draft.start) {
      const x = btn('nf-x', 'Hapus tanggal', () => { draft.start = draft.time = ''; back(); }); x.append(icon('close'));
      box.replaceChildren(btn('nf-chip on', 'Ubah tanggal: ' + waktu(draft), () => askDate(draft, 'start'), waktu(draft)), x); return;
    }
    const set = n => () => { draft.start = iso(day(today()) + n); back(); }, clock = btn('nf-chip nf-clock', 'Pilih tanggal dan jam', () => askDate(draft, 'start'));
    clock.innerHTML = svg(CLOCK);
    box.replaceChildren(btn('nf-chip', 'Dikerjakan hari ini', set(0), 'Hari ini'), btn('nf-chip', 'Dikerjakan besok', set(1), 'Besok'), clock);
  }
  function closeForm() { const f = $('add'); f.reset(); draft = { start: '', time: '' }; preset(); drawDate(); f.classList.remove('on'); }
  function save(again) {
    const title = clean($('text').value).slice(0, 50); if (!title) return false;
    /* Pilihan siapa yang melihat, bila halaman menyediakannya (home-carousel.js): ONLY_ME, ONLY_LOC, ALL, STORES (BIHQ). */
    const vis = typeof window.BI_TASK_VISIBILITY === 'function' ? window.BI_TASK_VISIBILITY() : null, v = vis && vis.visibility || '';
    const to = v === 'ONLY_ME' ? [] : v === 'ONLY_LOC' ? (hq() ? [] : [me]) : v === 'ALL' ? (hq() ? outlets.slice() : [me]) : v === 'STORES' ? outlets.filter(o => (vis.outlets || []).includes(o)) : hq() ? outlets.filter(o => picked.has(o)) : [me];
    const all = v === 'ALL' || hq() && to.length > 1 && to.length === outlets.length, person = v === 'ONLY_ME';
    const keys = person ? [nik] : to.length ? to : [HQ];
    const t = {
      id: uid(), order: tasks.reduce((n, x) => Math.max(n, x.order), 0) + 1, roomId: person ? 'ME' : !to.length ? 'HQ' : all ? 'GENERAL' : to.length > 1 ? 'MULTI' : 'OUTLET:' + to[0],
      title: title, description: $('detail').value.trim(), start: draft.start, time: draft.time, due: '', dueAt: '', person: person, everyone: all,
      createdByNik: nik, createdByName: name, createdByOutlet: me, canManage: true, pinned: 0, targets: keys.map(k => ({ key: k, label: person ? name : k, done: false, by: '', at: '' })), subs: [], files: []
    };
    tasks.push(t); closeForm(); if (drill && !inScope(t, drill)) { drill = ''; preset(); }
    const pesan = person ? 'Tersimpan untuk kamu saja.' : v === 'ALL' ? 'Terkirim ke semua outlet.' : !to.length ? 'Tersimpan untuk BIHQ.' : hq() ? 'Terkirim ke ' + (all ? 'semua outlet' : to.join(', ')) + '.' : 'Tersimpan dan masuk ke chat ' + me + '.';
    const payload = { id: t.id, title: t.title, description: t.description, start: t.start, time: t.time, outlets: to };
    if (v) payload.visibility = v;
    undoable(pesan, () => { tasks = tasks.filter(x => x !== t); queue = queue.filter(op => op.args[0] !== t.id); }, send('homeTaskCreate', [payload], true));
    masuk(baris(t.id), true);
    if (again) { $('add').classList.add('on'); $('text').focus(); }
    return true;
  }

  /* ---------- Daftar ---------- */
  /* Klik nama atau detail untuk mengubah keduanya. Penerima yang bukan pembuat bisa membuka detail lengkap. */
  function nameNode(x, can, t) {
    const task = !t, title = task ? x.title : x.name;
    const edit = id => { editing = x.id; draw(); const i = $(id); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
    if (!can || editing !== x.id) {
      const n = can ? btn('tk-name', 'Ubah nama: ' + title, () => edit('name'), title) : el('span', 'tk-name', title);
      if (!task || !x.description) return n;
      const w = el('div', 'tk-nd'), on = expanded.has(x.id), d = btn('tk-detail' + (on && !can ? ' open' : ''), can ? 'Ubah detail: ' + title : on ? 'Ringkas detail' : 'Baca detail lengkap', () => { if (can) return edit('desc'); if (on) expanded.delete(x.id); else expanded.add(x.id); draw(); });
      d.append(el('span', '', x.description)); if (!can) d.setAttribute('aria-expanded', on); w.append(n, d); return w;
    }
    const w = el('div', 'tk-nd editing'), i = el('textarea', 'tk-edit'), d = task ? el('textarea', 'tk-edit tk-dedit') : null; let shut = false;
    i.id = 'ht-name'; i.rows = 1; i.maxLength = 50; i.value = title; i.setAttribute('aria-label', task ? 'Nama task' : 'Nama subtask');
    const end = keep => {
      if (shut) return; shut = true; editing = '';
      if (keep) {
        const v = clean(i.value), change = {};
        if (v && v !== title) { if (task) change.title = x.title = v; else { x.name = v; change.renameSub = { id: x.id, name: v }; } }
        if (d && d.value.trim() !== x.description) change.description = x.description = d.value.trim();
        if (Object.keys(change).length) patch(t || x, change);
      }
      draw(); settle();
    };
    const blur = e => { if (!w.contains(e.relatedTarget)) end(true); };
    i.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') end(false); }; i.onblur = blur; w.append(i);
    if (d) { d.id = 'ht-desc'; d.rows = 1; d.maxLength = 2000; d.placeholder = 'Detail'; d.value = x.description; d.setAttribute('aria-label', 'Detail task'); d.onkeydown = e => { if (e.key === 'Escape') end(false); }; d.onblur = blur; w.append(d); }
    return w;
  }
  function chips(t, done) {
    const c = el('div', 'tk-chips'), can = t.canManage && !done;
    const date = (f, cls, label, ...parts) => { const b = can ? btn('tk-chip ' + cls, label, () => askDate(t, f)) : el('span', 'tk-chip ' + cls); b.title = label; b.append(...parts); c.append(b); };
    if (t.start) date('start', 'kj' + (!done && t.start <= today() ? ' now' : ''), 'Dikerjakan ' + tgl(t.start) + (t.time ? ', jam ' + pukul(t.time) : ''), waktu(t));
    if (t.due) {
      const bad = late(t) && !done, at = wibClock(t.dueAt), clock = at && at !== '23:59' ? ', ' + pukul(at) : '', n = day(today()) - day(t.due);
      date('due', 'dl' + (bad ? ' late' : ''), 'Deadline ' + tgl(t.due) + clock + (bad ? n > 0 ? ', lewat ' + n + ' hari' : ', sudah lewat' : ''), icon('target'), el('span', 'tk-dl-w', 'Deadline'), pendek(t.due) + clock);
    }
    if (!scopeKey(t) && t.targets.length > 1 && t.subs.length) { const b = el('span', 'tk-chip'); b.append(icon('subdirectory_arrow_right'), t.subs.length + ' subtask'); c.append(b); }
    t.files.forEach(f => {
      const b = el('span', 'tk-chip');
      b.append(icon('attach_file'), f.id ? btn('tk-file', 'Buka lampiran ' + f.name, () => openFile(f), f.name) : el('span', 'tk-file', 'Mengunggah ' + f.name));
      if (can && f.id) { const x = btn('tk-x', 'Hapus lampiran ' + f.name, () => removeFile(t, f)); x.append(icon('close')); b.append(x); }
      c.append(b);
    });
    return c.children.length ? c : null;
  }
  const first = v => { const w = String(v || '').trim().split(/\s+/)[0] || '-'; return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); };
  function tag(t) {
    if (!hq()) return t.createdByOutlet === HQ ? el('span', 'tk-from', 'Dari ' + first(t.createdByName)) : null;
    if (drill) return null;
    const n = t.targets.length, ok = n - left(t).length;
    if (n === 1) { const x = t.targets[0]; return t.person ? el('span', 'tk-from', first(x.label)) : btn('tk-tag' + (onlyHQ(t) ? ' hq' : ''), 'Tampilkan task ' + x.label + ' saja', () => go(x.key), x.label); }
    return btn('tk-tag', 'Lihat progres penerima', () => progress(t), (t.everyone ? 'Semua ' : n + (t.person ? ' orang ' : ' outlet ')) + ok + '/' + n);
  }
  function row(check, main, right, more, done) {
    const r = el('div', 'tk-row' + (done ? ' done' : '')), b = el('div', 'tk-body');
    b.append(main); if (right) b.append(right); r.append(check, b); if (more) r.append(more); return r;
  }
  function checkBtn(label, fn) { const c = btn('tk-check', label, fn); c.append(icon('check')); c.disabled = !fn; return c; }
  function moreBtn(label, fn) { const b = btn('tk-more-btn', 'Menu ' + label, () => fn(b)); b.append(icon('more_vert')); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); return b; }
  function subForm(t) {
    const f = el('form', 'tk-subadd'), i = el('input'), stop = () => { i.onblur = null; adding = ''; draw(); settle(); };
    const keep = () => { const v = clean(i.value); if (v) { const s = { id: uid(), name: v, done: {} }; t.subs.push(s); patch(t, { addSub: { id: s.id, name: v } }); } return v; };
    i.id = 'ht-sub'; i.type = 'text'; i.maxLength = 50; i.placeholder = 'Nama subtask'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Nama subtask');
    f.append(icon('subdirectory_arrow_right'), i);
    f.onsubmit = e => { e.preventDefault(); if (!keep()) return; draw(); $('sub').focus(); };
    i.onkeydown = e => { if (e.key === 'Escape') stop(); }; i.onblur = () => { keep(); stop(); };
    return f;
  }
  function item(t) {
    const done = isDone(t), key = scopeKey(t) || (t.targets.length === 1 ? t.targets[0].key : ''), li = el('li', 'tk-item' + (t.pinned && !done ? ' top' : '')), main = el('div', 'tk-main');
    if (!done) li.dataset.id = t.id;
    main.append(nameNode(t, t.canManage && !done));
    const c = chips(t, done); if (c) main.append(c);
    if (done) { const x = key ? t.targets.find(y => y.key === key) : [...t.targets].sort((a, b) => b.at.localeCompare(a.at))[0]; if (x && x.at) main.append(el('small', 'tk-by', 'Selesai ' + finished(x.at) + (x.by ? ' oleh ' + first(x.by) : ''))); }
    li.append(row(checkBtn((done ? 'Sudah selesai: ' : 'Tandai selesai: ') + t.title, done ? null : () => tick(t)), main, tag(t), done ? null : moreBtn(t.title, b => taskMenu(b, t)), done));
    if (key && !done && t.subs.length || adding === t.id) {
      const box = el('div', 'tk-subs');
      if (key) box.append(...t.subs.map(x => {
        const on = !!x.done[key], m = el('div', 'tk-main'); m.append(nameNode(x, t.canManage && !on, t));
        const flip = () => { if (on) delete x.done[key]; else x.done[key] = true; patch(t, { toggleSub: { id: x.id, target: key, done: !on } }); draw(); };
        return row(checkBtn('Subtask ' + x.name, flip), m, null, t.canManage ? moreBtn(x.name, b => openMenu(b, [['delete', 'Hapus', () => removeSub(t, x), 'danger']])) : null, on);
      }));
      if (adding === t.id) box.append(subForm(t));
      li.append(box);
    }
    return li;
  }
  function go(key) { drill = key || ''; showAll = openDone = false; adding = editing = ''; preset(); draw(); $('list').scrollTop = 0; }
  /* Kerangka berkilau berbentuk baris task selama data pertama dimuat. */
  function kerangka() {
    const n = el('div', 'bi-skel tk-skel'); n.setAttribute('role', 'status');
    for (let i = 0; i < 5; i++) { const r = el('div'); r.setAttribute('aria-hidden', 'true'); r.append(el('span'), el('span'), el('span')); n.append(r); }
    n.append(el('span', 'bi-skel-sr', 'Memuat task')); return n;
  }
  /* Semua task habis: centang besar dan jumlah yang diselesaikan hari ini. Digambar bergerak hanya saat task terakhir
     baru saja diselesaikan; saat Home dibuka lagi, centangnya langsung utuh. */
  let sisaDulu = -1, rayakan = 0;
  const diselesaikan = t => t.targets.map(x => x.done && x.at || '').sort().pop();
  const beres = () => tasks.filter(t => isDone(t) && diselesaikan(t) && new Date(Date.parse(diselesaikan(t)) + WIB).toISOString().slice(0, 10) === today()).length;
  function tuntas() {
    const n = beres(), d = el('div', 'tk-tuntas'); d.setAttribute('role', 'status');
    d.innerHTML = '<svg viewBox="0 0 72 72" fill="none" aria-hidden="true"><circle cx="36" cy="36" r="33" pathLength="1"/><path pathLength="1" d="m22 37.5 10 10 19-22"/></svg>';
    d.append(el('b', '', 'Semua beres'), el('span', '', n + ' task selesai hari ini'));
    const lewat = performance.now() - rayakan;
    if (rayakan && lewat < 1500 && !diam()) {
      const [c, p] = d.querySelectorAll('circle,path'), garis = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
      /* Menunggu baris terakhir menutup dulu. Bila digambar ulang di tengah gerakan, dilanjutkan dari posisi yang sama. */
      [[c, garis, 420, 480], [p, garis, 260, 860]].concat([...d.children].slice(1).map((x, i) => [x, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 260, 1020 + i * 60]))
        .forEach(([x, k, lama, tunda]) => { x.animate(k, { duration: lama, delay: tunda, fill: 'backwards', easing: HALUS }).currentTime = lewat; });
    }
    return d;
  }
  function draw() {
    if (status === 'ready') { const kini = list('').length; if (!kini && sisaDulu > 0) rayakan = performance.now() + 700; sisaDulu = kini; }
    const box = $('list'), y = box.scrollTop, s = SORTS[sort][0], all = list(''), bad = all.filter(late).length, full = (...x) => { const li = el('li'); li.append(...x); return li; };
    /* Kolom yang sedang diketik akan diganti; jangan anggap sebagai selesai mengetik. */
    box.querySelectorAll('textarea,input').forEach(x => { x.onblur = null; });
    angka($('n'), all.length); angka($('late'), bad, ' terlambat'); $('drill').hidden = !drill; $('drill-name').textContent = drill;
    $('sort').title = 'Urutkan: ' + s; $('sort').setAttribute('aria-label', 'Urutkan: ' + s); box.classList.toggle('all', showAll);
    const shown = list(drill).sort((a, b) => b.pinned - a.pinned || SORTS[sort][1](a, b)), done = tasks.filter(t => inScope(t, drill) && isDone(t)).sort((a, b) => b.order - a.order), nodes = shown.map(item);
    if (!shown.length) nodes.push(status === 'error' && !tasks.length ? full(el('p', 'tk-empty', 'Task belum bisa dimuat.'), btn('tk-retry', '', () => { status = 'loading'; draw(); load(true); }, 'Coba lagi')) : full(status === 'loading' && !tasks.length ? kerangka() : !drill && beres() ? tuntas() : el('p', 'tk-empty', 'Tidak ada task yang berjalan.')));
    if (shown.length > 5 && !showAll) nodes.push(full(btn('tk-all', '', () => { showAll = true; draw(); }, 'Lihat semua (' + shown.length + ')')));
    if (done.length) {
      const b = btn('tk-done', '', () => { openDone = !openDone; draw(); }); b.setAttribute('aria-expanded', openDone); b.append(icon('expand_more'), 'Selesai (' + done.length + ')');
      nodes.push(full(b)); if (openDone) nodes.push(...done.map(item));
    }
    /* Baris yang sedang menutup dipertahankan, supaya mencentang beberapa task berturut-turut tetap halus. */
    const sisa = [...box.children].map((x, i) => [x, i]).filter(([x]) => x.classList.contains('tk-pergi'));
    box.replaceChildren(...nodes); sisa.forEach(([x, i]) => box.insertBefore(x, box.children[i] || null)); box.scrollTop = y;
    window.dispatchEvent(new CustomEvent('bi:home-tasks'));
  }

  /* ---------- Pasang ---------- */
  function build() {
    const ms = n => '<span class="material-symbols-rounded" aria-hidden="true">' + n + '</span>';
    board = el('div', 'ht-board'); board.id = 'ht-board';
    board.innerHTML = '<div class="tk-top"><h2>Tasks</h2><span id="ht-n" aria-label="Jumlah task berjalan"></span><span id="ht-late" class="tk-late"></span><button type="button" id="ht-sort" class="tk-sort" aria-haspopup="menu" aria-expanded="false">' + ms('swap_vert') + '</button></div>' +
      '<button type="button" id="ht-drill" class="tk-drill" aria-label="Kembali ke semua task" hidden>' + ms('arrow_back') + '<b id="ht-drill-name"></b></button>' +
      '<form id="ht-add" class="tk-add" autocomplete="off"><span class="nf-icon">' + ms('add') + '</span><label class="ht-sr" for="ht-text">Task baru</label><input id="ht-text" type="text" enterkeyhint="done" placeholder="Tambah task" maxlength="50"><div class="nf"><div class="nf-d">' + svg('M4 7h16M4 12h16M4 17h10') + '<label class="ht-sr" for="ht-detail">Detail</label><textarea id="ht-detail" rows="1" maxlength="2000" placeholder="Detail"></textarea></div><div class="nf-c"><span id="ht-when"></span><button type="button" id="ht-who-btn" class="nf-chip nf-who" aria-haspopup="dialog" aria-expanded="false"><span id="ht-who-text"></span>' + ms('expand_more') + '</button></div></div></form><ul id="ht-list" class="tk-list"></ul>';
    layer = el('div', 'ht-layer'); layer.id = 'ht-layer';
    layer.innerHTML = '<div id="ht-menu" class="ht-pop ht-menu" popover role="menu"></div>' +
      '<div id="ht-who" class="ht-pop ht-who" popover role="dialog" aria-label="Arrange task for"><div class="who-s">' + ms('search') + '<label class="ht-sr" for="ht-who-q">Cari outlet</label><input id="ht-who-q" type="text" placeholder="Cari outlet" autocomplete="off"></div><div id="ht-who-list"></div><div class="who-f"><span id="ht-who-n" role="status"></span><button type="button" id="ht-who-ok" class="ht-main">Pakai</button></div></div>' +
      '<dialog id="ht-ask" class="ht-dlg" role="alertdialog" aria-labelledby="ht-ask-title" aria-describedby="ht-ask-text"><h2 id="ht-ask-title"></h2><p id="ht-ask-text"></p><div class="ht-act"><button type="button" id="ht-ask-no">Batal</button><button type="button" id="ht-ask-yes" class="ht-main"></button></div></dialog>' +
      '<dialog id="ht-prog" class="ht-dlg" aria-labelledby="ht-prog-title"><h2 id="ht-prog-title"></h2><p id="ht-prog-text" role="status"></p><div class="ht-bar"><i id="ht-prog-bar"></i></div><ul id="ht-prog-list"></ul><div class="ht-act"><button type="button" id="ht-prog-ok" class="ht-main" autofocus>Tutup</button></div></dialog>' +
      '<dialog id="ht-view" class="ht-dlg" aria-labelledby="ht-view-title"><h2 id="ht-view-title"></h2><div id="ht-view-body"></div><div class="ht-act"><button type="button" id="ht-view-ok" class="ht-main" autofocus>Tutup</button></div></dialog>' +
      '<dialog id="ht-date" class="ht-dlg cal-dlg"><form><div class="cal-top"><b id="ht-month" aria-live="polite"></b><button type="button" id="ht-prev" aria-label="Bulan sebelumnya">' + svg('M14.5 6 8.5 12l6 6') + '</button><button type="button" id="ht-next" aria-label="Bulan berikutnya">' + svg('m9.5 6 6 6-6 6') + '</button></div><div id="ht-cal" class="cal"></div><div id="ht-time-row" class="cal-time">' + svg(CLOCK) + '<input id="ht-time" type="text" inputmode="numeric" maxlength="5" placeholder="Atur jam" autocomplete="off" role="combobox" aria-label="Jam" aria-controls="ht-times" aria-expanded="false"><div id="ht-times" role="listbox" aria-label="Pilihan jam" hidden></div></div><div class="ht-act"><button type="button" id="ht-date-del">Hapus</button><button type="button" id="ht-date-no">Batal</button><button type="submit" id="ht-date-ok" class="ht-main">Selesai</button></div></form></dialog>' +
      '<div id="ht-toast" class="ht-pop ht-toast" popover="manual" role="status"></div><input id="ht-file" type="file" multiple hidden accept="image/jpeg,image/png,image/webp,.pdf,.xls,.xlsx,.doc,.docx">';
    document.body.append(layer);
  }
  function wire() {
    const form = $('add'), who = $('who'), q = $('who-q'), menu = $('menu');
    form.addEventListener('focusin', e => { form.classList.add('on'); field = e.target; });
    /* Klik di luar langsung menyimpan. Kolom kosong cukup ditutup. */
    form.addEventListener('focusout', () => { clearTimeout(leaving); leaving = setTimeout(() => {
      if (!form.isConnected || !form.classList.contains('on') || form.contains(document.activeElement) || isOpen(who) || $('date').open || !document.hasFocus() || Date.now() - mounted < 400) return;
      if (!save(false) && !$('detail').value.trim()) closeForm();
    }, 150); });
    form.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter' && e.target.id === 'ht-text') { e.preventDefault(); save(true); } else if (e.key === 'Escape') { closeForm(); document.activeElement.blur(); } };
    form.onsubmit = e => { e.preventDefault(); save(true); };
    $('date').addEventListener('cancel', () => setTimeout(() => { if (form.classList.contains('on')) $('text').focus(); }, 0));

    $('who-btn').onclick = () => { if (isOpen(who)) return closePop(who); q.value = ''; drawWho(); place(who, $('who-btn'), true); q.focus(); };
    q.oninput = drawWho; $('who-ok').onclick = () => { closePop(who); $('text').focus(); };
    q.onkeydown = e => {
      const c = $('who-list').querySelector('input');
      if (e.key === 'Enter') { e.preventDefault(); if (!q.value.trim()) $('who-ok').click(); else if (c) { c.click(); q.value = ''; drawWho(); q.focus(); } } else if (e.key === 'ArrowDown' && c) { e.preventDefault(); c.focus(); }
    };
    menu.addEventListener('keydown', e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const n = [...menu.children]; n[(n.indexOf(document.activeElement) + k + n.length) % n.length].focus(); });
    [menu, who].forEach(p => {
      if (native) p.addEventListener('toggle', e => { if (e.newState === 'closed' && !p.matches(':popover-open')) closed(p); });
      else { document.addEventListener('pointerdown', e => { if (isOpen(p) && !p.contains(e.target)) closePop(p); }); p.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(p); }); }
    });
    layer.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => { const t = $('toast'); if (d.contains(t)) { const on = isOpen(t); closePop(t); layer.append(t); if (on) openPop(t); } settle(); }));

    $('list').addEventListener('scroll', () => closePop(menu));
    $('sort').onclick = () => openMenu($('sort'), SORTS.map(([n], i) => ['', n, () => { sort = i; store('sort', i); draw(); $('list').scrollTop = 0; $('sort').focus(); }]), sort);
    $('drill').onclick = () => go(); $('prog-ok').onclick = () => $('prog').close(); $('view-ok').onclick = () => $('view').close();
    $('view').addEventListener('close', () => { const d = $('view'); $('view-body').replaceChildren(); if (d.url) URL.revokeObjectURL(d.url); d.url = d.token = ''; });

    const visible = () => board.isConnected && !document.hidden && !!BAKERZIN_STATE.token, flush = () => { queue.forEach(op => { if (op.until) op.until = 0; }); run(); };
    setInterval(() => { if (visible()) load(); }, REFRESH);
    /* Halaman ditinggalkan: kirim sekarang, jangan menunggu masa Urungkan. */
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else if (visible()) load(); });
    window.addEventListener('online', flush);
    window.addEventListener('bi:chat-closed', () => { setTimeout(() => { if (visible()) load(true); }, 1500); });
  }
  function mount() {
    const slot = document.getElementById('homeTasks'), state = window.BAKERZIN_STATE, u = state && state.user;
    if (!slot || !u || !state.token) return;
    if (!board) { build(); slot.append(board); wire(); } else if (!slot.contains(board)) {
      slot.append(board); mounted = Date.now();
      /* Halaman digambar ulang saat sedang mengetik: lanjutkan di kolom yang sama, jangan dianggap klik di luar. */
      if ($('add').classList.contains('on') && field) { clearTimeout(leaving); field.focus({ preventScroll: true }); }
    }
    const id = String(u.nik || '').trim().toUpperCase();
    if (nik !== id) {
      nik = id; me = String(u.outlet || '').trim().toUpperCase(); name = String(u.name || '');
      const saved = store('tasks'), kept = store('sort');
      tasks = saved && saved.tasks || []; outlets = saved && saved.outlets || (me === HQ ? [] : [me]); status = saved ? 'ready' : 'loading'; sort = SORTS[kept] ? kept : 2;
      queue = (store('queue') || []).map(op => Object.assign(op, { until: 0, tries: 0 }));
      tasks.forEach(t => { t.files = t.files.filter(f => f.id); });
      lastLoad = 0; busy = loading = waiting = false; expanded.clear(); closeForm(); [$('n'), $('late')].forEach(x => { x.dataset.v = ''; }); $('list').replaceChildren(); go(); run();
    } else draw();
    if (!queue.length) load();
  }
  /* Untuk kalender Beranda: task yang punya tanggal dikerjakan atau deadline, dilihat dari akun yang login. */
  const forCalendar = () => tasks.filter(t => t.start || t.due).map(t => ({
    id: t.id, title: t.title, start: t.start, time: t.time, due: t.due, done: isDone(t), late: late(t),
    to: !hq() ? '' : onlyHQ(t) ? 'BIHQ' : t.everyone ? 'Semua outlet' : t.targets.length > 2 ? t.targets.length + ' outlet' : t.targets.map(x => x.label).join(', ')
  }));
  /* Untuk sapaan SOPi: yang harus dikerjakan sendiri hari ini, terlambat dulu lalu menurut jam. Akun BIHQ juga melihat
     task yang dititipkan ke outlet; itu tidak ikut disebut karena bukan pekerjaannya. */
  const ringkas = () => {
    if (status !== 'ready') return null;
    const all = list(''), milik = all.filter(t => t.targets.some(x => x.key === mineKey(t) && !x.done));
    return { jumlah: all.length, selesai: beres(), hariIni: milik.filter(t => late(t) || t.due === today() || t.start === today()).map(t => {
      const telat = late(t), jam = t.start === today() && t.time || '';
      return { id: t.id, judul: t.title, sendiri: t.createdByNik === nik, telat: telat, deadline: !telat && t.due === today(), jam: jam, ket: telat ? 'terlambat' : jam ? pukul(jam) : '' };
    }).sort((p, q) => q.telat - p.telat || (p.jam || '99').localeCompare(q.jam || '99')) };
  };
  window.BI_HOME_TASKS = { mount: mount, forCalendar: forCalendar, ringkas: ringkas };
  window.BI_HOME_TASKS.outlets = () => outlets.slice();
  mount();
}());
