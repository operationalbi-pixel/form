import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Beranda dibuka lewat getAppData: data bersama (task, halaman, berita, visibilitas) dan profil
// karyawan dibaca dari CacheService, dan setiap fungsi admin yang mengubahnya menghapus cache itu.
const backend = (await readFile('docs/Code.gs', 'utf8')).replace(/\r\n/g, '\n');
assert.equal(backend, (await readFile('gas/Code.gs', 'utf8')).replace(/\r\n/g, '\n'));
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\n}', start) + 2);
};
const constant = name => { const start = backend.indexOf('const ' + name + ' ='); assert.ok(start >= 0, name); return backend.slice(start, backend.indexOf(';\n', start) + 2); };

const source = [constant('SHARED_APP_CACHE_'), constant('SHARED_APP_CACHE_TTL_')].concat([
  'readScriptJsonCache_', 'writeScriptJsonCache_', 'clearSharedAppCache_', 'findEmployeeProfile_', 'taskFromRow_',
  'readAllActiveTasks_', 'readNavigationPages_', 'readNavigationPagesFromSheet_',
  'readSubpageVisibilityState_', 'readSubpageVisibilityStateFromSheet_', 'readNews_'
].map(pick)).join('\n');

const tasks = [['ID'], ['t1', 'Cek kulkas', '', 'LINK', 'https://x', 'DAILY', 'ALL', '', true, '', '', 'task', ''], ['t2', 'Mati', '', 'LINK', 'https://y', 'DAILY', 'ALL', '', false, '', '', 'task', '']];
const pages = [['ID'], ['p1', 'Operasional', 'description', true, '', '']];
const news = [['ID'], ['n1', 'Lama', 'Isi', '', '', '2026-12-01', true, 'HQ1', ''], ['n2', 'Baru', 'Isi', '', '', '2026-12-20', true, 'HQ1', ''], ['n3', 'Dihapus', 'Isi', '', '', '2026-12-21', false, 'HQ1', '']];
const visibility = [['TASK'], ['t1', 'CREW', 'TRUE']];
const reads = { tasks: 0, pages: 0, news: 0, visibility: 0, employee: 0 };
const sheet = (data, key) => ({
  getLastRow: () => data.length,
  getRange: (r, c, nr = 1, nc = 1) => {
    const rows = () => { reads[key]++; return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '')); };
    return { getValues: rows, getDisplayValues: () => rows().map(row => row.map(String)) };
  }
});
let cache = {}, period = '2026-12-21';
const ctx = vm.createContext({
  CacheService: { getScriptCache: () => ({ get: key => cache[key] || null, put: (key, value) => { cache[key] = value; }, removeAll: keys => keys.forEach(key => delete cache[key]) }) },
  ensureTaskSheet_: () => sheet(tasks, 'tasks'), ensurePageSheet_: () => sheet(pages, 'pages'),
  ensureNewsSheet_: () => sheet(news, 'news'), ensureSubpageVisibilitySheet_: () => sheet(visibility, 'visibility'),
  findEmployee_: nik => { reads.employee++; return { nik, name: 'Rani', outlet: 'BILK', position: 'CREW', grade: 'A', section: 'ALL', status: 'active', password: 'v1$rahasia', sheet: {}, row: 2 }; },
  currentPeriodKey_: () => period, truthy_: value => value === true || String(value).toUpperCase() === 'TRUE',
  dateIso_: value => value ? new Date(value).toISOString() : '', cleanTaskIcon_: value => String(value || ''),
  normalizeEmployeePosition_: value => String(value || '').toUpperCase()
});
vm.runInContext(source, ctx);
const run = expr => { const value = vm.runInContext(expr, ctx); return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); };

// Bacaan pertama dari Sheet, bacaan kedua dari cache.
assert.deepEqual(run('readAllActiveTasks_()').map(t => t.id), ['t1']);
assert.deepEqual(run('readAllActiveTasks_()').map(t => t.id), ['t1']);
assert.equal(reads.tasks, 1);
// periodKey tetap mengikuti tanggal hari ini walau task datang dari cache.
period = '2026-12-22';
assert.equal(run('readAllActiveTasks_()')[0].periodKey, '2026-12-22');
assert.deepEqual(run('readNavigationPages_()').map(p => p.id), ['p1']); run('readNavigationPages_()');
assert.equal(reads.pages, 1);
assert.equal(run('readSubpageVisibilityState_()').allowed['t1|CREW'], true); run('readSubpageVisibilityState_()');
assert.equal(reads.visibility, 1);
// Berita: satu bacaan untuk versi login dan versi publik; versi publik tanpa nama pembuat.
assert.deepEqual(run('readNews_(false)').map(n => n.id), ['n2', 'n1']);
assert.equal(run('readNews_(false)')[0].createdBy, 'HQ1');
assert.equal('createdBy' in run('readNews_(true)')[0], false);
assert.equal(reads.news, 1);
// Kartu Home: berita lama tanpa nilai HOME_CARD tetap menjadi kartu dan urutannya belum diatur.
assert.deepEqual(run('readNews_(false)').map(n => [n.homeCard, n.cardOrder]), [[true, 0], [true, 0]]);
// Profil karyawan dari cache tidak pernah menyimpan password.
assert.equal(run("findEmployeeProfile_('A1')").outlet, 'BILK'); run("findEmployeeProfile_('A1')");
assert.equal(reads.employee, 1);
assert.ok(!Object.values(cache).some(value => /rahasia|password/.test(value)));
// Perubahan admin menghapus cache bersama: bacaan berikutnya kembali ke Sheet.
tasks.push(['t3', 'Baru', '', 'LINK', 'https://z', 'DAILY', 'ALL', '', true, '', '', 'task', '']);
assert.deepEqual(run('readAllActiveTasks_()').map(t => t.id), ['t1']);
run('clearSharedAppCache_()');
assert.deepEqual(run('readAllActiveTasks_()').map(t => t.id).sort(), ['t1', 't3']);
assert.equal(reads.tasks, 2);

// getAppData memakai profil cache; login tetap membaca EMP_LIST langsung.
assert.match(pick('getAppData'), /findEmployeeProfile_\(session\.nik\)/);
assert.match(backend.slice(backend.indexOf('function login(nik, password)')), /^function login\(nik, password\) \{[\s\S]*?findEmployee_\(nik\)/);
for (const name of ['adminAddItem', 'adminAddPage', 'adminAddNews', 'adminUpdateNews', 'adminDeleteNews', 'adminOrderNews', 'saveAdminPageVisibility', 'copyTaskVisibility_']) {
  assert.match(pick(name), /clearSharedAppCache_\(\)/, name + ' harus menghapus cache bersama');
}
console.log('App data: shared lists and employee profile come from cache, admin changes clear it.');
