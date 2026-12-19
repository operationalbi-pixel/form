import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('gas/Code.gs','utf8');
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\nfunction ', start + 1));
};
let now = Date.UTC(2026,11,19), gateHeld = false, runs = 0, onRun = () => {};
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(now); }
  static now() { return now; }
}
const store = new Map();
const leases = () => [...store.keys()].filter(key => key.startsWith('stock-scope-lock-'));
const ctx = vm.createContext({
  Date:FakeDate, console:{error(){}},
  Utilities:{getUuid:() => 'token-' + Math.random(),sleep:ms => { now += ms; }},
  digest_:value => 'digest-' + value,
  PropertiesService:{getScriptProperties:() => ({getProperty:key => store.get(key) ?? null,setProperty:(key,value) => store.set(key,value),deleteProperty:key => store.delete(key)})},
  LockService:{getScriptLock:() => ({tryLock(ms) { if (gateHeld) { now += ms; return false; } gateHeld = true; return true; },releaseLock() { gateHeld = false; }})},
  sopiDriveRootEntries_() { runs++; onRun(); return []; },
  sopiCollectFolderFiles_:() => [], sopiExistingDocumentIds_:() => ({}),
});
vm.runInContext(pick('acquireStockScopeLock_') + '\n' + pick('runSopiAutoSync'),ctx);

// Selama sinkron berjalan kunci bersama bebas, dan sinkron kedua dilewati.
onRun = () => {
  assert.equal(gateHeld,false,'ScriptLock tidak boleh ditahan selama sinkron SOPi.');
  assert.equal(leases().length,1);
  ctx.runSopiAutoSync();
  assert.equal(runs,1,'Sinkron kedua harus dilewati.');
};
ctx.runSopiAutoSync();
assert.equal(runs,1);
assert.equal(store.has('SOPI_AUTO_SYNC_LAST_ERROR'),false);
assert.equal(leases().length,0);

// Kegagalan tetap dicatat dan lease tetap dilepas.
onRun = () => { throw new Error('Drive gagal'); };
ctx.runSopiAutoSync();
assert.equal(store.get('SOPI_AUTO_SYNC_LAST_ERROR'),'Drive gagal');
assert.equal(leases().length,0);

// Proses yang mati meninggalkan lease: dilewati sampai kedaluwarsa, lalu pulih sendiri.
onRun = () => {};
ctx.acquireStockScopeLock_('sopi-auto-sync',1000);
ctx.runSopiAutoSync();
assert.equal(runs,2);
now += 9 * 60000;
ctx.runSopiAutoSync();
assert.equal(runs,3);
assert.equal(gateHeld,false);
console.log('SOPi auto sync runs under its own lease without holding the shared script lock.');
