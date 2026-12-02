var assert = require("assert");
var sr = require("./systems-ai-review-logic.js");

function allYes() {
  var map = {};
  for (var i = 0; i < 13; i++) map["q" + i] = "yes";
  return map;
}

var healthy = {
  discover: { sot: [] },
  analysis: { tools: { gw: allYes() } }
};
var workspace = {
  id: "gw",
  name: "Google Workspace",
  process: "Email, calendar, files",
  users: "15",
  owner: "Ops manager",
  cost: "250",
  works: "yes"
};
var rec = sr.recTool(healthy, workspace);
assert.strictEqual(rec[0], "keep", "15 users at 100% health must not be Remove");
assert.ok(rec[1].indexOf("Only 1 person") === -1);

var office = Object.assign({}, workspace, { users: "2 office", userCount: "", userNote: "" });
assert.strictEqual(sr.userCount(office), 2);
assert.notStrictEqual(sr.recTool(healthy, office)[0], "remove");

var names = Object.assign({}, workspace, { users: "Office manager, owner", userCount: "", userNote: "" });
assert.strictEqual(sr.userCount(names), null);
assert.ok(sr.recTool(healthy, names)[1].indexOf("Only 1 person") === -1);

var everyone = Object.assign({}, workspace, { users: "Everyone", userCount: "", userNote: "" });
assert.strictEqual(sr.userCount(everyone), null);
assert.strictEqual(sr.recTool(healthy, everyone)[0], "keep");

var one = Object.assign({}, workspace, { users: "1", userCount: 1 });
assert.strictEqual(sr.recTool(healthy, one)[0], "remove");
assert.ok(sr.recTool(healthy, one)[1].indexOf("Only 1 person") !== -1);

var words = sr.parseUsers({ users: "fifteen" });
assert.strictEqual(words.known, false);
assert.strictEqual(sr.userCount({ users: "fifteen" }), null);
assert.strictEqual(sr.isWholeNumber("fifteen"), false);
assert.strictEqual(sr.isWholeNumber("abc"), false);
assert.strictEqual(sr.isWholeNumber("15"), true);
assert.ok(sr.costError("fifteen"));
assert.ok(sr.costError("abc"));
assert.ok(sr.costError("-5"));
assert.strictEqual(sr.costError("90"), "");
assert.strictEqual(sr.costError(""), "");
assert.ok(sr.costError("100001"));
assert.strictEqual(sr.wholeNumberError("", 1, 5000), "");
assert.strictEqual(sr.wholeNumberError("14", 1, 5000), "");
assert.ok(sr.wholeNumberError("0", 1, 5000));
assert.ok(sr.wholeNumberError("-5", 1, 5000));
assert.ok(sr.wholeNumberError("2.5", 1, 5000));
assert.ok(sr.wholeNumberError("99999", 1, 5000));
assert.ok(sr.wholeNumberError("abc", 0, 500));
assert.ok(sr.wholeNumberError("-3", 0, 500));
assert.ok(sr.wholeNumberError("1000", 0, 500));
assert.strictEqual(sr.wholeNumberError("15", 0, 500), "");
assert.strictEqual(sr.wholeNumberError("0", 0, 500), "");
assert.ok(sr.wholeNumberError("250", 0, 100));
assert.ok(sr.wholeNumberError("-5", 0, 100));
assert.strictEqual(sr.wholeNumberError("40", 0, 100), "");
assert.strictEqual(sr.reviewNameKey("Harbor & Pine Remodeling (sample)"), sr.reviewNameKey("Harbor & Pine Remodeling"));
assert.strictEqual(sr.reviewNameKey("  harbor and pine remodeling  "), sr.reviewNameKey("Harbor & Pine Remodeling"));
assert.strictEqual(sr.reviewNameKey("Northgate Roofing"), sr.reviewNameKey("northgate roofing"));
assert.notStrictEqual(sr.reviewNameKey("Harbor & Pine Remodeling (sample)"), sr.reviewNameKey("Northgate Roofing"));
assert.strictEqual(sr.formatCost("90"), "$90/month");
assert.strictEqual(sr.formatCost("$90"), "$90/month");
assert.strictEqual(sr.formatCost("$90/month"), "$90/month");
assert.strictEqual(sr.formatCost("fifteen"), "");

