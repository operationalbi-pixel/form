import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Run the Internal Memo backend against in-memory sheets, Drive and EMP_LIST users.
const backend = await readFile('docs/Code.gs','utf8');
const start = backend.indexOf('const MEMO = Object.freeze(');
assert.ok(start > 0, 'Internal Memo backend');
const source = backend.slice(start) + '\n' + ['safe_','cleanText_','normalizeNik_'].map(name => {
  const at = backend.indexOf('function ' + name + '(');
  return backend.slice(at, backend.indexOf('\n}', at) + 2);
}).join('\n') + '\nthis.MEMO = MEMO;';

const sheets = {
  'Memo Data': [['No IM','Date','Subject','Creator','Link','Status','Content HTML','Approvers JSON','CC JSON','Last Edited','Creator Outlet','Creator Position'],
    ['IM-BIHQ-HR-20261201-007','2026-12-01','Memo lama','HR','https://drive/old7','RELEASE','<p>a</p>','[]','[]','','BIHQ','HR MANAGER']],
  'Read Logs': [['No IM','NIK','Nama','Waktu Baca','Outlet','Jabatan']]
};
const files = [], trashed = [];
let locked = 0;
const sheet = name => sheets[name] && {
  getLastRow: () => sheets[name].length,
  getLastColumn: () => Math.max(...sheets[name].map(row => row.length)),
  insertColumnsAfter() {},
  appendRow: row => { assert.ok(locked > 0, 'append under lock'); sheets[name].push(row); },
  deleteRow: row => { sheets[name].splice(row - 1, 1); },
  getRange: (r, c, nr = 1, nc = 1) => ({
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => sheets[name][r - 1 + i]?.[c - 1 + j] ?? '')),
    setValue: value => { sheets[name][r - 1][c - 1] = value; }
  })
};
const book = { getSheetByName: sheet, insertSheet: name => { sheets[name] = [['h']]; return sheet(name); } };
const users = {
  HQ: { nik: 'HQ', name: 'Dara', outlet: 'BIHQ', position: 'HR MANAGER', status: 'aktif' },
  S1: { nik: 'S1', name: 'Sari', outlet: 'BIPIM', position: 'CREW', status: 'aktif' },
  R1: { nik: 'R1', name: 'Rudi', outlet: 'BIMC', position: 'CREW', status: 'resign' }
};
const blob = content => ({ setName() { return this; }, getAs() { return this; }, getBytes: () => [1, 2, 3], content });
const ctx = vm.createContext({
  console: { error() {} }, Date, JSON, Set, Object, Array, String, Number, Math, RegExp, Error,
  requireSession_: token => { if (!users[token]) throw new Error('Sesi tidak aktif.'); return { nik: token }; },
  findEmployee_: nik => users[nik],
  assertEmployeeActive_: employee => { if (employee.status === 'resign') throw new Error('Akun tidak aktif.'); },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
  SpreadsheetApp: { openById: id => { assert.equal(id, '1R1PmfB8TUIWsK8-yHMZvEiyMEhPyWrbIgw9loHGlOIs'); return book; } },
  LockService: { getScriptLock: () => ({ waitLock() { locked++; }, releaseLock() { locked--; } }) },
  UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContent: () => [1] }) },
  MimeType: { HTML: 'text/html', PDF: 'application/pdf' },
  Utilities: {
    formatDate: (date, zone, pattern) => pattern === 'yyyyMMdd' ? '20261218' : 'x',
    getUuid: () => 'abcdef-123', base64Encode: () => 'QUJD', base64Decode: () => [37, 80, 68, 70],
    newBlob: content => blob(content)
  },
  DriveApp: {
    Access: {}, Permission: {},
    createFile: b => { const id = 'file' + String(files.length).padStart(30, '0'); files.push({ id, html: b.content }); return { getUrl: () => 'https://drive/' + id, setSharing() {} }; },
    getFileById: id => ({ setTrashed: () => trashed.push(id) })
  }
});
vm.runInContext(source, ctx);
const ok = response => { assert.equal(response.ok, true, response.error); return response.data; };
const fail = response => { assert.equal(response.ok, false); return response.error; };

// Identity comes from the BI-Space session and EMP_LIST, not from the client.
assert.equal(ok(ctx.getMemoBootstrap('HQ')).role, 'PUBLISHER');
assert.deepEqual(JSON.parse(JSON.stringify(ok(ctx.getMemoBootstrap('S1')))), { nik: 'S1', nama: 'Sari', outlet: 'BIPIM', position: 'CREW', role: 'READER' });
assert.match(fail(ctx.getMemoBootstrap('R1')), /tidak aktif/);
assert.match(fail(ctx.getMemoBootstrap('X')), /Sesi/);

