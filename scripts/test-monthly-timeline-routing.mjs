import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const helper = await readFile('docs/project-timeline-routing.js','utf8');
const window = { BAKERZIN_CONFIG:{ SITE_BASE_URL:'https://example.test/form/' } };
vm.runInNewContext(helper, { window });
const monthly = { title:'Project Timeline', frequency:'MONTHLY', type:'LINK', target:'https://old.example/exec', id:'task 1' };
assert.equal(window.isMonthlyProjectTimelineTask(monthly),true);
assert.equal(window.isMonthlyProjectTimelineTask({...monthly,frequency:'DAILY'}),false);
assert.equal(window.isMonthlyProjectTimelineTask({...monthly,title:'Project Timeline Review'}),false);
for (const [path, name] of [['docs/index.html','taskDestination'],['docs/stock-card.html','stockTaskDestination'],['docs/showcaselog.html','taskDestination']]) {
  const html = await readFile(path,'utf8');
  const line = html.split(/\r?\n/).find(value => value.trimStart().startsWith('function '+name+'('));
  assert.ok(line, path + ' destination function exists');
  const context = vm.createContext({window,location:{href:'https://example.test/form/index.html'},siteBase:()=> 'https://example.test/form/',encodeURIComponent,
    isInternalDashboardTask:()=>false,isSocializationTask:()=>false,isMppScheduleTask:()=>false,isSalesAnalysisTask:()=>false,isLostFoundTask:()=>false,isBeritaAcaraTarget:()=>false});
  vm.runInContext(line,context);
  const destination = context[name](monthly);
  assert.equal(destination.url,'https://example.test/form/project-timeline.html?v=7&task=task%201',path);
  assert.match(destination.attrs,/target="_top"/,path);
  assert.doesNotMatch(destination.attrs,/_blank/,path);
  const other = context[name]({...monthly,title:'Laporan lain'});
  assert.equal(other.url,'https://old.example/exec',path + ' preserves unrelated links');
}
const index = await readFile('docs/index.html','utf8');
assert.doesNotMatch(index, /data-page="project-timeline"/);
console.log('Monthly Project Timeline opens internally on dashboard, Stock Card and Showcase; unrelated links remain unchanged.');
