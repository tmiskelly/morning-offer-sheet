#!/usr/bin/env node
/* Run the morning list from the command line and rebuild the page.
 *
 *   node engine/cli.js --data sample-data --today 2026-12-11 --out out
 *
 * Needs Node 16 or later. Nothing to install. It reads every .csv in --data and works out
 * which export each one is from its columns, so file names don't matter.
 */
const fs = require("fs");
const path = require("path");
const Engine = require("./engine.js");

const ROOT = path.resolve(__dirname, "..");
const args = {};
process.argv.slice(2).forEach((a, i, all) => { if (a.startsWith("--")) args[a.slice(2)] = all[i + 1]; });
const dataDir = path.resolve(args.data || path.join(ROOT, "sample-data"));
const outDir = path.resolve(args.out || path.join(ROOT, "out"));
const confDir = path.resolve(args.config || path.join(ROOT, "config"));

function loadConfig() {
  const centroids = {};
  Engine.parseCSV(fs.readFileSync(path.join(confDir, "zip_centroids.csv"), "utf8")).forEach(r => { centroids[r.zip] = [Number(r.lat), Number(r.long)]; });
  return {
    rules: Engine.parseCSV(fs.readFileSync(path.join(confDir, "shelf_life_rules.csv"), "utf8")),
    settings: JSON.parse(fs.readFileSync(path.join(confDir, "settings.json"), "utf8")),
    centroids
  };
}
function loadData() {
  const texts = {};
  fs.readdirSync(dataDir).filter(f => f.toLowerCase().endsWith(".csv")).forEach(f => {
    const text = fs.readFileSync(path.join(dataDir, f), "utf8"), kind = Engine.identify(text);
    if (kind) texts[kind] = text;
  });
  const missing = Engine.REQUIRED.filter(k => !texts[k]);
  if (missing.length) { console.error("Missing required export(s): " + missing.map(k => Engine.FILE_LABELS[k]).join("; ")); process.exit(1); }
  return texts;
}

const config = loadConfig(), texts = loadData(), inputs = {};
Object.keys(texts).forEach(k => { inputs[k] = Engine.parseCSV(texts[k]); });
// Default "today" is the newest received date in the inventory export: the morning the snapshot was taken.
const today = args.today || inputs.inventory.map(r => r.received_date).sort().pop();
const result = Engine.run(inputs, config, today);
const pal = {}; result.pallets.forEach(p => { pal[p.pallet_id] = p; });
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, "offer_list.csv"), Engine.toCSV(
  ["approve (staff)", "rank", "pallet_id", "location", "item", "storage", "days_left", "distribute_by", "date_basis", "partner_id", "partner",
    "town", "cases", "lbs", "how_it_gets_there", "needs_a_call", "why_this_partner", "backups"],
  result.offers.map(o => { const p = pal[o.pallet_id]; return ["", p.rank, p.pallet_id, p.location, p.item, p.storage, p.days_left, p.distribute_by, p.basis,
    o.partner_id, o.partner_label, o.partner_town, o.cases, o.lbs, o.transport, o.needs_call, o.why.join("; "), p.backups.join("; ")]; })));

const byPartner = {};
result.offers.forEach(o => { const p = pal[o.pallet_id]; (byPartner[o.partner_id] = byPartner[o.partner_id] || []).push(Object.assign({}, o, { item: p.item, storage: p.storage, distribute_by: p.distribute_by })); });
let md = `# Offer email drafts for ${Engine.fmtDay(today)}\n\nDrafts only. A staff member approves and sends each one.\n`;
Object.keys(byPartner).sort().forEach(pid => { const m = Engine.emailFor(byPartner[pid][0].partner_label, byPartner[pid], Engine.replyBy(byPartner[pid], today, result.reply_by));
  md += `\n---\n\n## ${byPartner[pid][0].partner_label} (${pid})\n\n**Subject:** ${m.subject}\n\n\`\`\`\n${m.body}\n\`\`\`\n`; });
const surplus = Engine.surplusEmail(result.pallets, today);
if (surplus) md += `\n---\n\n## Houston Food Bank and other food banks: what has no home yet\n\n**Subject:** ${surplus.subject}\n\n\`\`\`\n${surplus.body}\n\`\`\`\n`;
fs.writeFileSync(path.join(outDir, "offer_emails.md"), md);

const cols = ["pallet_id", "location", "item", "category", "storage", "source", "donation_date", "received_date", "date_on_label", "distribute_by",
  "days_left", "basis", "guide_line", "rule_status", "action", "cases_on_hand", "cases_promised", "cases_free", "lbs", "posted", "can_freeze"];
const sorted = result.all_pallets.slice().sort((a, b) => (a.days_left === null) - (b.days_left === null) || (a.days_left || 0) - (b.days_left || 0));
fs.writeFileSync(path.join(outDir, "pallet_dates.csv"), Engine.toCSV(cols, sorted.map(p => cols.map(c => p[c]))));
fs.writeFileSync(path.join(outDir, "run.json"), JSON.stringify(Engine.toPlain(result), null, 1));

// Build the page: the engine, the rules and this morning's exports all travel inside one HTML file.
const tplPath = path.join(__dirname, "page_template.html");
if (fs.existsSync(tplPath)) {
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
  const safe = s => s.replace(/<\//g, "<\\/").split(LS).join("\\u2028").split(PS).join("\\u2029");
  const boot = { config, today, files: texts, sample: /sample-data$/.test(dataDir) };
  const page = fs.readFileSync(tplPath, "utf8")
    .replace("/*__ENGINE__*/", () => safe(fs.readFileSync(path.join(__dirname, "engine.js"), "utf8")))
    .replace("/*__BOOT__*/null", () => safe(JSON.stringify(boot)));
  fs.writeFileSync(path.join(outDir, "morning_offer_sheet.html"), page);
}

const s = result.summary, n = x => x.toLocaleString("en-US");
const routine = result.offers.filter(Engine.isRoutine);
console.log(`Morning list for ${Engine.fmtDay(today)}`);
console.log(`  At risk (5 days or less): ${s.at_risk_pallets} pallets, ${n(s.at_risk_lbs)} lb`);
console.log(`  Move today (2 days or less): ${s.move_today_pallets} pallets, ${n(s.move_today_lbs)} lb`);
console.log(`  Not yet promised: ${n(s.free_lbs)} lb. Matched to partners: ${n(s.matched_lbs)} lb in ${s.offers} offers to ${s.partners_offered} partners`);
console.log(`  Routine (planned trip, no call needed): ${routine.length} offers, ${n(routine.reduce((t, o) => t + o.lbs, 0))} lb. Needs a staff call: ${s.offers - routine.length} offers`);
console.log(`  No home yet: ${n(s.unplaced_lbs)} lb. Can be frozen whole: ${s.freeze_pallets} pallets, ${n(s.freeze_lbs)} lb. Freezable but already split by orders: ${s.freeze_split_pallets} pallets`);
console.log(`  Hold for staff (past date): ${s.hold_pallets} pallets, ${n(s.hold_lbs)} lb`);
console.log(`  Wrote: ${outDir}`);
