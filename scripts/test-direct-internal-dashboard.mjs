import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile('docs/internal-dashboard.html','utf8');
const firstScript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function open(search, embedded) {
  const classes = new Set(), redirects = [];
  const context = {URLSearchParams,location:{search,replace:url => redirects.push(url)},document:{documentElement:{classList:{add:name => classes.add(name)}}}};
  context.window = {self:{},top:embedded ? {} : null};
  if (!embedded) context.window.top = context.window.self;
  vm.runInNewContext(firstScript,context);
  return {direct:context.window.BAKERZIN_DASHBOARD_DIRECT,classes,redirects};
}
assert.equal(open('?direct=1',false).direct,true);
assert.ok(open('?direct=1',false).classes.has('report-direct'));
assert.equal(open('',false).redirects[0],'./?view=internal-dashboard');
assert.equal(open('?direct=1',true).direct,false);
assert.equal(open('?direct=1',true).redirects.length,0);
assert.match(html,/html\.report-direct #sbg-set/);

const start = html.indexOf('(function setupWebViewBridge()');
const end = html.indexOf('\n})();',start) + '\n})();'.length;
assert.ok(start >= 0 && end > start);
let failure = '', writes = 0;
const context = {window:{BAKERZIN_DASHBOARD_DIRECT:true},document:{head:{appendChild(){writes++;}}},setTimeout:fn=>fn(),console};
vm.runInNewContext(html.slice(start,end),context);
context.window.google.script.run.withFailureHandler(error => {failure=error.message;}).saveOutlet({});
assert.match(failure,/setelah login/);
assert.equal(writes,0);
console.log('Direct dashboard opens without the Form redirect and blocks write controls in its own bridge.');
