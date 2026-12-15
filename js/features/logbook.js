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

  // [F-LOG-05_INV-TL01_r3] index.html 側の .miso-log-card が描画済みの場合は二重差し込みを回避
  const hasInlineMisoCards = Boolean(document.querySelector("#misoLogsContainer .miso-log-card"));
  if (!hasInlineMisoCards && typeof injectTimelineIntoCards === "function") {
    injectTimelineIntoCards(state && Array.isArray(state.logs) ? state.logs : null);
  }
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

// === [Seq-3] 工程タイムライン・1項目1写真（標準1024px/Q0.78）・miso+日付フォルダ整合 ===
import {
  SEQ3_PHOTO_POLICY,
  TIMELINE_PHASES,
  buildMisoDateFolderName,
  classifyExistingMisoFolder,
  normalizeTimelineEntry,
} from "../core/storage.js";

export async function resizeStandardPhotoFile(file) {
  const { maxDimensionPx, jpegQuality } = SEQ3_PHOTO_POLICY;
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, maxDimensionPx / Math.max(bitmap.width || 1, bitmap.height || 1));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", jpegQuality);
      return {
        id: `ph_${Date.now()}`,
        dataUrl,
        width,
        height,
        byteSize: Math.round((dataUrl.length * 3) / 4),
      };
    } finally {
      if (typeof bitmap.close === "function") bitmap.close();
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      resolve({
        id: `ph_${Date.now()}`,
        dataUrl,
        width: 0,
        height: 0,
        byteSize: Math.round((dataUrl.length * 3) / 4),
      });
    };
    reader.onerror = () => reject(new Error("画像の読み込みに失敗しました。"));
    reader.readAsDataURL(file);
  });
}

