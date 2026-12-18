const state = {
  analysis: null,
  mode: "adjusted",
  startYear: null,
  endYear: null,
  activePeriod: "p2000_2019",
  activeSeasonPeriod: "all",
};

const colors = {
  ink: "#18312f",
  inkSoft: "#415954",
  muted: "#6b7c78",
  grid: "#d8ded9",
  teal: "#0d716c",
  tealBright: "#43a79d",
  rust: "#d17b58",
  ochre: "#d8a43f",
  paper: "#fbfaf5",
  night: "#102927",
};

const fmt = (value, digits = 2) =>
  new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

function svgElement(tag, attributes = {}, text = null) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  if (text !== null) element.textContent = text;
  return element;
}

function pathFrom(points) {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

function populateHeadline(analysis) {
  const { summary, periods } = analysis;
  const late = periods.find((item) => item.id === summary.acceleration.lateId);
  const full = periods.find((item) => item.id === "full");
  document.getElementById("hero-rise").textContent = fmt(summary.adjustedRise, 2);
  document.getElementById("kpi-full-trend").textContent = fmt(full.slope, 2);
  document.getElementById("kpi-full-ci").textContent = `HAC 95% 区间 ${fmt(full.ciLow, 2)}–${fmt(full.ciHigh, 2)}`;
  document.getElementById("kpi-late-trend").textContent = fmt(late.slope, 2);
  document.getElementById("kpi-late-ci").textContent = `HAC 95% 区间 ${fmt(late.ciLow, 2)}–${fmt(late.ciHigh, 2)}`;
  document.getElementById("kpi-acceleration").textContent = fmt(summary.acceleration.difference, 2);
  document.getElementById("kpi-acceleration-note").textContent = `相对早期窗口 +${fmt(summary.acceleration.percentIncrease, 1)}%`;
  document.getElementById("kpi-amplitude").textContent = fmt(summary.seasonality.amplitude, 2);
  document.getElementById("kpi-season-note").textContent = `${summary.seasonality.peakLabel}峰值 · ${summary.seasonality.troughLabel}谷值`;

  document.getElementById("callout-difference").textContent = fmt(summary.acceleration.difference, 2);
  document.getElementById("callout-ci").textContent =
    `${fmt(summary.acceleration.ciLow, 2)}–${fmt(summary.acceleration.ciHigh, 2)}`;
  document.getElementById("generated-time").textContent = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(new Date(analysis.meta.generatedAt));
}

function drawHeroMini(analysis) {
  const svg = document.getElementById("hero-mini-chart");
  const width = 500;
  const height = 155;
  const margin = { top: 18, right: 8, bottom: 10, left: 5 };
  const data = analysis.series;
  const minYear = data[0].decimalYear;
  const maxYear = data[data.length - 1].decimalYear;
  const values = data.flatMap((row) => [row.raw, row.adjusted]);
  const minValue = Math.min(...values) - 2;
  const maxValue = Math.max(...values) + 2;
  const x = (year) => margin.left + ((year - minYear) / (maxYear - minYear)) * (width - margin.left - margin.right);
  const y = (value) => margin.top + ((maxValue - value) / (maxValue - minValue)) * (height - margin.top - margin.bottom);
  const defs = svgElement("defs");
  const gradient = svgElement("linearGradient", { id: "mini-fill", x1: "0", y1: "0", x2: "0", y2: "1" });
  gradient.append(
    svgElement("stop", { offset: "0%", "stop-color": colors.teal, "stop-opacity": "0.25" }),
    svgElement("stop", { offset: "100%", "stop-color": colors.teal, "stop-opacity": "0" }),
  );
  defs.append(gradient);
  svg.replaceChildren(defs);
  const rawPoints = data.map((row) => [x(row.decimalYear), y(row.raw)]);
  const adjustedPoints = data.map((row) => [x(row.decimalYear), y(row.adjusted)]);
  const area = `${pathFrom(adjustedPoints)} L${adjustedPoints.at(-1)[0]},${height - margin.bottom} L${adjustedPoints[0][0]},${height - margin.bottom} Z`;
  svg.append(
    svgElement("path", { d: area, fill: "url(#mini-fill)", stroke: "none" }),
    svgElement("path", { d: pathFrom(rawPoints), fill: "none", stroke: colors.rust, "stroke-width": 1.2, opacity: 0.65 }),
    svgElement("path", { d: pathFrom(adjustedPoints), fill: "none", stroke: colors.teal, "stroke-width": 2.4 }),
  );
}

function initializeRangeControls(analysis) {
  const data = analysis.series;
  const minYear = data[0].year;
  const maxYear = data[data.length - 1].year;
  state.startYear = minYear;
  state.endYear = maxYear;
  for (const id of ["start-year", "end-year"]) {
    const select = document.getElementById(id);
    select.replaceChildren();
    for (let year = minYear; year <= maxYear; year += 1) {
      select.append(new Option(String(year), String(year)));
    }
  }
  document.getElementById("start-year").value = String(minYear);
  document.getElementById("end-year").value = String(maxYear);
  document.getElementById("start-year").addEventListener("change", (event) => {
    state.startYear = Number(event.target.value);
    if (state.startYear > state.endYear) {
      state.endYear = state.startYear;
      document.getElementById("end-year").value = String(state.endYear);
    }
    renderMainChart();
  });
  document.getElementById("end-year").addEventListener("change", (event) => {
    state.endYear = Number(event.target.value);
    if (state.endYear < state.startYear) {
      state.startYear = state.endYear;
      document.getElementById("start-year").value = String(state.startYear);
    }
    renderMainChart();
  });
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((item) => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      renderMainChart();
    });
  });
  document.getElementById("reset-range").addEventListener("click", () => {
    state.startYear = minYear;
    state.endYear = maxYear;
    document.getElementById("start-year").value = String(minYear);
    document.getElementById("end-year").value = String(maxYear);
    renderMainChart();
  });
}

