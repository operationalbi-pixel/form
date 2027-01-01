import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = (await readFile('docs/Code.gs','utf8')).replace(/\r\n/g,'\n');
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\n}', start) + 2);
};
const constant = name => { const start = backend.indexOf('const ' + name + ' ='); assert.ok(start >= 0, name); return backend.slice(start, backend.indexOf(';\n', start) + 2); };
const source = [constant('CALENDAR_HEADERS'), constant('CALENDAR_ICONS')].concat(['cleanText_','projectTimelineContext_','projectTimelineCanAccess_','calendarSheet_','calendarRows_','calendarDate_','calendarText_','calendarOutletList_','calendarVisibility_','calendarCanSee_',
  'calendarProjectActivities_','calendarView_','getCalendar','saveCalendarItem','deleteCalendarItem','getCalendarPublished','publishProjectTimelineActivity'].map(pick)).join('\n');

const calendar = [[]];
const users = [['NIK','Name','Outlet','','Role'],['A1','Rani','A','',''],['B1','Bayu','B','',''],['HQ1','Sinta','BIHQ','','ALL']];
const projects = [['ID','Project Name','Outlet','Date Start','Date End','To Do','PIC','Status','Note','Timestamp','',''],
  ['p1','Launch','A','2026-12-20','2026-12-22','Display cake','Ayu','On Progress','','','',''],
  ['p2','Launch','B','2026-12-21','2026-12-21','Display B','Budi','Pending','','','',''],
  ['p3','Draft','A','','','Belum bertanggal','','Pending','','','','']];