function escapeSeq3Html(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderBatchTimelineHtml(log, logIdx) {
  const timeline = Array.isArray(log?.timeline) ? log.timeline.map(normalizeTimelineEntry) : [];
  const folderHint = buildMisoDateFolderName(log?.recipe?.startDate);
  const phaseLabelMap = Object.fromEntries(TIMELINE_PHASES.map((p) => [p.id, p.label]));

  const itemsHtml = timeline.length === 0
    ? '<div style="font-size:0.75rem; color:#7a634e;">タイムライン記録はまだありません（未入力項目は表示されません）。</div>'
    : timeline.map((item, itemIdx) => {
        const hasDetail = Boolean(item.comment || item.photo);
        const detailParts = [];
        if (item.comment) {
          detailParts.push(`<div>💬 ${escapeSeq3Html(item.comment)}</div>`);
        }
        if (item.photo && item.photo.dataUrl) {
          detailParts.push(`<img class="seq3-tl-thumb" src="${escapeSeq3Html(item.photo.dataUrl)}" alt="工程写真">`);
        }
        const detailHtml = hasDetail
          ? `<div class="seq3-tl-detail">${detailParts.join("")}</div>`
          : "";
        const hintBadge = hasDetail ? '<span style="font-size:0.7rem; color:#8c5327;">🔍 詳細/写真</span>' : "";
        const isEditingThis =
          window.__seq3EditingState &&
          window.__seq3EditingState.logIdx === logIdx &&
          window.__seq3EditingState.itemIdx === itemIdx;
        return `
          <div class="seq3-tl-item${isEditingThis ? " is-expanded" : ""}" onclick="this.classList.toggle('is-expanded')">
            <div class="seq3-tl-head">
              <span>
                <span class="seq3-tl-phase">${escapeSeq3Html(phaseLabelMap[item.phase] || "当日仕込み作業")}</span>
                ${item.timeText ? `<strong style="margin-left:4px;">${escapeSeq3Html(item.timeText)}</strong>` : ""}
              </span>
              <span>
                ${hintBadge}
                <button type="button" onclick="event.stopPropagation(); window.startEditTimelineEntry && window.startEditTimelineEntry(${logIdx}, ${itemIdx})" style="background:#f3e8d8; border:1px solid #d4b895; color:#5c3a21; border-radius:6px; padding:1px 6px; font-size:0.7rem; font-weight:700; cursor:pointer; margin-left:4px;">✏️ 編集</button>
                <button type="button" title="このタイムライン項目を削除" aria-label="このタイムライン項目を削除" onclick="event.stopPropagation(); window.removeTimelineEntry && window.removeTimelineEntry(${logIdx}, ${itemIdx})" style="background:#fff5f5; border:1px solid #e5b8b8; color:#9b2c2c; border-radius:6px; padding:1px 6px; font-size:0.7rem; font-weight:700; cursor:pointer; margin-left:4px;">削除</button>
              </span>
            </div>
            ${item.summary ? `<div class="seq3-tl-summary">${escapeSeq3Html(item.summary)}</div>` : ""}
            ${detailHtml}
          </div>
        `;
      }).join("");

  const editingCurrentLog =
    window.__seq3EditingState && window.__seq3EditingState.logIdx === logIdx
      ? window.__seq3EditingState.itemIdx
      : null;

  const actionButtonsHtml = editingCurrentLog !== null
    ? `
      <div class="full-span" style="display:flex; gap:6px;">
        <button type="button" onclick="window.updateTimelineEntry && window.updateTimelineEntry(${logIdx}, ${editingCurrentLog})" style="flex:1; background:#2c6674; color:#fff; border:none; border-radius:6px; padding:6px; font-size:0.76rem; font-weight:700; cursor:pointer;">💾 変更を上書き更新（#${editingCurrentLog + 1}）</button>
        <button type="button" onclick="window.cancelEditTimelineEntry && window.cancelEditTimelineEntry(${logIdx})" style="background:#f3ece2; color:#5c3a21; border:1px solid #cbbba8; border-radius:6px; padding:6px 10px; font-size:0.76rem; font-weight:700; cursor:pointer;">キャンセル</button>
      </div>
    `
    : `
      <button type="button" class="full-span" onclick="window.addTimelineEntry && window.addTimelineEntry(${logIdx})" style="background:#8c5327; color:#fff; border:none; border-radius:6px; padding:6px; font-size:0.76rem; font-weight:700; cursor:pointer;">＋ 工程タイムラインに追加</button>
    `;

  return `
    <div class="seq3-timeline-box" data-folder-name="${escapeSeq3Html(folderHint)}">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; font-size:0.76rem; color:#5c4633;">
        <strong>🕒 工程タイムライン（計画〜準備〜当日〜熟成）</strong>
        <span style="font-size:0.7rem; color:#7a634e;">📁 ${escapeSeq3Html(folderHint)}</span>
      </div>
      <div class="seq3-timeline-form">
        <select id="tlPhase_${logIdx}" style="padding:5px; border-radius:6px; border:1px solid #cbbba8; font-size:0.76rem; background:#fff;">
          ${TIMELINE_PHASES.map((p) => `<option value="${p.id}">${p.label}</option>`).join("")}
        </select>
        <input type="time" id="tlTime_${logIdx}" style="padding:5px; border-radius:6px; border:1px solid #cbbba8; font-size:0.76rem; background:#fff;">
        <input type="text" id="tlSummary_${logIdx}" class="full-span" placeholder="端的な作業内容（例：大豆の煮上がり確認・塩切り完了）" style="padding:5px 7px; border-radius:6px; border:1px solid #cbbba8; font-size:0.76rem;">
        <input type="text" id="tlComment_${logIdx}" class="full-span" placeholder="コメント・気づき（任意・未入力時は非表示）" style="padding:5px 7px; border-radius:6px; border:1px solid #cbbba8; font-size:0.76rem;">
        <label class="full-span" style="font-size:0.74rem; color:#5c4633; display:flex; align-items:center; gap:6px;">
          <span>📷 写真1枚（標準1024px自動リサイズ・1項目1枚まで・未選択時は既存維持）:</span>
          <input type="file" id="tlPhoto_${logIdx}" accept="image/*" style="font-size:0.72rem;">
        </label>
        ${actionButtonsHtml}
      </div>
      <div class="seq3-timeline-list">${itemsHtml}</div>
    </div>
  `;
}

export { buildMisoDateFolderName, classifyExistingMisoFolder };


// === [Seq-3] 仕込みノートカードへの工程タイムライン接続・1項目1枚写真・miso+日付整合 ===
function __seq3ReadLogsArray() {
  const res = (() => { try { const raw = localStorage.getItem('pcc_miso_logs_v1'); const p = raw ? JSON.parse(raw) : null; return Array.isArray(p?.logs) ? p.logs : []; } catch (_) { return []; } })();
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.logs)) return res.logs;
  return [];
}

