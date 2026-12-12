/* Morning offer list for near-date food at Montgomery County Food Bank.
 *
 * One engine, two homes: it runs inside the morning page (so staff can drop exports onto it)
 * and from the command line through engine/cli.js. It reads exports and returns suggestions.
 * It never writes into Primarius, never sends a message, and never makes a food safety call.
 */
var Engine = (function () {
  "use strict";

  // ------------------------------------------------------------------ helpers
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    var rows = [], row = [], cell = "", q = false, i = 0, c;
    while (i < text.length) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else cell += c;
      i++;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).map(function (r) {
      var o = {};
      head.forEach(function (h, k) { o[h] = r[k] === undefined ? "" : r[k]; });
      return o;
    });
  }
  function toCSV(header, rows) {
    var q = function (v) { v = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [header].concat(rows).map(function (r) { return r.map(q).join(","); }).join("\n") + "\n";
  }
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function dayNum(iso) { var p = iso.split("-"); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
  function isoOf(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function addDays(iso, n) { return isoOf(dayNum(iso) + n); }
  function diffDays(a, b) { return dayNum(a) - dayNum(b); }
  function fmtDay(iso) { if (!iso) return ""; var d = new Date(dayNum(iso) * 864e5); return DOW[d.getUTCDay()] + " " + MON[d.getUTCMonth()] + " " + d.getUTCDate(); }
  function longDay(iso) { var d = new Date(dayNum(iso) * 864e5); return DAYS[d.getUTCDay()] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); }
  function num(s, dflt) { if (s === "" || s === null || s === undefined) return dflt; var x = Number(s); return isNaN(x) ? dflt : x; }
  function round(x) { var r = Math.round(x); return (Math.abs(x % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r; } // round half to even
  function titleCase(s) { return String(s).toLowerCase().replace(/(^|[\s\/])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function miles(a, b) {
    if (!a || !b) return null;
    var R = Math.PI / 180, la1 = a[0] * R, lo1 = a[1] * R, la2 = b[0] * R, lo2 = b[1] * R;
    var h = Math.pow(Math.sin((la2 - la1) / 2), 2) + Math.cos(la1) * Math.cos(la2) * Math.pow(Math.sin((lo2 - lo1) / 2), 2);
    return 3958.8 * 2 * Math.asin(Math.sqrt(h));
  }
  function keyOf(palletId, partnerId) { return palletId + "|" + partnerId; }

  // Recognize an export by its columns, not its file name.
  var SIGNATURES = {
    inventory: ["pallet_id", "cases_on_hand", "storage"],
    partners: ["partner_id", "has_cooler", "distribution_days"],
    calendar: ["partner_id", "distribution_type", "date"],
    orders: ["order_no", "requested_date", "partner_id"],
    sheets: ["stop_type", "window_given"],
    pickups: ["pickup_date", "store_id", "pounds"]
  };
  var FILE_LABELS = {
    inventory: "Pallets on hand (Primarius inventory export)", partners: "Partner list (Airtable)",
    calendar: "Distribution calendar (Airtable)", orders: "Open orders (Primarius)",
    sheets: "Delivery sheets (Primarius)", pickups: "Store pickup log"
  };
  var REQUIRED = ["inventory", "partners", "calendar"];
  function identify(text) {
    var first = String(text).replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
    var cols = first.split(",").map(function (c) { return c.trim().replace(/^"|"$/g, ""); });
    for (var k in SIGNATURES) if (SIGNATURES[k].every(function (c) { return cols.indexOf(c) >= 0; })) return k;
    return null;
  }

  // -------------------------------------------------------------- step 1: dates
  function datePallets(inventory, rules, today, cfg) {
    var ruleBy = {};
    rules.forEach(function (r) { ruleBy[r.item_code] = r; });
    return inventory.map(function (p) {
      var r = ruleBy[p.item_code];
      var label = p.date_on_label || null;
      var pickup = p.donation_date_on_record || null; // true age counts from the donation, not the sort day
      var retail = p.source === "Retail rescue";
      var grace = r ? num(r.grace_days_past_label, null) : null;
      var fromPickup = r ? num(r.days_from_pickup_retail, null) : null;
      var freezeAdds = r ? num(r.freeze_adds_days, null) : null;
      var est = num(p.est_days_left, null);
      var byLabel = label ? addDays(label, Math.trunc(grace || 0)) : null;
      var byPickup = (retail && fromPickup !== null && pickup) ? addDays(pickup, Math.trunc(fromPickup)) : null;
      var by, basis;
      if (byLabel && byPickup) {
        if (p.storage === "Frozen") { by = byLabel > byPickup ? byLabel : byPickup; basis = "later of label and retail pickup rule (frozen)"; }
        else { by = byLabel < byPickup ? byLabel : byPickup; basis = "earlier of label and retail pickup rule"; }
      } else if (byPickup) { by = byPickup; basis = "retail pickup rule"; }
      else if (byLabel) { by = byLabel; basis = grace ? "label + grace period" : "label date, no grace"; }
      else if (est !== null) { by = addDays(today, Math.trunc(est)); basis = "placeholder estimate"; }
      else { by = null; basis = "no date"; }

      var cases = Math.trunc(num(p.cases_on_hand, 0)), promised = Math.trunc(num(p.cases_on_open_orders, 0));
      var lbs = num(p.lbs, 0), free = Math.max(0, cases - promised), perCase = cases ? lbs / cases : 0;
      var daysLeft = by ? diffDays(by, today) : null, action;
      if (daysLeft === null) action = "no_date";
      else if (daysLeft < 0) action = "hold";
      else if (daysLeft <= cfg.horizon_days) action = p.category === "Unsorted" ? "sort_first" : (daysLeft <= cfg.move_today_max_days ? "move_today" : "move_this_week");
      else action = "ok";
      return {
        pallet_id: p.pallet_id, item_code: p.item_code, item: p.item_description, category: p.category,
        storage: p.storage, source: p.source, location: p.location, posted: p.posted_to_portal === "yes",
        received_date: p.received_date, donation_date: p.donation_date_on_record, sorted_on: p.sorted_on,
        date_on_label: p.date_on_label, cases_on_hand: cases, cases_promised: promised, cases_free: free,
        lbs: round(lbs), lbs_per_case: Math.round(perCase * 10) / 10, lbs_free: round(free * perCase),
        distribute_by: by || "", days_left: daysLeft, basis: basis,
        guide_line: r ? r.guide_line : "No rule on file", rule_status: r ? r.status : "confirm", rule_note: r ? r.note : "",
        can_freeze: !!freezeAdds && p.storage !== "Frozen",
        // MCFB freezes whole pallets only. A pallet with cases already on open orders is no longer whole.
        freeze_whole: !!freezeAdds && p.storage !== "Frozen" && promised === 0 && cases > 0, freeze_adds_days: freezeAdds ? Math.trunc(freezeAdds) : 0,
        action: action
      };
    });
  }

  // ----------------------------------------------------- step 2: partner windows
  function buildPartnerView(partners, calendar, orders, sheets, today, cfg, centroids) {
    var last = addDays(today, cfg.horizon_days), events = {}, rides = {};
    calendar.forEach(function (e) {
      if (e.cancelled === "yes" || e.date < today || e.date > last) return;
      (events[e.partner_id] = events[e.partner_id] || []).push({
        date: e.date, start: e.start_time || "", type: e.distribution_type,
        households: Math.trunc(num(e.expected_households, 0)), drop: e.food_drop_time || ""
      });
    });
    partners.forEach(function (p) {
      // Sites that serve meals in house every day are not on the calendar.
      if (p.distribution_days.indexOf("Daily") === 0 && !events[p.partner_id]) {
        var perDay = Math.max(1, round(num(p.families_per_week, 0) / 7));
        events[p.partner_id] = [];
        for (var i = 0; i <= cfg.horizon_days; i++) events[p.partner_id].push({ date: addDays(today, i), start: "", type: "Meals in house (daily)", households: perDay, drop: "" });
      }
    });
    Object.keys(events).forEach(function (k) { events[k].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : 0; }); });

    var win = {};
    sheets.forEach(function (s) { if (s.order_no) win[s.order_no] = s; });
    orders.forEach(function (o) {
      if (o.status === "Confirmed" || o.requested_date < today || o.requested_date > last) return;
      var s = win[o.order_no] || {}, w = s.window_given || "", isDel = o.delivery_or_pickup === "Delivery";
      // When the food is in the partner's hands: end of the driver's window, or the pickup time they chose.
      var ready = (isDel && w.indexOf("-") >= 0) ? w.split("-").pop() : o.time_partner_chose;
      var leaves = (isDel && w.indexOf("-") >= 0) ? w.split("-")[0] : o.time_partner_chose;
      (rides[o.partner_id] = rides[o.partner_id] || []).push({
        date: o.requested_date, order_no: o.order_no, kind: o.delivery_or_pickup, status: o.status,
        time_chosen: o.time_partner_chose, window: w, driver: s.driver || "", ready: ready, leaves: leaves
      });
    });
    Object.keys(events).forEach(function (pid) {
      events[pid].forEach(function (e) {
        if (e.drop) (rides[pid] = rides[pid] || []).push({ date: e.date, order_no: "", kind: "Mobile market truck", status: "", time_chosen: "", window: e.drop, driver: "", ready: e.drop, leaves: e.drop });
      });
    });
    Object.keys(rides).forEach(function (k) { rides[k].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); });

    var depot = centroids[cfg.depot_zip], view = {};
    partners.forEach(function (p) {
      view[p.partner_id] = {
        partner_id: p.partner_id, label: p.label, type: p.type, town: p.town, zip: p.zip, gets_food_by: p.gets_food_by,
        has_cooler: p.has_cooler === "yes", has_freezer: p.has_freezer === "yes",
        cold_pallets: num(p.cold_storage_pallets, 0), dry_pallets: num(p.dry_storage_pallets, 0),
        same_day: p.can_take_same_day_offer || "unknown", mobile: p.type === "Mobile market host",
        miles_from_mcfb: miles(depot, centroids[p.zip]), events: events[p.partner_id] || [], rides: rides[p.partner_id] || []
      };
    });
    return view;
  }

  // --------------------------------------------------------- step 3: the match
  function candidatesFor(pallet, pview, today, cfg) {
    var by = pallet.distribute_by, perHH = cfg.lbs_per_household[pallet.category] || 0, found = [];
    Object.keys(pview).forEach(function (pid) {
      var p = pview[pid];
      var evs = p.events.filter(function (e) { return e.date >= today && e.date <= by; });
      if (!evs.length) return;
      // Cold food needs cold storage. A mobile market is the exception: the truck drops pallets right before doors open.
      if (pallet.storage === "Refrigerated" && !(p.has_cooler || p.mobile)) return;
      if (pallet.storage === "Frozen" && !(p.has_freezer || p.mobile)) return;
      var ridesOk = p.rides.filter(function (r) { return r.date >= today && r.date <= by; });
      // Pick the earliest distribution that food can reach: by a trip already planned, or by a new one.
      var event = null, ride = null, i, j;
      for (i = 0; i < evs.length && !event; i++) {
        for (j = 0; j < ridesOk.length; j++) {
          var r = ridesOk[j], e = evs[i];
          if (r.date < e.date || (r.date === e.date && (!e.start || r.ready <= e.start))) { event = e; ride = r; break; }
        }
      }
      if (!event) {
        for (i = 0; i < evs.length; i++) {
          if (evs[i].date === today && evs[i].start && evs[i].start < cfg.same_day_earliest_start) continue; // doors open too early for an unplanned load
          event = evs[i]; break;
        }
      }
      if (!event) return;
      // A load is unplanned for the partner if it comes today, or on a trip they have not booked.
      var unplanned = !ride || ride.date === today;
      if (unplanned && p.same_day === "no" && !p.mobile) return; // they have told MCFB they can't take unplanned loads

      var why = [], score = 0, wait = diffDays(event.date, today);
      var when = wait === 0 ? "today" : wait === 1 ? "tomorrow" : fmtDay(event.date);
      why.push(event.type + " " + when + (event.start ? " at " + event.start : "") + ", about " + event.households + " households");
      score += wait === 0 ? 25 : wait === 1 ? 20 : wait === 2 ? 15 : 8;

      var transport, forPartner, tripKey, leaveDate = null, leaveTime = "";
      if (ride) {
        score += 35;
        var day = ride.date === today ? "today" : fmtDay(ride.date);
        leaveDate = ride.date; leaveTime = ride.leaves || "";
        if (ride.kind === "Mobile market truck") {
          transport = "Load on the mobile market truck " + day + ", drop " + ride.window;
          forPartner = "We will bring it on the mobile market truck " + day + ", dropping at " + clock12(ride.window) + ".";
          tripKey = "MM|" + pid + "|" + ride.date; why.push("MCFB truck already going");
        } else if (ride.kind === "Delivery") {
          transport = "Add to delivery " + ride.order_no + " " + day + (ride.window ? ", window " + ride.window : "");
          forPartner = "It comes on your delivery " + day + " (order " + ride.order_no + (ride.window.indexOf("-") > 0 ? ", arriving " + clock12(ride.window.split("-")[0]) + " to " + clock12(ride.window.split("-")[1]) : "") + ").";
          tripKey = ride.order_no; why.push("MCFB truck already going");
        } else {
          transport = "Add to dock pickup " + ride.order_no + " " + day + (ride.time_chosen ? " at " + ride.time_chosen : "");
          forPartner = "It will be ready with your dock pickup " + day + (ride.time_chosen ? " at " + clock12(ride.time_chosen) : "") + " (order " + ride.order_no + ").";
          tripKey = ride.order_no; why.push("already picking up at the dock");
        }
      } else {
        transport = (p.gets_food_by === "Delivery" ? "Needs an extra delivery stop by " : "Needs an extra dock pickup by ") + fmtDay(event.date);
        forPartner = p.gets_food_by === "Delivery" ? "We would add a delivery stop for you by " + fmtDay(event.date) + ". Tell us a time that works."
          : "You would pick it up at our dock by " + fmtDay(event.date) + ". Tell us when you can come.";
        tripKey = "EXTRA|" + pid;
        if (p.miles_from_mcfb !== null) { score += Math.max(0, 8 - p.miles_from_mcfb / 3); why.push("about " + p.miles_from_mcfb.toFixed(0) + " miles from MCFB"); }
      }

      var sd = p.same_day, needsCall = "";
      if (p.mobile) { /* MCFB runs the market, so there is nobody to ask */ }
      else if (unplanned) {
        score += sd === "yes" ? 15 : sd === "call first" ? 6 : 0;
        why.push(sd === "yes" ? "takes same-day offers" : sd === "call first" ? "call first for same-day" : "same-day not known: ask");
        needsCall = sd === "call first" ? "Call first" : sd === "unknown" ? "Ask: same-day not known" : "";
      } else why.push("goes on an order they already placed");

      if (pallet.storage !== "Dry") {
        why.push((p.mobile && !(p.has_cooler || p.has_freezer)) ? "drops straight to the market line" : (pallet.storage === "Frozen" ? "has a freezer" : "has a cooler"));
      }
      var households = evs.reduce(function (t, e) { return t + e.households; }, 0), appetite = households * perHH;
      if (pallet.lbs_free) score += Math.min(25, 25 * appetite / pallet.lbs_free);
      if (p.mobile) score += 5;
      found.push({
        partner_id: pid, score: Math.round(score * 10) / 10, why: why, transport: transport, transport_partner: forPartner, planned_trip: !!ride,
        unplanned: unplanned, needs_call: needsCall, event_date: event.date, event_start: event.start, event_type: event.type,
        households: households, appetite_lbs: appetite, trip_key: tripKey, leave_date: leaveDate, leave_time: leaveTime,
        driver: ride ? ride.driver : "", ride_kind: ride ? ride.kind : "Extra trip"
      });
    });
    found.sort(function (a, b) { return b.score - a.score || (a.partner_id < b.partner_id ? -1 : 1); });
    return found;
  }

  /* Walk pallets from most to least urgent and split each across the best partners.
   * opts.locked  {"pallet|partner": cases}  offers staff have approved or edited. Kept exactly.
   * opts.declined {"pallet|partner": true}  a partner said no to that pallet. Not offered it again today.
   * opts.out      {partner_id: true}        a partner said no to everything. Offered nothing more today. */
  function allocate(pallets, pview, today, cfg, opts) {
    opts = opts || {};
    var locked = opts.locked || {}, declined = opts.declined || {}, out = opts.out || {}, frozen = opts.frozen || {};
    pallets.forEach(function (p) { delete p.rank; p.cases_unplaced = 0; p.lbs_unplaced = 0; p.backups = []; p.fallback = ""; p.frozen = !!frozen[p.pallet_id] && p.freeze_whole; });
    var usedLbs = {}, usedSpace = {}, offers = [];
    var get = function (m, k) { return m[k] || 0; };
    // A pallet staff have marked frozen leaves the plan whole.
    var todo = pallets.filter(function (p) { return (p.action === "move_today" || p.action === "move_this_week") && p.cases_free > 0 && !p.frozen; });
    todo.sort(function (a, b) { return a.days_left - b.days_left || b.lbs_free - a.lbs_free || (a.pallet_id < b.pallet_id ? -1 : 1); });
    var kindFor = function (pallet, p) { return p.mobile ? "truck" : (pallet.storage === "Dry" ? "dry" : "cold"); };
    var use = function (pallet, p, lbs) {
      var a = p.partner_id + "|" + pallet.category, b = p.partner_id + "|" + kindFor(pallet, p);
      usedLbs[a] = get(usedLbs, a) + lbs; usedSpace[b] = get(usedSpace, b) + (pallet.lbs ? lbs / pallet.lbs : 0);
    };
    // Locked offers claim their space first, so suggestions never double-book a partner.
    var lockedCases = {};
    todo.forEach(function (pallet) {
      if (!pallet._cands) pallet._cands = candidatesFor(pallet, pview, today, cfg);
      var room = pallet.cases_free;
      pallet._cands.forEach(function (c) {
        var k = keyOf(pallet.pallet_id, c.partner_id), want = Math.trunc(locked[k] || 0);
        if (want <= 0 || declined[k] || out[c.partner_id]) return;
        var cases = Math.min(want, room);
        if (cases <= 0) return;
        room -= cases; lockedCases[k] = cases;
        use(pallet, pview[c.partner_id], round(cases * pallet.lbs_per_case));
      });
    });
    todo.forEach(function (pallet, idx) {
      pallet.rank = idx + 1;
      var left = pallet.cases_free, placed = 0, backups = [];
      pallet._cands.forEach(function (c) { left -= lockedCases[keyOf(pallet.pallet_id, c.partner_id)] || 0; });
      var emit = function (c, p, cases, isLocked) {
        offers.push({
          key: keyOf(pallet.pallet_id, p.partner_id), pallet_id: pallet.pallet_id, partner_id: p.partner_id,
          partner_label: p.label, partner_type: p.type, partner_town: p.town, cases: cases,
          lbs: round(cases * pallet.lbs_per_case), score: c.score, why: c.why, transport: c.transport, transport_partner: c.transport_partner,
          planned_trip: c.planned_trip, unplanned: c.unplanned, needs_call: c.needs_call, event_date: c.event_date,
          event_start: c.event_start, event_type: c.event_type, same_day: p.same_day, trip_key: c.trip_key,
          leave_date: c.leave_date, leave_time: c.leave_time, driver: c.driver, ride_kind: c.ride_kind, locked: isLocked
        });
        placed++;
      };
      pallet._cands.forEach(function (c) {
        var p = pview[c.partner_id], k = keyOf(pallet.pallet_id, c.partner_id);
        if (declined[k] || out[c.partner_id]) return;
        if (lockedCases[k]) { emit(c, p, lockedCases[k], true); return; }
        if (left <= 0 || placed >= cfg.max_partners_per_pallet) { backups.push(c); return; }
        var roomLbs = c.appetite_lbs - get(usedLbs, p.partner_id + "|" + pallet.category);
        var kind = kindFor(pallet, p);
        // A market truck has room for a few extra pallets on top of its planned load.
        var cap = p.mobile ? cfg.mobile_market_extra_pallets : (kind === "dry" ? p.dry_pallets : p.cold_pallets);
        var roomSpace = cap - get(usedSpace, p.partner_id + "|" + kind);
        var takeLbs = Math.min(left * pallet.lbs_per_case, roomLbs, roomSpace * pallet.lbs);
        var cases = pallet.lbs_per_case ? Math.floor(takeLbs / pallet.lbs_per_case) : 0;
        cases = Math.min(cases, left);
        // Skip crumbs: an offer has to be worth a line on someone's order.
        var small = pallet.cases_free * pallet.lbs_per_case < cfg.min_offer_lbs;
        if (cases < 1 || (cases * pallet.lbs_per_case < cfg.min_offer_lbs && !small)) return;
        // Don't strand a few cases: if what's left would be a crumb, this partner takes it too.
        if ((left - cases) * pallet.lbs_per_case > 0 && (left - cases) * pallet.lbs_per_case < cfg.min_offer_lbs) cases = left;
        use(pallet, p, round(cases * pallet.lbs_per_case));
        emit(c, p, cases, false);
        left -= cases;
      });
      left = Math.max(0, left);
      pallet.cases_unplaced = left;
      pallet.lbs_unplaced = round(left * pallet.lbs_per_case);
      pallet.backups = backups.slice(0, 3).map(function (b) { return pview[b.partner_id].label + " (" + pview[b.partner_id].town + ")"; });
      // Freezing is only an answer when the whole pallet is untouched: nothing promised, nothing offered.
      pallet.fallback = left > 0 ? ((pallet.freeze_whole && placed === 0) ? "Freeze the whole pallet today" : "Offer to Houston Food Bank or another food bank") : "";
    });
    return { offers: offers, todo: todo };
  }

  // ---------------------------------------------- step 4: tonight's inbound food
  function inboundForecast(pickups, sheets, pview, today, cfg, centroids) {
    var storesToday = sheets.filter(function (s) { return s.date === today && s.stop_type === "Store pickup"; }).map(function (s) { return s.who; });
    var hist = {}, storeZip = {}, tomorrow = addDays(today, 1), rows = [];
    pickups.forEach(function (r) {
      if (r.collected_by !== "MCFB retail route") return;
      storeZip[r.store_id] = r.store_zip;
      if (r.category_as_entered === "Deli / prepared") (hist[r.store_id] = hist[r.store_id] || []).push(num(r.pounds, 0));
    });
    var rankSD = { yes: 0, "call first": 1, unknown: 2 };
    storesToday.forEach(function (s) {
      var deli = hist[s] || [], exp = deli.length ? round(deli.reduce(function (a, b) { return a + b; }, 0) / deli.length) : 0;
      if (exp <= 0) return;
      var best = null;
      Object.keys(pview).forEach(function (pid) {
        var p = pview[pid];
        if (!p.has_cooler || p.same_day === "no") return;
        var ev = null;
        for (var i = 0; i < p.events.length; i++) { var e = p.events[i]; if (e.date === tomorrow || (e.date === today && e.start >= "17:00")) { ev = e; break; } }
        if (!ev) return;
        var m = miles(centroids[storeZip[s]], centroids[p.zip]);
        if (m === null) return;
        if (!best || m < best.m || (m === best.m && rankSD[p.same_day] < rankSD[best.p.same_day])) best = { m: m, p: p, ev: ev };
      });
      if (best) rows.push({
        store_id: s, store_zip: storeZip[s] || "", expected_deli_lbs: exp, partner_id: best.p.partner_id, partner_label: best.p.label,
        partner_town: best.p.town, miles: Math.round(best.m * 10) / 10,
        distributes: (best.ev.type + " " + (best.ev.date === today ? "today" : "tomorrow") + " " + best.ev.start).trim(),
        households: best.ev.households, same_day: best.p.same_day
      });
    });
    rows.sort(function (a, b) { return b.expected_deli_lbs - a.expected_deli_lbs; });
    return rows;
  }

  // ------------------------------------------------------------------ outputs
  // Warehouse item names are terse. Partners get plain words.
  function friendlyItem(name) {
    var flags = [], words = [];
    String(name).split(/\s+/).forEach(function (w) {
      var u = w.toUpperCase();
      if (u === "ASST") flags.push("assorted"); else if (u === "FRZ") flags.push("frozen"); else if (u === "RTE") flags.push("rte");
      else if (u === "TEFAP") words.push("TEFAP"); else if (u === "GAL") words.push("gallon"); else if (u === "DZ") words.push("dozen");
      else if (/^\d+#$/.test(u)) words.push(u.replace("#", " lb")); else if (/^\d+CT$/.test(u)) words.push(u.replace("CT", " count"));
      else if (/^\d+PK$/.test(u)) words.push(u.replace("PK", " pack")); else words.push(w.toLowerCase());
    });
    var out = (flags.indexOf("frozen") >= 0 ? "frozen " : "") + (flags.indexOf("assorted") >= 0 ? "assorted " : "") + words.join(" ") + (flags.indexOf("rte") >= 0 ? ", ready to eat" : "");
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  function clock12(hhmm) { var p = hhmm.split(":"), h = +p[0], m = p[1]; return ((h + 11) % 12 + 1) + ":" + m + (h < 12 ? " AM" : " PM"); }
  // The answer has to arrive before the truck leaves or the partner sets out: 30 minutes before the earliest trip today.
  function replyBy(items, today, fallback) {
    var t = items.filter(function (it) { return it.leave_date === today && it.leave_time; }).map(function (it) { return it.leave_time; }).sort()[0];
    if (!t) return fallback + " today";
    var p = t.split(":"), mins = Math.max(0, +p[0] * 60 + +p[1] - 30);
    return clock12(("0" + Math.floor(mins / 60)).slice(-2) + ":" + ("0" + mins % 60).slice(-2)) + " today";
  }
  function emailFor(label, items, by) {
    var names = [];
    items.forEach(function (it) { var n = friendlyItem(it.item); if (names.indexOf(n) < 0) names.push(n); });
    var subject = "MCFB food offer, reply by " + by + ": " + names.slice(0, 2).join(", ").toLowerCase() + (names.length > 2 ? " and " + (names.length - 2) + " more" : "");
    var L = ["Hello " + label + " team,", "", "We have good food that needs a home before its date. Based on your schedule, we can offer you:", ""];
    items.forEach(function (it) { L.push("  - " + it.cases + " cases: " + friendlyItem(it.item) + " (about " + it.lbs + " lb, " + (it.storage === "Dry" ? "no refrigeration needed" : it.storage === "Frozen" ? "keep frozen" : "keep refrigerated") + "). Hand out by " + fmtDay(it.distribute_by) + "."); });
    L.push("", "How it gets to you:");
    var t = {}; items.forEach(function (it) { t[it.transport_partner || it.transport] = 1; });
    Object.keys(t).sort().forEach(function (x) { L.push("  - " + x); });
    L.push("", "There is no cost for this food.",
      "Reply YES to take all of it, or tell us how many cases you want. Please reply by " + by + ". After that we will offer it to another partner so it does not go to waste.",
      "", "Thank you,", "[Your name]", "Montgomery County Food Bank");
    return { subject: subject, body: L.join("\n") };
  }
  // What MCFB could not place goes to Houston Food Bank or another food bank, as staff do today by phone and email.
  function surplusEmail(pallets, today) {
    var left = pallets.filter(function (p) { return p.rank && p.lbs_unplaced > 0 && p.fallback.indexOf("Offer") === 0; });
    if (!left.length) return null;
    var lbs = left.reduce(function (t, p) { return t + p.lbs_unplaced; }, 0);
    var L = ["Hello,", "", "Montgomery County Food Bank has good food we cannot place with our own partners before its date. It is at our dock in Conroe and can be picked up today:", ""];
    left.forEach(function (p) { L.push("  - " + p.cases_unplaced + " cases: " + friendlyItem(p.item) + " (about " + p.lbs_unplaced + " lb, " + (p.storage === "Dry" ? "no refrigeration needed" : p.storage === "Frozen" ? "keep frozen" : "keep refrigerated") + "). Hand out by " + fmtDay(p.distribute_by) + "."); });
    L.push("", "Can you take any of it? Tell us which items and when you can pick up, and we will have it staged.", "", "Thank you,", "[Your name]", "Montgomery County Food Bank");
    return { subject: "Surplus food available today at MCFB: about " + lbs + " lb, " + left.length + " item" + (left.length > 1 ? "s" : ""), body: L.join("\n"), pallets: left.length, lbs: lbs };
  }
  // For partners who need a call, or whose truck leaves before an email would be read.
  function callScript(label, items) {
    var cases = items.reduce(function (t, it) { return t + it.cases; }, 0), names = [];
    items.forEach(function (it) { var n = friendlyItem(it.item).toLowerCase(); if (names.indexOf(n) < 0) names.push(n); });
    var by = items.map(function (it) { return it.distribute_by; }).sort()[0];
    return "\"Hi, this is [your name] at Montgomery County Food Bank. We have " + cases + " cases of good food close to its date: " + names.slice(0, 3).join(", ") + (names.length > 3 ? " and more" : "") + ". " +
      (items[0].transport_partner || "") + " The first of it needs to be handed out by " + fmtDay(by) + ". Can you take all of it, or how many cases?\"";
  }

  function summarize(pallets, todo, offers) {
    var sum = function (a, f) { return a.reduce(function (t, x) { return t + f(x); }, 0); };
    var atRisk = pallets.filter(function (p) { return p.action === "move_today" || p.action === "move_this_week" || p.action === "sort_first"; });
    var hold = pallets.filter(function (p) { return p.action === "hold"; });
    var freeze = atRisk.filter(function (p) { return p.freeze_whole; });
    var split = atRisk.filter(function (p) { return p.can_freeze && !p.freeze_whole; });
    var mt = pallets.filter(function (p) { return p.action === "move_today"; });
    var partners = {}; offers.forEach(function (o) { partners[o.partner_id] = 1; });
    return {
      pallets_total: pallets.length, lbs_total: sum(pallets, function (p) { return p.lbs; }),
      at_risk_pallets: atRisk.length, at_risk_lbs: sum(atRisk, function (p) { return p.lbs; }),
      move_today_pallets: mt.length, move_today_lbs: sum(mt, function (p) { return p.lbs; }),
      free_lbs: sum(todo, function (p) { return p.lbs_free; }), matched_lbs: sum(offers, function (o) { return o.lbs; }),
      unplaced_lbs: sum(todo, function (p) { return p.lbs_unplaced; }), offers: offers.length, partners_offered: Object.keys(partners).length,
      planned_trip_lbs: sum(offers.filter(function (o) { return o.planned_trip; }), function (o) { return o.lbs; }),
      freeze_pallets: freeze.length, freeze_lbs: sum(freeze, function (p) { return p.lbs; }),
      freeze_split_pallets: split.length, freeze_split_lbs: sum(split, function (p) { return p.lbs; }),
      hold_pallets: hold.length, hold_lbs: sum(hold, function (p) { return p.lbs; }),
      not_posted_at_risk: atRisk.filter(function (p) { return !p.posted; }).length,
      placeholder_at_risk: atRisk.filter(function (p) { return p.basis === "placeholder estimate"; }).length,
      rules_to_confirm: atRisk.filter(function (p) { return p.rule_status === "confirm"; }).length
    };
  }

  /* inputs: {inventory, partners, calendar, orders, sheets, pickups} as arrays of row objects.
   * config: {rules: [...], settings: {...}, centroids: {zip: [lat, long]}} */
  function run(inputs, config, today, opts) {
    var cfg = config.settings;
    var pallets = datePallets(inputs.inventory, config.rules, today, cfg);
    var pview = buildPartnerView(inputs.partners, inputs.calendar, inputs.orders || [], inputs.sheets || [], today, cfg, config.centroids);
    var inbound = inboundForecast(inputs.pickups || [], inputs.sheets || [], pview, today, cfg, config.centroids);
    var result = { today: today, today_label: longDay(today), reply_by: cfg.reply_by, inbound: inbound };
    result.pallets = pallets.filter(function (p) { return ["move_today", "move_this_week", "sort_first", "hold"].indexOf(p.action) >= 0; });
    result.all_pallets = pallets;
    result.date_problem = pallets.filter(function (p) { return p.sorted_on && p.received_date !== p.donation_date; });
    result.reallocate = function (o) {
      var a = allocate(pallets, pview, today, cfg, o);
      result.offers = a.offers;
      result.summary = summarize(pallets, a.todo, a.offers);
      return result;
    };
    return result.reallocate(opts);
  }

  // An offer is routine when it rides a trip that is already planned and nobody needs a phone call.
  function isRoutine(o) { return o.planned_trip && !o.needs_call; }
  // Which part of the day an offer leaves in. Staff work to the truck, not to the pallet.
  function waveOf(o, today) {
    if (!o.planned_trip) return "extra";
    if (o.leave_date !== today) return "later";
    return (o.leave_time && o.leave_time < "12:00") ? "am" : "pm";
  }

  function toPlain(result) {
    var strip = function (p) { var q = {}; for (var k in p) if (k !== "_cands") q[k] = p[k]; return q; };
    return { today: result.today, today_label: result.today_label, reply_by: result.reply_by, summary: result.summary,
      pallets: result.pallets.map(strip), offers: result.offers, inbound: result.inbound, date_problem: result.date_problem.map(strip) };
  }

  return { parseCSV: parseCSV, toCSV: toCSV, identify: identify, run: run, emailFor: emailFor, replyBy: replyBy, callScript: callScript, friendlyItem: friendlyItem, surplusEmail: surplusEmail, isRoutine: isRoutine, waveOf: waveOf,
    fmtDay: fmtDay, longDay: longDay, titleCase: titleCase, keyOf: keyOf, toPlain: toPlain, addDays: addDays,
    FILE_LABELS: FILE_LABELS, REQUIRED: REQUIRED };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Engine;
