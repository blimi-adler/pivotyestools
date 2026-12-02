/* Pure helpers for the Systems & AI Review tool.
   Kept out of the page so the recommendation rules can be tested
   without a browser. No client data lives here. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SystemsReview = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var ANALYSIS_LEN = 13;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var TIMELINE = [
    { what: "Ready check approved", offset: -14 },
    { what: "Materials ready", offset: -7 },
    { what: "Launch meeting", offset: 0 },
    { what: "Training sessions start", offset: 1 },
    { what: "Daily check-ins end", offset: 21 },
    { what: "Final review", offset: 21 }
  ];

  function text(value) {
    return String(value == null ? "" : value).trim();
  }

  function parseUsers(row) {
    row = row || {};
    var note = text(row.userNote);
    if (row.userCount != null && text(row.userCount) !== "") {
      var n = Number(row.userCount);
      if (isFinite(n) && n >= 0) {
        return { count: Math.round(n), note: note, known: true, many: false };
      }
    }
    var raw = text(row.users);
    if (!raw) return { count: null, note: note, known: false, many: false };
    if (/^(everyone|all|whole team|entire team|all staff|company-wide)$/i.test(raw)) {
      return { count: null, note: note || raw, known: false, many: true };
    }
    var match = raw.match(/^(\d+)\b\s*(.*)$/);
    if (match) {
      return {
        count: parseInt(match[1], 10),
        note: note || String(match[2] || "").replace(/^[,:\-]\s*/, ""),
        known: true,
        many: false
      };
    }
    return { count: null, note: note || raw, known: false, many: false };
  }

  /* Null means "we do not know". Callers must not treat that as 1 person. */
  function userCount(row) {
    var parsed = parseUsers(row);
    if (!parsed.known) return null;
    return parsed.count;
  }

  function healthMap(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    for (var i = 0; i < ANALYSIS_LEN; i++) {
      var value = raw["q" + i] != null ? raw["q" + i] : raw[i];
      if (value === "yes" || value === "no") out["q" + i] = value;
    }
    return out;
  }

  function setHealthAnswer(raw, index, value) {
    var next = healthMap(raw);
    var key = "q" + index;
    if (value === "yes" || value === "no") next[key] = value;
    else delete next[key];
    return next;
  }

  function toolHealth(raw) {
    var map = healthMap(raw);
    var yes = 0;
    var answered = 0;
    for (var i = 0; i < ANALYSIS_LEN; i++) {
      var value = map["q" + i];
      if (value === "yes" || value === "no") answered++;
      if (value === "yes") yes++;
    }
    return {
      answered: answered,
      yes: yes,
      pct: answered ? Math.round((yes / ANALYSIS_LEN) * 100) : null
    };
  }

  function sotOwnerOf(eng, name) {
    var rows = eng && eng.discover && eng.discover.sot ? eng.discover.sot : [];
    return rows.some(function (row) { return row && row.owner === name; });
  }

  function dupHolder(eng, name) {
    var rows = eng && eng.discover && eng.discover.sot ? eng.discover.sot : [];
    var needle = text(name).toLowerCase();
    return rows.filter(function (row) {
      return row && row.twice === "yes" && row.owner && row.owner !== name && text(row.lives).toLowerCase().indexOf(needle) !== -1;
    });
  }

  function recTool(eng, software) {
    software = software || {};
    var health = toolHealth(eng && eng.analysis && eng.analysis.tools ? eng.analysis.tools[software.id] : null);
    var dupes = dupHolder(eng, software.name);
    if (dupes.length) {
      return ["consolidate", "Duplicates " + dupes.map(function (row) { return text(row.type).toLowerCase(); }).join(", ") + " kept in " + dupes[0].owner];
    }
    if (!text(software.process)) return ["remove", "No process uses it"];
    if (software.works === "no" && (health.pct == null || health.pct < 50)) {
      return ["replace", "Not working" + (health.pct != null ? " and " + health.pct + "% healthy" : "")];
    }
    var users = userCount(software);
    if (users === 1 && !sotOwnerOf(eng, software.name)) return ["remove", "Only 1 person uses it"];
    if (!text(software.owner) && text(software.cost) && !sotOwnerOf(eng, software.name)) return ["remove", "Costs money with no owner"];
    if (software.works === "partly" || (health.pct != null && health.pct < 70)) {
      return ["optimize", health.pct != null ? ("Health " + health.pct + "%: fix the setup and how it is used") : "Partly working"];
    }
    return ["keep", health.pct != null ? ("Health " + health.pct + "%, has a process and users") : "Working; confirm with the 13 questions"];
  }

  function formatDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(value));
    if (!match) return "";
    var month = MONTHS[Number(match[2]) - 1];
    var day = Number(match[3]);
    if (!month || day < 1 || day > 31) return "";
    return month + " " + day + ", " + match[1];
  }

  function addDays(iso, days) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(iso));
    if (!match) return "";
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    date.setDate(date.getDate() + days);
    var month = String(date.getMonth() + 1);
    var day = String(date.getDate());
    if (month.length < 2) month = "0" + month;
    if (day.length < 2) day = "0" + day;
    return date.getFullYear() + "-" + month + "-" + day;
  }

  function standardTimeline(launchDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(launchDate))) return null;
    return TIMELINE.map(function (row) {
      return { date: addDays(launchDate, row.offset), what: row.what, who: "", done: false };
    });
  }

  function applyStandardTimeline(existing, launchDate) {
    var plan = standardTimeline(launchDate);
    if (!plan) {
      return { error: "Add a launch date first. The dates are counted from it.", rows: existing || [] };
    }
    var rows = (existing || []).map(function (row) {
      return {
        date: row.date || "",
        what: row.what || "",
        who: row.who || "",
        done: !!row.done
      };
    });
    plan.forEach(function (item) {
      var found = null;
      rows.forEach(function (row) { if (!found && row.what === item.what) found = row; });
      if (!found) rows.push(item);
      else if (!found.date) found.date = item.date;
    });
    return { error: "", rows: rows };
  }

  function formatCost(value) {
    var raw = text(value);
    if (!raw) return "";
    var match = raw.replace(/,/g, "").match(/^\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:\/\s*(?:mo|month))?$/i);
    if (!match) return "";
    var num = Number(match[1]);
    var shown = Math.round(num) === num ? String(num) : num.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return "$" + shown + "/month";
  }

  function costError(value) {
    var raw = text(value);
    if (!raw) return "";
    if (!formatCost(raw)) return "Enter a dollar amount, such as 90.";
    var amount = Number(String(formatCost(raw)).replace(/[^0-9.]/g, ""));
    if (amount > 100000) return "Enter a monthly cost up to 100000.";
    return "";
  }

  function isWholeNumber(value) {
    return /^\d+$/.test(text(value));
  }

  function wholeNumberError(value, min, max) {
    var raw = text(value);
    if (!raw) return "";
    var low = Number(min);
    var high = Number(max);
    if (!isWholeNumber(raw) || Number(raw) < low || Number(raw) > high) {
      return "Enter a whole number from " + low + " to " + high + ".";
    }
    return "";
  }

  function reviewNameKey(name) {
    return text(name)
      .replace(/&amp;/gi, "&")
      .replace(/\s*\(sample\)\s*$/i, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function signOffComplete(gate) {
    return !!(gate && gate.done && text(gate.by) && /^\d{4}-\d{2}-\d{2}$/.test(text(gate.date)));
  }

  function laterStepsLocked(gates) {
    return !signOffComplete(gates && gates[3]);
  }

  function isAiTool(name) {
    return /chat\s*gpt|openai|claude|github copilot|copilot|gemini|bard|perplexity|\bai\b/i.test(text(name));
  }

  function collectAiRisks(discover) {
    var rows = [];
    var seen = {};
    function add(tool, risk) {
      tool = text(tool);
      risk = text(risk);
      if (!tool && !risk) return;
      var key = (tool + "|" + risk).toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      rows.push({ tool: tool, risk: risk });
    }
    var list = discover && Array.isArray(discover.aiRisks) ? discover.aiRisks : [];
    list.forEach(function (row) { add(row && row.tool, row && row.risk); });
    var software = discover && Array.isArray(discover.software) ? discover.software : [];
    software.forEach(function (row) {
      if (row && text(row.issues) && isAiTool(row.name)) add(row.name, row.issues);
    });
    return rows;
  }

  function sotRows(rows) {
    return (rows || []).filter(function (row) {
      if (!row) return false;
      return text(row.lives) || text(row.who) || text(row.twice) || text(row.owner);
    });
  }

  function sotSourceLabel(owner) {
    if (owner === "__none") return "No tool yet";
    return text(owner);
  }

  function named(value) {
    var clean = text(value);
    if (!clean || /^\[[^\]]*\]$/.test(clean)) return "";
    return clean;
  }

  function blankBrand() {
    return { legalName: "", address: "", phone: "", email: "", website: "", logo: "" };
  }

  return {
    ANALYSIS_LEN: ANALYSIS_LEN,
    TIMELINE: TIMELINE,
    text: text,
    parseUsers: parseUsers,
    userCount: userCount,
    healthMap: healthMap,
    setHealthAnswer: setHealthAnswer,
    toolHealth: toolHealth,
    recTool: recTool,
    formatDate: formatDate,
    addDays: addDays,
    standardTimeline: standardTimeline,
    applyStandardTimeline: applyStandardTimeline,
    formatCost: formatCost,
    costError: costError,
    isWholeNumber: isWholeNumber,
    wholeNumberError: wholeNumberError,
    reviewNameKey: reviewNameKey,
    signOffComplete: signOffComplete,
    laterStepsLocked: laterStepsLocked,
    isAiTool: isAiTool,
    collectAiRisks: collectAiRisks,
    sotRows: sotRows,
    sotSourceLabel: sotSourceLabel,
    named: named,
    blankBrand: blankBrand
  };
});
