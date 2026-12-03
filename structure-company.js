/* Shared company file for the structure people tools.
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
  var ROSTER_KEYS = ['id', 'name', 'role', 'department', 'manager', 'startDate'];

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  function norm(value) {
    return text(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function slug(value) {
    return text(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'company';
  }

  function num(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    n = Math.round(n);
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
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
      tools: {}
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
    return out;
  }

  function activity(raw) {
    raw = raw || {};
    var assignments = Array.isArray(raw.assignments) ? raw.assignments : [];
    return {
      id: text(raw.id) || uid('act'),
      name: text(raw.name),
      department: text(raw.department),
      assignments: assignments.map(function (row) {
        return {
          personId: text(row && row.personId),
          role: text(row && row.role) === 'helper' ? 'helper' : 'owner',
          pct: num(row && row.pct)
        };
      }).filter(function (row) { return row.personId; })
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
      activities: activities.map(function (row) {
        return { name: text(row && row.name), pct: num(row && row.pct) };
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
    base.roster = (roster || []).map(person);
    base.activities = (activities || []).map(activity).filter(function (row) { return row.name; });
    base.seats = (seats || []).map(seat);
    base.tools = tools || {};
    base.exportedAt = text(raw && raw.exportedAt);
    return base;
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
    var activities = Array.isArray(assessment.activities) ? assessment.activities : [];
    return seats.map(function (row) {
      var items = [];
      moves.forEach(function (move) {
        if (!move || move.seatId !== row.id) return;
        var act = null;
        activities.forEach(function (item) { if (item && item.id === move.activityId) act = item; });
        if (!act) return;
        items.push({ name: act.name || '', pct: move.pct || 0 });
      });
      return {
        id: row.id,
        title: row.title || '',
        open: !text(row.personId),
        personId: text(row.personId),
        activities: items
      };
    });
  }

  function fromAssessment(data) {
    var assessment = assessmentOf(data);
    if (!assessment) return null;
    return companyFrom(
      { id: assessment.id, companyName: assessment.companyName, exportedAt: data.exportedAt },
      assessment.people || [],
      assessment.activities || [],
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
        company: companyFrom(data, data.roster, data.activities, data.seats, {})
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

  function applyIncoming(current, parsed) {
    var next = current ? clone(current) : blank();
    var incoming = parsed.company;
    if (!next.company) next.company = { id: uid('c'), name: '' };
    if (incoming.company.name) next.company.name = incoming.company.name;
    if (incoming.company.id && parsed.source !== 'roles' && parsed.source !== 'performance') next.company.id = incoming.company.id;
    if (incoming.roster.length) next.roster = mergeRoster(parsed.source === 'company' ? [] : next.roster, incoming.roster);
    if (parsed.source === 'company') {
      next.roster = incoming.roster.map(person);
      next.activities = incoming.activities;
      next.seats = incoming.seats;
      next.tools = incoming.tools || {};
      applyBrand(next.company, readBrand(incoming.company));
    } else if (parsed.source === 'owner-pack' || parsed.source === 'assessment') {
      next.activities = incoming.activities;
      next.seats = incoming.seats;
      if (current && current.company && current.company.id && incoming.company.id && current.company.id !== incoming.company.id) {
        next.tools = {};
        applyBrand(next.company, readBrand({}));
      }
    } else if (parsed.source === 'roles') {
      next.seats = incoming.seats;
    }
    next.app = APP;
    next.version = VERSION;
    return next;
  }

  function activitiesForPerson(company, personId) {
    var rows = [];
    (company.activities || []).forEach(function (act) {
      (act.assignments || []).forEach(function (row) {
        if (row.personId !== personId) return;
        rows.push({
          name: act.name,
          department: act.department,
          role: row.role,
          pct: row.pct
        });
      });
    });
    if (rows.length) return rows;
    var seat = null;
    (company.seats || []).forEach(function (row) { if (row.personId === personId) seat = row; });
    if (!seat) return [];
    return (seat.activities || []).map(function (row) {
      return { name: row.name, department: '', role: 'owner', pct: row.pct };
    });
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
    var name = text(company.legalName) || text(company.name) || 'Company';
    var bits = [company.address, company.phone, company.email, company.website].map(text).filter(Boolean);
    var logo = text(company.logo);
    var img = logo.indexOf('data:image/') === 0
      ? '<img src="' + logo + '" alt="" style="display:block;max-height:56px;max-width:200px;width:auto;margin:0 0 8px">'
      : '';
    return '<div class="sc-letterhead" style="margin:0 0 22px;padding:0 0 12px;border-bottom:2px solid #292D30">'
      + img
      + '<div style="font-size:18px;font-weight:600;letter-spacing:-0.02em;color:#292D30">' + escapeHtml(name) + '</div>'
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
      'body.sc-ready .site-header{display:none}',
      '@media(max-width:900px){.sc-sticky{position:static}.sc-bar{flex-wrap:wrap;min-height:0;padding:8px 12px;gap:8px}.sc-tool{font-size:13px}.sc-btn{padding:6px 10px;font-size:12px}.sc-company input{width:120px;padding:6px 8px}}',
      '@media print{html,body{background:#fff !important}h1 em,.screen-title em{color:#292D30 !important}.sc-sticky,.sc-bar,.sc-sub,.sc-brand,body.sc-ready .site-header,.ph-logo,.ph-title,.print-header > img{display:none !important}.print-header{display:block !important;background:transparent !important;border:0 !important;padding:0 !important;margin:0 0 12px !important}.sc-letterhead{display:block !important}}'
    ].join('');
  }

  function mount(options) {
    if (typeof document === 'undefined') return null;
    options = options || {};
    var state = blank();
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
      '<label class="sc-company"><span>Company name</span><input type="text" aria-label="Company name" placeholder="Company name"></label>' +
      '<button type="button" class="sc-btn" data-sc="brand">Company branding</button>' +
      '<button type="button" class="sc-btn" data-sc="open">Open</button>' +
      '<button type="button" class="sc-btn primary" data-sc="save">Save company file</button>' +
      '<input class="sc-file" type="file" accept="application/json,.json" hidden>';
    bar.querySelector('.sc-tool').textContent = options.title || 'People tool';
    var nameInput = bar.querySelector('input[type="text"]');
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
    var msg = sub.querySelector('.sc-msg');
    var pick = sub.querySelector('select');
    var useBtn = sub.querySelector('.sc-btn');

    var sticky = document.createElement('div');
    sticky.className = 'sc-sticky';
    sticky.appendChild(bar);
    sticky.appendChild(brand);
    sticky.appendChild(sub);
    document.body.insertBefore(sticky, document.body.firstChild);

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
      activeCompany = state.company;
      paintPrintLetterhead();
      emitBrand();
    });
    brand.querySelector('[data-sc="logo"]').addEventListener('click', function () {
      brand.querySelector('[data-sc="logo-file"]').click();
    });
    brand.querySelector('[data-sc="clear-logo"]').addEventListener('click', function () {
      state.company.logo = '';
      paintBrand();
      emitBrand();
    });
    brand.querySelector('[data-sc="logo-file"]').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      downscaleLogo(file).then(function (url) {
        state.company.logo = url;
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
      pick.innerHTML = '';
      var optionsList = [];
      if (typeof options.choices === 'function') optionsList = options.choices(state) || [];
      optionsList.forEach(function (row) {
        var opt = document.createElement('option');
        opt.value = row.id;
        opt.textContent = row.label;
        pick.appendChild(opt);
      });
      sub.querySelector('.sc-pick').style.display = optionsList.length ? 'flex' : 'none';
      if (optionsList.length && !msg.textContent) setMessage('Choose what to bring into this tool.');
      else sub.classList.toggle('on', !!msg.textContent || optionsList.length > 0);
    }

    nameInput.addEventListener('input', function () {
      state.company.name = nameInput.value.trim();
      activeCompany = state.company;
      paintPrintLetterhead();
    });

    openBtn.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = parse(String(reader.result || ''));
          state = applyIncoming(state, parsed);
          nameInput.value = state.company.name || '';
          paintBrand();
          setMessage(sourceNote(parsed.source, parsed.company));
          renderPick();
          if (typeof options.onFile === 'function') options.onFile(state, parsed.source);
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

    saveBtn.addEventListener('click', function () {
      state.company.name = nameInput.value.trim();
      state.app = APP;
      state.version = VERSION;
      state.exportedAt = new Date().toISOString();
      state.roster = (state.roster || []).map(person);
      if (typeof options.rosterFromTool === 'function') {
        state.roster = mergeRoster(state.roster, options.rosterFromTool(state) || []);
      }
      state.tools = state.tools || {};
      if (typeof options.toolData === 'function') state.tools[options.tool] = options.toolData(state) || {};
      var copy = clone(state);
      if (options.tool !== 'pay') delete copy.tools.pay;
      var filename = slug(copy.company.name) + '-company.json';
      if (typeof options.fileName === 'function') filename = options.fileName(copy) || filename;
      download(filename, copy);
      if (typeof options.onSave === 'function') options.onSave(copy);
      var extra = typeof options.saveNote === 'string'
        ? options.saveNote
        : options.tool === 'pay'
        ? ' Pay stays in this file. The other tools leave it out when they save.'
        : options.tool === 'systems'
        ? ' The systems summary is in this file. Download the full review from the tool when you need every step.'
        : ' Pay is not in this copy.';
      setMessage('Saved the company file for ' + (copy.company.name || 'this company') + '.' + extra);
      renderPick();
    });

    renderPick();
    paintBrand();
    return {
      get: function () { return state; },
      set: function (next) {
        state = next || blank();
        nameInput.value = state.company.name || '';
        paintBrand();
        renderPick();
      },
      patch: function (partial) {
        partial = partial || {};
        if (partial.name != null) {
          state.company.name = partial.name;
          if (nameInput.value !== partial.name) nameInput.value = partial.name;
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

  return {
    APP: APP,
    VERSION: VERSION,
    blank: blank,
    parse: parse,
    applyIncoming: applyIncoming,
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
