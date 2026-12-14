var assert = require('assert');
var sc = require('./structure-company.js');

var assessment = {
  app: 'structure-team-assessment',
  version: 2,
  exportedAt: '2026-11-27T18:00:00.000Z',
  assessment: {
    id: 'a_harbor',
    companyName: 'Harbor & Pine Remodeling',
    people: [
      { id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler', department: 'Operations', manager: 'Priya Shah', startDate: '2023-02-14', pay: 51000, notes: 'Private note', recommendation: 'coach', reasoning: 'Replace the seat', ratings: { quality: 3 } }
    ],
    activities: [
      { id: 'act_sched', name: 'Scheduling', department: 'Operations/Field', assignments: [{ personId: 'p_casey', role: 'owner', pct: 40 }] }
    ],
    future: {
      seats: [{ id: 'seat_coo', title: 'COO', personId: '' }],
      moves: [{ activityId: 'act_sched', seatId: 'seat_coo', pct: 25 }]
    }
  }
};

var parsed = sc.parse(assessment);
assert.strictEqual(parsed.source, 'assessment');
assert.strictEqual(parsed.company.company.name, 'Harbor & Pine Remodeling');
assert.strictEqual(parsed.company.company.id, 'a_harbor');
assert.strictEqual(parsed.company.roster[0].name, 'Casey Nguyen');
assert.strictEqual(parsed.company.roster[0].role, 'Scheduler');
assert.strictEqual(parsed.company.roster[0].pay, undefined);
assert.strictEqual(parsed.company.roster[0].notes, undefined);
assert.strictEqual(parsed.company.roster[0].recommendation, undefined);
assert.strictEqual(parsed.company.activities[0].assignments[0].pct, 40);
assert.strictEqual(parsed.company.seats[0].open, true);
assert.strictEqual(parsed.company.seats[0].activities[0].name, 'Scheduling');
var dumped = JSON.stringify(parsed.company);
assert.ok(dumped.indexOf('51000') === -1);
assert.ok(dumped.indexOf('coach') === -1);
assert.ok(dumped.indexOf('Private note') === -1);

var pack = {
  app: 'structure-owner-pack',
  version: 1,
  company: { id: 'a_harbor', name: 'Harbor & Pine Remodeling' },
  roster: [{ id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler', pay: 1, recommendation: 'replace' }],
  activities: [],
  seats: []
};
var packParsed = sc.parse(pack);
assert.strictEqual(packParsed.source, 'owner-pack');
assert.strictEqual(packParsed.company.roster[0].pay, undefined);
assert.strictEqual(packParsed.company.roster[0].recommendation, undefined);

var review = {
  app: 'structure-performance-evaluation',
  version: 1,
  session: { employees: [{ fields: { empName: 'Casey Nguyen', jobTitle: 'Scheduler', dept: 'Operations', currentPay: '51000' } }] }
};
var reviewParsed = sc.parse(review);
assert.strictEqual(reviewParsed.source, 'performance');
assert.strictEqual(reviewParsed.company.roster[0].name, 'Casey Nguyen');
assert.ok(JSON.stringify(reviewParsed.company).indexOf('51000') === -1);

var roles = { app: 'structure-team-assessment-roles', companyName: 'Harbor & Pine Remodeling', seats: [{ title: 'COO', open: true, activities: [{ name: 'Hiring', pct: 15 }] }] };
var rolesParsed = sc.parse(roles);
assert.strictEqual(rolesParsed.company.seats[0].title, 'COO');
assert.strictEqual(rolesParsed.company.seats[0].open, true);

var acts = sc.activitiesForPerson(parsed.company, 'p_casey');
assert.strictEqual(acts[0].name, 'Scheduling');
assert.strictEqual(acts[0].pct, 40);

var mixed = sc.parse({
  app: 'structure-team-assessment',
  assessment: {
    companyName: 'Sample Co',
    people: [
      { id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler' },
      { id: 'p_pat', name: 'Pat Lee', role: 'Owner' }
    ],
    activities: [
      { id: 'act1', name: 'Scheduling', assignments: [{ personId: 'p_casey', role: 'owner', pct: 40 }] },
      { id: 'act2', name: 'Customer calls', assignments: [{ personId: 'Casey Nguyen', role: 'owner', pct: 20 }] },
      { id: 'act3', name: 'Hiring', assignments: [] }
    ],
    future: {
      seats: [{ id: 'seat_pat', title: 'Owner', personId: 'p_pat' }],
      moves: [{ activityId: 'act3', seatId: 'seat_pat', pct: 30 }]
    }
  }
});
var caseyNames = sc.activitiesForPerson(mixed.company, 'p_casey').map(function (row) { return row.name; }).sort();
assert.deepStrictEqual(caseyNames, ['Customer calls', 'Scheduling']);
var patNames = sc.activitiesForPerson(mixed.company, 'p_pat').map(function (row) { return row.name; });
assert.ok(patNames.indexOf('Hiring') === -1);
var held = (mixed.company.seats || []).filter(function (seat) { return seat.id === 'seat_pat'; })[0];
assert.ok(held && held.activities.some(function (row) { return row.name === 'Hiring'; }));
var byOwner = sc.parse({
  app: 'structure-owner-pack',
  company: { name: 'Sample Co' },
  roster: [{ id: 'p1', name: 'Alex Sample', role: 'Coordinator' }],
  work: [{ name: 'Dispatch', owner: 'Alex Sample', pct: 15 }]
});
assert.strictEqual(sc.activitiesForPerson(byOwner.company, 'p1')[0].name, 'Dispatch');

var yes = sc.recommendPay({ kind: 'raise', performance: 'meets', current: 50000, proposed: 54000, low: 50000, high: 60000 });
assert.strictEqual(yes.answer, 'Yes');
var no = sc.recommendPay({ kind: 'raise', performance: 'below', current: 50000, proposed: 54000, low: 50000, high: 60000 });
assert.strictEqual(no.answer, 'No');
var high = sc.recommendPay({ kind: 'raise', performance: 'meets', current: 50000, proposed: 70000, low: 50000, high: 60000 });
assert.strictEqual(high.answer, 'Not at this number');

var merged = sc.applyIncoming(sc.blank(), packParsed);
merged.tools.pay = { proposed: 1 };
var again = sc.applyIncoming(merged, rolesParsed);
assert.strictEqual(again.company.name, 'Harbor & Pine Remodeling');
assert.strictEqual(again.roster[0].name, 'Casey Nguyen');
assert.strictEqual(again.seats[0].title, 'COO');
assert.strictEqual(again.tools.pay.proposed, 1);

var second = sc.parse({
  app: 'structure-team-assessment',
  assessment: {
    companyName: 'Northwind Sample',
    people: [
      { id: 'p_alex', name: 'Alex Sample', role: 'Coordinator' },
      { id: 'p_sam', name: 'Sam Rivera', role: 'Buyer' }
    ],
    activities: [
      { id: 'a1', name: 'Dispatch', department: 'Operations', assignments: [{ personId: 'p_alex', role: 'owner', pct: 30 }] },
      { id: 'a2', name: 'Calls', department: 'Sales', assignments: [{ personId: 'p_sam', role: 'owner', pct: 10 }] },
      { id: 'a3', name: 'Calls', department: 'Operations', assignments: [{ personId: 'p_sam', role: 'owner', pct: 10 }] },
      { id: 'a4', name: 'שירות לקוחות', department: 'Sales', frequency: 'weekly', assignments: [{ personId: 'p_alex', role: 'owner', pct: 15 }] }
    ]
  }
});
var replaced = sc.applyIncoming(parsed.company, second);
assert.strictEqual(replaced.roster.length, 2);
assert.ok(!replaced.roster.some(function (row) { return row.name === 'Casey Nguyen'; }));
assert.strictEqual(replaced.company.name, 'Northwind Sample');
var sam = sc.activitiesForPerson(replaced, 'p_sam').map(function (row) { return row.name + '@' + row.department; }).sort();
assert.deepStrictEqual(sam, ['Calls@Operations', 'Calls@Sales']);
var alex = sc.activitiesForPerson(replaced, 'p_alex');
assert.ok(alex.some(function (row) { return row.name === 'שירות לקוחות' && row.freq === 'weekly'; }));
var titled = sc.parse({
  app: 'structure-company',
  company: { name: 'Northwind Sample' },
  roster: [{ id: 'p_sam', name: 'Sam Rivera', role: 'Buyer' }],
  activities: [{ id: 'a2', name: 'Calls', department: 'Sales', assignments: [{ personId: 'p_sam', role: 'owner', pct: 10 }] }],
  seats: [{ id: 'seat_buyer', title: 'Buyer', open: true, activities: [{ name: 'Vendor chase', pct: 20 }] }]
});
var samOnly = sc.activitiesForPerson(titled.company, 'p_sam').map(function (row) { return row.name; });
assert.deepStrictEqual(samOnly, ['Calls']);

var keptBase = sc.applyIncoming(sc.blank(), parsed);
keptBase.company.legalName = 'Harbor Legal LLC';
keptBase.company.address = '1 Dock Street';
keptBase.company.logo = 'data:image/png;base64,aaaa';
keptBase.tools.roleClarity = { personName: 'Casey Nguyen', purpose: 'Own the schedule.' };
keptBase.tools.roleReview = { people: { p_casey: { name: 'Casey Nguyen' } } };
var reopened = sc.applyIncoming(keptBase, parsed);
assert.strictEqual(reopened.company.legalName, 'Harbor Legal LLC');
assert.strictEqual(reopened.company.address, '1 Dock Street');
assert.strictEqual(reopened.company.logo, 'data:image/png;base64,aaaa');
assert.strictEqual(reopened.tools.roleClarity.purpose, 'Own the schedule.');
assert.strictEqual(reopened.tools.roleReview.people.p_casey.name, 'Casey Nguyen');
assert.ok(reopened.activities.some(function (row) { return row.name === 'Scheduling'; }));
var newer = sc.parse({
  app: 'structure-company',
  company: { id: keptBase.company.id, name: 'Harbor & Pine Remodeling', legalName: 'Harbor Filed LLC', address: '9 New Dock' },
  roster: [{ id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler' }],
  activities: [{ id: 'act_sched', name: 'Scheduling', assignments: [{ personId: 'p_casey', role: 'owner', pct: 40 }] }],
  seats: [],
  tools: {
    roleClarity: { personName: 'Casey Nguyen', purpose: 'From the file.', choiceId: 'p_casey' },
    roleReview: { people: { p_casey: { name: 'Casey from file' }, p_ivy: { name: 'Ivy from file' } } }
  }
});
keptBase.tools.roleReview.people.p_riley = { name: 'Riley only in browser' };
var filed = sc.applyIncoming(keptBase, newer);
assert.strictEqual(filed.company.legalName, 'Harbor Filed LLC');
assert.strictEqual(filed.company.address, '9 New Dock');
assert.strictEqual(filed.tools.roleClarity.purpose, 'From the file.');
assert.strictEqual(filed.tools.roleReview.people.p_casey.name, 'Casey from file');
assert.strictEqual(filed.tools.roleReview.people.p_ivy.name, 'Ivy from file');
assert.strictEqual(filed.tools.roleReview.people.p_riley.name, 'Riley only in browser');
var renamed = sc.parse({
  app: 'structure-company',
  company: { id: keptBase.company.id, name: 'Copied Template Co', legalName: 'Template Legal' },
  roster: [{ id: 'p_new', name: 'Pat Lee', role: 'Owner' }],
  activities: [],
  seats: []
});
var asNew = sc.applyIncoming(keptBase, renamed);
assert.strictEqual(asNew.company.name, 'Copied Template Co');
assert.strictEqual(asNew.company.legalName, 'Template Legal');
assert.ok(!asNew.roster.some(function (row) { return row.name === 'Casey Nguyen'; }));
assert.ok(!asNew.tools.roleReview);
assert.strictEqual(sc.canonicalFunction('IT'), 'IT');
assert.strictEqual(sc.companyRelation(keptBase, parsed.company), 'same');
assert.strictEqual(sc.companyRelation(keptBase, renamed.company), 'ask');
var alias = JSON.parse(JSON.stringify(keptBase));
alias.company.name = 'Harbor Filed Name';
alias.company.formerNames = ['Harbor & Pine Remodeling'];
assert.strictEqual(sc.companyRelation(alias, parsed.company), 'same');
var noId = sc.parse({ app: 'structure-company', company: { name: 'Harbor & Pine Remodeling' }, roster: [{ id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler' }], activities: [], seats: [] });
delete noId.company.company.id;
assert.strictEqual(sc.companyRelation(keptBase, noId.company), 'ask');
alias.updatedAt = '2026-12-14T18:00:00.000Z';
var olderFile = JSON.parse(JSON.stringify(parsed.company));
olderFile.updatedAt = '2026-12-01T00:00:00.000Z';
assert.strictEqual(sc.fileIsOlder(alias, olderFile), true);
olderFile.updatedAt = '2026-12-14T19:00:00.000Z';
assert.strictEqual(sc.fileIsOlder(alias, olderFile), false);
var unstamped = JSON.parse(JSON.stringify(alias));
delete unstamped.updatedAt;
assert.strictEqual(sc.fileIsOlder(unstamped, olderFile), true);
var sameStamp = JSON.parse(JSON.stringify(alias));
sameStamp.updatedAt = olderFile.updatedAt;
sameStamp.company.legalName = 'Different legal';
assert.strictEqual(sc.fileIsOlder(sameStamp, olderFile), true);
var roundTrip = sc.parse({
  app: 'structure-company',
  company: { id: 'c_names', name: 'New Name', formerNames: ['Old Name', 'Old Name', ''] },
  roster: [],
  activities: [],
  seats: []
});
assert.deepStrictEqual(roundTrip.company.company.formerNames, ['Old Name']);
assert.strictEqual(sc.canonicalFunction('Operations/Field'), 'Operations');
assert.strictEqual(sc.canonicalFunction('PM'), 'Operations');
assert.strictEqual(sc.canonicalFunction('Admin'), 'HR');
var sameName = sc.parse({
  app: 'structure-team-assessment',
  assessment: {
    companyName: 'Harbor & Pine Remodeling',
    people: [{ id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler', department: 'Operations', purpose: 'Run the week.' }],
    activities: [{ id: 'act_new', name: 'Dispatch', department: 'Operations', assignments: [{ personId: 'p_casey', role: 'owner', pct: 10 }] }]
  }
});
var byName = sc.applyIncoming(keptBase, sameName);
assert.strictEqual(byName.company.legalName, '');
assert.ok(!byName.tools.roleReview);
assert.strictEqual(byName.roster[0].purpose, 'Run the week.');
assert.ok(byName.activities.some(function (row) { return row.name === 'Dispatch'; }));
assert.ok(!byName.activities.some(function (row) { return row.name === 'Scheduling'; }));
var otherCo = sc.parse({
  app: 'structure-company',
  company: { id: 'c_north', name: 'Northwind Sample' },
  roster: [{ id: 'p_alex', name: 'Alex Sample', role: 'Coordinator', department: 'IT', purpose: 'Keep the books honest.' }],
  activities: [
    { id: 'act_ap', name: 'Accounts payable', department: 'Finance', assignments: [{ personId: 'p_alex', role: 'owner', pct: 20 }] },
    { id: 'act_hr', name: 'Benefits', department: 'HR', assignments: [{ personId: 'p_alex', role: 'owner', pct: 10 }] }
  ],
  seats: [{
    id: 'seat_est',
    title: 'Estimator',
    open: true,
    department: 'Operations',
    purpose: 'Price the work.',
    activities: [
      { name: 'Site visits', department: 'Operations/Field', pct: 40 },
      { name: 'Vendor calls', department: 'Sales', pct: 20 },
      { name: 'Benefits', department: 'Admin', pct: 10 },
      { name: 'Passwords', department: 'IT', pct: 10 }
    ]
  }]
});
keptBase.activities.push({ id: 'act_ap', name: 'Scheduling', department: 'Operations', assignments: [] });
var swapped = sc.applyIncoming(keptBase, otherCo);
assert.ok(!swapped.roster.some(function (row) { return row.name === 'Casey Nguyen'; }));
assert.strictEqual(swapped.company.legalName, '');
assert.strictEqual(swapped.company.address, '');
assert.ok(!swapped.tools.roleReview);
assert.ok(!swapped.tools.roleClarity);
assert.strictEqual(swapped.activities.filter(function (row) { return row.id === 'act_ap'; }).length, 1);
assert.strictEqual(swapped.activities.filter(function (row) { return row.id === 'act_ap'; })[0].name, 'Accounts payable');
assert.ok(!swapped.activities.some(function (row) { return row.name === 'Scheduling'; }));
assert.strictEqual(swapped.roster[0].department, 'IT');
assert.strictEqual(swapped.roster[0].purpose, 'Keep the books honest.');
var est = swapped.seats.filter(function (seat) { return seat.title === 'Estimator'; })[0];
assert.strictEqual(est.purpose, 'Price the work.');
assert.ok(est.activities.some(function (row) { return row.name === 'Site visits' && row.department === 'Operations'; }));
assert.ok(est.activities.some(function (row) { return row.name === 'Vendor calls' && row.department === 'Sales'; }));
assert.ok(est.activities.some(function (row) { return row.name === 'Benefits' && row.department === 'HR'; }));
assert.ok(est.activities.some(function (row) { return row.name === 'Passwords' && row.department === 'IT'; }));
assert.strictEqual(sc.companyRelation(keptBase, otherCo.company), 'different');

var withSystems = sc.parse({
  app: 'structure-company',
  version: 1,
  company: { id: 'c_sys', name: 'Harbor & Pine Remodeling' },
  roster: [{ id: 'p_casey', name: 'Casey Nguyen', role: 'Scheduler' }],
  activities: [{ id: 'act_sched', name: 'Scheduling', assignments: [{ personId: 'p_casey', role: 'owner', pct: 40 }] }],
  seats: [],
  tools: {
    systems: {
      software: [{ name: 'QuickBooks Online', decision: 'optimize', cost: '$90' }],
      sourceOfTruth: [{ type: 'Jobs and projects', lives: 'QuickBooks', who: 'Casey Nguyen', twice: 'no', owner: 'QuickBooks Online' }],
      roadmap: [{ task: 'Scheduling', path: 'buy', owner: 'Casey Nguyen', target: '2026-12-01' }],
      signOffs: [{ step: 1, done: true, by: 'Owner', date: '2026-11-30' }]
    },
    handbook: { state: 'NY' }
  }
});
assert.strictEqual(withSystems.source, 'company');
assert.strictEqual(withSystems.company.tools.systems.software[0].decision, 'optimize');
assert.strictEqual(withSystems.company.tools.systems.roadmap[0].owner, 'Casey Nguyen');
assert.strictEqual(withSystems.company.tools.handbook.state, 'NY');
assert.strictEqual(withSystems.company.activities[0].assignments[0].pct, 40);

var branded = sc.parse({
  app: 'structure-company',
  version: 1,
  company: {
    id: 'c1',
    name: 'Harbor & Pine',
    legalName: 'Harbor & Pine Remodeling LLC',
    address: '14 Pine Street',
    phone: '(207) 555-0148',
    email: 'jobs@harborpine.example',
    website: 'harborpine.example',
    logo: 'data:image/jpeg;base64,abc'
  },
  roster: [],
  activities: [],
  seats: []
});
assert.strictEqual(branded.company.company.legalName, 'Harbor & Pine Remodeling LLC');
assert.strictEqual(branded.company.company.logo, 'data:image/jpeg;base64,abc');
var head = sc.letterheadHtml(branded.company);
assert.ok(head.indexOf('Remodeling LLC') >= 0);
assert.ok(head.indexOf('Harbor &amp; Pine') >= 0);
assert.ok(head.indexOf('14 Pine Street') >= 0);
assert.ok(head.toLowerCase().indexOf('structure') === -1);
var dropped = sc.parse({
  app: 'structure-company',
  company: { name: 'X', logo: 'https://example.com/logo.png' },
  roster: []
});
assert.strictEqual(dropped.company.company.logo, '');

console.log('structure-company tests passed');
