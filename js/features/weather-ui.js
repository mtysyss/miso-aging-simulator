// [F-WTH-01..04] 気象台プリセット・仕込み日・期間・温度オフセット・JMAカスタムCSV UI
import { parseCustomWeatherCsv } from "../core/weather.js";

let parsedCustomRecords = [];

export function readWeatherParams() {
  const station = document.getElementById("weatherStation")?.value || "tokyo";
  const startDate = document.getElementById("startDate")?.value || "2026-02-01";
  const simDays = Number(document.getElementById("simDays")?.value || 300);
  const tempOffset = Number(document.getElementById("tempOffset")?.value || 2.0);
  const noiseLevel = Number(document.getElementById("noiseLevel")?.value || 1.5);
  return {
    station,
    startDate,
    simDays,
    tempOffset,
    noiseLevel,
    customWeatherRecords: station === "custom" ? parsedCustomRecords : [],
  };
}

export function syncWeatherLabels() {
  const days = document.getElementById("simDays")?.value;
  const valDays = document.getElementById("val-days");
  if (days != null && valDays) valDays.textContent = `${days}日`;

  const off = Number(document.getElementById("tempOffset")?.value ?? 2.0);
  const valOff = document.getElementById("val-tempOffset");
  if (valOff) valOff.textContent = `${off >= 0 ? "+" : ""}${off.toFixed(1)} ℃`;

  const noise = Number(document.getElementById("noiseLevel")?.value ?? 1.5);
  const valNoise = document.getElementById("val-noise");
  if (valNoise) valNoise.textContent = `±${noise.toFixed(1)} ℃`;
}

export function applyWeatherParams(data) {
  if (!data || typeof data !== "object") return;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el && v != null) el.value = String(v);
  };
  setVal("weatherStation", data.station);
  setVal("startDate", data.startDate);
  setVal("simDays", data.simDays);
  setVal("tempOffset", data.tempOffset);
  setVal("noiseLevel", data.noiseLevel);
  if (typeof data.customCsv === "string") {
    setVal("customCsv", data.customCsv);
    parsedCustomRecords = parseCustomWeatherCsv(data.customCsv);
  }
  syncWeatherLabels();
}

export function initWeatherUi(ctx = {}) {
  const triggerChange = () => {
    syncWeatherLabels();
    if (typeof ctx.onChange === "function") ctx.onChange();
  };

  ["weatherStation", "startDate", "simDays", "tempOffset", "noiseLevel"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", triggerChange);
    el.addEventListener("change", triggerChange);
  });

  const applyCsvBtn = document.getElementById("applyCsvBtn");
  if (applyCsvBtn) {
    applyCsvBtn.addEventListener("click", () => {
      const csvText = document.getElementById("customCsv")?.value || "";
      parsedCustomRecords = parseCustomWeatherCsv(csvText);
      const stEl = document.getElementById("weatherStation");
      if (stEl && parsedCustomRecords.length > 0) {
        stEl.value = "custom";
      }
      triggerChange();
    });
  }

  syncWeatherLabels();
}
