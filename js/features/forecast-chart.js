// [F-OUT-03, F-OUT-04, F-OUT-05] 4タブCanvasグラフ・タップ凡例吹き出し・CSV出力
import { seriesToCsv } from "../core/aging-engine.js";

let activeTab = "taste";
let latestSeries = [];

const TAB_CONFIGS = {
  taste: {
    title: "① うま味・甘み（呈味成分）",
    lines: [
      { key: "score", label: "食べ頃総合スコア (%)", color: "#8c5327", scale: 1 },
      { key: "amino", label: "うま味・アミノ酸 (×50%)", color: "#d97706", scale: 50 },
      { key: "sugar", label: "甘み・糖分 (×25%)", color: "#16a34a", scale: 25 },
    ],
  },
  color: {
    title: "② 色調・香り・乳酸",
    lines: [
      { key: "Lstar", label: "明るさ L* (白→赤褐色)", color: "#7c2d12", scale: 1 },
      { key: "ethanol", label: "香り・アルコール (×35%)", color: "#2563eb", scale: 35 },
      { key: "lacticAcid", label: "まろやか乳酸 (×60%)", color: "#0d9488", scale: 60 },
    ],
  },
  microbe: {
    title: "③ 菌叢・pH推移",
    lines: [
      { key: "pH", label: "pH推移 (×12)", color: "#9333ea", scale: 12 },
      { key: "score", label: "熟成進行度 (%)", color: "#8c5327", scale: 1 },
    ],
  },
  temp: {
    title: "④ 気温・有効積算温度",
    lines: [
      { key: "tAvg", label: "日平均気温 (℃ × 2.5)", color: "#dc2626", scale: 2.5 },
      { key: "cumTemp", label: "有効積算温度 (÷ 50)", color: "#0284c7", scale: 0.02 },
    ],
  },
};

function syncChartPopoverContent(cfg) {
  const titleEl = document.getElementById("chartLegendPopoverTitle") || document.getElementById("popoverTabTitle");
  if (titleEl && cfg.title) {
    titleEl.textContent = `📊 ${cfg.title}`;
  }

  const popBody = document.getElementById("chartLegendPopoverBody") || document.getElementById("legendPopoverList");
  if (popBody) {
    popBody.innerHTML = cfg.lines
      .map(
        (l) =>
          `<div class="popover-item">` +
          `<span class="popover-line-swatch" style="background-color:${l.color};" aria-hidden="true"></span>` +
          `<span>${l.label}</span>` +
          `</div>`
      )
      .join("");
  }

  const legendEl = document.getElementById("chartLegend");
  if (legendEl) {
    legendEl.innerHTML = cfg.lines
      .map(
        (l) =>
          `<span class="legend-item"><span class="legend-color" style="background:${l.color};"></span>${l.label}</span>`
      )
      .join("");
  }
}

export function renderForecastChart(simResult) {
  if (simResult && Array.isArray(simResult.series)) {
    latestSeries = simResult.series;
  }
  const canvas = document.getElementById("simCanvas");
  if (!canvas || latestSeries.length === 0) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(280, rect.width || canvas.parentElement?.clientWidth || 320);
  const h = Math.max(220, rect.height || 280);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);

  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 20, right: 16, bottom: 28, left: 36 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  ctx.strokeStyle = "#ede6dc";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#7a6855";
  ctx.font = "10px sans-serif";
  for (let g = 0; g <= 4; g++) {
    const y = pad.top + (plotH * g) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.fillText(String(100 - g * 25), 6, y + 3);
  }

  const cfg = TAB_CONFIGS[activeTab] || TAB_CONFIGS.taste;
  const n = latestSeries.length;

  cfg.lines.forEach((line) => {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    latestSeries.forEach((pt, idx) => {
      const x = pad.left + (plotW * idx) / Math.max(1, n - 1);
      const rawVal = Number(pt[line.key] || 0) * line.scale;
      const clamped = Math.max(0, Math.min(100, rawVal));
      const y = pad.top + plotH * (1 - clamped / 100);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });

  ctx.fillStyle = "#5c4633";
  [0, Math.floor((n - 1) / 2), n - 1].forEach((idx) => {
    const pt = latestSeries[idx];
    if (!pt) return;
    const x = pad.left + (plotW * idx) / Math.max(1, n - 1);
    ctx.fillText(`${pt.day}日`, Math.max(pad.left, Math.min(w - 36, x - 10)), h - 8);
  });

  syncChartPopoverContent(cfg);
}

export function initForecastChart() {
  const wrapper = document.querySelector(".canvas-wrapper") || document.getElementById("simCanvas")?.parentElement;
  const popover = document.querySelector(".chart-legend-popover") || document.getElementById("chartLegendPopover");

  const setChartPopoverOpen = (open) => {
    if (!popover) return;
    if (open) {
      // 他に開いている ⓘ 吹き出しがあれば先に閉じる
      document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
      // スマホ幅では親の overflow/transform 干渉を避けるため body 直下へ配置
      // DOM位置は移動せず、CSSの position: fixed で画面中央配置する
    }
    popover.classList.toggle("is-visible", open);
    if (wrapper) wrapper.classList.toggle("legend-open", open);
    const backdrop = document.getElementById("misoPopupBackdrop");
    if (backdrop) {
      const hasAnyTip = document.querySelector(".miso-tip-wrap.is-open") !== null;
      backdrop.classList.toggle("is-active", open || hasAnyTip);
    }
  };

  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.getAttribute("data-tab") || "taste";
      document.querySelectorAll(".tab-btn[data-tab]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderForecastChart();
    });
  });

  if (wrapper && popover) {
    wrapper.addEventListener("click", (e) => {
      if (e.target.closest(".popover-close")) return;
      if (e.target.closest(".chart-legend-popover")) {
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      const isVisible = popover.classList.contains("is-visible");
      setChartPopoverOpen(!isVisible);
    });
  }

  document.querySelectorAll(".popover-close").forEach((closeBtn) => {
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setChartPopoverOpen(false);
    });
  });

  document.addEventListener("click", (e) => {
    if (!popover || !popover.classList.contains("is-visible")) return;
    if (e.target.closest(".chart-legend-popover") || e.target.closest(".canvas-wrapper")) return;
    setChartPopoverOpen(false);
  });

  const exportCsvBtn = document.getElementById("exportCsvBtn");
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => {
      if (!latestSeries || latestSeries.length === 0) return;
      const csv = seriesToCsv(latestSeries);
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `miso_simulation_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  window.addEventListener("resize", () => renderForecastChart());
}
