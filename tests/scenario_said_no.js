/* Staff approve the routine plan, then two partners say no. Re-run and write the result so
 * tests/verify_output.py can confirm every rule still holds after reassignment.
 *   node tests/scenario_said_no.js && python3 tests/verify_output.py . out/run_after_no.json
 */
const fs = require("fs"), path = require("path");
const Engine = require("../engine/engine.js");
const root = path.resolve(__dirname, "..");
const config = { rules: Engine.parseCSV(fs.readFileSync(path.join(root, "config/shelf_life_rules.csv"), "utf8")),
  settings: JSON.parse(fs.readFileSync(path.join(root, "config/settings.json"), "utf8")), centroids: {} };
Engine.parseCSV(fs.readFileSync(path.join(root, "config/zip_centroids.csv"), "utf8")).forEach(r => { config.centroids[r.zip] = [+r.lat, +r.long]; });
const inputs = {};
fs.readdirSync(path.join(root, "sample-data")).forEach(f => { const t = fs.readFileSync(path.join(root, "sample-data", f), "utf8"), k = Engine.identify(t); if (k) inputs[k] = Engine.parseCSV(t); });
const run = Engine.run(inputs, config, "2026-12-11");
const before = run.offers.length, locked = {}, declined = {}, out = {};
run.offers.filter(Engine.isRoutine).forEach(o => { locked[o.key] = o.cases; });
const lockedLbs = run.offers.filter(Engine.isRoutine).reduce((t, o) => t + o.lbs, 0);
// The two partners carrying the most routine pounds say no to everything.
const load = {}; run.offers.filter(Engine.isRoutine).forEach(o => { load[o.partner_id] = (load[o.partner_id] || 0) + o.lbs; });
const naysayers = Object.keys(load).sort((a, b) => load[b] - load[a]).slice(0, 2);
const nRoutine = Object.keys(locked).length;
naysayers.forEach(p => { out[p] = true; });
let freed = 0;
run.offers.forEach(o => { if (naysayers.includes(o.partner_id)) { declined[o.key] = true; delete locked[o.key]; freed += o.lbs; } });
run.reallocate({ locked, declined, out });
const kept = run.offers.filter(o => o.locked);
const ok1 = kept.every(o => locked[o.key] === o.cases) && kept.length === Object.keys(locked).length;
const ok2 = run.offers.every(o => !declined[o.key] && !out[o.partner_id]);
console.log(`routine approved: ${nRoutine} offers, ${lockedLbs} lb`);
console.log(`said no: ${naysayers.join(", ")} (${freed} lb freed)`);
console.log(`${ok1 ? "PASS" : "FAIL"} every approved offer kept its partner and cases after reassignment`);
console.log(`${ok2 ? "PASS" : "FAIL"} no partner who said no is offered anything again`);
console.log(`offers before ${before}, after ${run.offers.length}. Unplaced after: ${run.summary.unplaced_lbs} lb (was ${Engine.run(inputs, config, "2026-12-11").summary.unplaced_lbs} lb)`);
fs.writeFileSync(path.join(root, "out/run_after_no.json"), JSON.stringify(Engine.toPlain(run)));
process.exit(ok1 && ok2 ? 0 : 1);