// Only BIHQ creates memos; a new memo is HOLD with a draft ID and hidden from outlets.
assert.match(fail(ctx.submitInternalMemo('S1', '<p>x</p>', 'Promo', [], [])), /Hanya BIHQ/);
assert.match(fail(ctx.submitInternalMemo('HQ', '<p>x</p>', '  ', [], [])), /Subject/);
const created = ok(ctx.submitInternalMemo('HQ', '<p>Isi</p>', 'Promo <b>Natal</b>', [{ role: 'gm', name: 'Budi' }], ['Semua Outlet']));
assert.match(created.key, /^DRAFT-/);
assert.equal(sheets['Memo Data'][2][5], 'HOLD');
assert.equal(sheets['Memo Data'][2][2], 'Promo bNatal/b');
assert.equal(sheets['Memo Data'][2][3], 'Dara');
assert.equal(ok(ctx.getMemoList('S1')).length, 1);
assert.equal(ok(ctx.getMemoList('HQ')).length, 2);
assert.equal(ok(ctx.getMemoList('HQ'))[0].noIM, 'Belum Release');
assert.match(fail(ctx.markMemoRead('S1', created.key)), /tidak ditemukan/);

// RELEASE continues the highest released number and the PDF shows it.
const released = ok(ctx.updateInternalMemoStatus('HQ', created.key, 'RELEASE'));
assert.equal(released.noIM, 'IM-BIHQ-HR-20261218-008');
assert.ok(files.at(-1).html.includes('IM-BIHQ-HR-20261218-008'));
assert.equal(trashed.length, 1);
assert.match(fail(ctx.updateInternalMemoStatus('S1', released.key, 'HOLD')), /Hanya BIHQ/);
assert.match(fail(ctx.updateInternalMemoStatus('HQ', released.key, 'DONE')), /Status/);

// Outlets read released memos once each; analytics are BIHQ only.
ok(ctx.markMemoRead('S1', released.key));
ok(ctx.markMemoRead('S1', released.key));
assert.equal(sheets['Read Logs'].length, 2);
assert.equal(sheets['Read Logs'][1][4], 'BIPIM');
assert.equal(ok(ctx.getMemoList('S1')).find(row => row.key === released.key).isRead, true);
assert.match(fail(ctx.getMemoReaderAnalytics('S1', released.key)), /Hanya BIHQ/);
const analytics = ok(ctx.getMemoReaderAnalytics('HQ', released.key));
assert.equal(analytics.details.length, 1);
assert.equal(analytics.labels[0], 'BIPIM');
assert.equal(ok(ctx.generateMemoReportPdf('HQ', released.key, 'javascript:alert(1)')).url.startsWith('https://drive/'), true);
assert.ok(!files.at(-1).html.includes('javascript:'));

// Editing returns the memo to HOLD, drops its number and clears its read log.
const edited = ok(ctx.updateInternalMemo('HQ', released.key, '<p>Baru</p>', 'Promo Natal 2', [], []));
assert.match(edited.key, /^DRAFT-/);
assert.equal(sheets['Read Logs'].length, 1);
assert.equal(ok(ctx.getInternalMemoDetail('HQ', edited.key)).bodyContent, '<p>Baru</p>');
assert.equal(ok(ctx.getMemoList('S1')).length, 1);

// Preview never writes; replace accepts only PDF; delete removes the row and the file.
const rows = sheets['Memo Data'].length, made = files.length;
assert.equal(ok(ctx.previewInternalMemo('HQ', '<p>x</p>', 'Cek', [], [])).base64, 'QUJD');
assert.equal(sheets['Memo Data'].length, rows);
assert.equal(files.length, made);
assert.match(fail(ctx.replaceInternalMemoFile('HQ', edited.key, 'data:text/html;base64,PGI+', 'x.html')), /PDF/);
assert.ok(ok(ctx.replaceInternalMemoFile('HQ', edited.key, 'data:application/pdf;base64,JVBERg==', 'Signed.pdf')).url);
assert.match(fail(ctx.deleteInternalMemo('S1', edited.key)), /Hanya BIHQ/);
ok(ctx.deleteInternalMemo('HQ', edited.key));
assert.equal(sheets['Memo Data'].length, 2);
assert.equal(locked, 0);

console.log('Internal Memo: EMP_LIST identity, BIHQ publishing, numbering, reads, edits and file checks passed.');
