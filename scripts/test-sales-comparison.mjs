import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Rincian Tahun ini / Bulan ini: actual, target, dan sales tahun lalu per outlet.
const backend = await readFile('gas/Code.gs', 'utf8');
function section(source, start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}
let session = { outlet_code: 'BIHQ', role: 'admin' }, now = '2026-12-22', cacheWrites = 0;
const pad = n => String(n).padStart(2, '0');
const sales = [
  ['BISS', '2026-01-10', 100], ['BISS', '2026-12-05', 40], ['BISS', '2026-12-22', 7],
  ['BISS', '2025-01-10', 80], ['BISS', '2025-12-22', 5], ['BISS', '2025-12-23', 60],
  ['BIPS', '2026-12-05', 20], ['BIPS', '2025-12-05', 10], ['BIPS', '2025-12-22', 9],
  ['BILW', '2026-03-01', 30], ['BILW', '2026-11-05', 999], ['BILW', '2025-12-05', 50],
  ['BIHQ', '2026-12-05', 5000], ['BISS', '2024-12-05', 7000]
].map(([outlet_code, date, amount]) => ({ outlet_code, date, sales: amount }));
const ctx = {
  console, OUTLETS: [{ code: 'BIHQ', role: 'admin' }, { code: 'BISS', role: 'store' }, { code: 'BIPS', role: 'store' }, { code: 'BILW', role: 'store' }],
  TZ: 'Asia/Jakarta', Utilities: { formatDate: () => now }, validateSession_: () => session,
  cacheKeyDashboard_: (sess, year, month, outlet) => [sess.role === 'admin' ? outlet : sess.outlet_code, year, month].join('_'),
  salesSpreadsheetId_: () => 'test', getCacheJson_: () => null, putCacheJson_() { cacheWrites++; },
  outletName_: code => code, pad2_: pad, salesSheetDateKey_: value => value, salesSheetLatest_: rows => rows,
  salesSheetTable_: () => ({ rows: sales }),
  salesAnalysisOutletActive_: (code, year, month) => code !== 'BILW' || year * 100 + month < 202611,
  salesAnalysisPeriodTargets_: (targets, year, month) => Object.fromEntries(Object.entries(targets).filter(([code]) => code !== 'BILW' || year * 100 + month < 202611)),
  bqGetTargetsMap_: () => ({ BISS: 200, BIPS: 100, BILW: 50 }),
  bqGetDailyTargetsByDate_: (codes, year, month) => ({ [`${year}-${pad(month)}-05`]: { BISS: 6, BIPS: 3 } })
};
vm.createContext(ctx);
vm.runInContext(section(backend, 'function getSalesComparison(', 'function getMonthDashboardSheet_('), ctx);
const of = (data, code) => data.outlets.find(row => row.code === code);
const sum = list => list.reduce((a, b) => a + b, 0);

const year = ctx.getSalesComparison('t', 2026, 0);
assert.equal(year.outlets.map(row => row.code).join(), 'BISS,BIPS,BILW', 'head office is not an outlet');
assert.equal(of(year, 'BISS').actual.length, 12);
assert.equal(sum(of(year, 'BISS').actual), 147);
assert.equal(of(year, 'BISS').actual[11], 47);
assert.equal(sum(of(year, 'BISS').ly), 145, 'only last year, never older data');
assert.equal(of(year, 'BISS').lySame, 85, 'last year stops at the same date, including today when the outlet has reported');
assert.equal(of(year, 'BIPS').lySame, 10, 'today is not compared before the outlet reports');
assert.equal(of(year, 'BISS').targetTotal, 2400);
assert.equal(of(year, 'BILW').targetTotal, 500, 'a closed outlet has targets until it closes');
assert.equal(sum(of(year, 'BILW').actual), 30, 'sales after closing are ignored');

const december = ctx.getSalesComparison('t', 2026, 12);
assert.equal(december.outlets.map(row => row.code).join(), 'BISS,BIPS,BILW', 'a closed outlet stays while last year has sales');
assert.deepEqual([of(december, 'BILW').closed, of(december, 'BISS').closed], [true, false]);
assert.deepEqual([sum(of(december, 'BILW').actual), of(december, 'BILW').targetTotal, of(december, 'BILW').lySame], [0, 0, 50]);
assert.equal(ctx.getSalesComparison('t', 2026, 11).outlets.map(row => row.code).join(), 'BISS,BIPS', 'a closed outlet without figures is left out');
assert.equal(of(december, 'BISS').actual.length, 31);
assert.equal(of(december, 'BISS').actual[4], 40);
assert.equal(of(december, 'BISS').ly[22], 60);
assert.equal(of(december, 'BISS').lySame, 5);
assert.equal(of(december, 'BISS').target[4], 6);
assert.equal(of(december, 'BISS').targetTotal, 200, 'the month total follows the monthly target shown on the card');
assert.equal(ctx.getSalesComparison('t', 2026, 2).outlets[0].actual.length, 28);
assert.equal(cacheWrites, 4);

now = '2027-01-01';
assert.equal(of(ctx.getSalesComparison('t', 2026, 0), 'BISS').lySame, 145, 'a finished year is compared in full');
assert.equal(ctx.getSalesComparison('t', 2027, 0).outlets.map(row => row.code).join(), 'BISS,BIPS,BILW', 'last year still counts the closed outlet');
assert.equal(ctx.getSalesComparison('t', 2028, 0).outlets.map(row => row.code).join(), 'BISS,BIPS');

session = { outlet_code: 'BIPS', role: 'store' };
assert.equal(ctx.getSalesComparison('t', 2026, 0).outlets.map(row => row.code).join(), 'BIPS', 'an outlet account only receives its own data');
for (const [y, m] of [['x', 1], [2026, 13], [2026, -1], [2026, 1.5]]) assert.throws(() => ctx.getSalesComparison('t', y, m), /Periode/);
assert.ok(backend.includes('salesAnalysisComparison: getSalesAnalysisComparison'));
console.log('Sales comparison: same-date last year, closed outlets, targets, and outlet access passed.');