function olsSlope(rows, key = "adjusted") {
  const meanX = rows.reduce((sum, row) => sum + row.decimalYear, 0) / rows.length;
  const meanY = rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  let sxx = 0;
  let sxy = 0;
  rows.forEach((row) => {
    const dx = row.decimalYear - meanX;
    sxx += dx * dx;
    sxy += dx * (row[key] - meanY);
  });
  return sxy / sxx;
}

let currentChartRows = [];
let currentChartGeometry = null;

function renderMainChart() {
  const analysis = state.analysis;
  const svg = document.getElementById("co2-chart");
  const rows = analysis.series.filter((row) => row.year >= state.startYear && row.year <= state.endYear);
  currentChartRows = rows;
  const width = 1000;
  const height = 500;
  const margin = { top: 34, right: 34, bottom: 58, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const minYear = state.startYear;
  const maxYear = state.endYear + 1;
  const minValue = Math.floor((Math.min(...rows.map((row) => (state.mode === "raw" ? row.raw : row.adjusted))) - 5) / 10) * 10;
  const maxValue = Math.ceil((Math.max(...rows.map((row) => (state.mode === "raw" ? row.raw : row.adjusted))) + 5) / 10) * 10;
  const x = (year) => margin.left + ((year - minYear) / (maxYear - minYear)) * innerW;
  const y = (value) => margin.top + ((maxValue - value) / (maxValue - minValue)) * innerH;
  currentChartGeometry = { width, height, margin, innerW, innerH, x, y };
  svg.replaceChildren();

  const background = svgElement("rect", { x: 0, y: 0, width, height, fill: colors.paper, rx: 15 });
  svg.append(background);

  const yStep = maxValue - minValue > 120 ? 20 : maxValue - minValue > 50 ? 10 : 5;
  const firstTick = Math.ceil(minValue / yStep) * yStep;
  for (let value = firstTick; value <= maxValue; value += yStep) {
    svg.append(
      svgElement("line", { x1: margin.left, x2: width - margin.right, y1: y(value), y2: y(value), stroke: colors.grid, "stroke-width": 1 }),
      svgElement("text", { x: margin.left - 10, y: y(value) + 4, "text-anchor": "end", fill: colors.muted, "font-size": 12 }, String(value)),
    );
  }

  const span = maxYear - minYear;
  const rawStep = span <= 12 ? 2 : span <= 30 ? 5 : 10;
  const firstX = Math.ceil(minYear / rawStep) * rawStep;
  for (let year = firstX; year <= maxYear; year += rawStep) {
    svg.append(
      svgElement("line", { x1: x(year), x2: x(year), y1: margin.top, y2: height - margin.bottom, stroke: colors.grid, "stroke-width": 1 }),
      svgElement("text", { x: x(year), y: height - margin.bottom + 25, "text-anchor": "middle", fill: colors.muted, "font-size": 12 }, String(year)),
    );
  }

  const rawPoints = rows.map((row) => [x(row.decimalYear), y(row.raw)]);
  const adjustedPoints = rows.map((row) => [x(row.decimalYear), y(row.adjusted)]);
  if (state.mode === "adjusted") {
    svg.append(svgElement("path", { d: pathFrom(rawPoints), fill: "none", stroke: colors.rust, "stroke-width": 1.2, opacity: 0.48 }));
  }
  svg.append(
    svgElement("path", {
      d: pathFrom(state.mode === "raw" ? rawPoints : adjustedPoints),
      fill: "none",
      stroke: state.mode === "raw" ? colors.rust : colors.teal,
      "stroke-width": state.mode === "raw" ? 2.2 : 2.8,
      "stroke-linejoin": "round",
    }),
    svgElement("text", { transform: "translate(19 265) rotate(-90)", "text-anchor": "middle", fill: colors.inkSoft, "font-size": 13 }, "CO₂ 浓度（ppm）"),
  );

  const legendX = width - margin.right - 190;
  if (state.mode === "adjusted") {
    svg.append(svgElement("line", { x1: legendX, x2: legendX + 24, y1: 17, y2: 17, stroke: colors.rust, "stroke-width": 2 }));
    svg.append(svgElement("text", { x: legendX + 30, y: 21, fill: colors.inkSoft, "font-size": 12 }, "月度观测"));
  }
  const adjustedLegendX = state.mode === "adjusted" ? legendX + 105 : legendX;
  svg.append(svgElement("line", { x1: adjustedLegendX, x2: adjustedLegendX + 24, y1: 17, y2: 17, stroke: colors.teal, "stroke-width": 2.8 }));
  svg.append(svgElement("text", { x: adjustedLegendX + 30, y: 21, fill: colors.inkSoft, "font-size": 12 }, "季节调整"));

  const crosshair = svgElement("line", {
    id: "chart-crosshair",
    x1: 0,
    x2: 0,
    y1: margin.top,
    y2: height - margin.bottom,
    stroke: colors.ink,
    "stroke-width": 1,
    "stroke-dasharray": "4 5",
    visibility: "hidden",
  });
  const activeDot = svgElement("circle", { id: "chart-active-dot", r: 5, fill: colors.paper, stroke: colors.teal, "stroke-width": 3, visibility: "hidden" });
  svg.append(crosshair, activeDot);

  document.getElementById("window-range").textContent = `${state.startYear}–${state.endYear}`;
  document.getElementById("window-count").textContent = `${rows.length} 个月`;
  document.getElementById("window-slope").textContent = `${fmt(olsSlope(rows, "adjusted"), 2)} ppm/年`;
  document.getElementById("window-change").textContent =
    `${fmt(rows[0].adjusted, 2)} → ${fmt(rows.at(-1).adjusted, 2)} ppm（+${fmt(rows.at(-1).adjusted - rows[0].adjusted, 2)}）`;
  hideTooltip();
}

function hideTooltip() {
  document.getElementById("chart-tooltip").hidden = true;
  document.getElementById("chart-crosshair")?.setAttribute("visibility", "hidden");
  document.getElementById("chart-active-dot")?.setAttribute("visibility", "hidden");
}

function handleChartPointer(event) {
  if (!currentChartRows.length || !currentChartGeometry) return;
  const svg = document.getElementById("co2-chart");
  const stage = document.getElementById("chart-stage");
  const rect = svg.getBoundingClientRect();
  const pointerX = ((event.clientX - rect.left) / rect.width) * currentChartGeometry.width;
  let nearest = currentChartRows[0];
  let distance = Infinity;
  for (const row of currentChartRows) {
    const dx = Math.abs(currentChartGeometry.x(row.decimalYear) - pointerX);
    if (dx < distance) {
      nearest = row;
      distance = dx;
    }
  }
  const cx = currentChartGeometry.x(nearest.decimalYear);
  const value = state.mode === "raw" ? nearest.raw : nearest.adjusted;
  const cy = currentChartGeometry.y(value);
  const crosshair = document.getElementById("chart-crosshair");
  const dot = document.getElementById("chart-active-dot");
  crosshair.setAttribute("x1", cx);
  crosshair.setAttribute("x2", cx);
  crosshair.setAttribute("visibility", "visible");
  dot.setAttribute("cx", cx);
  dot.setAttribute("cy", cy);
  if (state.mode === "raw") dot.setAttribute("stroke", colors.rust);
  if (state.mode === "adjusted") dot.setAttribute("stroke", colors.teal);
  dot.setAttribute("visibility", "visible");

  const tooltip = document.getElementById("chart-tooltip");
  tooltip.hidden = false;
  tooltip.innerHTML = `
    <strong>${nearest.date.slice(0, 7)}</strong>
    <div class="tip-row"><span>原始月值</span><b>${fmt(nearest.raw, 2)} ppm</b></div>
    <div class="tip-row"><span>季节调整</span><b>${fmt(nearest.adjusted, 2)} ppm</b></div>
    <div class="tip-row"><span>季节残差</span><b>${nearest.residual >= 0 ? "+" : ""}${fmt(nearest.residual, 2)} ppm</b></div>
  `;
  const stageRect = stage.getBoundingClientRect();
  const desiredLeft = event.clientX - stageRect.left + 16;
  tooltip.style.left = `${Math.min(Math.max(8, desiredLeft), stageRect.width - 194)}px`;
  tooltip.style.top = `${Math.max(12, event.clientY - stageRect.top - 48)}px`;
}

function initializeChartEvents() {
  const svg = document.getElementById("co2-chart");
  svg.addEventListener("pointermove", handleChartPointer);
  svg.addEventListener("pointerleave", hideTooltip);
  svg.addEventListener("pointerdown", handleChartPointer);
}

function periodColor(id) {
  return { full: colors.inkSoft, p1960_1979: colors.rust, p1980_1999: colors.ochre, p2000_2019: colors.teal }[id];
}

function renderPeriodCards() {
  const { periods } = state.analysis;
  const container = document.getElementById("period-cards");
  container.replaceChildren();
  periods.forEach((period) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `period-card${period.id === state.activePeriod ? " active" : ""}`;
    button.dataset.period = period.id;
    button.innerHTML = `
      <span>
        <span>${period.label}</span>
        <strong>${period.nMonths} 个月</strong>
      </span>
      <b>${fmt(period.slope, 2)} <small>ppm/年</small></b>
    `;
    button.addEventListener("click", () => {
      state.activePeriod = period.id;
      document.querySelectorAll(".period-card").forEach((item) => item.classList.toggle("active", item.dataset.period === period.id));
      renderTrendDetail();
    });
    container.append(button);
  });
}

