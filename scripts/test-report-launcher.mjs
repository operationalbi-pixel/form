import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile('docs/internal-dashboard.html', 'utf8');
const start = html.indexOf('function setReportMenu(');
const end = html.indexOf("document.querySelectorAll('#sb .ni[data-page]')", start);
assert.ok(start >= 0 && end > start, 'report launcher functions exist');

const item = text => ({ textContent: text, hidden: false });
const sales = [item('Target vs Achievement'), item('Sales Growth')];
const guest = [item('Pax & Spending Pax')];
const group = (name, items) => ({
  hidden: false,
  querySelector: () => ({ textContent: name }),
  querySelectorAll: () => items,
});
const groups = [group('Sales', sales), group('Guest Insight', guest)];
const classNames = new Set();
const app = { classList: { toggle(name, on) { on ? classNames.add(name) : classNames.delete(name); } } };
const panel = { inert: true, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, classList: { remove() {} } };
const button = { attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, focus() { this.focused = true; } };
const search = { focus() { this.focused = true; } };
const empty = { hidden: true };
const document = {
  getElementById(id) { return { app, sb: panel, 'report-search': search, 'report-empty': empty }[id]; },
  querySelector() { return button; },
  querySelectorAll() { return groups; },
};
const context = vm.createContext({ document });
vm.runInContext(html.slice(start, end), context);

context.setReportMenu(true);
assert.ok(classNames.has('show-reports'));
assert.equal(panel.inert, false);
assert.equal(button.attributes['aria-expanded'], 'true');
assert.equal(search.focused, true);
context.filterReports('GROWTH');
assert.equal(sales[0].hidden, true);
assert.equal(sales[1].hidden, false);
assert.equal(groups[1].hidden, true);
context.filterReports('guest insight');
assert.equal(guest[0].hidden, false);
assert.equal(groups[0].hidden, true);
context.filterReports('tidak ada');
assert.equal(empty.hidden, false);
context.filterReports('');
assert.equal(empty.hidden, true);
assert.ok(groups.every(g => !g.hidden));
context.setReportMenu(false, true);
assert.equal(panel.inert, true);
assert.equal(panel.attributes['aria-hidden'], 'true');
assert.equal(button.focused, true);
console.log('Report launcher opens, closes, and filters report names and categories.');
