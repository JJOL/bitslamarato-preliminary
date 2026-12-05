const byId = id => document.getElementById(id);
const patientSelect = byId("patient");
const signalSelect = byId("signal");
const visitSelect = byId("visit");
const trendToggle = byId("trend");
const canvas = byId("chart");
const pegCanvas = byId("peg-chart");
const pegReference = byId("peg-reference");
let data;

function options(select, choices) {
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function facts(container, pairs) {
  container.replaceChildren(...pairs.map(([label, value]) => {
    const group = document.createElement("div");
    group.append(element("dt", label), element("dd", value));
    return group;
  }));
}

function format(value, unit = "") {
  return value == null ? "Missing" : `${value} ${unit}`.trim();
}

function selectedPatient() {
  return data.patients[Number(patientSelect.value)];
}

function renderVisit() {
  const patient = selectedPatient();
  const visit = patient.visits[Number(visitSelect.value)];
  facts(byId("measurements"), [
    ["Weight", format(visit.weight, "kg")],
    ["Weight loss from first measured visit", format(visit.loss, "%")],
    ["Forced vital capacity", format(visit.fvc, "% predicted")],
    ["ALSFRS-R total", format(visit.total, "/48")],
    ["Months since onset", patient.months_since_onset + visit.month],
  ]);
  byId("scores").replaceChildren(...Object.entries(data.groups).map(([group, items]) => {
    const section = document.createElement("section");
    const table = document.createElement("table");
    for (const item of items) {
      const row = table.insertRow();
      const name = item === "Cutting food and handling utensils" ? `${item} (${visit.cutting_form})` : item;
      const label = element("th", name);
      label.scope = "row";
      row.append(label, element("td", format(visit[item], "/4")));
    }
    section.append(element("h3", `${group} · ${format(visit[group], "/12")}`), table);
    return section;
  }));
}

function renderChart() {
  const patient = selectedPatient();
  const signal = signalSelect.value;
  const [label, unit] = data.signals[signal];
  const trend = patient.trends[signal] ?? [];
  const supportsTrend = signal === "weight" || signal === "fvc";
  trendToggle.disabled = !trend.length;
  const showTrend = trendToggle.checked && !trendToggle.disabled;
  const points = patient.visits.map(v => ({ month: v.month, value: v[signal] }));
  byId("chart-title").textContent = `${label} (${unit})`;
  canvas.setAttribute("aria-label", points.map(p => `Month ${p.month}: ${format(p.value, unit)}`).join("; "));
  byId("chart-note").textContent = "Months since first recorded visit. Gaps indicate missing measurements.";
  let trendNote = "Enable the demo projection to extend the recent trend by three months.";
  if (!supportsTrend) {
    trendNote = "Projection is available for weight and FVC only.";
  } else if (trendToggle.disabled) {
    trendNote = "Projection unavailable for this patient. At least three measurements are needed.";
  } else if (showTrend) {
    trendNote = "The dashed line extends the recent trend by three months using synthetic measurements.";
  }
  byId("trend-note").textContent = trendNote;
  drawSeries(canvas, points, { bound: unit.startsWith("/") ? Number(unit.slice(1)) : null,
    trend: showTrend ? trend : [] });
}

function renderPeg() {
  const points = selectedPatient().peg_forecast;
  const reference = Number(pegReference.value);
  byId("peg-reference-value").textContent = `${reference}%`;
  pegCanvas.setAttribute("aria-label", points.map(p => `Month ${p.month}: ${format(p.value, "%")}`).join("; "));
  drawSeries(pegCanvas, points, { bound: 100, reference });
  const available = points.filter(point => point.value != null);
  const latest = available.at(-1);
  if (!latest) {
    byId("peg-summary").textContent = "No estimates available.";
    return;
  }
  const previous = available.at(-2);
  const above = available.find(point => point.value >= reference);
  const rate = previous ? (latest.value - previous.value) / (latest.month - previous.month) : null;
  const sign = rate > 0 ? "+" : "";
  byId("peg-summary").textContent =
    `Latest: ${latest.value}% at month ${latest.month}. ` +
    (rate === null ? "" : `Average change from month ${previous.month}: ${sign}${rate.toFixed(1)} percentage points per month. `) +
    (above ? `First available point at or above the demo reference: month ${above.month}.`
      : "All available points are below the demo reference.");
}

function drawSeries(canvas, points, { bound, trend = [], reference = null }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 64 || height < 52) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  const values = points.filter(p => p.value != null).map(p => p.value);
  if (!values.length) {
    context.fillText("No observations", 20, 30);
    return;
  }
  if (trend.length) values.push(...trend.map(p => p.value));
  const lower = bound ? 0 : Math.floor(Math.min(...values) - 2);
  const upper = bound ?? Math.ceil(Math.max(...values) + 2);
  const lastMonth = Math.max(1, points.at(-1).month, trend.at(-1)?.month ?? 0);
  const x = month => 42 + (width - 63) * month / lastMonth;
  const y = value => height - 31 - (height - 51) * (value - lower) / (upper - lower);
  context.font = "12px system-ui";
  context.fillStyle = "#405c60";
  const steps = bound === 100 || bound === 4 ? 4 : 3;
  for (let step = 0; step <= steps; step++) {
    const value = lower + (upper - lower) * step / steps;
    context.strokeStyle = "#dcece8";
    context.beginPath();
    context.moveTo(42, y(value));
    context.lineTo(width - 21, y(value));
    context.stroke();
    context.fillText(Number(value.toFixed(1)), 4, y(value) + 4);
  }
  for (const month of new Set([...points.map(p => p.month), lastMonth])) {
    context.fillText(month, x(month) - 6, height - 10);
  }
  context.strokeStyle = "#08786f";
  context.fillStyle = "#08786f";
  context.lineWidth = 2;
  for (const [index, point] of points.entries()) {
    if (point.value == null) continue;
    const previous = points[index - 1];
    if (previous?.value != null) {
      context.beginPath();
      context.moveTo(x(previous.month), y(previous.value));
      context.lineTo(x(point.month), y(point.value));
      context.stroke();
    }
    context.beginPath();
    context.arc(x(point.month), y(point.value), 4, 0, Math.PI * 2);
    context.fill();
  }
  if (reference != null) {
    context.strokeStyle = "#9e500f";
    context.setLineDash([6, 5]);
    context.beginPath();
    context.moveTo(x(0), y(reference));
    context.lineTo(x(lastMonth), y(reference));
    context.stroke();
  }
  if (trend.length) {
    context.strokeStyle = "#9e500f";
    context.setLineDash([6, 5]);
    context.beginPath();
    context.moveTo(x(trend[0].month), y(trend[0].value));
    context.lineTo(x(trend[1].month), y(trend[1].value));
    context.stroke();
  }
}

