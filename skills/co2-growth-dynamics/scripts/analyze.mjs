#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_INPUT = "data/mauna-loa-co2-1958-2020.csv";
const DEFAULT_SITE = "site";
const DEFAULT_MANIFEST = "workflow/run-manifest.json";
const PERIODS = [
  { id: "p1960_1979", label: "1960–1979", startYear: 1960, endYear: 1979 },
  { id: "p1980_1999", label: "1980–1999", startYear: 1980, endYear: 1999 },
  { id: "p2000_2019", label: "2000–2019", startYear: 2000, endYear: 2019 },
];
const MONTH_LABELS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
const SOURCE = {
  organization: "Scripps CO₂ Program",
  title: "Monthly atmospheric CO2 at Mauna Loa",
  url: "https://scrippsco2.ucsd.edu/data/atmospheric_co2/primary_mlo_co2_record",
  distribution: "vega-datasets@3.3.1 (npm, CC BY 4.0)",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  paper: {
    citation: "Keeling et al. (1976), Tellus 28(6), 538–551",
    doi: "https://doi.org/10.1111/j.2153-3490.1976.tb00701.x",
  },
};

function parseArgs(argv) {
  const args = { input: DEFAULT_INPUT, site: DEFAULT_SITE, manifest: DEFAULT_MANIFEST };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!["--input", "--site", "--manifest"].includes(flag) || !argv[i + 1]) {
      throw new Error(`Unknown or incomplete argument: ${flag}`);
    }
    args[flag.slice(2)] = argv[i + 1];
    i += 1;
  }
  return args;
}

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function round(value, digits = 4) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function isoMonth(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthIndex(year, month) {
  return year * 12 + (month - 1);
}

function parseInput(csvText, inputName) {
  const lines = csvText.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) throw new Error("Input CSV has no observations.");
  const header = lines.shift().split(",").map((cell) => cell.trim());
  const expectedHeader = ["Date", "CO2", "adjusted CO2"];
  if (header.length !== expectedHeader.length || header.some((cell, index) => cell !== expectedHeader[index])) {
    throw new Error(`Unexpected header in ${inputName}: ${header.join(",")}`);
  }

  const rejected = [];
  const rows = [];
  lines.forEach((line, index) => {
    const cells = line.split(",").map((cell) => cell.trim());
    const dateMatch = /^(\d{4})-(\d{2})-01$/.exec(cells[0] ?? "");
    const raw = Number(cells[1]);
    const adjusted = Number(cells[2]);
    const rowNumber = index + 2;
    if (
      cells.length !== 3 ||
      !dateMatch ||
      !Number.isFinite(raw) ||
      !Number.isFinite(adjusted) ||
      raw < 300 ||
      raw > 500 ||
      adjusted < 300 ||
      adjusted > 500
    ) {
      rejected.push({ row: rowNumber, reason: "schema, date, finite-value, or range failure" });
      return;
    }
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    if (month < 1 || month > 12) {
      rejected.push({ row: rowNumber, reason: "calendar month out of range" });
      return;
    }
    rows.push({
      date: cells[0],
      year,
      month,
      decimalYear: year + (month - 1) / 12,
      raw: round(raw, 2),
      adjusted: round(adjusted, 2),
      residual: round(raw - adjusted, 4),
    });
  });

  if (rejected.length) {
    throw new Error(`Rejected ${rejected.length} invalid row(s): ${JSON.stringify(rejected.slice(0, 5))}`);
  }
  if (rows.length < 120) throw new Error("At least 120 valid months are required.");

  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.date)) throw new Error(`Duplicate month: ${row.date}`);
    seen.add(row.date);
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}

function auditMonths(rows) {
  const byDate = new Set(rows.map((row) => row.date));
  const first = rows[0];
  const last = rows[rows.length - 1];
  const firstIndex = monthIndex(first.year, first.month);
  const lastIndex = monthIndex(last.year, last.month);
  const missingMonths = [];
  for (let index = firstIndex; index <= lastIndex; index += 1) {
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (!byDate.has(`${key}-01`)) missingMonths.push(key);
  }
  return {
    firstMonth: rows[0].date.slice(0, 7),
    lastMonth: rows[rows.length - 1].date.slice(0, 7),
    expectedMonths: lastIndex - firstIndex + 1,
    observedMonths: rows.length,
    missingMonths,
  };
}

