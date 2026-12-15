// [F-SYS-01, F-SYS-03, F-LOG-05] 単一エントリーポイント・同期初期化順序制御・モジュール連携ハブ
import {
  loadRecipeSettings,
  saveRecipeSettings,
  clearRecipeSettings,
  loadMisoLogsState,
} from "./core/storage.js";
import { generateDailyWeather } from "./core/weather.js";
import { simulateAging } from "./core/aging-engine.js";
import { computeSnapshotAtDay } from "./core/threshold.js";

import { initUiCommon } from "./features/ui-common.js";
import { createVoiceHelperController } from "./features/voice-helper.js";
import { initWeatherUi, readWeatherParams, applyWeatherParams } from "./features/weather-ui.js";
import { initRecipeUi, readRecipeParams, applyRecipeParams } from "./features/recipe-ui.js";
import { initPrepHelper, renderPrepHelper } from "./features/prep-helper.js";
import { renderForecastKpi } from "./features/forecast-kpi.js";
import { initForecastChart, renderForecastChart } from "./features/forecast-chart.js";
import { initLogbook, renderLogbook } from "./features/logbook.js";

// 互換API公開（コンソール検証・外部連携用）
window.computeSnapshotAtDay = computeSnapshotAtDay;

let latestSimResult = null;
let currentLogsState = loadMisoLogsState();

function collectAllParams() {
  return {
    ...readWeatherParams(),
    ...readRecipeParams(),
  };
}

function runFullSimulationAndRender(persist = true) {
  const params = collectAllParams();
  if (persist) {
    const toSave = { ...params, customCsv: document.getElementById("customCsv")?.value || "" };
    saveRecipeSettings(toSave);
  }
  const weatherSeries = generateDailyWeather(params);
  latestSimResult = simulateAging(params, weatherSeries);

  renderPrepHelper(params);
  renderForecastKpi(latestSimResult, currentLogsState.myThreshold);
  renderForecastChart(latestSimResult);
}

