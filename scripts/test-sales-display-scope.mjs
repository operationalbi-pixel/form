import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile('docs/quick-menu.js','utf8');
const start = source.indexOf('  function injectGrid(force)');
const end = source.indexOf('  function hookRenderPage()',start);
assert.ok(start >= 0 && end > start);
let frame = true, reportOpen = true, inserted = 0, styled = 0;
const workspace = {querySelector(selector) { return selector === '.report-frame' && frame ? {} : null; },insertAdjacentHTML() { inserted++; }};
const context = vm.createContext({
  document:{getElementById(id) { return id === 'workspace' ? workspace : {classList:{contains:()=>reportOpen}}; }},
  window:{BAKERZIN_STATE:{page:'dashboard'}}, BAKERZIN_STATE:{page:'dashboard'}, ensureStyles(){styled++}, ensureModal(){}, renderGrid(){return '<section></section>'}, wireGrid(){}
});
vm.runInContext(source.slice(start,end),context);
context.injectGrid(true);
assert.equal(inserted,0,'quick menu must not be added above an embedded form');
assert.equal(styled,0);
frame=false; reportOpen=false;
context.injectGrid(true);
assert.equal(inserted,1,'quick menu remains available on the dashboard');
const html = await readFile('docs/sales-analysis.html','utf8');
assert.match(html,/<body class="sales-analysis-page">/);
assert.match(html,/body\.sales-analysis-page \.kpis \.kpi\.accent :is\(\.lbl,\.val\) \{color:#fff!important\}/);
assert.match(html,/body\.sales-analysis-page \.kpis \.kpi \{border:0;border-radius:0/);
console.log('Quick menu stays on the dashboard and Sales accent text remains white.');