function __seq3WriteLogsArray(nextLogs) {
  try {
      const raw = localStorage.getItem('pcc_miso_logs_v1');
      const cur = raw ? JSON.parse(raw) : { logs: [], myThreshold: { enabled: false } };
      cur.logs = nextLogs;
      saveMisoLogsState(cur);
    } catch (_) { localStorage.setItem('pcc_miso_logs_v1', JSON.stringify({ logs: nextLogs })); }
}

function resolveLogbookCardsForSeq3() {
  const container = document.getElementById("misoLogsContainer");
  if (container) {
    const byClass = container.querySelectorAll(".log-card, .miso-log-card");
    if (byClass.length > 0) return Array.from(byClass);
    return Array.from(container.children).filter(
      (el) => el && el.nodeType === 1 && !el.classList.contains("seq3-timeline-box")
    );
  }
  return Array.from(document.querySelectorAll(".log-card, .miso-log-card"));
}

function injectTimelineIntoCards(explicitLogs = null) {
  // [F-LOG-05_INV-TL01_r3] index.html インラインカード（.miso-log-card）との二重描画を防止
  if (typeof document !== "undefined" && document.querySelector("#misoLogsContainer .miso-log-card")) {
    return;
  }
  const cards = resolveLogbookCardsForSeq3();
  if (!cards.length) return;
  const logs = Array.isArray(explicitLogs) ? explicitLogs : __seq3ReadLogsArray();
  cards.forEach((card, idx) => {
    if (!logs[idx]) return;
    const existingBox = card.querySelector(".seq3-timeline-box");
    const html = renderBatchTimelineHtml(logs[idx], idx);
    if (existingBox) {
      existingBox.outerHTML = html;
    } else {
      const wrap = document.createElement("div");
      wrap.innerHTML = html;
      if (wrap.firstElementChild) card.appendChild(wrap.firstElementChild);
    }
  });
  if (typeof attachSeq4VoiceBarToCards === "function") {
    attachSeq4VoiceBarToCards();
  }
}


// === [Seq-4] 音声入力支援（文字起こし主体・録音非保存・数値パラメータ/作業メモ・確定前プレビュー） ===
const SEQ4_PARAM_SPECS = Object.freeze([
  { id: "saltPct", label: "塩分割合", unit: "%", min: 0, max: 30, step: 0.2, keywords: ["塩分", "お塩", "塩"] },
  { id: "kojiRatio", label: "麹歩合", unit: "割", min: 1, max: 30, step: 1, keywords: ["麹歩合", "麹", "こうじ"] },
  { id: "waterPct", label: "加水率", unit: "%", min: 10, max: 80, step: 1, keywords: ["水分", "加水", "お水", "水"] },
  { id: "turnDay", label: "天地返し日", unit: "日目", min: 0, max: 730, step: 1, keywords: ["天地返し", "切り返し"] },
  { id: "simDays", label: "熟成期間", unit: "日", min: 7, max: 1095, step: 1, keywords: ["熟成期間", "日数", "期間"] },
  { id: "tempOffset", label: "気温オフセット", unit: "℃", min: -15, max: 15, step: 0.5, keywords: ["オフセット", "温度補正"] },
  { id: "noiseLevel", label: "温度のゆらぎ", unit: "℃", min: 0, max: 10, step: 0.5, keywords: ["ゆらぎ", "変動"] },
]);