function invert2x2(matrix) {
  const [[a, b], [c, d]] = matrix;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    throw new Error("Singular design matrix.");
  }
  return [
    [d / determinant, -b / determinant],
    [-c / determinant, a / determinant],
  ];
}

function multiply2(a, b) {
  return [
    [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
    [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
  ];
}

function linearTrend(points, valueKey = "adjusted") {
  const n = points.length;
  if (n < 3) throw new Error("At least three points are required for a trend.");
  let meanX = 0;
  let meanY = 0;
  for (const point of points) {
    meanX += point.decimalYear / n;
    meanY += point[valueKey] / n;
  }
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const point of points) {
    const dx = point.decimalYear - meanX;
    const dy = point[valueKey] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const residuals = points.map((point) => point[valueKey] - (intercept + slope * point.decimalYear));
  const lag = Math.max(1, Math.min(12, Math.floor(4 * (n / 100) ** (2 / 9))));

  let xtx00 = n;
  let xtx01 = 0;
  let xtx11 = 0;
  const centered = points.map((point) => ({
    x: point.decimalYear - meanX,
    residual: point[valueKey] - (intercept + slope * point.decimalYear),
  }));
  for (const item of centered) {
    xtx01 += item.x;
    xtx11 += item.x * item.x;
  }
  const xtx = [
    [xtx00, xtx01],
    [xtx01, xtx11],
  ];
  const meat = [
    [0, 0],
    [0, 0],
  ];
  const scores = centered.map((item) => [item.residual, item.x * item.residual]);
  for (let t = 0; t < n; t += 1) {
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 2; c += 1) meat[r][c] += scores[t][r] * scores[t][c];
    }
  }
  for (let l = 1; l <= lag; l += 1) {
    const weight = 1 - l / (lag + 1);
    for (let t = l; t < n; t += 1) {
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          meat[r][c] +=
            weight * (scores[t][r] * scores[t - l][c] + scores[t - l][r] * scores[t][c]);
        }
      }
    }
  }
  const bread = invert2x2(xtx);
  const covariance = multiply2(multiply2(bread, meat), bread);
  const slopeSe = Math.sqrt(Math.max(0, covariance[1][1]));
  const ciLow = slope - 1.96 * slopeSe;
  const ciHigh = slope + 1.96 * slopeSe;
  const spanYears = points[n - 1].decimalYear - points[0].decimalYear;
  return {
    nMonths: n,
    startDate: points[0].date,
    endDate: points[n - 1].date,
    slope: round(slope, 4),
    slopeSe: round(slopeSe, 4),
    ciLow: round(ciLow, 4),
    ciHigh: round(ciHigh, 4),
    perDecade: round(slope * 10, 3),
    changeAcrossWindow: round(slope * spanYears, 3),
    intercept: round(intercept, 5),
    rSquared: round(1 - residuals.reduce((sum, value) => sum + value * value, 0) / syy, 5),
    hacLagMonths: lag,
    spanYears: round(spanYears, 3),
  };
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values, sample = true) {
  const avg = mean(values);
  const denominator = sample ? values.length - 1 : values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / denominator);
}

function calculateAnnualMeans(rows) {
  const years = [...new Set(rows.map((row) => row.year))].sort((a, b) => a - b);
  return years
    .map((year) => {
      const subset = rows.filter((row) => row.year === year);
      return {
        year,
        nMonths: subset.length,
        complete: subset.length === 12,
        rawMean: subset.length === 12 ? round(mean(subset.map((row) => row.raw)), 3) : null,
        adjustedMean: subset.length === 12 ? round(mean(subset.map((row) => row.adjusted)), 3) : null,
      };
    })
    .filter((item) => item.nMonths > 0);
}

