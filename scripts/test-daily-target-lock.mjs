import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('docs/Code.gs', 'utf8');
const start = source.indexOf('function salesSheetWithLock_(');
const end = source.indexOf('\nfunction bqIsAvailable_', start);
const events = [];
const ctx = {
  acquireStockScopeLock_: (scope, wait) => {
    assert.equal(scope, 'sales-analysis-database');
    assert.equal(wait, 30000);
    events.push('acquire');
    return { releaseLock: () => events.push('release') };
  },
  salesSheetResetReadCache_: () => events.push('reset'),
  SpreadsheetApp: { flush: () => events.push('flush') },
  clearDashboardCache_: () => events.push('clear')
};
vm.createContext(ctx);
vm.runInContext(source.slice(start, end), ctx);
assert.equal(ctx.salesSheetWithLock_(() => { events.push('write'); return 42; }), 42);
assert.deepEqual(events, ['acquire', 'reset', 'write', 'flush', 'reset', 'clear', 'release']);
events.length = 0;
assert.throws(() => ctx.salesSheetWithLock_(() => { throw Error('write failed'); }), /write failed/);
assert.deepEqual(events, ['acquire', 'reset', 'release']);
ctx.acquireStockScopeLock_ = () => { throw Error('Sistem sedang menyimpan transaksi lain untuk outlet ini.'); };
assert.throws(() => ctx.salesSheetWithLock_(() => assert.fail('must not write')), e => e.code === 'SALES_LOCK_BUSY');
console.log('Sales Analysis lock: serialization, release and pre-write busy response passed.');