function clampAndStepValue(rawNum, spec) {
  const num = Number(rawNum);
  if (!Number.isFinite(num)) return null;
  const clamped = Math.min(spec.max, Math.max(spec.min, num));
  const stepped = Math.round(clamped / spec.step) * spec.step;
  const decimals = String(spec.step).includes(".") ? String(spec.step).split(".")[1].length : 0;
  return Number(stepped.toFixed(decimals));
}

export function parseSeq4VoiceTranscript(rawTranscript, { logIdx = 0, defaultPhase = "work" } = {}) {
  const text = String(rawTranscript || "").trim();
  if (!text) {
    return {
      kind: "empty",
      canConfirm: false,
      previewText: "文字起こしテキストが空です。やり直すか「⌨️ 手入力」をご利用ください。",
    };
  }

  const numMatch = text.match(/([+-]?\d+(?:\.\d+)?)/);
  if (numMatch) {
    const parsedNum = Number(numMatch[1]);
    for (const spec of SEQ4_PARAM_SPECS) {
      if (spec.keywords.some((kw) => text.includes(kw))) {
        const nextVal = clampAndStepValue(parsedNum, spec);
        if (nextVal !== null) {
          return {
            kind: "param_set",
            targetId: spec.id,
            label: spec.label,
            value: nextVal,
            unit: spec.unit,
            rawText: text,
            previewText: `「${spec.label}」を ${nextVal}${spec.unit} に変更します。よろしいですか？`,
          };
        }
      }
    }
  }

  return {
    kind: "timeline_memo",
    logIdx,
    phase: defaultPhase,
    text,
    rawText: text,
    previewText: `作業メモ（文字起こし）として工程タイムラインに追加します：「${text}」`,
  };
}

function describeSeq4VoiceError(errCode) {
  const code = String(errCode || "").trim();
  const map = {
    "not-allowed": "マイクの使用が許可されていません。ブラウザやmacOSのマイク権限を確認し、「⌨️ 手入力」もご利用ください。",
    "service-not-allowed": "音声認識サービスが許可されていません。「⌨️ 手入力」から直接入力してください。",
    "audio-capture": "マイクが見つからないか、他のアプリで使用中です。「⌨️ 手入力」をご利用ください。",
    "no-speech": "音声が検出されませんでした。マイクに近づいてもう一度話すか、「⌨️ 手入力」をご利用ください。",
    "network": "音声認識の通信中に問題が発生しました。通信状況を確認するか、「⌨️ 手入力」をご利用ください。",
    "aborted": "音声認識が中断されました。やり直すか「⌨️ 手入力」をご利用ください。",
  };
  return map[code] || (code
    ? `音声認識を完了できませんでした（理由: ${code}）。やり直すか「⌨️ 手入力」をご利用ください。`
    : "音声認識を完了できませんでした。やり直すか「⌨️ 手入力」をご利用ください。");
}

function syncSeq4PreviewMode(logIdx, proposal) {
  const confirmBtn = document.getElementById(`seq4ConfirmBtn_${logIdx}`);
  const canConfirm = Boolean(
    proposal &&
    proposal.canConfirm !== false &&
    (proposal.kind === "param_set" || proposal.kind === "timeline_memo")
  );
  if (confirmBtn) {
    confirmBtn.style.display = canConfirm ? "inline-block" : "none";
    confirmBtn.disabled = !canConfirm;
  }
}

