#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const failures = [];
const checks = [];

function pass(message) {
  checks.push({ status: "pass", message });
}

function assert(condition, message) {
  if (condition) return;
  failures.push(message);
}

function read(relative) {
  const absolute = path.join(root, relative);
  assert(fs.existsSync(absolute), `Missing required file: ${relative}`);
  return fs.existsSync(absolute) ? fs.readFileSync(absolute, "utf8") : "";
}

function hash(relative) {
  return crypto.createHash("sha256").update(fs.readFileSync(path.join(root, relative))).digest("hex");
}

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

const requiredFiles = [
  "skills/co2-growth-dynamics/SKILL.md",
  "skills/co2-growth-dynamics/references/methods.md",
  "skills/co2-growth-dynamics/scripts/analyze.mjs",
  "data/mauna-loa-co2-1958-2020.csv",
  "data/PROVENANCE.md",
  "site/index.html",
  "site/styles.css",
  "site/app.js",
  "site/data/analysis.json",
  "site/figures/co2-series.svg",
  "site/figures/period-trends.svg",
  "site/figures/seasonal-cycle.svg",
  "workflow/run-manifest.json",
  "workflow/INVOCATION.md",
];
for (const relative of requiredFiles) assert(fs.existsSync(path.join(root, relative)), `Missing required file: ${relative}`);
if (!failures.length) pass(`All ${requiredFiles.length} required project files exist.`);

let analysis;
let manifest;
try {
  analysis = JSON.parse(read("site/data/analysis.json"));
  manifest = JSON.parse(read("workflow/run-manifest.json"));
  pass("Analysis JSON and run manifest parse successfully.");
} catch (error) {
  failures.push(`JSON parse failure: ${error.message}`);
}