assert.strictEqual(sr.formatDate("2027-03-15"), "March 15, 2027");
assert.strictEqual(sr.formatDate("2027-03-01"), "March 1, 2027");
assert.notStrictEqual(sr.formatDate("2027-03-15"), "March 1, 2027");

var plan = sr.standardTimeline("2027-03-15");
assert.strictEqual(plan.length, 6);
assert.ok(plan.every(function (row) { return row.done === false && row.date; }));
var launchRow = plan.filter(function (row) { return row.what === "Launch meeting"; })[0];
assert.strictEqual(launchRow.date, "2027-03-15");
var ready = plan.filter(function (row) { return row.what === "Ready check approved"; })[0];
assert.strictEqual(ready.date, "2027-03-01");
assert.strictEqual(ready.done, false);

var seeded = sr.applyStandardTimeline([], "2027-03-15");
assert.strictEqual(seeded.error, "");
assert.strictEqual(seeded.rows[2].what, "Launch meeting");
assert.strictEqual(seeded.rows[2].date, "2027-03-15");
var missing = sr.applyStandardTimeline([], "");
assert.ok(missing.error);

var answers = sr.setHealthAnswer({}, 0, "no");
answers = sr.setHealthAnswer(answers, 1, "no");
assert.strictEqual(answers.q0, "no");
assert.strictEqual(answers.q1, "no");
assert.strictEqual(sr.toolHealth(answers).yes, 0);
assert.strictEqual(sr.toolHealth(answers).pct, 0);
var fromArray = sr.healthMap(["no", "yes"]);
assert.strictEqual(fromArray.q0, "no");
assert.strictEqual(fromArray.q1, "yes");
var flipped = sr.setHealthAnswer({ 0: "yes", 1: "yes" }, 0, "no");
assert.strictEqual(flipped.q0, "no");
assert.strictEqual(flipped.q1, "yes");

var risks = sr.collectAiRisks({
  aiRisks: [{ tool: "ChatGPT", risk: "customer data pasted" }],
  software: [{ name: "ChatGPT", issues: "customer data pasted" }, { name: "QuickBooks Online", issues: "Jobs not tagged" }]
});
assert.strictEqual(risks.length, 1);
assert.strictEqual(risks[0].tool, "ChatGPT");
assert.strictEqual(risks[0].risk, "customer data pasted");

var sot = sr.sotRows([
  { type: "Clients and contacts", lives: "QuickBooks", who: "Office manager", twice: "yes", owner: "QuickBooks Online" },
  { type: "Leads and estimates", lives: "", who: "Sales lead", twice: "no", owner: "" },
  { type: "Jobs and projects", lives: "", who: "", twice: "", owner: "" }
]);
assert.strictEqual(sot.length, 2);
assert.strictEqual(sr.sotSourceLabel("QuickBooks Online"), "QuickBooks Online");
assert.strictEqual(sr.sotSourceLabel("__none"), "No tool yet");
assert.strictEqual(sr.sotSourceLabel(""), "");

assert.strictEqual(sr.signOffComplete({ done: true, by: "", date: "2027-03-15" }), false);
assert.strictEqual(sr.signOffComplete({ done: true, by: "Dana Okonkwo", date: "" }), false);
assert.strictEqual(sr.signOffComplete({ done: true, by: "Dana Okonkwo", date: "2027-03-15" }), true);
assert.strictEqual(sr.laterStepsLocked({ 3: { done: true, by: "", date: "" } }), true);
assert.strictEqual(sr.laterStepsLocked({ 3: { done: true, by: "Dana Okonkwo", date: "2027-03-15" } }), false);

assert.strictEqual(sr.named("[Owner]"), "");
assert.strictEqual(sr.named("Dana Okonkwo"), "Dana Okonkwo");

console.log("systems-ai-review logic tests passed");