function calculateClimatology(rows, startYear = null, endYear = null) {
  const completeYears = new Set(calculateAnnualMeans(rows).filter((item) => item.complete).map((item) => item.year));
  const eligible = rows.filter(
    (row) =>
      completeYears.has(row.year) &&
      (startYear === null || row.year >= startYear) &&
      (endYear === null || row.year <= endYear),
  );
  return MONTH_LABELS.map((label, index) => {
    const month = index + 1;
    const values = eligible.filter((row) => row.month === month).map((row) => row.residual);
    if (values.length < 2) throw new Error(`Insufficient complete-year residual data for month ${month}.`);
    return {
      month,
      label,
      nYears: values.length,
      meanResidual: round(mean(values), 4),
      sd: round(standardDeviation(values), 4),
      min: round(Math.min(...values), 4),
      max: round(Math.max(...values), 4),
    };
  });
}

function summarizeClimatology(climatology) {
  const peak = climatology.reduce((best, item) => (item.meanResidual > best.meanResidual ? item : best));
  const trough = climatology.reduce((best, item) => (item.meanResidual < best.meanResidual ? item : best));
  return {
    peakMonth: peak.month,
    peakLabel: peak.label,
    peakResidual: peak.meanResidual,
    troughMonth: trough.month,
    troughLabel: trough.label,
    troughResidual: trough.meanResidual,
    amplitude: round(peak.meanResidual - trough.meanResidual, 4),
    completeYears: climatology[0]?.nYears ?? 0,
  };
}

function addRollingDifferences(rows) {
  const byIndex = new Map(rows.map((row) => [monthIndex(row.year, row.month), row]));
  return rows.map((row) => {
    const prior = byIndex.get(monthIndex(row.year, row.month) - 12);
    return {
      ...row,
      diff12: prior ? round(row.adjusted - prior.adjusted, 3) : null,
    };
  });
}

function calculateAnnualGrowth(series) {
  const years = [...new Set(series.map((row) => row.year))].sort((a, b) => a - b);
  return years
    .map((year) => {
      const values = series.filter((row) => row.year === year);
      const differences = values.map((row) => row.diff12);
      const complete = values.length === 12 && differences.every((value) => value !== null);
      return {
        year,
        nMonths: values.length,
        complete,
        meanDiff12: complete ? round(mean(differences), 3) : null,
      };
    })
    .filter((item) => item.complete);
}