const people = { A1: { nik: 'A1', name: 'Rani', outlet: 'A' }, A2: { nik: 'A2', name: 'Dewi', outlet: 'A' }, B1: { nik: 'B1', name: 'Bayu', outlet: 'B' }, HQ1: { nik: 'HQ1', name: 'Sinta', outlet: 'BIHQ' } };
const sheet = data => ({
  getLastRow: () => data.length, getMaxRows: () => 1000, getDataRange: () => ({ getValues: () => data.map(row => row.slice()) }),
  appendRow: row => { data.push(row.slice()); },
  getRange: (r, c, nr = 1, nc = 1) => ({
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '')),
    setValue: value => { data[r - 1][c - 1] = value; }, setNumberFormat() {}
  })
});
const chatBook = { getSheetByName: name => name === 'CALENDAR' ? sheet(calendar) : null };
const ptBook = { getSheetByName: name => name === 'Projects' ? sheet(projects) : name === 'Data Base' ? sheet(users) : null };
let ids = 0, now = 0, cache = {};
const ctx = vm.createContext({
  console: { warn() {} },
  safe_: fn => { try { return { ok: true, data: fn() }; } catch (error) { assert.notEqual(error.name, 'ReferenceError', error.message); return { ok: false, error: error.message }; } },
  requireSession_: token => { if (!token) throw new Error('Sesi tidak ditemukan'); return { nik: token }; },
  findEmployee_: nik => people[nik], assertEmployeeActive_() {}, normalizeNik_: value => String(value || '').trim().toUpperCase(),
  chatSpreadsheet_: () => chatBook, ensureChatSheet_: (ss, name) => ss.getSheetByName(name), chatNow_: () => '2026-12-20T0' + (++now % 10) + ':00:00.000Z',
  readActiveOutlets_: () => ['A','B','BIHQ'],
  CacheService: { getScriptCache: () => ({ get: key => cache[key] || null, put: (key, value) => { cache[key] = value; } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
  SpreadsheetApp: { openById: () => ptBook, flush() {} },
  Utilities: { getUuid: () => 'cal-' + ++ids, formatDate: date => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10) }
});
vm.runInContext(source, ctx);
const ok = result => { assert.equal(result.ok, true, result.error); return result.data; };
const fails = result => { assert.equal(result.ok, false); return result.error; };
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const view = nik => ok(ctx.getCalendar(nik)).items;
const titles = nik => view(nik).map(item => item.title).sort().join(',');
calendar[0] = ctx.CALENDAR_HEADERS ? ctx.CALENDAR_HEADERS.slice() : vm.runInContext('CALENDAR_HEADERS', ctx).slice();

// Everything on the calendar is for everyone, whatever the payload asks for.
ok(ctx.saveCalendarItem('A1', { id: uuid(1), kind: 'EVENT', title: 'Ulang tahun A', date: '2026-12-22', icon: '🎉', audience: 'OUTLETS', outlets: ['B'] }));
assert.equal(titles('A2'), 'Ulang tahun A');
assert.equal(titles('B1'), 'Ulang tahun A');
assert.equal(titles('HQ1'), 'Ulang tahun A');
assert.equal(view('B1')[0].audience + view('B1')[0].outlets.length, 'ALL0');
assert.equal(view('A2')[0].canDelete, true);
assert.equal(view('HQ1')[0].canDelete, false);
// Sending the same id again never duplicates the event.
assert.equal(ok(ctx.saveCalendarItem('A1', { id: uuid(1), kind: 'EVENT', title: 'Ulang tahun A', date: '2026-12-22' })).existing, true);
assert.equal(calendar.length, 2);
ok(ctx.saveCalendarItem('HQ1', { id: uuid(4), kind: 'EVENT', title: 'Rapat HQ', date: '2026-12-24', icon: 'x', audience: 'HQ' }));
assert.equal(titles('B1'), 'Rapat HQ,Ulang tahun A');
assert.equal(view('B1').find(item => item.title === 'Rapat HQ').icon, '🚀');
// Rows saved earlier for some outlets or BIHQ only are now shown to everyone too.
calendar.push([uuid(9), 'EVENT', 'Lama', '2026-12-26', '2026-12-26', '🎁', 'HQ', '', '', 'HQ1', 'Sinta', 'BIHQ', 'x', '']);
assert.ok(titles('A1').includes('Lama'));

// Memos are read by everyone; bad input is refused.
ok(ctx.saveCalendarItem('B1', { id: uuid(6), kind: 'MEMO', title: 'Teknisi datang jam 14.00', date: '2026-12-20' }));
assert.ok(titles('A1').includes('Teknisi'));
assert.match(fails(ctx.saveCalendarItem('A1', { id: uuid(7), kind: 'MEMO', title: '=HYPERLINK("x")', date: '2026-12-20' })), /rumus/);
assert.match(fails(ctx.saveCalendarItem('A1', { id: uuid(7), kind: 'EVENT', title: 'x'.repeat(51), date: '2026-12-20' })), /maksimal 50/);
assert.match(fails(ctx.saveCalendarItem('A1', { id: uuid(7), kind: 'EVENT', title: 'Tanggal', date: '2026-02-30' })), /Tanggal/);
assert.match(fails(ctx.saveCalendarItem('A1', { id: 'abc', kind: 'EVENT', title: 'Kode', date: '2026-12-20' })), /Kode/);
assert.match(fails(ctx.saveCalendarItem('A1', { id: uuid(7), kind: 'PROJECT', title: 'Kode', date: '2026-12-20' })), /Jenis/);

// Only the creating outlet deletes; deleted items disappear for everyone.
assert.match(fails(ctx.deleteCalendarItem('B1', uuid(1))), /pembuatnya/);
ok(ctx.deleteCalendarItem('A2', uuid(1)));
assert.equal(titles('HQ1').includes('Ulang tahun A'), false);
assert.equal(ok(ctx.deleteCalendarItem('A1', uuid(1))).removed, true);

// Publish: needs Project Timeline access and a date; everyone sees it; the latest activity data is shown.
assert.match(fails(ctx.publishProjectTimelineActivity('A1', 'p2', true)), /berhak/);
assert.match(fails(ctx.publishProjectTimelineActivity('A1', 'p3', true)), /tanggal/);
assert.match(fails(ctx.publishProjectTimelineActivity('A1', 'nope', true)), /tidak ditemukan/);
ok(ctx.publishProjectTimelineActivity('A1', 'p1', true));
assert.equal(ok(ctx.publishProjectTimelineActivity('A1', 'p1', true)).existing, true);
assert.deepEqual([...ok(ctx.getCalendarPublished('B1')).ids], ['p1']);
let pt = view('B1').find(item => item.kind === 'PROJECT');
assert.equal(pt.title + '|' + pt.date + '|' + pt.end + '|' + pt.project + '|' + pt.outlet + '|' + pt.status + '|' + pt.canDelete, 'Display cake|2026-12-20|2026-12-22|Launch|A|On Progress|false');
projects[1][5] = 'Display Christmas cake'; projects[1][4] = '2026-12-25'; projects[1][7] = 'Done';
pt = view('A1').find(item => item.kind === 'PROJECT');
assert.equal(pt.title + '|' + pt.end + '|' + pt.status, 'Display Christmas cake|2026-12-25|Done');
assert.match(fails(ctx.deleteCalendarItem('A1', pt.id)), /pembuatnya/);
// An activity removed from Project Timeline no longer shows.
const removed = projects.splice(1, 1)[0];
assert.equal(view('A1').some(item => item.kind === 'PROJECT'), false);
projects.splice(1, 0, removed);
// BIHQ (ALL access) unpublishes; publishing again works.
ok(ctx.publishProjectTimelineActivity('HQ1', 'p1', false));
assert.equal(ok(ctx.getCalendarPublished('A1')).ids.length, 0);
assert.equal(view('A1').some(item => item.kind === 'PROJECT'), false);
ok(ctx.publishProjectTimelineActivity('HQ1', 'p2', true));
assert.equal(view('A1').find(item => item.kind === 'PROJECT').title, 'Display B');

// Siapa yang bisa melihat: Only Me = pembuatnya, Your Location = outlet pembuatnya, All = semua; BIHQ melihat semuanya.
ok(ctx.saveCalendarItem('A1', { id: uuid(20), kind: 'MEMO', title: 'Memo pribadi', date: '2026-12-21', visibility: 'ONLY_ME' }));
ok(ctx.saveCalendarItem('A1', { id: uuid(21), kind: 'EVENT', title: 'Acara outlet A', date: '2026-12-21', visibility: 'only_loc' }));
ok(ctx.saveCalendarItem('A1', { id: uuid(22), kind: 'EVENT', title: 'Acara semua', date: '2026-12-21', visibility: 'ALL' }));
ok(ctx.saveCalendarItem('A1', { id: uuid(23), kind: 'EVENT', title: 'Pilihan aneh', date: '2026-12-21', visibility: 'HQ' }));
const sees = (nik, title) => view(nik).some(item => item.title === title);
assert.deepEqual(['Memo pribadi', 'Acara outlet A', 'Acara semua', 'Pilihan aneh'].map(t => sees('A1', t)), [true, true, true, true]);
assert.deepEqual(['Memo pribadi', 'Acara outlet A', 'Acara semua', 'Pilihan aneh'].map(t => sees('A2', t)), [false, true, true, true]);
assert.deepEqual(['Memo pribadi', 'Acara outlet A', 'Acara semua', 'Pilihan aneh'].map(t => sees('B1', t)), [false, false, true, true]);
assert.deepEqual(['Memo pribadi', 'Acara outlet A', 'Acara semua', 'Pilihan aneh'].map(t => sees('HQ1', t)), [true, true, true, true]);
assert.equal(view('A1').find(item => item.title === 'Memo pribadi').visibility, 'ONLY_ME');
assert.equal(view('A2').find(item => item.title === 'Acara outlet A').visibility, 'ONLY_LOC');
assert.equal(view('B1').find(item => item.title === 'Pilihan aneh').visibility, 'ALL');
// Permintaan tanpa pilihan tetap untuk semua orang.
ok(ctx.saveCalendarItem('B1', { id: uuid(24), kind: 'MEMO', title: 'Memo tanpa pilihan', date: '2026-12-21' }));
assert.equal(sees('A1', 'Memo tanpa pilihan'), true);
const carousel = (await readFile('docs/home-carousel.js', 'utf8')).replace(/\r\n/g,'\n');
assert.match(carousel, /window\.BI_CAL_VISIBILITY = /);
assert.match(carousel, /\['ONLY_ME', 'Only Me'\], \['ONLY_LOC', 'Your Location'\], \['ALL', 'All'\]/);
assert.match(carousel, /b\.textContent = 'Specified Store'/);
// Specified Store: hanya akun BIHQ, outlet yang dicentang saja yang melihat.
ok(ctx.saveCalendarItem('HQ1', { id: uuid(25), kind: 'EVENT', title: 'Acara toko B', date: '2026-12-21', visibility: 'STORES', outlets: ['b'] }));
assert.deepEqual(['A1', 'A2', 'B1', 'HQ1'].map(nik => sees(nik, 'Acara toko B')), [false, false, true, true]);
assert.equal(view('B1').find(item => item.title === 'Acara toko B').visibility, 'STORES');
assert.match(fails(ctx.saveCalendarItem('A1', { id: uuid(26), kind: 'MEMO', title: 'Toko', date: '2026-12-21', visibility: 'STORES', outlets: ['B'] })), /BIHQ/);
assert.match(fails(ctx.saveCalendarItem('HQ1', { id: uuid(26), kind: 'MEMO', title: 'Toko', date: '2026-12-21', visibility: 'STORES', outlets: [] })), /minimal/);
assert.match(fails(ctx.saveCalendarItem('HQ1', { id: uuid(26), kind: 'MEMO', title: 'Toko', date: '2026-12-21', visibility: 'STORES', outlets: ['ZZ'] })), /tidak aktif/);

// Beranda selalu dibuka di hari ini, juga saat kartu Kalender dipasang lagi setelah Beranda digambar ulang.
const front = (await readFile('docs/home-calendar.js','utf8')).replace(/\r\n/g,'\n');
assert.match(front, /const draw = \(\) => \{ gambar\(\); if \(awal && board && board\.isConnected && !hp\.matches\) tampilPilih\(\); \};/);
assert.match(front, /else if \(pasangLagi\) \{[\s\S]*?pilih = TODAY;[\s\S]*?awal = true; draw\(\);/);
assert.match(front, /\['pointerdown', 'wheel', 'touchstart', 'keydown'\]\.forEach\(t => board\.addEventListener\(t, \(\) => \{ awal = false; \}/);
assert.match(front, /if \(!n && x !== pilih\) return null;/);
assert.match(front, /if \(x !== pilih\) \{\n\s*const h = btn\('ag-h'/);
// Tombol Hari ini merah, selalu bisa diklik, dan daftar samping dibawa ke tanggal terpilih.
assert.doesNotMatch(front, /'kal-today'\)\.disabled/);
assert.match(front, /\$\('kal-today'\)\.onclick = \(\) => pilihTgl\(today\(\)\)/);
assert.match(front, /el\('div', 'ag-sisa'\)/);
// Daftar dibawa ke tanggal terpilih tanpa animasi, dan tidak menambah tanggal selama itu.
assert.match(front, /if \(t\) L\.scrollTop = Math\.max\(0, t\.offsetTop - 2\);/);
assert.match(front, /if \(agSibuk \|\| Date\.now\(\) < agOto\) return;/);
// Kartu Beranda yang sedang dilihat tetap dipertahankan saat Beranda digambar ulang.
const home = await readFile('docs/index.html','utf8');
assert.match(home, /var geserBeranda=[^;]*BI_HOME_CALENDAR\.posisiGeser\(\)/);
assert.ok(home.indexOf('var geserBeranda=') < home.indexOf("bakerzinById('workspace').innerHTML=BAKERZIN_STATE.page==='dashboard'?dashboard"));
assert.match(home, /BI_HOME_CALENDAR\.mount\(geserBeranda\)/);
assert.match(front, /pasangRel\(\); pulihkanGeser\(geser\);/);
assert.match(front, /window\.BI_HOME_CALENDAR = \{ mount: mount, posisiGeser: posisiGeser, /);
// Simpan selalu merah; ikon Publish abu-abu muda sampai di-Publish, lalu merah.
const calCss = await readFile('docs/home-calendar.css','utf8');
assert.match(calCss, /#ev-ok:disabled\{background:#c8102e;/);
assert.match(calCss, /#kal-today\{[^}]*background:#c8102e;color:#fff/);
assert.doesNotMatch(calCss, /#kal-today:disabled/);
// Ponsel dan tablet: tersusun ke bawah tanpa Kalender; batas di CSS dan JS harus sama.
const sempit = '(max-width:1024px),(max-width:1400px) and (hover:none) and (pointer:coarse)';
assert.ok(front.includes("matchMedia('" + sempit + "')") && calCss.includes('@media ' + sempit + '{'));
// Kalender tidak digambar di sana; acaranya saja yang dimuat, paling sering 10 menit sekali, untuk sapaan SOPi.
assert.match(front, /if \(hp\.matches\) \{ ringan\(u\); return; \}\n\s*const pasangLagi/);
assert.match(front, /function ringan\(u\) \{ if \(akun\(u\)\) load\(true\); else if \(Date\.now\(\) - lastLoad > 6e5\) load\(\); \}/);
assert.match(calCss, /:is\(\.kal,\.rail-sep,\.rail-edge\)\{display:none\}/);
// Judul kalender tetap "Calendar"; task di daftar memakai garis merah, bukan lingkaran.
assert.match(front, /<h2>Calendar<\/h2>/);
assert.match(calCss, /\.ks-tk\{[^}]*width:4px;[^}]*background:#c8102e\}/);
// Di laptop deretan kartu menyentuh tepi kanan layar.
assert.match(front, /rel\.style\.setProperty\('--tepi'/);
assert.match(calCss, /margin:-14px calc\(-1 \* var\(--tepi,0px\)\) -24px 0/);
// Di laptop halaman Beranda tidak bisa digulir ke atas atau bawah.
assert.match(calCss, /html:has\(#app\.is-dashboard:not\(\.hidden\) \.dash-bento\.rail\)\{overflow-y:hidden\}/);
const ptCss = await readFile('docs/project-timeline.css','utf8');
assert.match(ptCss, /\.publish-button\{[^}]*border:1px solid #d6d3d1;[^}]*color:#a8a29e/);
assert.match(ptCss, /\.publish-button\.on\{border-color:#c8102e;[^}]*color:#c8102e\}/);

// Task dengan dua tanggal tampil di keduanya; tanggal deadline memakai ikon target.
assert.match(front, /tks\.filter\(t => t\.start === x \|\| t\.due === x\)/);
assert.match(front, /if \(n > 1\) k\.append\(el\('b', '', n\)\)/, 'satu ikon target dengan jumlah deadline');
assert.match(front, /el\('b', '', 'Deadline'\), isi\); li\.append\(ic\('target'\), b\)/, 'daftar kegiatan mengelompokkan deadline');

// Carousel dipakai Beranda utama: dilepas sebelum halaman apa pun digambar, dipasang setelah Tasks dan Kalender.
assert.match(home, /home-carousel\.css\?v=/); assert.match(home, /home-carousel\.js\?v=/);
assert.match(home, /function renderPage\(\)\{\s*if\(window\.BI_HOME_CAROUSEL\)BI_HOME_CAROUSEL\.lepas\(\);/);
assert.ok(home.indexOf('BI_HOME_CALENDAR.mount(geserBeranda)') < home.indexOf('BI_HOME_CAROUSEL.pasang()'));
// Batas laptop/tablet sama, dan pilihan siapa yang melihat juga ada di ponsel dan tablet.
const carouselCss = await readFile('docs/home-carousel.css','utf8');
assert.ok(carousel.includes("matchMedia('" + sempit + "')"));
assert.ok(carouselCss.includes('@media ' + sempit.split(',').map(q => 'screen and ' + q).join(',') + '{'));
assert.match(carousel, /if \(SEMPIT\.matches\) \{ jajarkanInfo\(\); jagaLihat\(\); return; \}/);
// Menu Beranda bernama Home; kartu samping membuka sekali setiap login dan bisa disorot mouse.
assert.match(home, /page:'dashboard',icon:'home',label:'Home'/); assert.match(home, /dashboard:\['Overview','Home'\]/);
assert.match(home, /function clearSession\(\)\{[^\n]*sessionStorage\.removeItem\('bi_home_buka'\)/);
assert.match(carousel, /sessionStorage\.getItem\('bi_home_buka'\)/); assert.match(carousel, /ukur\(\);\n[^\n]*\n    if \(window\.BI_HOME_CALENDAR && BI_HOME_CALENDAR\.tampil\) BI_HOME_CALENDAR\.tampil\(\);\n    buka\(\);/);
assert.match(carouselCss, /\.hc-rel\{pointer-events:none\}\.hc-slot\{pointer-events:auto\}/, 'bidang panggung tidak menutupi kartu samping');
// Gerakan mati bila perangkat memilih kurangi gerakan.
const homeTasksJs = await readFile('docs/home-tasks.js', 'utf8');
assert.equal((homeTasksJs.match(/\bdiam\(\)/g) || []).length, 5, 'baris masuk, baris selesai, angka, jempol dan centang besar memeriksa kurangi gerakan');
assert.match(carousel, /matchMedia\('\(prefers-reduced-motion:reduce\)'\)\.matches\) return;/);
// Pantulan mengikuti posisi gulir kartu asli, juga setelah salinannya diperbarui.
assert.match(carousel, /addEventListener\('scroll', e => \{ if \(e\.target instanceof Element\) samakanGulir\(e\.target\); \}, \{ capture: true/);
assert.match(carousel, /if \(x\.scrollTop \|\| x\.scrollLeft\) samakanGulir\(x\)/);
// Delapan ikon acara di formulir diterima server, ditambah ikon Meeting lama; ikon lain jatuh ke Launching.
const ikonForm = [...front.match(/const IKON = \[(.*)\];/)[1].matchAll(/\['(.+?)', '(.+?)'\]/g)];
assert.deepEqual(ikonForm.map(m => m[2]), ['Meeting', 'Ulang Tahun', 'Training', 'Zoom', 'Launching', 'Pengumuman', 'General Cleaning', 'Star']);
assert.deepEqual([...ikonForm.map(m => m[1]), '🤝'].sort(), [...vm.runInContext('CALENDAR_ICONS', ctx)].sort());
assert.match(front, /let ikon = IKON_AWAL,/);
// Tanggal di formulir selalu sama dengan tanggal terpilih, dan tombol ikon tetap punya nama.
assert.match(front, /blnTuju = null; pilih = x; tulisTgl\(\);/);
assert.match(front, /id="ev-no" aria-label="Batal"/);
assert.match(front, /id="ev-ok" aria-label="Simpan"/);
ok(ctx.saveCalendarItem('A1', { id: uuid(41), kind: 'EVENT', title: 'Ikon lama', date: '2026-12-22', icon: '🎁' }));
assert.equal(view('A1').find(item => item.title === 'Ikon lama').icon, '🚀');
for (const [i, [, e]] of ikonForm.entries()) {
  ok(ctx.saveCalendarItem('A1', { id: uuid(50 + i), kind: 'EVENT', title: 'Ikon ' + i, date: '2026-12-23', icon: e }));
  assert.equal(view('A1').find(item => item.title === 'Ikon ' + i).icon, e);
}
ok(ctx.saveCalendarItem('A1', { id: uuid(40), kind: 'EVENT', title: 'Rapat outlet', date: '2026-12-22', icon: '🤝' }));
assert.equal(view('A1').find(item => item.title === 'Rapat outlet').icon, '🤝');
// Alamat simulasi lama hanya mengarahkan ke Beranda.
assert.match(await readFile('docs/simulasi-beranda.html','utf8'), /location\.replace\('index\.html'\)/);

console.log('Home calendar: events and memos reach everyone, only the creating outlet deletes, and Publish follows Project Timeline access and data.');
