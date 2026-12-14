var assert = require('assert');
var sc = require('./structure-company.js');

var assessment = {
  app: 'structure-team-assessment',
  version: 2,
  assessment: {
    id: 'a_sample',
    companyName: 'Sample Company',
    people: [{ id: 'p1', name: 'Alex Kim', role: 'Owner', department: 'Leadership', pay: 1, notes: 'private', recommendation: 'replace' }],
    activities: [
      { id: 'act_sched', name: 'Scheduling', department: 'Operations/Field', assignments: [{ personId: 'p1', role: 'owner', pct: 40 }] },
      { id: 'act_bill', name: 'Invoicing', department: 'Finance', assignments: [] }
    ]
  }
};
var parsed = sc.parse(assessment);
assert.strictEqual(parsed.company.activities[0].id, 'act_sched');
assert.strictEqual(parsed.company.activities[0].assignments[0].pct, 40);
assert.ok(JSON.stringify(parsed.company).indexOf('private') === -1);
var sched = parsed.company.map.items.filter(function (item) { return item.id === 'act_sched'; })[0];
assert.ok(sched);
assert.strictEqual(sched.level, 2);
var parent = parsed.company.map.items.filter(function (item) { return item.id === sched.parentId; })[0];
assert.strictEqual(parent.name, 'Operations');
assert.strictEqual(parent.level, 1);

parsed.company.map.items.forEach(function (item) { if (item.id === 'act_sched') item.name = 'Weekly schedule'; });
sc.normalizeMap(parsed.company);
assert.strictEqual(parsed.company.activities.filter(function (act) { return act.id === 'act_sched'; })[0].name, 'Weekly schedule');
assert.strictEqual(parsed.company.activities.filter(function (act) { return act.id === 'act_sched'; })[0].assignments[0].pct, 40);
assert.strictEqual(parsed.company.tools.activityMap.byItem && typeof parsed.company.tools.activityMap.byItem, 'object');

var loop = [
  { id: 'a', name: 'One', level: 2, parentId: 'f', afterId: 'b', frequency: '' },
  { id: 'b', name: 'Two', level: 2, parentId: 'f', afterId: 'a', frequency: '' },
  { id: 'f', name: 'Function', level: 1, parentId: '', afterId: '' }
];
var checked = sc.validateMap(loop.map(sc.mapItem));
assert.ok(checked.errors.some(function (line) { return line.indexOf('loop') >= 0; }));
var warn = sc.validateMap([sc.mapItem({ id: 'f', name: 'Function', level: 1 }), sc.mapItem({ id: 'a', name: 'Loose', level: 2, parentId: 'f' })]);
assert.ok(warn.warnings.length === 1);
assert.strictEqual(warn.errors.length, 0);

var round = sc.parse(JSON.stringify(parsed.company));
assert.strictEqual(round.company.map.items.filter(function (item) { return item.id === 'act_sched'; })[0].name, 'Weekly schedule');

assert.strictEqual(typeof sc.download, 'function');
assert.strictEqual(sc.LIB, '2026-12-14.11');
var withExtra = sc.parse({ app: 'structure-company', company: { name: 'Sample Company' }, roster: [], activities: [], seats: [], map: { version: 1, items: [{ id: 'fn1', name: 'Operations', level: 1, order: 0, status: 'active' }, { id: 'act1', name: 'Scheduling', level: 2, parentId: 'fn1', type: 'process', frequency: 'daily', order: 0, status: 'active', notes: 'Keep the board', assignments: [{ personId: 'p1', role: 'owner', pct: 50 }] }, { id: 'step1', name: 'Text the customer on the way', level: 3, parentId: 'act1', order: 0, status: 'active' }], settings: { editMode: 'both' } }, customFlag: { keep: true } });
assert.strictEqual(withExtra.company.customFlag.keep, true);
assert.strictEqual(withExtra.company.map.settings.editMode, 'both');
assert.strictEqual(withExtra.company.map.items.filter(function (item) { return item.name === 'Text the customer on the way'; }).length, 1);
assert.strictEqual(withExtra.company.activities[0].assignments[0].pct, 50);

console.log('structure-company map tests passed');
