/* Shared company file for the structure tools.
   Twin file: this copy must stay identical in structure-internal-tools and pivotyestools.
   Library version: 2026-12-14.10
   A browser opens and saves a JSON file. Nothing is uploaded.
   The owner pack and the team assessment are read here.
   Pay, private notes, and keep/coach/reassign/replace never enter the roster. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StructureCompany = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var APP = 'structure-company';
  var VERSION = 1;
  var LIB = '2026-12-14.10';
  var COMPANY_KEY = 'structure.company.v1';
  var ROSTER_KEYS = ['id', 'name', 'role', 'department', 'place', 'manager', 'startDate'];

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  function norm(value) {
    return text(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function slug(value) {
    return text(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'company';
  }

  function num(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    n = Math.round(n);
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  var FREQUENCIES = ['', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'as needed', 'per job/event'];
  var EDIT_MODES = ['consultant', 'both', 'client-review'];

  function mapSettings(raw) {
    raw = raw || {};
    var mode = text(raw.editMode);
    if (EDIT_MODES.indexOf(mode) < 0) mode = 'consultant';
    return { editMode: mode };
  }

  function mapItem(raw) {
    raw = raw || {};
    var level = Number(raw.level);
    if (level !== 1 && level !== 2 && level !== 3) level = 2;
    var frequency = text(raw.frequency || raw.freq);
    var frequencyLower = frequency.toLowerCase();
    if (FREQUENCIES.indexOf(frequencyLower) >= 0) frequency = frequencyLower;
    var type = '';
    if (level === 2) type = text(raw.type) === 'process' ? 'process' : 'standalone';
    var order = Number(raw.order);
    if (!isFinite(order)) order = 0;
    return {
      id: text(raw.id) || uid('item'),
      name: text(raw.name),
      level: level,
      parentId: level === 1 ? '' : text(raw.parentId),
      type: type,
      order: order,
      frequency: frequency,
      afterId: text(raw.afterId),
      ownerNote: text(raw.ownerNote),
      status: text(raw.status) === 'retired' ? 'retired' : 'active',
      templateKey: text(raw.templateKey),
      notes: text(raw.notes),
      assignments: copyAssignments(raw.assignments)
    };
  }

  function copyAssignments(list) {
    return (Array.isArray(list) ? list : []).map(function (row) {
      return {
        personId: text(row && row.personId),
        role: text(row && row.role) === 'helper' ? 'helper' : 'owner',
        pct: num(row && row.pct)
      };
    }).filter(function (row) { return row.personId; });
  }

  var FUNCTION_ALIASES = {
    'operations': 'Operations',
    'operations field': 'Operations',
    'field': 'Operations',
    'field operations': 'Operations',
    'pm': 'Operations',
    'purchasing': 'Operations',
    'general': 'Operations',
    'sales': 'Sales',
    'estimating': 'Sales',
    'marketing': 'Marketing',
    'finance': 'Finance',
    'hr': 'HR',
    'admin': 'HR',
    'admin hr': 'HR',
    'people': 'HR',
    'people hr': 'HR',
    'people management': 'HR',
    'people and management': 'HR',
    'it': 'IT',
    'leadership': 'Leadership'
  };
  var ACTIVITY_ALIASES = {
    'invoicing': 'send the invoice',
    'invoice': 'send the invoice',
    'invoice the job': 'send the invoice',
    'invoice the visit': 'send the invoice'
  };
  function canonicalFunction(name) {
    var key = norm(name);
    if (FUNCTION_ALIASES[key]) return FUNCTION_ALIASES[key];
    return text(name) || 'Operations';
  }
  function mappedDepartment(value) {
    var raw = text(value);
    if (!raw) return '';
    return canonicalFunction(raw);
  }
  function activityNameKey(name) {
    var key = norm(name);
    return ACTIVITY_ALIASES[key] || key;
  }

  function blankMap() {
    return { version: 1, items: [], settings: mapSettings({}) };
  }

  function seedMapFromActivities(activities) {
    var groups = [];
    var byName = {};
    (activities || []).forEach(function (act) {
      if (!act || !text(act.name)) return;
      var dept = canonicalFunction(text(act.department) || 'Operations');
      if (!byName[dept]) {
        byName[dept] = [];
        groups.push(dept);
      }
      byName[dept].push(act);
    });
    var items = [];
    groups.forEach(function (dept, index) {
      var fid = 'fn_' + slug(dept).replace(/-/g, '_');
      var n = 2;
      var ids = {};
      items.forEach(function (item) { ids[item.id] = true; });
      while (ids[fid]) fid = 'fn_' + slug(dept).replace(/-/g, '_') + '_' + (n++);
      items.push(mapItem({ id: fid, name: dept, level: 1, order: index, status: 'active' }));
      byName[dept].forEach(function (act, ai) {
        items.push(mapItem({
          id: act.id,
          name: act.name,
          level: 2,
          parentId: fid,
          type: 'standalone',
          order: ai,
          status: 'active',
          frequency: act.frequency || act.freq || '',
          assignments: act.assignments
        }));
      });
    });
    return items;
  }

  function legacyActivities(items, previous) {
    var prev = {};
    (previous || []).forEach(function (act) { if (act && act.id) prev[act.id] = act; });
    var byId = {};
    (items || []).forEach(function (item) { byId[item.id] = item; });
    var rows = [];
    (items || []).forEach(function (item) {
      if (item.level !== 2 || item.status === 'retired' || !item.name) return;
      var parent = byId[item.parentId];
      var old = prev[item.id];
      var assigns = (item.assignments && item.assignments.length) ? item.assignments : ((old && old.assignments) || []);
      rows.push(activity({
        id: item.id,
        name: item.name,
        department: parent ? canonicalFunction(parent.name) : (old && old.department) || '',
        frequency: item.frequency || (old && old.frequency) || '',
        assignments: assigns
      }));
    });
    return rows;
  }

  function normalizeMap(company, opts) {
    if (!company || typeof company !== 'object') return company;
    opts = opts || {};
    var raw = company.map && typeof company.map === 'object' ? company.map : {};
    var items = Array.isArray(raw.items) ? raw.items.map(mapItem).filter(function (item) { return item.id; }) : [];
    if (!items.length && (company.activities || []).length) items = seedMapFromActivities(company.activities);
    var seen = {};
    items = items.filter(function (item) {
      if (seen[item.id]) return false;
      seen[item.id] = true;
      return true;
    });
    if (opts.importActivities && items.length) {
      var have = {};
      items.forEach(function (item) { have[item.id] = true; });
      (company.activities || []).forEach(function (act) {
        if (!act || !act.id || !text(act.name)) return;
        var nameHit = null;
        items.forEach(function (item) {
          if (item.level !== 2 || activityNameKey(item.name) !== activityNameKey(act.name)) return;
          var parent = null;
          items.forEach(function (node) { if (node.id === item.parentId) parent = node; });
          var dept = parent ? canonicalFunction(parent.name) : '';
          if (dept === canonicalFunction(text(act.department) || '')) nameHit = item;
        });
        if (have[act.id] || nameHit) {
          var target = have[act.id] ? null : nameHit;
          items.forEach(function (item) { if (item.id === act.id) target = item; });
          if (!target) target = nameHit;
          if (target && act.assignments && act.assignments.length && !(target.assignments && target.assignments.length)) {
            target.assignments = copyAssignments(act.assignments);
          }
          have[act.id] = true;
          return;
        }
        var dept = canonicalFunction(text(act.department) || 'Operations');
        var parent = null;
        items.forEach(function (item) { if (item.level === 1 && canonicalFunction(item.name) === dept) parent = item; });
        if (!parent) {
          parent = mapItem({ id: 'fn_' + slug(dept).replace(/-/g, '_'), name: dept, level: 1, order: items.length, status: 'active' });
          items.push(parent);
          have[parent.id] = true;
        }
        items.push(mapItem({ id: act.id, name: act.name, level: 2, parentId: parent.id, type: 'standalone', order: 0, status: 'active', frequency: act.frequency || act.freq || '', assignments: act.assignments }));
        have[act.id] = true;
      });
    }
    items = canonicalizeFunctions(items);
    company.map = { version: 1, items: items, settings: mapSettings(raw.settings) };
    company.activities = legacyActivities(items, company.activities);
    company.tools = company.tools || {};
    if (!company.tools.activityMap || typeof company.tools.activityMap !== 'object') company.tools.activityMap = { byItem: {} };
    if (!company.tools.activityMap.byItem || typeof company.tools.activityMap.byItem !== 'object') company.tools.activityMap.byItem = {};
    return company;
  }

  function canonicalizeFunctions(items) {
    var keeper = {};
    var redirect = {};
    items.forEach(function (item) {
      if (item.level !== 1) return;
      item.name = canonicalFunction(item.name);
      if (!keeper[item.name]) keeper[item.name] = item;
      else redirect[item.id] = keeper[item.name].id;
    });
    items.forEach(function (item) {
      if (redirect[item.parentId]) item.parentId = redirect[item.parentId];
    });
    return items.filter(function (item) { return !redirect[item.id]; });
  }

  function findMapMatch(items, incoming) {
    var byId = null, byKey = null, byName = null;
    var nameKey = activityNameKey(incoming.name);
    items.forEach(function (item) {
      if (incoming.id && item.id === incoming.id) byId = item;
      if (!byKey && incoming.templateKey && item.templateKey && item.templateKey === incoming.templateKey) byKey = item;
      if (!byName && item.level === incoming.level && activityNameKey(item.name) === nameKey) byName = item;
    });
    return byId || byKey || byName;
  }

  function keepExtra(base, raw) {
    if (!raw || typeof raw !== 'object') return;
    var known = { app: 1, version: 1, exportedAt: 1, company: 1, roster: 1, activities: 1, seats: 1, map: 1, tools: 1, id: 1, companyName: 1, name: 1, people: 1, assessment: 1, sessions: 1, session: 1, employees: 1, sampleKey: 1 };
    Object.keys(raw).forEach(function (key) {
      if (!known[key] && raw[key] != null) base[key] = clone(raw[key]);
    });
  }

  function forgetCompany() {
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(COMPANY_KEY); } catch (e) {}
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem('structure.offerHandoff'); } catch (e) {}
    try { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('structure.systems.bannerOff'); } catch (e) {}
  }
  function watchVersion() {
    if (typeof fetch !== 'function' || typeof location === 'undefined' || location.protocol === 'file:') return;
    var params;
    try { params = new URLSearchParams(location.search); } catch (e) { return; }
    fetch('version.json', { cache: 'no-store' }).then(function (res) {
      if (!res || !res.ok) return null;
      return res.json();
    }).then(function (data) {
      var remote = data && data.version;
      if (!remote || remote === LIB || params.get('fresh') === remote) return;
      params.set('fresh', remote);
      location.replace(location.pathname + '?' + params.toString() + location.hash);
    }).catch(function () {});
  }
  function touchCompany(company) {
    if (!company) return;
    company.updatedAt = new Date().toISOString();
  }
  function rememberCompany(company) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(COMPANY_KEY, JSON.stringify(company)); } catch (e) {}
  }
  function recallCompany() {
    try {
      if (typeof localStorage === 'undefined') return null;
      var raw = localStorage.getItem(COMPANY_KEY);
      if (!raw) return null;
      return parse(raw).company;
    } catch (e) { return null; }
  }

  function fileLabel(source) {
    if (source === 'assessment') return 'a team assessment';
    if (source === 'company') return 'a company file';
    if (source === 'owner-pack') return 'an owner pack';
    if (source === 'roles') return 'an open-seat list';
    if (source === 'performance') return 'a performance review';
    return 'a file';
  }

  function describeFile(current, parsed) {
    var incoming = parsed.company;
    var items = (current && current.map && current.map.items) || [];
    var adds = [], updates = [];
    (incoming.map.items || []).forEach(function (raw) {
      if (!raw || raw.level === 1 || !text(raw.name)) return;
      var match = findMapMatch(items, raw);
      if (match) updates.push(raw.name);
      else adds.push(raw.name);
    });
    return { source: parsed.source, label: fileLabel(parsed.source), adds: adds, updates: updates };
  }

  function applyFile(current, parsed, mode) {
    if (mode !== 'merge' || !current || !current.map || !(current.map.items || []).length) {
      var replaced = clone(parsed.company);
      keepExtra(replaced, parsed.company);
      replaced.app = APP;
      replaced.version = VERSION;
      return normalizeMap(replaced, { importActivities: true });
    }
    var next = clone(current);
    var incoming = parsed.company;
    if (incoming.company && incoming.company.name) next.company.name = incoming.company.name;
    next.roster = mergeRoster(next.roster, incoming.roster);
    if ((incoming.seats || []).length) next.seats = incoming.seats;
    next.tools = Object.assign({}, next.tools || {}, incoming.tools || {});
    var items = next.map.items;
    (incoming.map.items || []).forEach(function (raw) {
      var inc = mapItem(raw);
      if (!inc.name) return;
      if (inc.level === 1) inc.name = canonicalFunction(inc.name);
      var match = findMapMatch(items, inc);
      if (match) {
        if (inc.assignments && inc.assignments.length) match.assignments = inc.assignments;
        if (inc.notes && !match.notes) match.notes = inc.notes;
        if (inc.frequency && !match.frequency) match.frequency = inc.frequency;
        if (inc.type === 'process') match.type = 'process';
        if (inc.level === 1) match.name = canonicalFunction(match.name);
        return;
      }
      if (inc.level === 1) return;
      if (inc.level === 2) {
        var parentName = 'Operations';
        (incoming.map.items || []).forEach(function (row) { if (row && row.id === inc.parentId) parentName = canonicalFunction(row.name); });
        var parent = null;
        items.forEach(function (item) { if (!parent && item.level === 1 && canonicalFunction(item.name) === parentName) parent = item; });
        if (!parent) {
          parent = mapItem({ id: 'fn_' + slug(parentName).replace(/-/g, '_'), name: parentName, level: 1, order: items.length, status: 'active' });
          items.push(parent);
        }
        inc.parentId = parent.id;
        items.push(inc);
        return;
      }
      var parentRaw = null;
      (incoming.map.items || []).forEach(function (row) { if (row && row.id === inc.parentId) parentRaw = row; });
      var parentMatch = parentRaw ? findMapMatch(items, parentRaw) : null;
      if (parentMatch) {
        inc.parentId = parentMatch.id;
        items.push(inc);
      }
    });
    next.app = APP;
    next.version = VERSION;
    return normalizeMap(next, { importActivities: true });
  }

  function validateMap(items) {
    var errors = [];
    var warnings = [];
    var byId = {};
    (items || []).forEach(function (item) { byId[item.id] = item; });
    (items || []).forEach(function (item) {
      if (!item.name) errors.push('An item needs a name.');
      var label = item.name || 'An item';
      if (item.level === 1) {
        if (item.parentId) errors.push(label + ' is a function, so it should not sit under another item.');
      } else {
        var parent = byId[item.parentId];
        if (!parent) errors.push(label + ' needs a parent one level up.');
        else if (parent.level !== item.level - 1) errors.push(label + ' is under ' + (parent.name || 'an item') + ', which is not one level up.');
      }
      if (item.afterId && !byId[item.afterId]) errors.push(label + ' comes after an item that is not on the map.');
      if (item.afterId === item.id) errors.push(label + ' cannot come after itself.');
      var startsProcess = item.level === 3 && parent && parent.type === 'process' && !item.afterId;
      if (item.level > 1 && !item.frequency && !item.afterId && item.type !== 'process' && !startsProcess) warnings.push(label + ' has no frequency and does not come after another item.');
      if (item.afterId) {
        var seen = {};
        var cur = item;
        while (cur && cur.afterId) {
          if (seen[cur.id]) {
            errors.push('Comes-after links loop, including ' + label + '.');
            break;
          }
          seen[cur.id] = true;
          cur = byId[cur.afterId];
        }
      }
    });
    return { errors: errors, warnings: warnings };
  }

  function blank() {
    return {
      app: APP,
      version: VERSION,
      exportedAt: '',
      company: {
        id: uid('c'),
        name: '',
        legalName: '',
        address: '',
        phone: '',
        email: '',
        website: '',
        logo: ''
      },
      roster: [],
      activities: [],
      seats: [],
      map: blankMap(),
      tools: { activityMap: { byItem: {} } }
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function person(raw) {
    raw = raw || {};
    var out = {};
    ROSTER_KEYS.forEach(function (key) { out[key] = text(raw[key]); });
    if (!out.id) out.id = uid('p');
    var place = norm(out.place);
    out.place = place === 'field' || place === 'office' ? place : '';
    out.purpose = text(raw.purpose || raw.rolePurpose);
    return out;
  }

  function fileStamp() {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(new Date());
      function part(type) {
        var found = null;
        parts.forEach(function (item) { if (item.type === type) found = item.value; });
        return found || '00';
      }
      return part('year') + '-' + part('month') + '-' + part('day') + '-' + part('hour') + part('minute');
    } catch (e) {
      return new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
    }
  }

  function datedFileName(name, kind) {
    var label = text(kind) || 'file';
    return slug(name) + '-' + label + '-' + fileStamp() + '.json';
  }

  function companyFileName(company) {
    var name = company && company.company ? company.company.name : '';
    return datedFileName(name, 'company');
  }

  function assignmentFrom(row) {
    row = row || {};
    var personName = text(row.personName || row.ownerName || row.owner || (typeof row.person === 'string' ? row.person : '') || row.name);
    var personId = text(row.personId || row.ownerId || (row.person && row.person.id));
    if (!personId && personName) personId = personName;
    if (!personId) return null;
    var roleRaw = text(row.role);
    return {
      personId: personId,
      role: roleRaw === 'helper' ? 'helper' : 'owner',
      pct: num(row.pct)
    };
  }
  function activity(raw) {
    raw = raw || {};
    var assignments = Array.isArray(raw.assignments) ? raw.assignments : [];
    var rows = assignments.map(assignmentFrom).filter(Boolean);
    if (!rows.length) {
      var owners = [];
      if (Array.isArray(raw.owners)) owners = raw.owners.slice();
      else if (Array.isArray(raw.ownerIds)) owners = raw.ownerIds.slice();
      if (raw.ownerId || raw.personId || raw.owner || raw.personName) owners.unshift({ personId: raw.ownerId || raw.personId, personName: raw.owner || raw.personName, role: 'owner', pct: raw.pct });
      rows = owners.map(function (item) {
        return assignmentFrom(typeof item === 'string' ? { personName: item, role: 'owner' } : item);
      }).filter(Boolean);
    }
    return {
      id: text(raw.id) || uid('act'),
      name: text(raw.name || raw.title),
      department: text(raw.department),
      frequency: text(raw.frequency || raw.freq),
      assignments: rows
    };
  }

  function seat(raw) {
    raw = raw || {};
    var activities = Array.isArray(raw.activities) ? raw.activities : [];
    var personId = text(raw.personId);
    return {
      id: text(raw.id) || uid('seat'),
      title: text(raw.title) || 'Open seat',
      open: raw.open == null ? !personId : !!raw.open,
      personId: personId,
      purpose: text(raw.purpose || raw.rolePurpose),
      department: mappedDepartment(raw.department),
      activities: activities.map(function (row) {
        return {
          name: text(row && row.name),
          pct: num(row && row.pct),
          department: mappedDepartment(row && (row.department || row.function)),
          frequency: text(row && (row.frequency || row.freq))
        };
      }).filter(function (row) { return row.name; })
    };
  }

  function toolsOf(raw) {
    var src = raw && typeof raw.tools === 'object' && raw.tools ? raw.tools : {};
    var out = {};
    Object.keys(src).forEach(function (key) {
      if (src[key] && typeof src[key] === 'object') out[key] = clone(src[key]);
    });
    return out;
  }

  var BRAND_KEYS = ['legalName', 'address', 'phone', 'email', 'website', 'logo'];
  var activeCompany = null;

  function readBrand(company) {
    var brand = { legalName: '', address: '', phone: '', email: '', website: '', logo: '' };
    BRAND_KEYS.forEach(function (key) {
      var value = text(company && company[key]);
      if (key === 'logo') {
        if (value.indexOf('data:image/') !== 0 || value.length > 200000) value = '';
      }
      brand[key] = value;
    });
    return brand;
  }

  function applyBrand(target, brand) {
    BRAND_KEYS.forEach(function (key) { target[key] = (brand && brand[key]) || ''; });
  }

  function companyFrom(raw, roster, activities, seats, tools) {
    var base = blank();
    var company = raw && raw.company && typeof raw.company === 'object' ? raw.company : {};
    base.company.id = text(company.id || raw && raw.id) || base.company.id;
    base.company.name = text(company.name || raw && (raw.companyName || raw.name));
    applyBrand(base.company, readBrand(company));
    var formers = [];
    (Array.isArray(company.formerNames) ? company.formerNames : []).forEach(function (name) {
      var value = text(name);
      if (value && formers.indexOf(value) < 0) formers.push(value);
    });
    base.company.formerNames = formers;
    base.roster = (roster || []).map(person);
    base.activities = (activities || []).map(activity).filter(function (row) { return row.name; });
    base.seats = (seats || []).map(seat);
    base.tools = tools || {};
    base.map = raw && raw.map && typeof raw.map === 'object' ? raw.map : blankMap();
    base.exportedAt = text(raw && raw.exportedAt);
    keepExtra(base, raw);
    return normalizeMap(base, { importActivities: true });
  }

  function assessmentOf(data) {
    if (data && data.assessment && (data.assessment.people || data.assessment.activities || data.assessment.companyName)) return data.assessment;
    if (data && (data.people || data.activities) && (data.companyName != null || data.app === 'structure-team-assessment')) return data;
    return null;
  }

  function seatsFromAssessment(assessment) {
    var future = assessment.future || {};
    var seats = Array.isArray(future.seats) ? future.seats : [];
    var moves = Array.isArray(future.moves) ? future.moves : [];
    var activities = listedActivities(assessment);
    return seats.map(function (row) {
      var items = [];
      moves.forEach(function (move) {
        if (!move || move.seatId !== row.id) return;
        var act = null;
        activities.forEach(function (item) { if (item && item.id === move.activityId) act = item; });
        if (!act) return;
        items.push({ name: act.name || '', pct: move.pct || 0, department: text(act.department), frequency: text(act.frequency || act.freq) });
      });
      return {
        id: row.id,
        title: row.title || '',
        open: !text(row.personId),
        personId: text(row.personId),
        purpose: text(row.purpose || row.rolePurpose),
        department: text(row.department),
        activities: items
      };
    });
  }

  function listedActivities(source) {
    source = source || {};
    if (Array.isArray(source.activities) && source.activities.length) return source.activities;
    if (Array.isArray(source.work) && source.work.length) return source.work;
    if (Array.isArray(source.tasks) && source.tasks.length) return source.tasks;
    if (source.map && Array.isArray(source.map.items)) {
      return source.map.items.filter(function (item) { return item && item.name && item.level !== 1; });
    }
    return source.activities || [];
  }
  function fromAssessment(data) {
    var assessment = assessmentOf(data);
    if (!assessment) return null;
    return companyFrom(
      { id: assessment.id, companyName: assessment.companyName, exportedAt: data.exportedAt, map: assessment.map },
      assessment.people || assessment.roster || [],
      listedActivities(assessment),
      seatsFromAssessment(assessment),
      {}
    );
  }

  function sessionsOf(data) {
    if (data && Array.isArray(data.sessions)) return data.sessions;
    if (data && data.session && Array.isArray(data.session.employees)) return [data.session];
    if (data && Array.isArray(data.employees)) return [data];
    return [];
  }

  function fromPerformance(data) {
    var sessions = sessionsOf(data);
    if (!sessions.length) return null;
    var roster = [];
    sessions.forEach(function (session) {
      (session.employees || []).forEach(function (emp) {
        if (!emp || typeof emp !== 'object') return;
        var fields = emp.fields || {};
        roster.push({
          id: text(emp.companyPersonId || emp.personId),
          name: text(fields.empName || emp.name),
          role: text(fields.jobTitle || emp.role),
          department: text(fields.dept || fields.department || emp.department)
        });
      });
    });
    return companyFrom({ exportedAt: data.exportedAt }, roster, [], [], {});
  }

  function parse(input) {
    var data = input;
    if (typeof input === 'string') data = JSON.parse(input);
    if (!data || typeof data !== 'object') throw new Error('That file is empty.');

    if (data.app === 'structure-owner-pack') {
      return {
        source: 'owner-pack',
        company: companyFrom(data, data.roster, listedActivities(data), data.seats, {})
      };
    }
    if (data.app === 'structure-team-assessment' || (!data.app && assessmentOf(data))) {
      var fromFile = fromAssessment(data);
      if (!fromFile) throw new Error('That assessment has no people or activities to bring in.');
      return { source: 'assessment', company: fromFile };
    }
    if (data.app === 'structure-team-assessment-roles') {
      return {
        source: 'roles',
        company: companyFrom(
          { companyName: data.companyName, exportedAt: data.exportedAt },
          [],
          [],
          data.seats || [],
          {}
        )
      };
    }
    if (data.app === 'structure-performance-evaluation') {
      var review = fromPerformance(data);
      if (!review) throw new Error('That review has no people to bring in.');
      return { source: 'performance', company: review };
    }
    if (data.app === APP || (data.company && Array.isArray(data.roster))) {
      return {
        source: 'company',
        company: companyFrom(data, data.roster, data.activities, data.seats, toolsOf(data))
      };
    }
    throw new Error('This page does not recognize that file. Use a company file, an owner pack, a team assessment, an open-seat list, or a performance review.');
  }

  function samePerson(a, b) {
    if (a.id && b.id && a.id === b.id) return true;
    var left = norm(a.name);
    return !!left && left === norm(b.name);
  }

  function mergeRoster(current, incoming) {
    var next = (current || []).map(person);
    (incoming || []).forEach(function (raw) {
      var row = person(raw);
      if (!row.name && !row.role) return;
      var found = null;
      next.forEach(function (item) { if (!found && samePerson(item, row)) found = item; });
      if (!found) {
        next.push(row);
        return;
      }
      ROSTER_KEYS.forEach(function (key) {
        if (key === 'id') return;
        if (row[key]) found[key] = row[key];
      });
      if (row.id && found.id.indexOf('p_') === 0 && row.id.indexOf('p_') !== 0) found.id = row.id;
      if (!found.id) found.id = row.id;
    });
    return next;
  }

  function knownNames(company) {
    var names = [];
    function add(value) {
      var key = norm(value);
      if (key && names.indexOf(key) < 0) names.push(key);
    }
    if (!company) return names;
    add(company.name);
    (company.formerNames || []).forEach(add);
    return names;
  }
  function namesClose(a, b) {
    var left = norm(a);
    var right = norm(b);
    if (!left || !right) return false;
    if (left === right) return true;
    if (left.length >= 4 && right.length >= 4 && (left.indexOf(right) >= 0 || right.indexOf(left) >= 0)) return true;
    return false;
  }
  function namesKnown(current, incoming) {
    var left = knownNames(current && current.company);
    var right = knownNames(incoming && incoming.company);
    for (var i = 0; i < left.length; i++) {
      if (right.indexOf(left[i]) >= 0) return true;
    }
    return false;
  }
  function namesAreClose(current, incoming) {
    if (namesKnown(current, incoming)) return true;
    var leftName = current && current.company && current.company.name;
    var rightName = incoming && incoming.company && incoming.company.name;
    if (namesClose(leftName, rightName)) return true;
    var formers = (current && current.company && current.company.formerNames) || [];
    for (var i = 0; i < formers.length; i++) {
      if (namesClose(formers[i], rightName)) return true;
    }
    return false;
  }
  function companyRelation(current, incoming) {
    if (!current || !current.company) return 'different';
    var loaded = !!(text(current.company.name) || text(current.company.id) || (current.roster && current.roster.length));
    if (!loaded) return 'different';
    incoming = incoming || {};
    var incomingCompany = incoming.company || incoming;
    var leftId = text(current.company.id);
    var rightId = text(incomingCompany.id);
    var idMatch = !!(leftId && rightId && leftId === rightId);
    var idConflict = !!(leftId && rightId && leftId !== rightId);
    var known = namesKnown(current, { company: incomingCompany });
    var close = namesAreClose(current, { company: incomingCompany });
    if (idMatch && known) return 'same';
    if (idConflict && !close) return 'different';
    if (!idMatch && !idConflict && !close) return 'different';
    return 'ask';
  }
  function contentSignature(state) {
    if (!state) return '';
    var company = state.company || {};
    return JSON.stringify({
      name: company.name || '',
      legalName: company.legalName || '',
      address: company.address || '',
      phone: company.phone || '',
      email: company.email || '',
      website: company.website || '',
      logo: company.logo || '',
      tools: state.tools || {}
    });
  }
  function fileIsOlder(current, incoming) {
    if (!current || !current.company) return false;
    var loaded = !!(text(current.company.name) || text(current.company.id) || (current.roster && current.roster.length));
    if (!loaded) return false;
    var browserTime = Date.parse(current.updatedAt || '') || 0;
    var fileTime = Date.parse((incoming && (incoming.updatedAt || incoming.exportedAt)) || '') || 0;
    if (!browserTime || !fileTime) return true;
    if (fileTime < browserTime) return true;
    if (fileTime === browserTime && contentSignature(current) !== contentSignature(incoming)) return true;
    return false;
  }

  function mergeToolWork(fileTools, browserTools) {
    var out = clone(fileTools || {});
    var browser = browserTools || {};
    Object.keys(browser).forEach(function (key) {
      if (!out[key]) {
        out[key] = clone(browser[key]);
        return;
      }
      var fileBook = out[key];
      var browserBook = browser[key];
      if (!fileBook || !browserBook || typeof fileBook !== 'object' || typeof browserBook !== 'object') return;
      if (!fileBook.people && !browserBook.people) return;
      var people = clone(fileBook.people || {});
      Object.keys(browserBook.people || {}).forEach(function (id) {
        if (!people[id]) people[id] = clone(browserBook.people[id]);
      });
      out[key] = clone(fileBook);
      out[key].people = people;
    });
    return out;
  }

  function applyIncoming(current, parsed, mode) {
    var incoming = parsed.company;
    var replace = parsed.source === 'company' || parsed.source === 'owner-pack' || parsed.source === 'assessment';
    if (replace) {
      var fresh = clone(incoming);
      fresh.app = APP;
      fresh.version = VERSION;
      var relation = mode || companyRelation(current, incoming);
      if (current && relation === 'same') {
        BRAND_KEYS.forEach(function (key) {
          if (!text(fresh.company && fresh.company[key]) && text(current.company && current.company[key])) {
            fresh.company[key] = current.company[key];
          }
        });
        fresh.tools = mergeToolWork(fresh.tools, current.tools);
        var formers = (current.company.formerNames || []).slice();
        if (text(current.company.name) && norm(current.company.name) !== norm(fresh.company.name) && formers.indexOf(current.company.name) < 0) {
          formers.push(current.company.name);
        }
        (fresh.company.formerNames || []).forEach(function (name) {
          if (formers.indexOf(name) < 0) formers.push(name);
        });
        if (formers.length) fresh.company.formerNames = formers;
        if ((Date.parse(current.updatedAt || '') || 0) > (Date.parse(fresh.updatedAt || fresh.exportedAt || '') || 0)) {
          fresh.updatedAt = current.updatedAt;
        }
      }
      return normalizeMap(fresh, { importActivities: true });
    }
    var next = current ? clone(current) : blank();
    if (!next.company) next.company = { id: uid('c'), name: '' };
    if (incoming.company.name) next.company.name = incoming.company.name;
    if (incoming.company.id && parsed.source !== 'roles' && parsed.source !== 'performance') next.company.id = incoming.company.id;
    if (incoming.roster.length) next.roster = mergeRoster(next.roster, incoming.roster);
    if (parsed.source === 'roles') next.seats = incoming.seats;
    next.app = APP;
    next.version = VERSION;
    return normalizeMap(next, { importActivities: true });
  }

  function personById(company, personId) {
    var found = null;
    (company.roster || []).forEach(function (row) { if (row && row.id === personId) found = row; });
    return found;
  }
  function sameLabel(a, b) {
    var left = norm(a);
    return !!left && left === norm(b);
  }
  function assignmentHits(row, personId, who) {
    if (!row) return false;
    if (row.personId && (row.personId === personId || (who && row.personId === who.id))) return true;
    if (who && who.name && (sameLabel(row.personId, who.name))) return true;
    return false;
  }
  function activitiesForPerson(company, personId) {
    company = company || {};
    var who = personById(company, personId);
    var rows = [];
    var seen = {};
    function add(name, department, role, pct, freq) {
      var key = norm(name) + '\n' + norm(department);
      if (!norm(name) || seen[key]) return;
      seen[key] = true;
      rows.push({
        name: text(name),
        department: text(department),
        role: role === 'helper' ? 'helper' : 'owner',
        pct: pct || 0,
        freq: text(freq)
      });
    }
    (company.activities || []).forEach(function (act) {
      if (!act || !act.name) return;
      var hit = null;
      (act.assignments || []).forEach(function (row) { if (assignmentHits(row, personId, who)) hit = row; });
      if (hit) add(act.name, act.department, hit.role, hit.pct, act.frequency || act.freq);
    });
    return rows;
  }

  function openSeats(company) {
    return (company.seats || []).filter(function (row) { return row.open || !row.personId; });
  }

  function recommendPay(input) {
    input = input || {};
    var current = Number(input.current);
    var proposed = Number(input.proposed);
    var low = Number(input.low);
    var high = Number(input.high);
    if (!isFinite(current) || current < 0) current = 0;
    if (!isFinite(proposed)) proposed = 0;
    if (!isFinite(low)) low = 0;
    if (!isFinite(high)) high = 0;
    var pct = current > 0 ? Math.round(((proposed - current) / current) * 100) : null;
    var band = 'unknown';
    if (low || high) {
      if (high && proposed > high) band = 'above';
      else if (low && proposed < low) band = 'below';
      else band = 'in';
    }
    var performance = input.performance || 'unknown';
    var answer = 'Not yet';
    var detail = 'Add the number they asked for, the range you are using, and a read on performance.';
    if (!proposed) {
      answer = 'Not yet';
      detail = 'Enter the pay you are considering. The answer sits under the numbers.';
    } else if (performance === 'below') {
      answer = 'No';
      detail = 'Performance does not meet the role. Settle that before you talk about pay.';
    } else if (performance === 'unknown') {
      answer = 'Not yet';
      detail = 'You do not have a performance read yet. Do not decide pay from the ask alone.';
    } else if (performance === 'mixed') {
      if (band === 'above' || (pct != null && pct > 3)) {
        answer = 'No';
        detail = 'Performance is inconsistent. A raise, or a number above the range you entered, waits until the work is consistent.';
      } else {
        answer = 'Hold';
        detail = 'Performance is inconsistent. Keep pay where it is, and name what has to change before you revisit it.';
      }
    } else if (band === 'unknown') {
      answer = 'Not yet';
      detail = 'Enter the low and the high of the range you are using. This page does not look up market data.';
    } else if (band === 'above') {
      answer = 'Not at this number';
      detail = 'The work supports more pay, but this number is above the range you entered. Use a number inside the range, or write down why this role is an exception.';
    } else if (input.kind === 'role-change') {
      answer = 'Yes';
      detail = 'The new role is real and the number is inside the range you entered. Say yes, and write the new responsibilities down with the offer.';
    } else if (band === 'below') {
      answer = 'Yes';
      detail = 'The number is under the range you entered, and performance meets the role. You can say yes. You do not have to go higher.';
    } else {
      answer = 'Yes';
      detail = 'Performance meets the role and the number is inside the range you entered. Say yes.';
    }
    return { answer: answer, detail: detail, pct: pct, band: band };
  }

  function sourceNote(source, company) {
    var count = company.roster.length;
    var people = count === 1 ? '1 person' : count + ' people';
    if (source === 'owner-pack') return 'Opened the owner pack. ' + people + '. Pay, private notes, and the keep or replace call are not in this file.';
    if (source === 'assessment') return 'Opened the team assessment. ' + people + '. Pay, private notes, and the keep or replace call were left out.';
    if (source === 'roles') return 'Opened the open-seat list. ' + (company.seats.length === 1 ? '1 seat.' : company.seats.length + ' seats.');
    if (source === 'performance') return 'Opened the review roster. ' + people + '. Scores and pay stayed in the review file.';
    return 'Opened the company file. ' + people + '.';
  }

  function escapeHtml(value) {
    return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function companyRecord(input) {
    if (input && input.company && typeof input.company === 'object' && (input.app || input.roster || input.company.legalName != null || input.company.logo != null || input.company.name != null)) {
      if (input.roster || input.app) return input.company;
    }
    if (input && (input.legalName != null || input.logo != null || input.address != null)) return input;
    return activeCompany || blank().company;
  }

  function letterheadHtml(input) {
    var company = companyRecord(input);
    var name = text(company.legalName) || text(company.name);
    var bits = [company.address, company.phone, company.email, company.website].map(text).filter(Boolean);
    var logo = text(company.logo);
    var img = logo.indexOf('data:image/') === 0
      ? '<img src="' + logo + '" alt="" style="display:block;max-height:56px;max-width:200px;width:auto;margin:0 0 8px">'
      : '';
    if (!name && !img && !bits.length) return '';
    return '<div class="sc-letterhead" style="margin:0 0 22px;padding:0 0 12px;border-bottom:2px solid #292D30">'
      + img
      + (name ? '<div style="font-size:18px;font-weight:600;letter-spacing:-0.02em;color:#292D30">' + escapeHtml(name) + '</div>' : '')
      + (bits.length ? '<div style="margin-top:4px;font-size:12px;color:#6B6560">' + escapeHtml(bits.join(' · ')) + '</div>' : '')
      + '</div>';
  }

  function downscaleLogo(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || '')) {
        reject(new Error('Use a PNG or JPG logo.'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read that image.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Could not read that image.')); };
        img.onload = function () {
          var max = 480;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var quality = 0.72;
          var url = canvas.toDataURL('image/jpeg', quality);
          while (url.length > 140000 && quality > 0.4) {
            quality = Math.round((quality - 0.08) * 100) / 100;
            url = canvas.toDataURL('image/jpeg', quality);
          }
          if (url.length > 200000) {
            reject(new Error('That logo is still too large. Use a simpler image.'));
            return;
          }
          resolve(url);
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function download(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  function css() {
    return [
      '.sc-sticky{position:sticky;top:0;z-index:40;background:#F6F1E8}',
      '.sc-bar{position:relative;z-index:1;display:flex;align-items:center;gap:12px;min-height:64px;padding:10px 22px;background:rgba(246,241,232,.94);backdrop-filter:blur(12px);border-bottom:1px solid #E3D9CA;font-family:"DM Sans",Arial,sans-serif;color:#292D30}',
      '.sc-mark{height:22px;width:auto;display:block}',
      '.sc-tool{font-size:14px;font-weight:600;letter-spacing:-0.01em;white-space:nowrap}',
      '.sc-spacer{flex:1}',
      '.sc-company{display:flex;align-items:center;gap:8px;min-width:0}',
      '.sc-company span{font-size:13px;font-weight:500;color:#6B6560}',
      '.sc-company input{width:min(240px,28vw);border:1px solid #E3D9CA;background:#fff;border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;color:#292D30}',
      '.sc-company input:focus{outline:2px solid #292D30;outline-offset:1px}',
      '.sc-btn{border:1px solid #DDD5C6;background:#fff;color:#292D30;border-radius:999px;padding:8px 14px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}',
      '.sc-btn:hover{border-color:#292D30}',
      '.sc-btn.primary{background:#A33A32;border-color:#A33A32;color:#fff}',
      '.sc-btn.primary:hover{background:#8E322B}',
      '.sc-sub{display:none;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 22px 12px;background:#F6F1E8;border-bottom:1px solid #E3D9CA;font-family:"DM Sans",Arial,sans-serif}',
      '.sc-sub.on{display:flex}',
      '.sc-empty{display:none;max-width:760px;margin:16px auto 0;padding:0 22px;font-family:"DM Sans",Arial,sans-serif;font-size:15px;line-height:1.5;color:#292D30}',
      '.sc-empty.on{display:block}',
      '.sc-msg{flex:1;min-width:220px;margin:0;font-size:13px;line-height:1.45;color:#6B6560}',
      '.sc-pick{display:flex;align-items:center;gap:8px}',
      '.sc-pick select{border:1px solid #E3D9CA;background:#fff;border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;color:#292D30;max-width:320px}',
      '.sc-brand{display:none;gap:12px;align-items:end;flex-wrap:wrap;padding:12px 22px 14px;background:#fff;border-bottom:1px solid #E3D9CA;font-family:"DM Sans",Arial,sans-serif}',
      '.sc-brand.on{display:flex}',
      '.sc-brand label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:500;color:#6B6560;min-width:140px;flex:1}',
      '.sc-brand input[type=text],.sc-brand input[type=email]{border:1px solid #E3D9CA;border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;color:#292D30}',
      '.sc-logo-col{display:flex;align-items:center;gap:8px}',
      '.sc-logo-col img{height:36px;width:auto;max-width:88px;object-fit:contain;background:#F6F1E8;border:1px solid #E3D9CA;border-radius:8px}',
      '.sc-brand-note{flex-basis:100%;margin:0;font-size:12px;color:#6B6560}',
      '.sc-loaded-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:0 22px 10px;background:#F6F1E8;font-family:"DM Sans",Arial,sans-serif;font-size:13px;color:#6B6560}',
      'body.sc-ready .site-header{display:none}',
      '@media(max-width:900px){.sc-sticky{position:static}.sc-bar{flex-wrap:wrap;min-height:0;padding:8px 12px;gap:8px}.sc-tool{font-size:13px}.sc-btn{padding:6px 10px;font-size:12px}.sc-company input{width:120px;padding:6px 8px}}',
      '.sc-ask{position:fixed;inset:0;z-index:80;background:rgba(41,45,48,.35);display:flex;align-items:center;justify-content:center;padding:24px}',
      '.sc-ask-card{background:#fff;color:#292D30;max-width:440px;width:100%;border-radius:16px;padding:22px;box-shadow:0 16px 40px rgba(41,45,48,.18)}',
      '.sc-ask-card p{margin:0 0 16px;font-size:15px;line-height:1.5}',
      '.sc-ask-card .sc-ask-actions{display:flex;flex-wrap:wrap;gap:8px}',
      '@media print{html,body{background:#fff !important}h1 em,.screen-title em{color:#292D30 !important}.sc-sticky,.sc-bar,.sc-sub,.sc-brand,.sc-loaded-row,.sc-empty,.sc-ask,body.sc-ready .site-header,.ph-logo,.ph-title,.print-header > img{display:none !important}.print-header{display:block !important;background:transparent !important;border:0 !important;padding:0 !important;margin:0 0 12px !important}.sc-letterhead{display:block !important}}'
    ].join('');
  }

  function mount(options) {
    if (typeof document === 'undefined') return null;
    options = options || {};
    var state = recallCompany() || blank();
    if (!document.getElementById('sc-style')) {
      var style = document.createElement('style');
      style.id = 'sc-style';
      style.textContent = css();
      document.head.appendChild(style);
    }
    document.body.classList.add('sc-ready');

    var bar = document.createElement('header');
    bar.className = 'sc-bar';
    bar.innerHTML =
      '<a href="index.html" aria-label="All tools"><img class="sc-mark" src="structure-wordmark.png" alt="structure"></a>' +
      '<div class="sc-tool"></div>' +
      '<div class="sc-spacer"></div>' +
      '<label class="sc-company"><span>Company name</span><input type="text" aria-label="Company name" placeholder="Company name" autocomplete="off" autocapitalize="off" spellcheck="false" name="sc-active-company"></label>' +
      '<button type="button" class="sc-btn" data-sc="brand">Company branding</button>' +
      '<button type="button" class="sc-btn" data-sc="open">Open</button>' +
      '<button type="button" class="sc-btn primary" data-sc="save">Save company file</button>' +
      '<input class="sc-file" type="file" accept="application/json,.json" hidden>';
    bar.querySelector('.sc-tool').textContent = options.title || 'People tool';
    var nameInput = bar.querySelector('input[type="text"]');
    nameInput.value = state.company.name || '';
    var allowNameWrite = false;
    setTimeout(function () { allowNameWrite = true; }, 0);
    var openBtn = bar.querySelector('[data-sc="open"]');
    var saveBtn = bar.querySelector('[data-sc="save"]');
    var brandBtn = bar.querySelector('[data-sc="brand"]');
    var fileInput = bar.querySelector('.sc-file');
    var brand = document.createElement('div');
    brand.className = 'sc-brand';
    brand.innerHTML =
      '<div class="sc-logo-col"><img alt="" hidden><button type="button" class="sc-btn" data-sc="logo">Upload logo</button><button type="button" class="sc-btn" data-sc="clear-logo">Remove</button><input data-sc="logo-file" type="file" accept="image/png,image/jpeg,image/webp" hidden></div>' +
      '<label>Legal name<input type="text" data-sc="legalName" placeholder="Legal company name"></label>' +
      '<label>Address<input type="text" data-sc="address" placeholder="Street, city"></label>' +
      '<label>Phone<input type="text" data-sc="phone"></label>' +
      '<label>Email<input type="email" data-sc="email"></label>' +
      '<label>Website<input type="text" data-sc="website"></label>' +
      '<p class="sc-brand-note"></p>';
    brand.querySelector('.sc-brand-note').textContent = options.brandNote || 'This letterhead is what candidates and employees see on printed documents. The structure mark stays on this screen.';

    var sub = document.createElement('div');
    sub.className = 'sc-sub';
    sub.innerHTML = '<p class="sc-msg"></p><div class="sc-pick"><select aria-label="Bring into this tool"></select><button type="button" class="sc-btn"></button></div>';
    sub.querySelector('.sc-pick .sc-btn').textContent = options.useLabel || 'Use this';
    if (options.fillOnChoose) sub.querySelector('.sc-pick .sc-btn').hidden = true;
    var msg = sub.querySelector('.sc-msg');
    var pick = sub.querySelector('select');
    var useBtn = sub.querySelector('.sc-btn');
    var saveNow = document.createElement('button');
    saveNow.type = 'button';
    saveNow.className = 'sc-btn primary';
    saveNow.textContent = 'Save company file';
    saveNow.hidden = true;
    var cancelUnload = document.createElement('button');
    cancelUnload.type = 'button';
    cancelUnload.className = 'sc-btn';
    cancelUnload.textContent = 'Cancel';
    cancelUnload.hidden = true;
    sub.insertBefore(saveNow, sub.querySelector('.sc-pick'));
    sub.insertBefore(cancelUnload, sub.querySelector('.sc-pick'));

    var loadedRow = document.createElement('div');
    loadedRow.className = 'sc-loaded-row';
    loadedRow.innerHTML = '<span data-sc="loaded"></span><button type="button" class="sc-btn" data-sc="switch">Switch</button><button type="button" class="sc-btn" data-sc="new">Start a new company</button>';
    var sticky = document.createElement('div');
    sticky.className = 'sc-sticky';
    sticky.appendChild(bar);
    sticky.appendChild(loadedRow);
    sticky.appendChild(brand);
    sticky.appendChild(sub);
    document.body.insertBefore(sticky, document.body.firstChild);
    var emptyBanner = document.createElement('p');
    emptyBanner.className = 'sc-empty';
    document.body.insertBefore(emptyBanner, sticky.nextSibling);
    function emptyCopy() {
      var line = 'No company file yet. Click Open and choose the company file or team assessment.';
      if (options.hideUse || !options.useLabel) return line;
      var who = options.pickKind === 'seat' ? 'an open seat' : options.pickKind === 'both' ? 'a person or open seat' : 'a person';
      if (options.fillOnChoose) return line + ' Then choose ' + who + '. Their work comes in when you choose.';
      return line + ' Then choose ' + who + ' and click ' + options.useLabel + '.';
    }
    function hasCompany() { return !!(state.company && text(state.company.name)); }
    function paintEmpty() {
      var show = !hasCompany();
      emptyBanner.textContent = show ? emptyCopy() : '';
      emptyBanner.classList.toggle('on', show);
    }
    var switchBtn = loadedRow.querySelector('[data-sc="switch"]');
    var newBtn = loadedRow.querySelector('[data-sc="new"]');
    if (options.hideNew) newBtn.hidden = true;
    var confirmingNew = false;

    function paintBrand() {
      activeCompany = state.company;
      ['legalName', 'address', 'phone', 'email', 'website'].forEach(function (key) {
        var input = brand.querySelector('[data-sc="' + key + '"]');
        if (input && document.activeElement !== input) input.value = state.company[key] || '';
      });
      var img = brand.querySelector('img');
      if (state.company.logo) {
        img.src = state.company.logo;
        img.hidden = false;
      } else {
        img.removeAttribute('src');
        img.hidden = true;
      }
      paintPrintLetterhead();
      paintLoaded();
    }

    function paintLoaded() {
      var el = loadedRow.querySelector('[data-sc="loaded"]');
      if (!el) return;
      el.textContent = state.company.name ? ('Loaded ' + state.company.name + '.') : 'No company loaded.';
      paintEmpty();
    }

    function paintPrintLetterhead() {
      var html = letterheadHtml(state);
      document.querySelectorAll('.print-header').forEach(function (header) {
        var slot = header.querySelector('.sc-letterhead');
        if (!slot) {
          slot = document.createElement('div');
          header.insertBefore(slot, header.firstChild);
        }
        slot.outerHTML = html;
      });
    }

    brandBtn.addEventListener('click', function () {
      brand.classList.toggle('on');
    });
    function emitBrand() {
      if (typeof options.onBrand === 'function') options.onBrand(state.company);
    }
    brand.addEventListener('input', function (event) {
      var key = event.target.getAttribute('data-sc');
      if (BRAND_KEYS.indexOf(key) < 0) return;
      state.company[key] = event.target.value.trim();
      touchCompany(state);
      activeCompany = state.company;
      paintPrintLetterhead();
      emitBrand();
      rememberCompany(state);
    });
    brand.querySelector('[data-sc="logo"]').addEventListener('click', function () {
      brand.querySelector('[data-sc="logo-file"]').click();
    });
    brand.querySelector('[data-sc="clear-logo"]').addEventListener('click', function () {
      state.company.logo = '';
      touchCompany(state);
      rememberCompany(state);
      paintBrand();
      emitBrand();
    });
    brand.querySelector('[data-sc="logo-file"]').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      downscaleLogo(file).then(function (url) {
        state.company.logo = url;
        touchCompany(state);
        rememberCompany(state);
        paintBrand();
        emitBrand();
        setMessage('Logo added. Save the company file to keep it.');
      }).catch(function (err) {
        setMessage(err && err.message ? err.message : 'Could not use that logo.');
      });
    });
    window.addEventListener('beforeprint', paintPrintLetterhead);

    function setMessage(textValue) {
      msg.textContent = textValue || '';
      sub.classList.toggle('on', !!textValue || pick.options.length > 0);
    }

    function renderPick() {
      var cleared = pick.dataset.scCleared === '1';
      var kept = cleared ? '' : pick.value;
      pick.innerHTML = '';
      var optionsList = [];
      if (typeof options.choices === 'function') optionsList = options.choices(state) || [];
      optionsList.forEach(function (row) {
        var opt = document.createElement('option');
        opt.value = row.id;
        opt.textContent = row.label;
        pick.appendChild(opt);
      });
      sub.querySelector('.sc-pick').style.display = options.hideUse ? 'none' : 'flex';
      if (!optionsList.length) {
        var emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'No people or open seats yet';
        pick.appendChild(emptyOpt);
      }
      if (!hasCompany()) setMessage('');
      else if (msg.textContent === emptyCopy()) setMessage(optionsList.length ? 'Choose what to bring into this tool.' : '');
      else if (optionsList.length && !msg.textContent) setMessage('Choose what to bring into this tool.');
      else sub.classList.toggle('on', !!msg.textContent || optionsList.length > 0);
      if (!cleared && kept && Array.prototype.some.call(pick.options, function (opt) { return opt.value === kept; })) pick.value = kept;
      else if (cleared) pick.selectedIndex = -1;
      paintEmpty();
    }
    pick.addEventListener('change', function () {
      if (!options.fillOnChoose || !pick.value || typeof options.onUse !== 'function') return;
      options.onUse(state, pick.value);
    });

    var committedName = text(state.company.name);
    var nameTimer = 0;
    function commitName() {
      nameTimer = 0;
      var next = nameInput.value.trim();
      var previous = committedName;
      state.company.formerNames = state.company.formerNames || [];
      if (previous && next && norm(previous) !== norm(next) && state.company.formerNames.indexOf(previous) < 0) {
        state.company.formerNames.push(previous);
      }
      var seen = {};
      state.company.formerNames = state.company.formerNames.filter(function (name) {
        var key = norm(name);
        if (!key || key === norm(next) || seen[key]) return false;
        seen[key] = true;
        return true;
      });
      state.company.name = next;
      if (norm(previous) !== norm(next)) touchCompany(state);
      committedName = next;
      activeCompany = state.company;
      rememberCompany(state);
    }
    nameInput.addEventListener('input', function () {
      state.company.name = nameInput.value.trim();
      activeCompany = state.company;
      paintPrintLetterhead();
      paintLoaded();
      clearTimeout(nameTimer);
      nameTimer = setTimeout(commitName, 600);
    });
    nameInput.addEventListener('change', commitName);
    nameInput.addEventListener('blur', commitName);
    nameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') commitName();
    });
    window.addEventListener('pagehide', function () {
      if (nameTimer) commitName();
    });
    switchBtn.addEventListener('click', function () {
      confirmingNew = false;
      saveNow.hidden = true;
      newBtn.textContent = 'Start a new company';
      fileInput.click();
    });
    function resetUnloadPrompt() {
      confirmingNew = false;
      newBtn.textContent = 'Start a new company';
      saveNow.hidden = true;
      cancelUnload.hidden = true;
    }
    cancelUnload.addEventListener('click', function () {
      resetUnloadPrompt();
      setMessage('');
    });
    newBtn.addEventListener('click', function () {
      if (!confirmingNew) {
        confirmingNew = true;
        newBtn.textContent = 'Unload this company';
        saveNow.hidden = false;
        cancelUnload.hidden = false;
        setMessage('This unloads the company on this screen and clears the form you are in. Saved reviews, assessments, candidates, and maps stay in this browser.');
        return;
      }
      resetUnloadPrompt();
      newBtn.textContent = 'Start a new company';
      if (nameTimer) { clearTimeout(nameTimer); nameTimer = 0; }
      committedName = '';
      if (typeof options.cancelPending === 'function') options.cancelPending();
      var previous = state;
      state = blank();
      forgetCompany();
      nameInput.value = '';
      paintBrand();
      setMessage('Unloaded the company. Saved reviews stay in this browser.');
      renderPick();
      if (typeof options.onNew === 'function') options.onNew(state, previous);
    });

    openBtn.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          if (typeof options.onRawFile === 'function') {
            options.onRawFile(String(reader.result || ''));
            var recalled = recallCompany();
            if (recalled) {
              state = recalled;
              nameInput.value = state.company.name || '';
              paintBrand();
              renderPick();
              paintLoaded();
            }
            return;
          }
          var parsed = parse(String(reader.result || ''));
          openParsed(parsed);
        } catch (err) {
          setMessage(err && err.message ? err.message : 'Could not open that file.');
        }
      };
      reader.onerror = function () { setMessage('Could not read that file.'); };
      reader.readAsText(file);
    });

    useBtn.addEventListener('click', function () {
      if (!pick.value || typeof options.onUse !== 'function') return;
      options.onUse(state, pick.value);
    });

    function askChoice(message, yesLabel, noLabel, cancelLabel) {
      return new Promise(function (resolve) {
        var box = document.createElement('div');
        box.className = 'sc-ask';
        box.innerHTML = '<div class="sc-ask-card" role="dialog" aria-modal="true"><p></p><div class="sc-ask-actions"><button type="button" class="sc-btn primary" data-sc="yes"></button><button type="button" class="sc-btn" data-sc="no"></button><button type="button" class="sc-btn" data-sc="cancel" hidden>Cancel</button></div></div>';
        box.querySelector('p').textContent = message;
        box.querySelector('[data-sc="yes"]').textContent = yesLabel;
        box.querySelector('[data-sc="no"]').textContent = noLabel;
        if (cancelLabel) {
          box.querySelector('[data-sc="cancel"]').hidden = false;
          box.querySelector('[data-sc="cancel"]').textContent = cancelLabel;
        }
        function finish(value) {
          document.removeEventListener('keydown', onKey);
          if (box.parentNode) box.parentNode.removeChild(box);
          resolve(value);
        }
        function onKey(event) {
          if (event.key === 'Escape') finish('cancel');
        }
        box.querySelector('[data-sc="yes"]').onclick = function () { finish('yes'); };
        box.querySelector('[data-sc="no"]').onclick = function () { finish('no'); };
        box.querySelector('[data-sc="cancel"]').onclick = function () { finish('cancel'); };
        box.addEventListener('click', function (event) { if (event.target === box) finish('cancel'); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(box);
        box.querySelector('[data-sc="yes"]').focus();
      });
    }
    function commitOpen(parsed, how) {
      if (how === 'cancel' || how === 'keep') return;
      try {
      state = applyIncoming(how === 'different' ? blank() : state, parsed, how === 'different' ? 'different' : 'same');
      rememberCompany(state);
      nameInput.value = state.company.name || '';
      committedName = text(state.company.name);
      paintBrand();
      setMessage(sourceNote(parsed.source, state));
      renderPick();
      if (typeof options.onFile === 'function') options.onFile(state, parsed.source);
      } catch (err) {
        setMessage(err && err.message ? err.message : 'Could not open that file.');
      }
    }
    function openParsed(parsed) {
      var relation = companyRelation(state, parsed.company);
      var older = relation !== 'different' && fileIsOlder(state, parsed.company);
      function afterRename(choice) {
        if (choice === 'cancel') return;
        if (choice === 'different') {
          commitOpen(parsed, 'different');
          return;
        }
        if (older) {
          askChoice('This file is older than the work in this browser.', 'Use file', 'Keep my newer work', 'Cancel').then(function (pick) {
            if (pick !== 'yes') return;
            afterOlder();
          });
          return;
        }
        afterOlder();
      }
      function afterOlder() {
        var needsEdits = typeof options.confirmEdits === 'function' && options.confirmEdits(parsed.company);
        if (!needsEdits) {
          commitOpen(parsed, 'same');
          return;
        }
        askChoice('Replace what you typed with the work from the company file?', 'Replace', 'Cancel').then(function (pick) {
          if (pick !== 'yes') return;
          commitOpen(parsed, 'same');
        });
      }
      if (relation === 'different') {
        commitOpen(parsed, 'different');
        return;
      }
      if (relation === 'ask') {
        askChoice('Is this the same company, renamed? Same company keeps your work and takes the file\'s details. Different company starts fresh.', 'Same company', 'Different company', 'Cancel').then(function (pick) {
          if (pick === 'cancel') return;
          afterRename(pick === 'yes' ? 'same' : 'different');
        });
        return;
      }
      afterRename('same');
    }
    function saveCompanyFile() {
      if (nameTimer) { clearTimeout(nameTimer); nameTimer = 0; }
      commitName();
      if (typeof options.flushPending === 'function') options.flushPending();
      state.company.name = nameInput.value.trim();
      state.app = APP;
      state.version = VERSION;
      touchCompany(state);
      state.exportedAt = state.updatedAt;
      state.roster = (state.roster || []).map(person);
      if (typeof options.rosterFromTool === 'function') {
        state.roster = mergeRoster(state.roster, options.rosterFromTool(state) || []);
      }
      state.tools = state.tools || {};
      if (typeof options.toolData === 'function') state.tools[options.tool] = options.toolData(state) || {};
      var copy = clone(state);
      if (options.tool !== 'pay') delete copy.tools.pay;
      rememberCompany(copy);
      var filename = companyFileName(copy);
      if (typeof options.fileName === 'function') filename = options.fileName(copy) || filename;
      download(filename, copy);
      if (typeof options.onSave === 'function') options.onSave(copy);
      var extra = typeof options.saveNote === 'string'
        ? options.saveNote
        : options.tool === 'pay'
        ? ' Pay stays in this file. The other tools leave it out when they save.'
        : options.tool === 'systems'
        ? ' The systems summary is in this file. Download the full review from the tool when you need every step. Pay is not in this copy.'
        : ' Pay is not in this copy.';
      setMessage('Saved the company file for ' + (copy.company.name || 'this company') + '.' + extra);
      renderPick();
    }
    saveBtn.addEventListener('click', saveCompanyFile);
    saveNow.addEventListener('click', saveCompanyFile);

    renderPick();
    paintBrand();
    return {
      get: function () { return state; },
      set: function (next) {
        state = next || blank();
        rememberCompany(state);
        nameInput.value = state.company.name || '';
        committedName = text(state.company.name);
        paintBrand();
        renderPick();
      },
      patch: function (partial) {
        partial = partial || {};
        if (partial.name != null) {
          var nextName = text(partial.name);
          var keepLoaded = !allowNameWrite && text(state.company.name) && nextName !== text(state.company.name);
          if (!keepLoaded) {
            state.company.name = partial.name;
            if (nameInput.value !== partial.name) nameInput.value = partial.name;
            committedName = text(state.company.name);
          }
        }
        BRAND_KEYS.forEach(function (key) {
          if (partial[key] != null) state.company[key] = partial[key];
        });
        activeCompany = state.company;
        paintBrand();
        paintPrintLetterhead();
      },
      clearNotice: function () { setMessage(''); }
    };
  }

  watchVersion();
  return {
    APP: APP,
    VERSION: VERSION,
    LIB: LIB,
    blank: blank,
    parse: parse,
    applyIncoming: applyIncoming,
    companyRelation: companyRelation,
    fileIsOlder: fileIsOlder,
    normalizeMap: normalizeMap,
    validateMap: validateMap,
    mapItem: mapItem,
    download: download,
    companyFileName: companyFileName,
    datedFileName: datedFileName,
    COMPANY_KEY: COMPANY_KEY,
    rememberCompany: rememberCompany,
    touchCompany: touchCompany,
    forgetCompany: forgetCompany,
    recallCompany: recallCompany,
    canonicalFunction: canonicalFunction,
    describeFile: describeFile,
    applyFile: applyFile,
    person: person,
    activitiesForPerson: activitiesForPerson,
    openSeats: openSeats,
    mergeRoster: mergeRoster,
    slug: slug,
    recommendPay: recommendPay,
    letterheadHtml: letterheadHtml,
    branding: function () { return activeCompany || blank().company; },
    mount: mount
  };
});
