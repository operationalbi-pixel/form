import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile('docs/project-timeline.js','utf8');
const start = source.indexOf('  const palette = [');
const end = source.indexOf('  function getRows()',start);
assert.ok(start >= 0 && end > start);
function element(tag) {
  return {tag, attrs:{}, children:[], namespaceURI:'http://www.w3.org/2000/svg', classList:{add(){}}, style:{setProperty(){}},
    setAttribute(name,value){this.attrs[name]=value;}, append(...items){this.children.push(...items);}, appendChild(item){this.children.push(item);} };
}
const ctx = vm.createContext({document:{createElementNS:(_ns,tag)=>element(tag)},make:tag=>element(tag)});
vm.runInContext(source.slice(start,end),ctx);
const track = ctx.createTrack([{}, {}, {}, {}],0);
const svg = track.children[0];
assert.equal(svg.attrs.viewBox,'0 0 992 110');
const paths = svg.children.filter(child=>child.tag==='path');
assert.equal(paths.length,8);
assert.equal(paths[0].attrs.d,'M 0 78 H 248 V 24');
assert.equal(paths[2].attrs.d,'M 248 24 H 496 V 86');
assert.equal(paths[4].attrs.d,'M 496 86 H 744 V 36');
assert.equal(paths[6].attrs.d,'M 744 36 H 992');
assert.match(source,/step-above/);
assert.match(source,/step-below/);
const css = await readFile('docs/project-timeline.css','utf8');
assert.match(css,/\.timeline-track \.step-card::before/);
assert.match(css,/@media print/);
assert.match(css,/@media screen and \(max-width:700px\)/);
console.log('Timeline path connects milestones at varied heights with alternating content.');