function xmlEscape(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function linePath(points) {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

function createSeriesFigure(analysis) {
  const width = 1000;
  const height = 430;
  const margin = { top: 44, right: 34, bottom: 62, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const years = analysis.series.map((row) => row.decimalYear);
  const values = analysis.series.flatMap((row) => [row.raw, row.adjusted]);
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  const minValue = Math.floor(Math.min(...values) / 20) * 20;
  const maxValue = Math.ceil(Math.max(...values) / 20) * 20;
  const sx = (year) => margin.left + ((year - minYear) / (maxYear - minYear)) * innerW;
  const sy = (value) => margin.top + ((maxValue - value) / (maxValue - minValue)) * innerH;
  const rawPath = linePath(analysis.series.map((row) => [sx(row.decimalYear), sy(row.raw)]));
  const adjustedPath = linePath(analysis.series.map((row) => [sx(row.decimalYear), sy(row.adjusted)]));
  const yTicks = [];
  for (let value = minValue; value <= maxValue; value += 20) yTicks.push(value);
  const xTicks = [1960, 1970, 1980, 1990, 2000, 2010, 2020];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Mauna Loa monthly atmospheric CO2, 1958–2020</title>
  <desc id="desc">Raw and seasonally adjusted monthly CO2 concentration show a sustained rise from ${analysis.summary.first.raw} to ${analysis.summary.last.raw} ppm.</desc>
  <rect width="${width}" height="${height}" rx="20" fill="#fbfaf5"/>
  <g font-family="'Segoe UI', 'Microsoft YaHei', sans-serif">
    <text x="${margin.left}" y="27" font-size="18" font-weight="700" fill="#18312f">月度 CO₂ 浓度与季节调整序列</text>
    <g stroke="#d8ded9" stroke-width="1">
      ${yTicks.map((value) => `<line x1="${margin.left}" x2="${width - margin.right}" y1="${sy(value)}" y2="${sy(value)}"/>`).join("")}
      ${xTicks.map((year) => `<line x1="${sx(year)}" x2="${sx(year)}" y1="${margin.top}" y2="${height - margin.bottom}"/>`).join("")}
    </g>
    <g fill="#576965" font-size="12">
      ${yTicks.map((value) => `<text x="${margin.left - 10}" y="${sy(value) + 4}" text-anchor="end">${value}</text>`).join("")}
      ${xTicks.map((year) => `<text x="${sx(year)}" y="${height - margin.bottom + 24}" text-anchor="middle">${year}</text>`).join("")}
    </g>
    <path d="${rawPath}" fill="none" stroke="#d17b58" stroke-width="1.5" opacity="0.72"/>
    <path d="${adjustedPath}" fill="none" stroke="#0d716c" stroke-width="2.5"/>
    <g font-size="13" fill="#29413e">
      <line x1="${margin.left + 6}" x2="${margin.left + 36}" y1="17" y2="17" stroke="#d17b58" stroke-width="2"/>
      <text x="${margin.left + 43}" y="21">月度观测</text>
      <line x1="${margin.left + 122}" x2="${margin.left + 152}" y1="17" y2="17" stroke="#0d716c" stroke-width="2.5"/>
      <text x="${margin.left + 159}" y="21">季节调整</text>
    </g>
    <text transform="translate(18 ${height / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="#415954">CO₂ 浓度（ppm）</text>
    <text x="${width - margin.right}" y="${height - 12}" text-anchor="end" font-size="11" fill="#6b7c78">来源：Scripps CO₂ Program · CC BY 4.0 · 月值有效记录</text>
  </g>
</svg>`;
}

function createTrendFigure(analysis) {
  const width = 1000;
  const height = 390;
  const margin = { top: 48, right: 70, bottom: 56, left: 175 };
  const innerW = width - margin.left - margin.right;
  const items = analysis.periods;
  const minX = 0;
  const maxX = Math.ceil(Math.max(...items.map((item) => item.ciHigh)) * 2) / 2 + 0.25;
  const sx = (value) => margin.left + ((value - minX) / (maxX - minX)) * innerW;
  const rowH = (height - margin.top - margin.bottom) / items.length;
  const ticks = [];
  for (let value = 0; value <= maxX; value += 0.5) ticks.push(value);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Seasonally adjusted CO2 trend by analysis window</title>
  <desc id="desc">Linear trend estimates with 95 percent Newey-West HAC confidence intervals for the full record and three equal-length periods.</desc>
  <rect width="${width}" height="${height}" rx="20" fill="#fbfaf5"/>
  <g font-family="'Segoe UI', 'Microsoft YaHei', sans-serif">
    <text x="28" y="29" font-size="18" font-weight="700" fill="#18312f">各时间窗口的 CO₂ 增长趋势</text>
    <g stroke="#d8ded9" stroke-width="1">
      ${ticks.map((value) => `<line x1="${sx(value)}" x2="${sx(value)}" y1="${margin.top - 4}" y2="${height - margin.bottom + 4}"/>`).join("")}
    </g>
    ${items
      .map((item, index) => {
        const cy = margin.top + rowH * index + rowH / 2;
        const color = index === 0 ? "#405a57" : ["#c27858", "#d8a43f", "#0d716c"][index - 1];
        return `<text x="${margin.left - 18}" y="${cy + 5}" text-anchor="end" font-size="14" fill="#29413e">${xmlEscape(item.label)}</text>
        <line x1="${sx(item.ciLow)}" x2="${sx(item.ciHigh)}" y1="${cy}" y2="${cy}" stroke="${color}" stroke-width="5" stroke-linecap="round" opacity="0.38"/>
        <circle cx="${sx(item.slope)}" cy="${cy}" r="8" fill="${color}" stroke="#fbfaf5" stroke-width="3"/>
        <text x="${sx(item.ciHigh) + 12}" y="${cy + 5}" font-size="13" font-weight="700" fill="#29413e">${item.slope.toFixed(2)} ppm/年</text>`;
      })
      .join("")}
    <g fill="#576965" font-size="12">
      ${ticks.map((value) => `<text x="${sx(value)}" y="${height - margin.bottom + 26}" text-anchor="middle">${value.toFixed(1)}</text>`).join("")}
    </g>
    <text x="${margin.left + innerW / 2}" y="${height - 10}" text-anchor="middle" font-size="13" fill="#415954">季节调整浓度线性趋势（ppm/年）；圆点与横线为估计值及 HAC 95% 区间</text>
  </g>
</svg>`;
}

function createSeasonalFigure(analysis) {
  const width = 1000;
  const height = 400;
  const margin = { top: 48, right: 34, bottom: 62, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const values = analysis.climatology.flatMap((item) => [item.min, item.max]).concat([0]);
  const limit = Math.ceil(Math.max(...values.map(Math.abs)) * 2) / 2 + 0.5;
  const y = (value) => margin.top + ((limit - value) / (2 * limit)) * innerH;
  const slot = innerW / 12;
  const zeroY = y(0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Average seasonal residual by calendar month</title>
  <desc id="desc">Average residual of raw minus seasonally adjusted CO2 peaks in ${analysis.summary.seasonality.peakLabel} and reaches its minimum in ${analysis.summary.seasonality.troughLabel}.</desc>
  <rect width="${width}" height="${height}" rx="20" fill="#fbfaf5"/>
  <g font-family="'Segoe UI', 'Microsoft YaHei', sans-serif">
    <text x="${margin.left}" y="29" font-size="18" font-weight="700" fill="#18312f">全年季节性残差：${xmlEscape(analysis.summary.seasonality.peakLabel)}高、${xmlEscape(analysis.summary.seasonality.troughLabel)}低</text>
    <g stroke="#d8ded9" stroke-width="1">
      ${[-4, -2, 0, 2, 4]
        .filter((value) => Math.abs(value) <= limit)
        .map((value) => `<line x1="${margin.left}" x2="${width - margin.right}" y1="${y(value)}" y2="${y(value)}" ${value === 0 ? 'stroke="#78908b" stroke-width="1.5"' : ""}/>`)
        .join("")}
    </g>
    ${analysis.climatology
      .map((item, index) => {
        const cx = margin.left + slot * index + slot / 2;
        const top = y(Math.max(item.meanResidual, 0));
        const bottom = y(Math.min(item.meanResidual, 0));
        const color = item.meanResidual >= 0 ? "#d17b58" : "#0d716c";
        return `<line x1="${cx}" x2="${cx}" y1="${y(item.max)}" y2="${y(item.min)}" stroke="#78908b" stroke-width="2" opacity="0.45"/>
        <line x1="${cx - 8}" x2="${cx + 8}" y1="${y(item.max)}" y2="${y(item.max)}" stroke="#78908b" stroke-width="2"/>
        <line x1="${cx - 8}" x2="${cx + 8}" y1="${y(item.min)}" y2="${y(item.min)}" stroke="#78908b" stroke-width="2"/>
        <rect x="${cx - 20}" y="${Math.min(top, bottom)}" width="40" height="${Math.max(2, Math.abs(bottom - top))}" rx="5" fill="${color}" opacity="0.86"/>`;
      })
      .join("")}
    <g fill="#576965" font-size="12">
      ${[-4, -2, 0, 2, 4]
        .filter((value) => Math.abs(value) <= limit)
        .map((value) => `<text x="${margin.left - 10}" y="${y(value) + 4}" text-anchor="end">${value > 0 ? "+" : ""}${value}</text>`)
        .join("")}
      ${analysis.climatology
        .map((item, index) => `<text x="${margin.left + slot * index + slot / 2}" y="${height - margin.bottom + 24}" text-anchor="middle">${item.label}</text>`)
        .join("")}
    </g>
    <text transform="translate(18 ${height / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="#415954">相对季节调整序列的残差（ppm）</text>
    <text x="${width - margin.right}" y="${height - 10}" text-anchor="end" font-size="11" fill="#6b7c78">柱：各月多年均值；细线：完整年份中的最小–最大范围</text>
  </g>
</svg>`;
}

function writeText(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, "utf8");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(args.input);
  const siteDir = path.resolve(args.site);
  const manifestPath = path.resolve(args.manifest);
  const rows = parseInput(fs.readFileSync(inputPath, "utf8"), path.basename(inputPath));
  const audit = auditMonths(rows);
  const series = addRollingDifferences(rows);
  const annualMeans = calculateAnnualMeans(series);
  const annualGrowth = calculateAnnualGrowth(series);
  const climatology = calculateClimatology(series);
  const periods = [
    {
      id: "full",
      label: "全记录（1958–2020）",
      startYear: rows[0].year,
      endYear: rows[rows.length - 1].year,
      completeYearsOnly: false,
      ...linearTrend(series),
    },
    ...PERIODS.map((period) => {
      const subset = series.filter((row) => row.year >= period.startYear && row.year <= period.endYear);
      return {
        ...period,
        completeYearsOnly: true,
        ...linearTrend(subset),
      };
    }),
  ];
  const early = periods[1];
  const late = periods[3];
  const acceleration = {
    earlyId: early.id,
    lateId: late.id,
    difference: round(late.slope - early.slope, 4),
    ciLow: round(late.slope - early.slope - 1.96 * Math.hypot(early.slopeSe, late.slopeSe), 4),
    ciHigh: round(late.slope - early.slope + 1.96 * Math.hypot(early.slopeSe, late.slopeSe), 4),
    percentIncrease: round(((late.slope - early.slope) / early.slope) * 100, 1),
    standardError: round(Math.hypot(early.slopeSe, late.slopeSe), 4),
  };
  const periodClimatology = PERIODS.map((period) => {
    const monthItems = calculateClimatology(series, period.startYear, period.endYear);
    return {
      ...period,
      summary: summarizeClimatology(monthItems),
      months: monthItems,
    };
  });
  const lastYear = rows[rows.length - 1].year;
  const lastYearCount = rows.filter((row) => row.year === lastYear).length;
  const fullPeriod = periods[0];
  const summary = {
    first: { date: rows[0].date, raw: rows[0].raw, adjusted: rows[0].adjusted },
    last: { date: rows[rows.length - 1].date, raw: rows[rows.length - 1].raw, adjusted: rows[rows.length - 1].adjusted },
    adjustedRise: round(rows[rows.length - 1].adjusted - rows[0].adjusted, 2),
    rawRise: round(rows[rows.length - 1].raw - rows[0].raw, 2),
    fullRecordSlope: fullPeriod.slope,
    fullRecordCi: [fullPeriod.ciLow, fullPeriod.ciHigh],
    seasonality: summarizeClimatology(climatology),
    acceleration,
    endpoint: {
      year: lastYear,
      monthsObserved: lastYearCount,
      complete: lastYearCount === 12,
      excludedFromAnnualAndSeasonalCompleteYearStats: lastYearCount !== 12,
    },
    latestCompleteYear: [...annualMeans].reverse().find((item) => item.complete)?.year ?? null,
  };
  const checks = [
    { id: "valid-row-count", status: "pass", detail: `${rows.length} unique valid observations parsed.` },
    { id: "calendar-audit", status: "pass", detail: `${audit.expectedMonths} expected months; ${audit.missingMonths.length} missing month(s) documented without imputation.` },
    { id: "trend-window-coverage", status: periods.every((item) => item.nMonths >= 180 && item.spanYears >= 18) ? "pass" : "fail", detail: "Each trend window has at least 180 months and spans at least 18 years." },
    { id: "confidence-intervals", status: periods.every((item) => item.ciLow <= item.slope && item.ciHigh >= item.slope) ? "pass" : "fail", detail: "Every HAC 95% interval brackets its point estimate." },
    { id: "complete-year-only", status: "pass", detail: `Annual means, annual growth, and seasonal climatology use complete years only; ${lastYear} has ${lastYearCount} observed months and is excluded from those summaries.` },
  ];
  if (checks.some((check) => check.status !== "pass")) throw new Error("Internal quality checks failed.");

  const outputSite = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", args.site);
  const generatedAt = new Date().toISOString();
  const analysis = {
    meta: {
      schemaVersion: "1.0.0",
      title: "Mauna Loa atmospheric CO₂ growth dynamics",
      generatedAt,
      source: SOURCE,
      settings: {
        periods: PERIODS,
        seasonalResidual: "CO2 - adjusted CO2",
        confidence: "OLS slope with Newey–West HAC standard errors and normal 95% interval",
        completeYearDefinition: "12 valid monthly observations",
      },
      audit,
    },
    summary,
    series: series.map((row) => ({
      date: row.date,
      year: row.year,
      month: row.month,
      decimalYear: round(row.decimalYear, 6),
      raw: row.raw,
      adjusted: row.adjusted,
      residual: row.residual,
      diff12: row.diff12,
    })),
    annualMeans,
    annualGrowth,
    climatology,
    periodClimatology,
    periods,
    qualityChecks: checks,
  };

  writeText(path.join(outputSite, "data", "analysis.json"), `${JSON.stringify(analysis, null, 2)}\n`);
  writeText(path.join(outputSite, "figures", "co2-series.svg"), createSeriesFigure(analysis));
  writeText(path.join(outputSite, "figures", "period-trends.svg"), createTrendFigure(analysis));
  writeText(path.join(outputSite, "figures", "seasonal-cycle.svg"), createSeasonalFigure(analysis));

  const outputs = [
    "data/analysis.json",
    "figures/co2-series.svg",
    "figures/period-trends.svg",
    "figures/seasonal-cycle.svg",
  ].map((relative) => {
    const file = path.join(outputSite, relative);
    return { path: relative, bytes: fs.statSync(file).size, sha256: sha256(file) };
  });
  const manifest = {
    schemaVersion: "1.0.0",
    generatedAt,
    command: `node skills/co2-growth-dynamics/scripts/analyze.mjs --input ${args.input.split(path.sep).join("/")} --site ${args.site.split(path.sep).join("/")} --manifest ${args.manifest.split(path.sep).join("/")}`,
    skill: {
      name: "co2-growth-dynamics",
      definition: "skills/co2-growth-dynamics/SKILL.md",
      definitionSha256: sha256(path.join(SKILL_DIR, "SKILL.md")),
      methods: "skills/co2-growth-dynamics/references/methods.md",
      methodsSha256: sha256(path.join(SKILL_DIR, "references", "methods.md")),
    },
    runtime: { node: process.version, platform: process.platform },
    input: {
      path: args.input.split(path.sep).join("/"),
      sha256: sha256(inputPath),
      rows: rows.length,
      firstMonth: audit.firstMonth,
      lastMonth: audit.lastMonth,
    },
    outputs,
    qualityChecks: checks,
    resultSummary: {
      adjustedRisePpm: summary.adjustedRise,
      fullRecordSlopePpmPerYear: summary.fullRecordSlope,
      latePeriodSlopePpmPerYear: late.slope,
      accelerationPpmPerYear: acceleration.difference,
      seasonalAmplitudePpm: summary.seasonality.amplitude,
    },
  };
  writeText(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Analyzed ${rows.length} monthly observations (${audit.firstMonth} to ${audit.lastMonth}).`);
  console.log(`Adjusted concentration rose ${summary.adjustedRise.toFixed(2)} ppm.`);
  console.log(`Full-record slope: ${fullPeriod.slope.toFixed(3)} ppm/year (95% HAC CI ${fullPeriod.ciLow.toFixed(3)} to ${fullPeriod.ciHigh.toFixed(3)}).`);
  console.log(`${late.label} slope: ${late.slope.toFixed(3)} ppm/year; late-minus-early ${acceleration.difference.toFixed(3)} ppm/year.`);
  console.log(`Generated ${outputs.length} site outputs and ${path.relative(process.cwd(), manifestPath)}.`);
}

try {
  main();
} catch (error) {
  console.error(`Analysis failed: ${error.message}`);
  process.exitCode = 1;
}