function renderPatient() {
  const patient = selectedPatient();
  byId("patient-name").textContent = `${patient.id} · ${patient.label}`;
  facts(byId("profile"), [
    ["Age at first visit", patient.age],
    ["Sex", patient.sex], ["Months since onset at first visit", patient.months_since_onset],
  ]);
  options(visitSelect, patient.visits.map((visit, index) => [index, `Month ${visit.month}`]));
  visitSelect.selectedIndex = patient.visits.length - 1;
  renderVisit();
  renderChart();
  renderPeg();
}

async function start() {
  const response = await fetch("api/demo");
  if (!response.ok) throw new Error("Demo data request failed");
  data = await response.json();
  options(patientSelect, data.patients.map((p, index) => [index, `${p.id} · ${p.label}`]));
  options(signalSelect, Object.entries(data.signals).map(([key, [label]]) => [key, label]));
  byId("workspace").hidden = false;
  patientSelect.addEventListener("change", renderPatient);
  signalSelect.addEventListener("change", renderChart);
  trendToggle.addEventListener("change", renderChart);
  visitSelect.addEventListener("change", renderVisit);
  pegReference.addEventListener("input", renderPeg);
  new ResizeObserver(renderChart).observe(canvas);
  new ResizeObserver(renderPeg).observe(pegCanvas);
  renderPatient();
}

start().catch(() => {
  byId("status").textContent = "Could not load demo data. Start app.py and reload this page.";
});
