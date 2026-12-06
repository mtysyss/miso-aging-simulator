// [F-OUT-01, F-OUT-02] 安心チェックバナー・仕上がり予測KPIカード・色見本・マイ基準目安日
import { findTargetDayForThreshold } from "../core/threshold.js";

export function renderForecastKpi(simResult, myThreshold) {
  if (!simResult || !simResult.finalPoint) return;
  const { hurdle, series, peakDay, peakScore, finalPoint } = simResult;

  // 1. カビ・失敗の安心チェックバナー
  const alertEl = document.getElementById("safetyAlert");
  if (alertEl) {
    alertEl.className = `safety-alert ${hurdle.level}`;
    alertEl.innerHTML = `<strong>${hurdle.title}</strong><div style="font-size:0.82rem; margin-top:2px;">${hurdle.detail}</div>`;
  }

  // 2. KPIカード更新
  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt("kpi-peakDay", `${peakDay}日目（${series[peakDay]?.dateStr || ""}）`);
  setTxt("kpi-score", `${finalPoint.score.toFixed(1)} %（最高 ${peakScore.toFixed(1)}%）`);
  setTxt("kpi-amino", `${finalPoint.amino.toFixed(2)} %`);
  setTxt("kpi-sugar", `${finalPoint.sugar.toFixed(2)} %`);
  setTxt("kpi-cumTemp", `${finalPoint.cumTemp.toLocaleString()} ℃・日`);
  setTxt("kpi-lstar", `L* ${finalPoint.Lstar.toFixed(1)}`);

  const swatch = document.getElementById("misoSwatch");
  if (swatch && finalPoint.rgb) {
    swatch.style.backgroundColor = finalPoint.rgb;
  }

  // 3. ★ マイ美味しい基準到達予測日
  const myPeakEl = document.getElementById("kpi-myPeakDay");
  if (myPeakEl) {
    if (myThreshold && myThreshold.enabled && myThreshold.score != null) {
      const hit = findTargetDayForThreshold(series, myThreshold);
      if (hit) {
        myPeakEl.textContent = `★ マイ基準食べ頃：${hit.day}日目（${hit.dateStr}頃 / 基準 ${myThreshold.score}%）`;
      } else {
        myPeakEl.textContent = `★ マイ基準食べ頃（基準 ${myThreshold.score}%）：設定期間内に未到達（期間延長で予測可）`;
      }
    } else {
      myPeakEl.textContent = "★ マイ基準：未設定（下の仕込みノートで過去記録を評価すると予測表示）";
    }
  }
}
