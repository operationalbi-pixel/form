import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('docs/Code.gs','utf8');
const start = backend.indexOf('function projectTimelineContext_(');
const end = backend.indexOf('function markTaskComplete(',start);
assert.ok(start >= 0 && end > start);
const users = [['NIK','Name','Outlet','','Role'],['123','User','A','','STORE'],['456','Other','B','','STORE'],['999','HQ','BIHQ','','ALL']];
const rows = [['ID','Project Name','Outlet','Date Start','Date End','To Do','PIC','Status','Note','Timestamp','Archive Status','Archive Note'],['one','Launch','A','2026-12-01','2026-12-02','Activity A','Ayu','Pending','memo','','',''],['two','Launch','B','2026-12-01','2026-12-02','Activity B','Budi','Pending','','','','']];
let flushes=0;
const sheet = data => ({
  getDataRange:() => ({getValues:() => data.map(row => row.slice())}),
  getRange:(r,c) => ({ setValue(value) { data[r-1][c-1]=value; }, setValues(value) { data[r-1]=value[0]; } }),
  appendRow(row) { data.push(row); },
});
const spreadsheet = { getSheetByName(name) { return name === 'Data Base' ? sheet(users) : name === 'Projects' ? sheet(rows) : null; } };
const ctx = vm.createContext({
  requireSession_: token => { if (!token) throw new Error('Sesi tidak ditemukan'); return {nik:token}; },
  findEmployee_: nik => ({nik,name:'User'}), assertEmployeeActive_:()=>{},
  normalizeNik_: value => String(value || '').trim().toUpperCase(),
  PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},
  SpreadsheetApp:{openById:()=>spreadsheet,flush:()=>flushes++},
  Utilities:{getUuid:()=>'test-uuid',formatDate:date=>new Date(date.getTime()+7*60*60*1000).toISOString().slice(0,10)},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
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
console.log('Project Timeline enforces session and outlet access and updates only the requested status.');
