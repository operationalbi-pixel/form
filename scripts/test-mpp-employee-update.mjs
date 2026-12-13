import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('docs/Code.gs','utf8');
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\n}', start) + 2);
};
const source = ['refreshStaffPerformanceStaffAfterMppWrite_','mppEmployeeRow_','mppAssertRowAccess_','mppValidateRotationOutlet_','updateMppEmployee','mppLegacyUpdateEmployee_','mppResignReasonColumn_'].map(pick).join('\n');
const header = ['NIK','Name','Outlet','Join','Position','Grade','Section','Photo','Status','Resign Date','','Password'];
const staff = (nik,outlet) => [nik,'Staff ' + nik,outlet,'2025-01-01','SERVER','2B','Service','','Active','','','secret-' + nik];
let data, maxColumns, locks = 0, synced = 0, removed = [];
const reset = () => { data = [header.slice(),staff('1','A'),staff('2','A'),staff('3','B')]; maxColumns = 12; locks = 0; synced = 0; removed = []; };
const sheet = {
  getLastRow: () => data.length,
  getLastColumn: () => Math.max(...data.map(row => row.length)),
  getMaxColumns: () => maxColumns,
  insertColumnAfter: column => { assert.equal(column,maxColumns); maxColumns++; },
  getRange: (r,c,nr = 1,nc = 1) => {
    assert.ok(c + nc - 1 <= maxColumns,'range must stay inside the sheet');
    return {
      getDisplayValues: () => Array.from({length:nr},(_,i) => Array.from({length:nc},(_,j) => String(data[r - 1 + i][c - 1 + j] ?? ''))),
      setValue: value => { while (data[r - 1].length < c) data[r - 1].push(''); data[r - 1][c - 1] = value; }
    };
  }
};
const book = { getSheetByName: () => sheet };
const ctx = vm.createContext({
  console: { warn() {} }, CONFIG: { SPREADSHEET_ID: 'mpp', EMP_SHEET: 'EMP_LIST' },
  safe_: fn => { try { return { ok: true, data: fn() }; } catch (error) { return { ok: false, error: error.message }; } },
  mppSessionEmployee_: token => ({ nik: token, outlet: token }),
  normalizeNik_: value => String(value || '').trim().toUpperCase(),
  mppRotationOutlets_: () => ['A','B'],
  getSpreadsheet_: () => book, SpreadsheetApp: { openById: () => book, flush() {} },
  CacheService: { getScriptCache: () => ({ remove: key => removed.push(key) }) },
  syncStaffPerformanceStaffFromMpp_: () => { synced++; },
  mppWithWriteLock_: fn => { locks++; return fn(); }
});
vm.runInContext(source,ctx);

// Resign saves status, date and reason without the shared lock or the Staff Performance upload.
reset();
assert.equal(ctx.updateMppEmployee('BIHQ','RESIGN',{rowIndex:'2',resignDate:'2026-12-13',reason:' Pindah kota '}).ok,true);
assert.equal(data[1][8],'Resign');
assert.equal(data[1][9],'2026-12-13');
assert.equal(data[0][12],'Alasan Resign');
assert.equal(data[1][12],'Pindah kota');
assert.equal(locks,0);
assert.equal(synced,0);
assert.equal(removed.join(','),'staff-performance-mpp-sync-v2-service-only');
// The same column is reused, formulas stay text, and passwords are untouched.
assert.equal(ctx.updateMppEmployee('BIHQ','RESIGN',{rowIndex:3,resignDate:'2026-12-14',reason:'=1+1'}).ok,true);
assert.equal(data[0].length,13);
assert.equal(data[2][12],"'=1+1");
assert.equal(data.slice(1).map(row => row[11]).join(','),'secret-1,secret-2,secret-3');
assert.equal(data[3][8],'Active');
// Without a reason no column is added.
reset();
assert.equal(ctx.updateMppEmployee('A','RESIGN',{rowIndex:2,resignDate:'2026-12-13',reason:''}).ok,true);
assert.equal(data[0].length,12);
assert.equal(data[1][8],'Resign');
// Access rules and the other actions keep working.
reset();
assert.equal(ctx.updateMppEmployee('A','RESIGN',{rowIndex:4,resignDate:'2026-12-13',reason:'x'}).ok,false);
assert.equal(data[3][8],'Active');
assert.equal(ctx.updateMppEmployee('BIHQ','DELETE',{rowIndex:2}).ok,false);
assert.equal(ctx.updateMppEmployee('BIHQ','MUTATION',{rowIndex:2,newOutlet:'A'}).ok,false);
assert.equal(ctx.updateMppEmployee('BIHQ','MUTATION',{rowIndex:2,newOutlet:'B'}).ok,true);
assert.equal(data[1][2],'B');
assert.equal(ctx.updateMppEmployee('BIHQ','EDIT',{rowIndex:3,nik:'2',name:'Baru',joinDate:'2025-02-02',position:'CASHIER',grade:'2C',section:'Service'}).ok,true);
assert.equal(data[2].slice(0,7).join('|'),'2|Baru|A|2025-02-02|CASHIER|2C|Service');
console.log('MPP employee updates save without the shared lock and keep the resign reason.');
