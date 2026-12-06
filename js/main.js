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
  // ヘッダー一括開閉トグル（フリップフロップ）
  const toggleAllBtn = document.getElementById("btnToggleAll");
  if (toggleAllBtn) {
    const syncBtnLabel = () => {
      const panels = Array.from(document.querySelectorAll("details.accordion-panel"));
      const anyClosed = panels.some((p) => !p.open);
      const lbl = document.getElementById("labelToggleAll");
      if (lbl) {
        lbl.textContent = anyClosed ? "全部開く" : "全部閉じる";
      } else {
        toggleAllBtn.textContent = anyClosed ? "全部開く" : "全部閉じる";
      }
    };
    toggleAllBtn.addEventListener("click", () => {
      const panels = Array.from(document.querySelectorAll("details.accordion-panel"));
      const shouldOpen = panels.some((p) => !p.open);
      panels.forEach((p) => { p.open = shouldOpen; });
      syncBtnLabel();
      if (shouldOpen && latestSimResult) {
        renderForecastChart(latestSimResult);
      }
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
  initUiCommon({
    onPanelOpened: () => {
      if (latestSimResult) renderForecastChart(latestSimResult);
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
