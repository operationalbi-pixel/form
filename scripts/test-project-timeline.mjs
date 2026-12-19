import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('docs/Code.gs','utf8');
const start = backend.indexOf('function projectTimelineContext_(');
const end = backend.indexOf('function markTaskComplete(',start);
assert.ok(start >= 0 && end > start);
const users = [['NIK','Name','Outlet','','Role'],['123','User','A','','STORE'],['456','Other','B','','STORE'],['999','HQ','BIHQ','','ALL']];
const rows = [['ID','Project Name','Outlet','Date Start','Date End','To Do','PIC','Status','Note','Timestamp','Archive Status','Archive Note'],['one','Launch','A','2026-12-01','2026-12-02','Activity A','Ayu','Pending','memo','','',''],['two','Launch','B','2026-12-01','2026-12-02','Activity B','Budi','Pending','','','','']];
let flushes=0, failDeleteAfter = -1, deletes = 0, uuid = 0;
let archivedRows = null;
let lockBusy = false, held = 0;
const sheet = data => ({
  getDataRange:() => ({getValues:() => data.map(row => row.slice())}),
  getRange:(r,c,nr=1,nc=1) => ({ getValues:() => Array.from({length:nr},(_,i) => Array.from({length:nc},(_,j) => (data[r-1+i] || [])[c-1+j] ?? '')), setValue(value) { data[r-1][c-1]=value; }, setValues(value) { value.forEach((row,index) => { data[r-1+index] = row.slice(); }); } }),
  getRangeList:ranges => ({setValue(value) { ranges.forEach(range => { data[Number(range.slice(1))-1][1] = value; }); }}),
  getLastRow:() => data.length,
  getMaxRows:() => 1000,
  appendRow(row) { data.push(row); },
  deleteRow(index) { if (failDeleteAfter >= 0 && deletes++ >= failDeleteAfter) throw new Error('Interrupted'); data.splice(index - 1,1); },
});
const spreadsheet = {
  getSheetByName(name) { return name === 'Data Base' ? sheet(users) : name === 'Projects' ? sheet(rows) : name === 'Archives' && archivedRows ? sheet(archivedRows) : null; },
  insertSheet(name) { assert.equal(name,'Archives'); archivedRows = []; return sheet(archivedRows); },
};
const ctx = vm.createContext({
  requireSession_: token => { if (!token) throw new Error('Sesi tidak ditemukan'); return {nik:token}; },
  findEmployee_: nik => ({nik,name:'User'}), assertEmployeeActive_:()=>{},
  normalizeNik_: value => String(value || '').trim().toUpperCase(),
  PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},
  SpreadsheetApp:{openById:()=>spreadsheet,flush:()=>flushes++},
  Utilities:{getUuid:()=>String(++uuid),formatDate:date=>new Date(date.getTime()+7*60*60*1000).toISOString().slice(0,10)},
  // ScriptLock bersama selalu dianggap sibuk: Project Timeline tidak boleh bergantung padanya.
  LockService:{getScriptLock:()=>({waitLock(){throw new Error('ScriptLock sibuk');},tryLock:()=>false,releaseLock(){}}),getUserLock:()=>({tryLock(){ if (lockBusy) return false; held++; return true; },releaseLock(){ held--; }})},
  safe_:fn=>{try{return {ok:true,data:fn()}}catch(error){return {ok:false,error:error.message}}},
});
vm.runInContext(backend.slice(start,end),ctx);
const boot = ctx.projectTimelineBootstrap('123');
assert.equal(boot.ok,true);
assert.equal(boot.data.projects.length,1);
assert.equal(boot.data.projects[0].id,'one');
assert.equal(boot.data.archives.length,0);
assert.equal(ctx.projectTimelineBootstrap('').ok,false);
assert.equal(ctx.projectTimelineSave('123',{id:'two',markDone:true}).ok,false);
assert.equal(rows[2][7],'Pending');
assert.equal(ctx.projectTimelineSave('123',{id:'one',markDone:true}).ok,true);
assert.equal(rows[1][7],'Done');
assert.equal(rows[1][5],'Activity A');
assert.equal(rows[1][8],'memo');
assert.equal(ctx.projectTimelineSave('123',{name:'=formula',todo:'Task',start:'2026-12-01',end:'2026-12-01'}).ok,false);
assert.equal(ctx.projectTimelineSave('123',{name:'New',todo:'Task',start:'2026-12-01',end:'2026-11-30'}).ok,false);
assert.equal(ctx.projectTimelineSave('123',{name:'New',todo:'Task',outlet:'B',start:'2026-12-01',end:'2026-12-01'}).ok,true);
assert.equal(rows[3][2],'A');
assert.equal(flushes,2);
assert.equal(ctx.projectTimelineBootstrap('999').data.projects.length,3);
assert.equal(ctx.projectTimelineArchive('123','Launch','B').ok,false);
assert.equal(ctx.projectTimelineArchive('','Launch','A').ok,false);
rows.push(['three','Launch','A','2026-12-03','2026-12-04','Activity C','Ayu','Pending','memo2','','','']);
failDeleteAfter = 1;
assert.equal(ctx.projectTimelineArchive('123','Launch','A').ok,false);
assert.equal(archivedRows.length,3);
assert.equal(rows.some(row => row[0] === 'two'),true);
failDeleteAfter = -1;
assert.equal(ctx.projectTimelineArchive('123','Launch','A').ok,true);
assert.equal(rows.some(row => row[0] === 'one' || row[0] === 'three'),false);
assert.equal(rows.some(row => row[0] === 'two'),true);
assert.equal(archivedRows.length,3);
assert.equal(ctx.projectTimelineBootstrap('123').data.archives.length,2);
assert.equal(ctx.projectTimelineArchive('123','Launch','A').ok,false);
// Same project, different content: refuse, name the activity, and keep both records.
rows.push(['collision','Blocked','A','2026-12-01','2026-12-01','Keep','Ayu','Pending','','','','']);
archivedRows.push(['collision','Blocked','A','2026-12-01','2026-12-01','Different','Ayu','Pending','','','Archived','']);
const blocked = ctx.projectTimelineArchive('123','Blocked','A');
assert.equal(blocked.ok,false);
assert.match(blocked.error,/"Keep" \(collision\)/);
assert.equal(rows.some(row => row[0] === 'collision'),true);
// ID reused by another archived project: give the active activity a new ID, even when the first attempt is interrupted.
rows.push(['short','Christmas','A','2026-12-01','2026-12-01','Brainstorm','Ayu','Done','','','','']);
rows.push(['unique','Christmas','A','2026-12-02','2026-12-02','Launch','Ayu','Done','','','','']);
archivedRows.push(['short','Dessert','A','2026-03-11','2026-03-11','Photo','Doni','Done','','','Done','OLD']);
const oldArchive = JSON.stringify(archivedRows);
const oldCount = archivedRows.length;
failDeleteAfter = 0; deletes = 0;
assert.equal(ctx.projectTimelineArchive('123','Christmas','A').ok,false);
assert.equal(rows.filter(row => row[1] === 'Christmas').length,2);
failDeleteAfter = -1;
assert.equal(ctx.projectTimelineArchive('123','Christmas','A').ok,true);
assert.equal(rows.some(row => row[1] === 'Christmas'),false);
assert.equal(JSON.stringify(archivedRows.slice(0,oldCount)),oldArchive);
const christmas = archivedRows.filter(row => row[1] === 'Christmas');
assert.equal(christmas.length,2);
assert.match(christmas.find(row => row[5] === 'Brainstorm')[0],/^PRJ-/);
assert.equal(christmas.find(row => row[5] === 'Launch')[0],'unique');
assert.equal(ctx.projectTimelineCopy('123','Launch','B','Illegal',true).ok,false);
assert.equal(ctx.projectTimelineCopy('','Launch','A','Illegal',true).ok,false);
assert.equal(ctx.projectTimelineCopy('123','Launch','A','Launch Copy',true).ok,true);
const copies = rows.filter(row => row[1] === 'Launch Copy' && row[2] === 'A');
assert.equal(copies.length,2);
assert.ok(copies.every(row => row[7] === 'Pending' && row[0] !== 'one' && row[0] !== 'three'));
assert.equal(copies[0][8],'memo');
assert.equal(ctx.projectTimelineCopy('123','Launch','A','launch copy',true).ok,false);
assert.equal(ctx.projectTimelineRename('123','Launch Copy','B','Renamed').ok,false);
assert.equal(ctx.projectTimelineRename('123','Launch Copy','A','Renamed').ok,true);
assert.equal(rows.filter(row => row[1] === 'Renamed' && row[2] === 'A').length,2);
assert.equal(rows.some(row => row[0] === 'two' && row[1] === 'Launch'),true);
assert.equal(archivedRows.filter(row => row[1] === 'Launch' && row[2] === 'A').length,2);
// Kunci sedang dipakai: ditolak tanpa mengubah data, dan kunci selalu dilepas setelah setiap operasi.
assert.equal(held,0);
lockBusy = true;
const beforeBusy = JSON.stringify([rows,archivedRows]);
for (const result of [ctx.projectTimelineArchive('123','Renamed','A'),ctx.projectTimelineCopy('123','Renamed','A','Busy Copy',false),ctx.projectTimelineRename('123','Renamed','A','Busy Name')]) {
  assert.equal(result.ok,false);
  assert.match(result.error,/sedang diproses/);
}
assert.equal(JSON.stringify([rows,archivedRows]),beforeBusy);
assert.equal(held,0);
lockBusy = false;
assert.equal(ctx.projectTimelineArchive('123','Renamed','A').ok,true);
// Hapus: hanya baris dengan ID itu, hanya untuk outlet yang berhak, dan tidak berjalan saat kunci dipakai.
rows.push(['gone','Delete Me','A','2026-12-01','2026-12-01','Wrong','Ayu','Pending','','','',''],['stay','Delete Me','A','2026-12-02','2026-12-02','Right','Ayu','Pending','','','',''],['twin','Delete Me','A','2026-12-02','2026-12-02','Twin','Ayu','Pending','','','',''],['twin','Delete Me','A','2026-12-02','2026-12-02','Twin','Ayu','Pending','','','','']);
const beforeDelete = JSON.stringify(rows);
for (const result of [ctx.projectTimelineDelete('123','two'),ctx.projectTimelineDelete('','gone'),ctx.projectTimelineDelete('123',''),ctx.projectTimelineDelete('123','missing'),ctx.projectTimelineDelete('123','twin')]) assert.equal(result.ok,false);
lockBusy = true;
assert.match(ctx.projectTimelineDelete('123','gone').error,/sedang diproses/);
lockBusy = false;
assert.equal(JSON.stringify(rows),beforeDelete);
assert.equal(ctx.projectTimelineDelete('123','gone').ok,true);
assert.equal(JSON.stringify(rows),JSON.stringify(JSON.parse(beforeDelete).filter(row => row[0] !== 'gone')));
assert.equal(held,0);
assert.match(backend,/projectTimelineDelete: projectTimelineDelete/);
console.log('Project Timeline preserves outlet access across archive, copy, rename and delete operations.');