function initGlobalHeaderControls() {
  // [F-HLP-05_INV-VH02_r10] ヘッダー一括開閉トグル（競合防止・状態同期）
  const toggleAllBtn = document.getElementById("btnToggleAll");
  if (toggleAllBtn && !toggleAllBtn.dataset.r10Bound) {
    toggleAllBtn.dataset.r10Bound = "1";
    const syncBtnLabel = () => {
      const panels = Array.from(document.querySelectorAll("details.accordion-panel"));
      const anyClosed = panels.some((p) => !p.open);
      const lbl = document.getElementById("labelToggleAll");
      if (lbl) {
        lbl.textContent = anyClosed ? "全部開く" : "全部閉じる";
      } else {
        toggleAllBtn.textContent = anyClosed ? "全部開く" : "全部閉じる";
      }
      toggleAllBtn.setAttribute("aria-pressed", String(!anyClosed));
    };
    toggleAllBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const panels = Array.from(document.querySelectorAll("details.accordion-panel"));
      const shouldOpen = panels.some((p) => !p.open);
      panels.forEach((p) => {
        p.open = shouldOpen;
        if (shouldOpen) {
          p.dispatchEvent(new Event("toggle", { bubbles: false }));
        }
      });
      syncBtnLabel();
      if (shouldOpen && latestSimResult) {
        renderForecastChart(latestSimResult);
      }
    });
    document.querySelectorAll("details.accordion-panel").forEach((p) => {
      p.addEventListener("toggle", syncBtnLabel);
    });
    syncBtnLabel();
  }

  // 入力設定の初期値リセット
  const resetBtn = document.getElementById("resetSettingsBtn") || document.getElementById("btnResetSettings");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      clearRecipeSettings();
      window.location.reload();
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // ① DOM要素補助・イベント登録（目盛り生成・ツールチップ・各Feature UI）
  // [F-HLP-05_INV-VH01_r1] logbook / recipe / weather / helper 各スコープへの安全な反映ルーティング
  const ALLOWED_VOICE_SCOPES_MAIN = new Set(["logbook", "recipe", "weather", "helper"]);

  function extractVoiceNumberNearKeywords(rawText, keywords) {
    const text = String(rawText || "");
    const numMatch = text.match(/[-+]?\d+(?:\.\d+)?/);
    if (!numMatch) return null;
    const val = Number(numMatch[0]);
    if (!Number.isFinite(val)) return null;
    const hasKw = keywords.some((kw) => text.includes(kw));
    return hasKw ? val : val;
  }

  function applyNumericFieldBySpec(elId, rawNum, minVal, maxVal, stepVal) {
    if (!Number.isFinite(rawNum)) return false;
    const el = document.getElementById(elId);
    if (!el) return false;
    const clamped = Math.min(maxVal, Math.max(minVal, rawNum));
    const stepped = stepVal > 0 ? Math.round(clamped / stepVal) * stepVal : clamped;
    const fixed = stepVal < 1 ? Number(stepped.toFixed(2)) : Math.round(stepped);
    el.value = String(fixed);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function applyVoiceForRecipeScope(text) {
    const n = extractVoiceNumberNearKeywords(text, ["塩分", "塩", "麹", "こうじ", "水分", "加水", "水", "天地返し"]);
    if (n == null) return;
    if (text.includes("塩分") || text.includes("塩")) {
      applyNumericFieldBySpec("saltPct", n, 0, 30, 0.2);
      return;
    }
    if (text.includes("麹") || text.includes("こうじ")) {
      applyNumericFieldBySpec("kojiRatio", n, 1, 30, 1);
      return;
    }
    if (text.includes("水分") || text.includes("加水") || text.includes("水")) {
      applyNumericFieldBySpec("waterPct", n, 10, 80, 1);
      return;
    }
    if (text.includes("天地返し")) {
      applyNumericFieldBySpec("turnDay", n, 0, 730, 1);
    }
  }

  function applyVoiceForWeatherScope(text) {
    const n = extractVoiceNumberNearKeywords(text, ["熟成期間", "日数", "期間", "オフセット", "温度補正", "ゆらぎ", "変動"]);
    if (n == null) return;
    if (text.includes("オフセット") || text.includes("温度補正")) {
      applyNumericFieldBySpec("tempOffset", n, -15, 15, 0.5);
      return;
    }
    if (text.includes("ゆらぎ") || text.includes("変動")) {
      applyNumericFieldBySpec("noiseLevel", n, 0, 10, 0.5);
      return;
    }
    if (text.includes("熟成期間") || text.includes("日数") || text.includes("期間")) {
      applyNumericFieldBySpec("simDays", n, 7, 1095, 1);
    }
  }

  function applyVoiceForHelperScope(text) {
    const n = extractVoiceNumberNearKeywords(text, ["乾燥大豆", "大豆", "仕上がり", "キロ", "kg", "グラム", "g", "麹"]);
    if (n == null) return;
    if (text.includes("仕上がり") || text.includes("キロ") || text.toLowerCase().includes("kg")) {
      applyNumericFieldBySpec("helperTargetKg", n, 0.5, 50, 0.5);
      return;
    }
    if (text.includes("煮大豆")) {
      applyNumericFieldBySpec("helperBoiledSoyG", n, 100, 50000, 50);
      return;
    }
    if (text.includes("麹")) {
      applyNumericFieldBySpec("helperActualKojiG", n, 0, 50000, 50);
      return;
    }
    if (text.includes("大豆") || text.includes("グラム") || text.toLowerCase().includes("g")) {
      applyNumericFieldBySpec("helperDrySoyG", n, 100, 30000, 50);
    }
  }

  const voiceHelper = createVoiceHelperController({
    defaultScope: "logbook",
    defaultLogIdx: 0,
    defaultPhase: "work",
    onApply: ({ scope, logIdx, phase, text }) => {
      if (!ALLOWED_VOICE_SCOPES_MAIN.has(scope)) return;
      if (scope === "logbook") {
        const safeIdx = Number.isInteger(logIdx) && logIdx >= 0 ? logIdx : 0;
        const summaryEl = document.getElementById(`tlSummary_${safeIdx}`);
        const phaseEl = document.getElementById(`tlPhase_${safeIdx}`);
        if (phaseEl && phase) phaseEl.value = phase;
        if (summaryEl) {
          summaryEl.value = text;
          summaryEl.dispatchEvent(new Event("input", { bubbles: true }));
          summaryEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
      } else if (scope === "recipe") {
        applyVoiceForRecipeScope(text);
      } else if (scope === "weather") {
        applyVoiceForWeatherScope(text);
      } else if (scope === "helper") {
        applyVoiceForHelperScope(text);
      }
    },
  });
  window.openVoiceHelper = (ctx = {}) => voiceHelper.open(ctx);
  window.closeVoiceHelper = () => voiceHelper.close();
  // [F-HLP-05_INV-VH02_r3] 設定変更時に浮動音声ボタンの表示状態を即時同期
  document.addEventListener("click", (e) => {
    if (e.target && (e.target.id === "saveAppSettingsBtn" || e.target.closest("#saveAppSettingsBtn"))) {
      setTimeout(() => {
        if (typeof voiceHelper.syncSettings === "function") voiceHelper.syncSettings();
      }, 0);
    }
  });

  initUiCommon({
    onPanelOpened: () => {
      if (latestSimResult) renderForecastChart(latestSimResult);
    },
    onSettingsChanged: (nextSettings) => {
      const theoryDet = document.querySelector("details.accordion-panel.sec-theory");
      if (theoryDet && nextSettings?.experienceLevel === "pro") {
        theoryDet.open = true;
      }
      if (latestSimResult) {
        renderForecastKpi(latestSimResult, currentLogsState.myThreshold);
        renderForecastChart(latestSimResult);
      }
    },
  });
  initWeatherUi({ onChange: () => runFullSimulationAndRender(true) });
  initRecipeUi({ onChange: () => runFullSimulationAndRender(true) });
  initPrepHelper({ getRecipe: collectAllParams });
  initForecastChart();
  initLogbook({
    initialState: currentLogsState,
    getRecipe: collectAllParams,
    onThresholdUpdated: (newThreshold) => {
      currentLogsState.myThreshold = newThreshold;
      if (latestSimResult) {
        renderForecastKpi(latestSimResult, newThreshold);
      }
    },
  });
  initGlobalHeaderControls();

  // ② localStorage から前回のレシピ・気象設定を復元
  const savedSettings = loadRecipeSettings();
  if (savedSettings) {
    applyWeatherParams(savedSettings);
    applyRecipeParams(savedSettings);
  }

  // ③ 初回シミュレーション実行 ＆ 全画面描画
  runFullSimulationAndRender(false);
  renderLogbook(currentLogsState);

  // ④ 全アコーディオンパネルの初期閉鎖を確定
  document.querySelectorAll("details.accordion-panel").forEach((det) => {
    det.open = false;
  });
});