function renderTrendDetail() {
  const period = state.analysis.periods.find((item) => item.id === state.activePeriod);
  document.getElementById("trend-period-label").textContent = period.label;
  document.getElementById("trend-slope").textContent = fmt(period.slope, 3);
  document.getElementById("trend-ci").textContent = `${fmt(period.ciLow, 3)}–${fmt(period.ciHigh, 3)} ppm/年`;
  document.getElementById("trend-per-decade").textContent = `${fmt(period.perDecade, 2)} ppm/十年`;
  document.getElementById("trend-total-change").textContent = `+${fmt(period.changeAcrossWindow, 1)} ppm`;
  document.getElementById("trend-r2").textContent = fmt(period.rSquared, 3);
  document.getElementById("trend-lag").textContent = `${period.hacLagMonths} 月`;

  const svg = document.getElementById("period-trend-chart");
  const width = 760;
  const height = 330;
  const margin = { top: 32, right: 62, bottom: 48, left: 150 };
  const innerW = width - margin.left - margin.right;
  const items = [...state.analysis.periods].reverse();
  const minX = 0.5;
  const maxX = 2.65;
  const x = (value) => margin.left + ((value - minX) / (maxX - minX)) * innerW;
  const rowH = (height - margin.top - margin.bottom) / items.length;
  svg.replaceChildren();
  for (let value = 0.5; value <= maxX; value += 0.25) {
    svg.append(
      svgElement("line", {
        x1: x(value),
        x2: x(value),
        y1: margin.top,
        y2: height - margin.bottom,
        stroke: "rgba(255,255,255,0.1)",
        "stroke-width": value === 1 || value === 2 ? 1.4 : 1,
      }),
    );
  }
  items.forEach((item, index) => {
    const cy = margin.top + rowH * index + rowH / 2;
    const active = item.id === state.activePeriod;
    const opacity = active ? 1 : 0.46;
    const color = periodColor(item.id);
    const shortLabel = item.id === "full" ? "全记录" : item.label;
    svg.append(
      svgElement("text", { x: margin.left - 16, y: cy + 5, "text-anchor": "end", fill: "#d7e4e1", "font-size": 12, opacity }, shortLabel),
      svgElement("line", { x1: x(item.ciLow), x2: x(item.ciHigh), y1: cy, y2: cy, stroke: color, "stroke-width": active ? 7 : 5, "stroke-linecap": "round", opacity: opacity * 0.55 }),
      svgElement("circle", { cx: x(item.slope), cy: cy, r: active ? 8 : 5.5, fill: color, stroke: colors.night, "stroke-width": 2.5, opacity }),
      svgElement("text", { x: x(item.ciHigh) + 10, y: cy + 4, fill: "#edf4f1", "font-size": 11, "font-weight": 700, opacity }, `${fmt(item.slope, 2)}`),
    );
  });
  for (let value = 0.5; value <= maxX; value += 0.5) {
    svg.append(
      svgElement("text", { x: x(value), y: height - margin.bottom + 22, "text-anchor": "middle", fill: "#9eb2ae", "font-size": 11 }, value.toFixed(1)),
      svgElement("line", { x1: x(value), x2: x(value), y1: height - margin.bottom, y2: height - margin.bottom + 5, stroke: "#9eb2ae" }),
    );
  }
  svg.append(
    svgElement("text", { x: margin.left + innerW / 2, y: height - 8, "text-anchor": "middle", fill: "#a9bfba", "font-size": 11 }, "季节调整浓度趋势（ppm/年）；横线为 HAC 95% 区间"),
  );
}