if (analysis && manifest) {
  const series = analysis.series;
  assert(Array.isArray(series) && series.length === manifest.input.rows, "Manifest row count does not match analysis series.");
  assert(new Set(series.map((row) => row.date)).size === series.length, "Analysis series contains duplicate dates.");
  assert(series.every((row, index) => index === 0 || row.date > series[index - 1].date), "Analysis series is not strictly chronological.");
  assert(series.every((row) => finite(row.raw) && finite(row.adjusted) && finite(row.residual) && finite(row.decimalYear)), "Analysis series contains a non-finite numeric value.");
  assert(series.every((row) => Math.abs(row.raw - row.adjusted - row.residual) < 0.0002), "Seasonal residual identity failed.");
  pass(`${series.length} observations are unique, chronological, finite, and preserve the residual identity.`);

  const audit = analysis.meta.audit;
  assert(audit.expectedMonths === audit.observedMonths + audit.missingMonths.length, "Calendar audit counts do not reconcile.");
  assert(audit.observedMonths === series.length, "Calendar audit observed count mismatches series length.");
  assert(audit.missingMonths.every((value) => /^\d{4}-\d{2}$/.test(value)), "Missing month is not in YYYY-MM format.");
  pass(`Calendar audit reconciles ${audit.expectedMonths} expected months, ${audit.observedMonths} observed, and ${audit.missingMonths.length} documented gaps.`);

  assert(analysis.periods.length === 4, "Expected full record plus three period trends.");
  for (const period of analysis.periods) {
    assert(period.nMonths >= 180, `Period ${period.id} has fewer than 180 months.`);
    assert(period.spanYears >= 18, `Period ${period.id} spans fewer than 18 years.`);
    assert(finite(period.slope) && finite(period.ciLow) && finite(period.ciHigh), `Period ${period.id} has non-finite trend values.`);
    assert(period.ciLow <= period.slope && period.slope <= period.ciHigh, `Period ${period.id} confidence interval does not bracket the slope.`);
    assert(period.hacLagMonths >= 1 && period.hacLagMonths <= 12, `Period ${period.id} has an invalid HAC lag.`);
  }
  pass("All four trend windows pass coverage, finiteness, HAC-lag, and interval-bracketing checks.");

  const early = analysis.periods.find((item) => item.id === "p1960_1979");
  const late = analysis.periods.find((item) => item.id === "p2000_2019");
  const acceleration = late.slope - early.slope;
  assert(Math.abs(acceleration - analysis.summary.acceleration.difference) < 0.001, "Acceleration contrast does not match period slopes.");
  pass("Late-minus-early acceleration reconciles with the two source trend estimates.");

  assert(analysis.summary.endpoint.complete === (analysis.summary.endpoint.monthsObserved === 12), "Endpoint completeness flag is inconsistent.");
  const lastYear = analysis.summary.endpoint.year;
  assert(analysis.annualMeans.filter((item) => item.year === lastYear).every((item) => !item.complete && item.adjustedMean === null), "Incomplete endpoint year leaked into annual means.");
  pass("Incomplete endpoint year is excluded from annual means and complete-year summaries.");

  const incompleteYears = new Set(analysis.annualMeans.filter((item) => !item.complete).map((item) => item.year));
  assert(analysis.climatology.every((item) => item.nYears === analysis.annualMeans.filter((year) => year.complete).length), "Seasonal climatology sample does not match complete years.");
  assert(incompleteYears.size >= 2, "Expected incomplete first and final years to be detected.");
  pass("Seasonal climatology uses complete calendar years only.");

  assert(manifest.input.sha256 === hash(manifest.input.path), "Input SHA-256 does not match manifest.");
  assert(manifest.skill.definitionSha256 === hash(manifest.skill.definition), "SKILL.md SHA-256 does not match manifest.");
  assert(manifest.skill.methodsSha256 === hash(manifest.skill.methods), "Methods SHA-256 does not match manifest.");
  for (const output of manifest.outputs) {
    const relative = `site/${output.path}`;
    assert(fs.existsSync(path.join(root, relative)), `Manifest output missing: ${relative}`);
    assert(output.sha256 === hash(relative), `Output SHA-256 mismatch: ${relative}`);
    assert(output.bytes === fs.statSync(path.join(root, relative)).size, `Output size mismatch: ${relative}`);
  }
  pass("Input, skill definitions, methods, and all generated outputs match their manifest hashes.");

  for (const figure of ["site/figures/co2-series.svg", "site/figures/period-trends.svg", "site/figures/seasonal-cycle.svg"]) {
    const svg = read(figure);
    assert(svg.startsWith("<svg") && svg.includes("</svg>"), `${figure} is not a complete standalone SVG.`);
    assert(!/\b(?:NaN|undefined|Infinity)\b/.test(svg), `${figure} contains an invalid rendered value.`);
  }
  pass("All standalone SVG figures are complete and contain no invalid rendered values.");
}

const html = read("site/index.html");
const app = read("site/app.js");
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const dynamicIds = new Set(["chart-crosshair", "chart-active-dot"]);
const referencedIds = [...app.matchAll(/getElementById\("([^"]+)"\)/g)].map((match) => match[1]);
const missingIds = [...new Set(referencedIds.filter((id) => !htmlIds.has(id) && !dynamicIds.has(id)))];
assert(missingIds.length === 0, `app.js references missing HTML ids: ${missingIds.join(", ")}`);
if (!missingIds.length) pass(`All ${new Set(referencedIds).size} JavaScript DOM references resolve to the page or generated SVG.`);

for (const relative of ["site/index.html", "site/styles.css", "site/app.js", "site/data/analysis.json"]) {
  assert(!/<script[^>]+src="https?:|@import\s+url\(["']?https?:/.test(read(relative)), `${relative} has an undeclared external rendering dependency.`);
}
pass("The static site has no external rendering scripts, styles, or font dependencies.");

assert(JSON.stringify(analysis?.qualityChecks?.map((item) => item.status) ?? []) === JSON.stringify(["pass", "pass", "pass", "pass", "pass"]), "Embedded workflow quality checks did not all pass.");
if (!failures.length) {
  console.log(`VERIFY PASS: ${checks.length} verification groups passed.`);
  checks.forEach((item) => console.log(`  ✓ ${item.message}`));
  process.exit(0);
}

console.error(`VERIFY FAIL: ${failures.length} problem(s) found.`);
failures.forEach((message) => console.error(`  ✗ ${message}`));
process.exit(1);
