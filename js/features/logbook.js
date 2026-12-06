// [F-LOG-01..04] 仕込みノート登録・樽カード描画・味噌開き日＆3段階評価・JSON入出力
import { saveMisoLogsState, serializeLogsToJson, parseLogsFromJson } from "../core/storage.js";
import { computeSnapshotAtDay, recalculateMyThreshold } from "../core/threshold.js";

let logsState = { logs: [], myThreshold: { enabled: false } };
let onThresholdChangedCb = null;

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderLogbook(state) {
  if (state) logsState = state;

  // 1. マイ美味しい基準バナー更新
  const banner = document.getElementById("myThresholdBanner");
  const clearBtn = document.getElementById("clearMyThresholdBtn");
  if (banner) {
    const th = logsState.myThreshold;
    if (th && th.enabled && th.score != null) {
      banner.innerHTML = `<strong>★ マイ美味しい基準（学習済 ${th.sampleCount || 1}件）：</strong> 達成スコア <strong>${th.score}%</strong> / うま味 ${th.amino}% / 有効積算温度 ${th.cumTemp}℃・日`;
      if (clearBtn) clearBtn.style.display = "inline-block";
    } else {
      banner.textContent = "★ マイ美味しい基準：まだ登録されていません（過去の仕込みを記録して「バッチリ！」等の感想を押すと自動学習します）";
      if (clearBtn) clearBtn.style.display = "none";
    }
  }

  // 2. 樽カード一覧描画（インラインonclickを廃止し data-action 属性でイベント委譲）
  const listEl = document.getElementById("misoLogsContainer");
  if (!listEl) return;

  if (!logsState.logs || logsState.logs.length === 0) {
    listEl.innerHTML = `<div style="font-size:0.84rem; color:#695849; padding:10px; background:#faf6f0; border-radius:10px;">まだ仕込みノートの記録がありません。「今のレシピを仕込みノートに記録」ボタンから保存できます。</div>`;
    return;
  }

  listEl.innerHTML = logsState.logs
    .map((item) => {
      const r = item.recipe || {};
      const openVal = item.openDate || new Date().toISOString().slice(0, 10);
      const snapHtml = item.snapshot
        ? `<div style="font-size:0.78rem; color:#2c6674; margin-top:6px; font-weight:bold;">📊 経過 ${item.snapshot.days}日時点：スコア ${item.snapshot.score}% / うま味 ${item.snapshot.amino}% / 積算 ${item.snapshot.cumTemp}℃・日</div>`
        : "";
      const activeEval = (type) => (item.evalType === type ? "is-selected" : "");
      return `
        <div class="log-card" data-log-id="${esc(item.id)}" style="background:#fff; border:1px solid #dfd4c5; border-radius:12px; padding:12px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong style="color:#683b19; font-size:0.95rem;">🏺 ${esc(item.title || "手前味噌")}</strong>
            <button type="button" data-action="delete" data-id="${esc(item.id)}" style="border:1px solid #e2c6c6; background:#fff5f5; color:#991b1b; border-radius:6px; padding:2px 8px; font-size:0.74rem; cursor:pointer;">削除</button>
          </div>
          <div style="font-size:0.78rem; color:#5c4633; margin-top:4px;">
            仕込み日: ${esc(r.startDate)} ／ 麹: ${esc(r.kojiType)}（${esc(r.kojiRatio)}割） ／ 塩分: ${esc(r.saltPct)}% ／ 水分: ${esc(r.waterPct)}%
          </div>
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px;">
            <label style="font-size:0.76rem; font-weight:bold; color:#5c4633;">味噌開き日:</label>
            <input type="date" data-role="openDate" data-id="${esc(item.id)}" value="${esc(openVal)}" style="padding:4px 6px; border:1px solid #cbbba8; border-radius:6px; font-size:0.8rem;">
            <button type="button" class="eval-btn ${activeEval("young")}" data-action="eval" data-eval="young" data-id="${esc(item.id)}" style="padding:5px 9px; border-radius:99px; border:1px solid #cbbba8; background:${item.evalType === "young" ? "#fef3c7" : "#fff"}; font-size:0.76rem; cursor:pointer;">🌱 まだ若め</button>
            <button type="button" class="eval-btn ${activeEval("perfect")}" data-action="eval" data-eval="perfect" data-id="${esc(item.id)}" style="padding:5px 9px; border-radius:99px; border:1px solid #8c5327; background:${item.evalType === "perfect" ? "#8c5327" : "#fff"}; color:${item.evalType === "perfect" ? "#fff" : "#362a20"}; font-size:0.76rem; font-weight:bold; cursor:pointer;">🎯 バッチリ！</button>
            <button type="button" class="eval-btn ${activeEval("aged")}" data-action="eval" data-eval="aged" data-id="${esc(item.id)}" style="padding:5px 9px; border-radius:99px; border:1px solid #cbbba8; background:${item.evalType === "aged" ? "#e0f2fe" : "#fff"}; font-size:0.76rem; cursor:pointer;">🕰️ 少し深め</button>
          </div>
          ${snapHtml}
        </div>
      `;
    })
    .join("");
}