function renderSeq4VoiceBarHtml(logIdx) {
  return `
    <div id="seq4VoiceBox_${logIdx}" style="margin-top:8px; padding:8px 10px; background:#f4f8f9; border:1px solid #c6dce2; border-radius:8px; font-size:0.75rem; color:#2b4c56;">
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px;">
        <strong>🎙️ 音声入力（文字起こし主体・録音保存なし）</strong>
        <div style="display:flex; gap:6px;">
          <button type="button" onclick="window.startSeq4VoiceInput && window.startSeq4VoiceInput(${logIdx})" style="background:#2c6674; color:#fff; border:none; border-radius:6px; padding:4px 9px; font-size:0.73rem; font-weight:700; cursor:pointer;">🎤 音声で入力</button>
          <button type="button" onclick="window.focusSeq4ManualInput && window.focusSeq4ManualInput(${logIdx})" style="background:#fff; color:#2b4c56; border:1px solid #9ec2cc; border-radius:6px; padding:4px 8px; font-size:0.73rem; font-weight:700; cursor:pointer;">⌨️ 手入力</button>
        </div>
      </div>
      <div id="seq4VoicePreview_${logIdx}" style="display:none; margin-top:7px; padding:7px 8px; background:#fff; border:1px dashed #89b5c2; border-radius:6px;">
        <div id="seq4VoicePreviewText_${logIdx}" style="font-weight:700; color:#1f3d46; margin-bottom:6px;"></div>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          <button type="button" id="seq4ConfirmBtn_${logIdx}" onclick="window.confirmSeq4VoiceProposal && window.confirmSeq4VoiceProposal(${logIdx})" style="display:none; background:#1e7e5a; color:#fff; border:none; border-radius:6px; padding:4px 10px; font-size:0.73rem; font-weight:700; cursor:pointer;">✓ 確定して反映</button>
          <button type="button" onclick="window.startSeq4VoiceInput && window.startSeq4VoiceInput(${logIdx})" style="background:#eef4f6; color:#2b4c56; border:1px solid #b5d0d8; border-radius:6px; padding:4px 8px; font-size:0.73rem; font-weight:700; cursor:pointer;">↻ やり直す</button>
          <button type="button" onclick="window.cancelSeq4VoiceProposal && window.cancelSeq4VoiceProposal(${logIdx})" style="background:#fff5f5; color:#9b2c2c; border:1px solid #e5b8b8; border-radius:6px; padding:4px 8px; font-size:0.73rem; font-weight:700; cursor:pointer;">✕ 取消</button>
        </div>
      </div>
    </div>
  `;
}

function showSeq4Preview(logIdx, proposal) {
  const normalizedProposal = proposal && typeof proposal === "object"
    ? {
        canConfirm: proposal.kind === "param_set" || proposal.kind === "timeline_memo",
        ...proposal,
      }
    : { kind: "empty", canConfirm: false, previewText: "" };
  window.__seq4PendingProposal = normalizedProposal.canConfirm ? normalizedProposal : null;
  const previewWrap = document.getElementById(`seq4VoicePreview_${logIdx}`);
  const previewTextEl = document.getElementById(`seq4VoicePreviewText_${logIdx}`);
  if (previewWrap && previewTextEl) {
    previewTextEl.textContent = normalizedProposal.previewText || "";
    previewWrap.style.display = "block";
  }
  syncSeq4PreviewMode(logIdx, normalizedProposal);
}

function hideSeq4Preview(logIdx) {
  const previewWrap = document.getElementById(`seq4VoicePreview_${logIdx}`);
  if (previewWrap) {
    previewWrap.style.display = "none";
  }
  syncSeq4PreviewMode(logIdx, null);
}