function renderGrowthChart() {
  const data = state.analysis.annualGrowth;
  const svg = document.getElementById("growth-chart");
  const width = 1000;
  const height = 360;
  const margin = { top: 34, right: 38, bottom: 50, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const minYear = data[0].year;
  const maxYear = data.at(-1).year;
  const minValue = Math.floor((Math.min(...data.map((row) => row.meanDiff12)) - 0.1) * 2) / 2;
  const maxValue = Math.ceil((Math.max(...data.map((row) => row.meanDiff12)) + 0.1) * 2) / 2;
  const x = (year) => margin.left + ((year - minYear) / (maxYear - minYear)) * innerW;
  const y = (value) => margin.top + ((maxValue - value) / (maxValue - minValue)) * innerH;
  svg.replaceChildren();
  for (let value = minValue; value <= maxValue + 1e-9; value += 0.5) {
    svg.append(
      svgElement("line", { x1: margin.left, x2: width - margin.right, y1: y(value), y2: y(value), stroke: colors.grid }),
      svgElement("text", { x: margin.left - 10, y: y(value) + 4, "text-anchor": "end", fill: colors.muted, "font-size": 12 }, value.toFixed(1)),
    );
  }
  [1960, 1970, 1980, 1990, 2000, 2010, 2019].forEach((year) => {
    svg.append(
      svgElement("line", { x1: x(year), x2: x(year), y1: margin.top, y2: height - margin.bottom, stroke: colors.grid }),
      svgElement("text", { x: x(year), y: height - margin.bottom + 25, "text-anchor": "middle", fill: colors.muted, "font-size": 12 }, String(year)),
    );
  });
  const points = data.map((row) => [x(row.year), y(row.meanDiff12)]);
  const area = `${pathFrom(points)} L${points.at(-1)[0]},${y(0)} L${points[0][0]},${y(0)} Z`;
  const defs = svgElement("defs");
  const gradient = svgElement("linearGradient", { id: "growth-fill", x1: "0", y1: "0", x2: "0", y2: "1" });
  gradient.append(
    svgElement("stop", { offset: "0%", "stop-color": colors.ochre, "stop-opacity": "0.38" }),
    svgElement("stop", { offset: "100%", "stop-color": colors.ochre, "stop-opacity": "0.03" }),
  );
  defs.append(gradient);
  svg.append(
    defs,
    svgElement("path", { d: area, fill: "url(#growth-fill)" }),
    svgElement("path", { d: pathFrom(points), fill: "none", stroke: colors.ochre, "stroke-width": 3, "stroke-linejoin": "round" }),
    svgElement("text", { transform: "translate(19 190) rotate(-90)", "text-anchor": "middle", fill: colors.inkSoft, "font-size": 13 }, "12 个月增量（ppm/年）"),
  );
  const labeled = [1960, 1970, 1980, 1990, 2000, 2010, 2019];
  labeled.forEach((year) => {
    const row = data.find((item) => item.year === year);
    if (!row) return;
    svg.append(
      svgElement("circle", { cx: x(row.year), cy: y(row.meanDiff12), r: 4.5, fill: colors.ochre, stroke: colors.paper, "stroke-width": 2 }),
    );
  });
}

function initializeSeasonalControls() {
  const buttons = [
    { id: "all", label: "全部完整年份" },
    ...state.analysis.meta.settings.periods.map((period) => ({ id: period.id, label: period.label })),
  ];
  const container = document.getElementById("season-periods");
  container.replaceChildren();
  buttons.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.label;
    button.className = item.id === state.activeSeasonPeriod ? "active" : "";
    button.addEventListener("click", () => {
      state.activeSeasonPeriod = item.id;
      container.querySelectorAll("button").forEach((candidate) => candidate.classList.toggle("active", candidate === button));
      renderSeasonChart();
    });
    container.append(button);
  });
}