function persistAndNotify() {
  logsState.myThreshold = recalculateMyThreshold(logsState.logs);
  saveMisoLogsState(logsState);
  renderLogbook(logsState);
  if (typeof onThresholdChangedCb === "function") {
    onThresholdChangedCb(logsState.myThreshold);
  }
}

export function initLogbook(ctx = {}) {
  if (ctx.initialState) logsState = ctx.initialState;
  onThresholdChangedCb = ctx.onThresholdUpdated || null;

  // 新規登録ボタン
  const addBtn = document.getElementById("addMisoLogBtn");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      const recipe = typeof ctx.getRecipe === "function" ? ctx.getRecipe() : {};
      const titleInput = document.getElementById("newLogTitle");
      const title = (titleInput?.value || "").trim() || `${recipe.startDate || "2026"} 仕込み味噌`;
      const newEntry = {
        id: `log_${Date.now()}`,
        title,
        recipe: { ...recipe },
        openDate: new Date().toISOString().slice(0, 10),
        evalType: null,
        snapshot: null,
      };
      logsState.logs.unshift(newEntry);
      if (titleInput) titleInput.value = "";
      persistAndNotify();
    });
  }

  // イベント委譲（樽カード内の評価ボタン・削除ボタン）
  const listEl = document.getElementById("misoLogsContainer");
  if (listEl) {
    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const id = btn.getAttribute("data-id");
      const idx = logsState.logs.findIndex((x) => x.id === id);
      if (idx === -1) return;

      if (action === "delete") {
        logsState.logs.splice(idx, 1);
        persistAndNotify();
      } else if (action === "eval") {
        const evalType = btn.getAttribute("data-eval") || "perfect";
        const card = btn.closest(".log-card");
        const openInput = card?.querySelector('input[data-role="openDate"]');
        const openDate = openInput?.value || new Date().toISOString().slice(0, 10);
        const startStr = logsState.logs[idx].recipe?.startDate || "2026-02-01";
        const diffDays = Math.max(
          1,
          Math.round((new Date(`${openDate}T00:00:00`) - new Date(`${startStr}T00:00:00`)) / 86400000)
        );
        const snapshot = computeSnapshotAtDay(logsState.logs[idx].recipe, diffDays);
        logsState.logs[idx] = {
          ...logsState.logs[idx],
          openDate,
          evalType,
          snapshot,
        };
        persistAndNotify();
      }
    });
  }

  // マイ基準解除ボタン
  const clearBtn = document.getElementById("clearMyThresholdBtn");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      logsState.logs = logsState.logs.map((x) => ({ ...x, evalType: null }));
      persistAndNotify();
    });
  }

  // JSONエクスポート
  const exportBtn = document.getElementById("exportLogsJsonBtn");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const json = serializeLogsToJson(logsState);
      const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `miso_logs_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // JSONインポート
  const importInput = document.getElementById("importLogsJsonInput");
  if (importInput) {
    importInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        logsState = parseLogsFromJson(text);
        persistAndNotify();
      } catch (err) {
        alert(`JSONの読み込みに失敗しました: ${err.message}`);
      } finally {
        importInput.value = "";
      }
    });
  }
}