if (typeof window !== "undefined") {
  window.__seq4PendingProposal = null;

  window.focusSeq4ManualInput = function focusSeq4ManualInput(logIdx) {
    window.__seq4PendingProposal = null;
    hideSeq4Preview(logIdx);
    const summaryEl = document.getElementById(`tlSummary_${logIdx}`);
    if (summaryEl) summaryEl.focus();
  };

  window.cancelSeq4VoiceProposal = function cancelSeq4VoiceProposal(logIdx) {
    window.__seq4PendingProposal = null;
    hideSeq4Preview(logIdx);
  };

  function resolveSeq4VoiceApplyMode() {
  try {
    if (typeof loadAppSettings === "function") {
      const s = loadAppSettings();
      if (s?.voiceSettings?.applyMode === "draft_form") return "draft_form";
    }
    const raw = localStorage.getItem("pcc_miso_app_settings_v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.voiceSettings?.applyMode === "draft_form") return "draft_form";
    }
  } catch (_) {}
  return "direct_timeline";
}

window.confirmSeq4VoiceProposal = function confirmSeq4VoiceProposal(logIdx) {
    const proposal = window.__seq4PendingProposal;
    if (!proposal || (proposal.kind !== "param_set" && proposal.kind !== "timeline_memo")) {
      window.__seq4PendingProposal = null;
      hideSeq4Preview(logIdx);
      return;
    }

    if (proposal.kind === "param_set") {
      const el = document.getElementById(proposal.targetId);
      if (el) {
        el.value = String(proposal.value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (proposal.kind === "timeline_memo") {
      const applyMode =
        typeof resolveSeq4VoiceApplyMode === "function"
          ? resolveSeq4VoiceApplyMode()
          : "direct_timeline";
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const nowTimeText = `${hh}:${mm}`;

      if (applyMode === "draft_form") {
        const phaseEl = document.getElementById(`tlPhase_${logIdx}`);
        const timeEl = document.getElementById(`tlTime_${logIdx}`);
        const summaryEl = document.getElementById(`tlSummary_${logIdx}`);
        if (phaseEl && proposal.phase) phaseEl.value = proposal.phase;
        if (timeEl && !timeEl.value) timeEl.value = nowTimeText;
        if (summaryEl) {
          summaryEl.value = proposal.text || "";
          summaryEl.dispatchEvent(new Event("input", { bubbles: true }));
          summaryEl.dispatchEvent(new Event("change", { bubbles: true }));
          summaryEl.focus();
        }
      } else {
        const logs = __seq3ReadLogsArray();
        const target = logs[logIdx];
        if (target) {
          const list = Array.isArray(target.timeline) ? target.timeline.map(normalizeTimelineEntry) : [];
          const phaseEl = document.getElementById(`tlPhase_${logIdx}`);
          list.push(
            normalizeTimelineEntry({
              phase: phaseEl ? phaseEl.value : proposal.phase,
              timeText: nowTimeText,
              summary: proposal.text,
              comment: "",
              photo: null,
            })
          );
          target.timeline = list;
          if (!target.misoFolderName) {
            target.misoFolderName = buildMisoDateFolderName(target?.recipe?.startDate);
          }
          __seq3WriteLogsArray(logs);
          if (typeof renderLogbook === "function") {
            renderLogbook();
          }
          injectTimelineIntoCards(logs);
        }
      }
    }

    window.__seq4PendingProposal = null;
    hideSeq4Preview(logIdx);
  };

  window.startSeq4VoiceInput = function startSeq4VoiceInput(logIdx) {
    const SpeechCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (!SpeechCtor) {
      showSeq4Preview(logIdx, {
        kind: "fallback_manual",
        canConfirm: false,
        previewText: "このブラウザは音声認識に非対応です。「⌨️ 手入力」から直接入力してください。",
      });
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = "ja-JP";
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      showSeq4Preview(logIdx, {
        kind: "listening",
        canConfirm: false,
        previewText: "🎙️ 音声を聞き取り中...（文字起こし後に確認プレビューを表示します）",
      });

      rec.onresult = (ev) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || "";
        const proposal = parseSeq4VoiceTranscript(transcript, { logIdx });
        showSeq4Preview(logIdx, proposal);
      };

      rec.onerror = (ev) => {
        showSeq4Preview(logIdx, {
          kind: "fallback_manual",
          canConfirm: false,
          previewText: describeSeq4VoiceError(ev && ev.error ? ev.error : ""),
        });
      };

      rec.start();
    } catch (err) {
      showSeq4Preview(logIdx, {
        kind: "fallback_manual",
        canConfirm: false,
        previewText: describeSeq4VoiceError(err && err.name ? err.name : "start-failed"),
      });
    }
  };
}

function attachSeq4VoiceBarToCards() {
  const cards = typeof resolveLogbookCardsForSeq3 === "function"
    ? resolveLogbookCardsForSeq3()
    : Array.from(document.querySelectorAll("#misoLogsContainer .log-card, .log-card"));
  cards.forEach((card, idx) => {
    const box = card.querySelector(".seq3-timeline-box");
    if (!box) return;
    if (!card.querySelector(`#seq4VoiceBox_${idx}`)) {
      const wrap = document.createElement("div");
      wrap.innerHTML = renderSeq4VoiceBarHtml(idx);
      if (wrap.firstElementChild) {
        box.insertAdjacentElement("beforebegin", wrap.firstElementChild);
      }
    }
  });
}

if (typeof document !== "undefined") {
  const scheduleAttachSeq4 = () => {
    attachSeq4VoiceBarToCards();
    setTimeout(attachSeq4VoiceBarToCards, 0);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleAttachSeq4, { once: true });
  } else {
    scheduleAttachSeq4();
  }
}


export function bindSeq3TimelineActions() {
  window.addTimelineEntry = async function addTimelineEntry(logIdx) {
    const logs = __seq3ReadLogsArray();
    const target = logs[logIdx];
    if (!target) return;

    const phaseEl = document.getElementById(`tlPhase_${logIdx}`);
    const timeEl = document.getElementById(`tlTime_${logIdx}`);
    const summaryEl = document.getElementById(`tlSummary_${logIdx}`);
    const commentEl = document.getElementById(`tlComment_${logIdx}`);
    const photoEl = document.getElementById(`tlPhoto_${logIdx}`);

    const phase = phaseEl ? phaseEl.value : "work";
    const timeText = timeEl ? timeEl.value : "";
    const summary = summaryEl ? summaryEl.value.trim() : "";
    const comment = commentEl ? commentEl.value.trim() : "";
    const file = photoEl && photoEl.files && photoEl.files[0] ? photoEl.files[0] : null;

    if (!summary && !comment && !file) {
      return;
    }

    let photo = null;
    if (file) {
      photo = await resizeStandardPhotoFile(file);
    }

    const list = Array.isArray(target.timeline) ? target.timeline.map(normalizeTimelineEntry) : [];
    const normalizedPhoto = photo
      ? {
          id: photo.id,
          dataUrl: photo.dataUrl,
          width: photo.width,
          height: photo.height,
          byteSize: photo.byteSize,
        }
      : null;

    list.push(
      normalizeTimelineEntry({
        phase,
        timeText,
        summary: summary || (file ? "仕込み写真記録" : "記録メモ"),
        comment,
        photo: normalizedPhoto,
      })
    );

    target.timeline = list;
    if (!target.misoFolderName) {
      target.misoFolderName = buildMisoDateFolderName(target?.recipe?.startDate);
    }

    __seq3WriteLogsArray(logs);
    if (typeof renderLogbook === 'function') { renderLogbook(); }
    injectTimelineIntoCards();
  };

  window.__seq3EditingState = null;

  function syncTimelineFormValuesForSeq3(logIdx, item) {
    const phaseEl = document.getElementById(`tlPhase_${logIdx}`);
    const timeEl = document.getElementById(`tlTime_${logIdx}`);
    const summaryEl = document.getElementById(`tlSummary_${logIdx}`);
    const commentEl = document.getElementById(`tlComment_${logIdx}`);
    const photoEl = document.getElementById(`tlPhoto_${logIdx}`);

    if (phaseEl) phaseEl.value = item?.phase || "work";
    if (timeEl) timeEl.value = item?.timeText || "";
    if (summaryEl) summaryEl.value = item?.summary || "";
    if (commentEl) commentEl.value = item?.comment || "";
    if (photoEl) photoEl.value = "";
  }

  window.startEditTimelineEntry = function startEditTimelineEntry(logIdx, itemIdx) {
    const logs = __seq3ReadLogsArray();
    const target = logs[logIdx];
    const list = Array.isArray(target?.timeline) ? target.timeline.map(normalizeTimelineEntry) : [];
    const item = list[itemIdx];
    if (!item) return;

    window.__seq3EditingState = { logIdx, itemIdx };
    injectTimelineIntoCards(logs);
    syncTimelineFormValuesForSeq3(logIdx, item);
  };

  window.cancelEditTimelineEntry = function cancelEditTimelineEntry(logIdx) {
    window.__seq3EditingState = null;
    const logs = __seq3ReadLogsArray();
    injectTimelineIntoCards(logs);
    syncTimelineFormValuesForSeq3(logIdx, null);
  };

  window.updateTimelineEntry = async function updateTimelineEntry(logIdx, itemIdx) {
    const logs = __seq3ReadLogsArray();
    const target = logs[logIdx];
    if (!target || !Array.isArray(target.timeline) || !target.timeline[itemIdx]) return;

    const prev = normalizeTimelineEntry(target.timeline[itemIdx]);
    const phaseEl = document.getElementById(`tlPhase_${logIdx}`);
    const timeEl = document.getElementById(`tlTime_${logIdx}`);
    const summaryEl = document.getElementById(`tlSummary_${logIdx}`);
    const commentEl = document.getElementById(`tlComment_${logIdx}`);
    const photoEl = document.getElementById(`tlPhoto_${logIdx}`);

    const phase = phaseEl ? phaseEl.value : prev.phase;
    const timeText = timeEl ? timeEl.value : prev.timeText;
    const summary = summaryEl ? summaryEl.value.trim() : prev.summary;
    const comment = commentEl ? commentEl.value.trim() : prev.comment;
    const file = photoEl && photoEl.files && photoEl.files[0] ? photoEl.files[0] : null;

    if (!summary && !comment && !file && !prev.photo) {
      return;
    }

    let nextPhoto = prev.photo;
    if (file) {
      const resized = await resizeStandardPhotoFile(file);
      nextPhoto = {
        id: resized.id,
        dataUrl: resized.dataUrl,
        width: resized.width,
        height: resized.height,
        byteSize: resized.byteSize,
      };
    }

    target.timeline[itemIdx] = normalizeTimelineEntry({
      ...prev,
      phase,
      timeText,
      summary: summary || (nextPhoto ? "仕込み写真記録" : "記録メモ"),
      comment,
      photo: nextPhoto,
    });

    if (!target.misoFolderName) {
      target.misoFolderName = buildMisoDateFolderName(target?.recipe?.startDate);
    }

    window.__seq3EditingState = null;
    __seq3WriteLogsArray(logs);
    if (typeof renderLogbook === "function") {
      renderLogbook();
    }
    injectTimelineIntoCards(logs);
    syncTimelineFormValuesForSeq3(logIdx, null);
  };

  window.removeTimelineEntry = function removeTimelineEntry(logIdx, itemIdx) {
    if (
      window.__seq3EditingState &&
      window.__seq3EditingState.logIdx === logIdx &&
      window.__seq3EditingState.itemIdx === itemIdx
    ) {
      window.__seq3EditingState = null;
    }
    const logs = __seq3ReadLogsArray();
    const target = logs[logIdx];
    if (!target || !Array.isArray(target.timeline)) return;
    target.timeline = target.timeline.filter((_, i) => i !== itemIdx);
    __seq3WriteLogsArray(logs);
    if (typeof renderLogbook === "function") {
      renderLogbook();
    }
    injectTimelineIntoCards(logs);
  };

  injectTimelineIntoCards();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
      bindSeq3TimelineActions();
    }, 0);
  });
}
