import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Kartu Informasi di Home: pilihan per berita dan urutannya disimpan di APP_NEWS tanpa mengubah berita lain.
const backend = (await readFile('gas/Code.gs', 'utf8')).replace(/\r\n/g, '\n');
const pick = name => { const start = backend.indexOf('function ' + name + '('); assert.ok(start >= 0, name); return backend.slice(start, backend.indexOf('\n}', start) + 2); };

// Sheet lama: 9 kolom, tanpa HOME_CARD dan CARD_ORDER.
const rows = [['ID', 'TITLE', 'CONTENT', 'IMAGE_URL', 'LINK_URL', 'PUBLISHED_AT', 'ACTIVE', 'CREATED_BY', 'BUTTON_LABEL'],
  ['a', 'Lama', 'Isi', '', '', '2026-12-01', true, 'HQ1', ''], ['b', 'Tengah', 'Isi', '', '', '2026-12-10', true, 'HQ1', 'Order'], ['c', 'Terhapus', 'Isi', '', '', '2026-12-11', false, 'HQ1', '']];
let lebar = 9, locks = 0, seq = 0;
const range = (r, c, nr = 1, nc = 1) => ({
  getValues: () => { assert.ok(c + nc - 1 <= lebar, 'membaca di luar kolom sheet'); return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => rows[r - 1 + i][c - 1 + j] ?? '')); },
  getDisplayValues() { return this.getValues().map(x => x.map(String)); },
  getValue() { return this.getValues()[0][0]; },
  setValue(v) { return this.setValues([[v]]); },
  setValues(v) { assert.ok(c + nc - 1 <= lebar); assert.equal(v.length, nr); v.forEach((x, i) => { assert.equal(x.length, nc); x.forEach((y, j) => { rows[r - 1 + i][c - 1 + j] = y; }); }); return this; },
  setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }
});
const sheet = { getLastRow: () => rows.length, getLastColumn: () => Math.max(...rows.map(r => r.length)), getMaxColumns: () => lebar, insertColumnsAfter: (_, n) => { lebar += n; }, getRange: range, appendRow: r => rows.push(r.slice()) };
const ctx = vm.createContext({
  console, CONFIG: { NEWS_SHEET: 'APP_NEWS' }, ensureSheet_: () => sheet,
  LockService: { getScriptLock: () => ({ waitLock() { locks++; }, releaseLock() { locks--; } }) }, Utilities: { getUuid: () => 'baru' + (++seq) },
  requireAdmin_: token => { if (token !== 'admin') throw new Error('Khusus admin.'); return { nik: 'HQ1' }; },
  safe_: fn => { try { return { ok: true, data: fn() }; } catch (error) { return { ok: false, error: error.message }; } },
  cleanText_: v => String(v || '').trim(), safeUrl_: v => String(v || ''), truthy_: v => v === true || String(v).toLowerCase() === 'true' || String(v) === '1',
  dateIso_: v => new Date(v).toISOString(), resolveNewsImage_: () => '', sendRealtimeMobilePush_() {}, clearSharedAppCache_() {},
  SHARED_APP_CACHE_: {}, SHARED_APP_CACHE_TTL_: 1, readScriptJsonCache_: () => null, writeScriptJsonCache_() {}
});
vm.runInContext(['ensureNewsSheet_', 'findNewsRow_', 'readNews_', 'adminAddNews', 'adminUpdateNews', 'adminDeleteNews', 'adminOrderNews'].map(pick).join('\n'), ctx);
const ok = r => { assert.ok(r.ok, r.error); return JSON.parse(JSON.stringify(r.data)); };
const kartu = d => Object.fromEntries(d.news.map(n => [n.id, [n.homeCard, n.cardOrder]]));
const isi = { title: 'Judul', content: 'Isi' };

// Kolom baru ditambahkan sekali; berita lama tetap menjadi kartu.
assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('readNews_(false)', ctx))).map(n => [n.id, n.homeCard, n.cardOrder]), [['b', true, 0], ['a', true, 0]]);
assert.deepEqual(rows[0].slice(8), ['BUTTON_LABEL', 'HOME_CARD', 'CARD_ORDER']); assert.equal(lebar, 11);
// Urutan: hanya berita yang disebut yang berubah.
let d = ok(ctx.adminOrderNews('admin', ['a', 'b', 'tidak-ada']));
assert.deepEqual(kartu(d), { b: [true, 2], a: [true, 1] }); assert.equal(rows[3][10] ?? '', ''); assert.equal(lebar, 11);
// Berita baru: jadi kartu bila dipilih (atau dikirim halaman versi lama), dan belum punya urutan.
d = ok(ctx.adminAddNews('admin', { ...isi, homeCard: false })); assert.deepEqual(kartu(d).baru1, [false, 0]);
d = ok(ctx.adminAddNews('admin', { ...isi, homeCard: true })); assert.deepEqual(kartu(d).baru2, [true, 0]);
d = ok(ctx.adminAddNews('admin', isi)); assert.deepEqual(kartu(d).baru3, [true, 0]);
// Edit: urutan dan teks tombol tetap; tidak dipilih = urutan dikosongkan; halaman versi lama tidak mengubah pilihan.
d = ok(ctx.adminUpdateNews('admin', { ...isi, id: 'b', buttonLabel: 'Order', homeCard: true })); assert.deepEqual(kartu(d).b, [true, 2]);
d = ok(ctx.adminUpdateNews('admin', { ...isi, id: 'b', homeCard: false })); assert.deepEqual(kartu(d).b, [false, 0]);
d = ok(ctx.adminUpdateNews('admin', { ...isi, id: 'b' })); assert.deepEqual(kartu(d).b, [false, 0]); assert.deepEqual(kartu(d).a, [true, 1]);
d = ok(ctx.adminDeleteNews('admin', 'a')); assert.equal('a' in kartu(d), false);
// Hanya admin, dan urutan kosong ditolak.
assert.equal(ctx.adminOrderNews('crew', ['b']).ok, false); assert.equal(ctx.adminOrderNews('admin', []).ok, false); assert.equal(ctx.adminOrderNews('admin', null).ok, false);
assert.equal(locks, 0); assert.match(backend, /\n    adminOrderNews: adminOrderNews,\n/);
console.log('OK News cards: per-news Home choice and admin order are stored without touching other news.');