function renderSeasonChart() {
  const analysis = state.analysis;
  const period = analysis.periodClimatology.find((item) => item.id === state.activeSeasonPeriod);
  const months = period ? period.months : analysis.climatology;
  const summary = period ? period.summary : analysis.summary.seasonality;
  document.getElementById("season-amplitude").textContent = fmt(summary.amplitude, 2);
  document.getElementById("season-extremes").textContent = `${summary.peakLabel} / ${summary.troughLabel}`;

  const svg = document.getElementById("season-chart");
  const width = 1000;
  const height = 400;
  const margin = { top: 42, right: 32, bottom: 56, left: 68 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const extent = Math.max(...months.flatMap((item) => [Math.abs(item.min), Math.abs(item.max)]), 4);
  const limit = Math.ceil(extent * 2) / 2;
  const y = (value) => margin.top + ((limit - value) / (2 * limit)) * innerH;
  const slot = innerW / 12;
  svg.replaceChildren();
  for (let value = -limit; value <= limit + 1e-9; value += limit / 2) {
    svg.append(
      svgElement("line", { x1: margin.left, x2: width - margin.right, y1: y(value), y2: y(value), stroke: value === 0 ? "#78908b" : colors.grid, "stroke-width": value === 0 ? 1.5 : 1 }),
      svgElement("text", { x: margin.left - 10, y: y(value) + 4, "text-anchor": "end", fill: colors.muted, "font-size": 12 }, `${value > 0 ? "+" : ""}${fmt(value, 1)}`),
    );
  }
  const highPoints = months.map((item, index) => [margin.left + slot * index + slot / 2, y(item.max)]);
  const lowPoints = months.map((item, index) => [margin.left + slot * index + slot / 2, y(item.min)]);
  const envelope = `${pathFrom(highPoints)} ${[...lowPoints].reverse().map(([px, py]) => `L${px.toFixed(2)},${py.toFixed(2)}`).join(" ")} Z`;
  svg.append(svgElement("path", { d: envelope, fill: "rgba(13,113,108,0.10)" }));
  svg.append(svgElement("path", { d: pathFrom(highPoints), fill: "none", stroke: "#8ba19c", "stroke-width": 1.2, "stroke-dasharray": "4 4" }));
  svg.append(svgElement("path", { d: pathFrom(lowPoints), fill: "none", stroke: "#8ba19c", "stroke-width": 1.2, "stroke-dasharray": "4 4" }));
  months.forEach((item, index) => {
    const cx = margin.left + slot * index + slot / 2;
    const top = y(Math.max(item.meanResidual, 0));
    const bottom = y(Math.min(item.meanResidual, 0));
    svg.append(
      svgElement("rect", { x: cx - 21, y: Math.min(top, bottom), width: 42, height: Math.max(2, Math.abs(bottom - top)), rx: 6, fill: item.meanResidual >= 0 ? colors.rust : colors.teal, opacity: 0.88 }),
      svgElement("text", { x: cx, y: height - margin.bottom + 23, "text-anchor": "middle", fill: colors.muted, "font-size": 12 }, item.label),
      svgElement("text", { x: cx, y: item.meanResidual >= 0 ? top - 9 : bottom + 16, "text-anchor": "middle", fill: colors.inkSoft, "font-size": 10, "font-weight": 700 }, `${item.meanResidual > 0 ? "+" : ""}${item.meanResidual.toFixed(1)}`),
    );
  });
  svg.append(
    svgElement("text", { transform: "translate(19 200) rotate(-90)", "text-anchor": "middle", fill: colors.inkSoft, "font-size": 13 }, "相对季节调整序列的残差（ppm）"),
    svgElement("text", { x: width - margin.right, y: height - 9, "text-anchor": "end", fill: colors.muted, "font-size": 11 }, "柱：月均残差；阴影与虚线：完整年份中的最小–最大范围"),
  );
}

async function initialize() {
  try {
    const response = await fetch("data/analysis.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const analysis = await response.json();
    state.analysis = analysis;
    populateHeadline(analysis);
    drawHeroMini(analysis);
    initializeRangeControls(analysis);
    initializeChartEvents();
    renderMainChart();
    renderPeriodCards();
    renderTrendDetail();
    renderGrowthChart();
    initializeSeasonalControls();
    renderSeasonChart();
  } catch (error) {
    console.error("Failed to initialize report:", error);
    document.getElementById("load-error").hidden = false;
  }
}

initialize();
