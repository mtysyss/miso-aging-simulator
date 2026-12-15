// js/features/voice-helper.js
// Seq-4 ステップB: 各セクションから呼び出せる浮動音声入力支援モジュール
// - 文字起こしテキスト主体（録音ファイル非保存）
// - オプトインAI設定は既定OFF（明示的有効化時のみ参照）
// - 対象スコープ外への誤反映を防止

const ALLOWED_SCOPES = new Set(["logbook", "recipe", "weather", "helper"]);

function readVoiceSettingsSafe() {
  try {
    if (typeof window !== "undefined" && typeof window.loadAppSettings === "function") {
      const s = window.loadAppSettings();
      if (s && s.voiceSettings) return s.voiceSettings;
    }
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem("pcc_miso_app_settings_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.voiceSettings) return parsed.voiceSettings;
      }
    }
  } catch (_) {}
  return {
    enabled: true,
    targetScope: "both",
    applyMode: "direct_timeline",
    lang: "ja-JP",
    requireConfirmBeforeApply: true,
  };
}

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function createVoiceHelperController(options = {}) {
  const defaultScope = ALLOWED_SCOPES.has(options.defaultScope) ? options.defaultScope : "logbook";
  let state = {
    isOpen: false,
    scope: defaultScope,
    logIdx: Number.isInteger(options.defaultLogIdx) ? options.defaultLogIdx : 0,
    phase: options.defaultPhase || "work",
    transcript: "",
    statusMessage: "待機中",
    hasValidProposal: false,
    isListening: false,
  };
  let recognition = null;
  let onApplyCallback = typeof options.onApply === "function" ? options.onApply : null;

  // [F-HLP-05_INV-VH02_r2] 設定読込（音声入力ON時のみ常時表示・トップボタンと重ならない位置）
  // [F-HLP-05_INV-VH02_r3] 設定内の enabled 判定と再同期公開
  function isVoiceEnabledBySettings() {
    const settings = readVoiceSettingsSafe();
    return !(settings && settings.enabled === false);
  }

  function ensureFloatingTriggerButton() {
    if (typeof document === "undefined" || !document.body) return null;
    let btn = document.getElementById("seq4FloatingVoiceTriggerBtn");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "seq4FloatingVoiceTriggerBtn";
      btn.setAttribute("aria-label", "浮動音声入力を開く");
      btn.title = "音声入力（浮動アシスタント）";
      btn.textContent = "🎙️ 音声";
      btn.style.cssText = [
        "position:fixed",
        "right:16px",
        "bottom:76px",
        "z-index:2140",
        "min-width:56px",
        "height:44px",
        "padding:0 14px",
        "border-radius:999px",
        "border:2px solid #5c3a21",
        "background:#8c5327",
        "color:#fff",
        "font-size:0.84rem",
        "font-weight:700",
        "box-shadow:0 6px 18px rgba(45,28,14,0.25)",
        "cursor:pointer",
        "align-items:center",
        "justify-content:center",
        "gap:4px",
      ].join(";");
      btn.addEventListener("click", () => {
        open({ scope: state.scope, logIdx: state.logIdx, phase: state.phase });
      });
      document.body.appendChild(btn);
    }
    const enabled = isVoiceEnabledBySettings();
    btn.style.display = enabled ? "inline-flex" : "none";
    return btn;
  }

  function syncFloatingTriggerVisibility() {
    ensureFloatingTriggerButton();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => syncFloatingTriggerVisibility(), { once: true });
    } else {
      syncFloatingTriggerVisibility();
    }
    window.addEventListener("storage", () => syncFloatingTriggerVisibility());
  }

  function ensureFloatingDom() {
    ensureFloatingTriggerButton();
    if (typeof document === "undefined" || !document.body) return null;
    let modal = document.getElementById("seq4FloatingVoiceModal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "seq4FloatingVoiceModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "音声入力アシスタント");
    modal.style.cssText = [
      "display:none",
      "position:fixed",
      "right:16px",
      "bottom:76px",
      "z-index:2200",
      "width:min(360px, calc(100vw - 24px))",
      "background:#fffdf9",
      "border:2px solid #8c5327",
      "border-radius:14px",
      "box-shadow:0 10px 28px rgba(45,28,14,0.22)",
      "padding:14px",
      "color:#3d3126",
    ].join(";");

    modal.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
        <strong id="seq4VoiceModalTitle" style="font-size:0.92rem; color:#5c3a21;">🎙️ 音声入力アシスタント</strong>
        <button type="button" id="seq4VoiceCloseBtn" aria-label="閉じる" style="min-width:34px; min-height:34px; border:1px solid #cbbba8; background:#f8f3eb; border-radius:8px; cursor:pointer; font-weight:bold;">✕</button>
      </div>
      <div id="seq4VoiceScopeBadge" style="font-size:0.75rem; color:#6b5a4b; margin-bottom:8px;">対象: 仕込みノート</div>
      <div id="seq4VoiceStatusText" style="font-size:0.8rem; color:#8c5327; margin-bottom:6px;">待機中</div>
      <label for="seq4VoiceDraftInput" style="display:block; font-size:0.78rem; font-weight:bold; margin-bottom:4px;">認識・入力テキスト（手入力修正可）</label>
      <textarea id="seq4VoiceDraftInput" rows="3" placeholder="音声認識または手入力で内容を入力してください" style="width:100%; box-sizing:border-box; padding:8px; border-radius:8px; border:1px solid #cbbba8; font-size:0.86rem; background:#fff;"></textarea>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:10px;">
        <button type="button" id="seq4VoiceStartBtn" style="min-height:40px; padding:0 12px; border-radius:8px; border:1px solid #8c5327; background:#8c5327; color:#fff; font-weight:bold; cursor:pointer;">🎙️ 音声開始</button>
        <button type="button" id="seq4VoiceRetryBtn" style="min-height:40px; padding:0 10px; border-radius:8px; border:1px solid #cbbba8; background:#f8f3eb; color:#3d3126; cursor:pointer;">↻ やり直す</button>
        <button type="button" id="seq4VoiceConfirmBtn" style="display:none; min-height:40px; padding:0 12px; border-radius:8px; border:1px solid #2e6f40; background:#2e6f40; color:#fff; font-weight:bold; cursor:pointer;">✓ 確定して反映</button>
        <button type="button" id="seq4VoiceCancelBtn" style="min-height:40px; padding:0 10px; border-radius:8px; border:1px solid #cbbba8; background:#fff; color:#6b5a4b; cursor:pointer;">✕ 取消</button>
      </div>
    `;
    document.body.appendChild(modal);

    const textarea = modal.querySelector("#seq4VoiceDraftInput");
    const confirmBtn = modal.querySelector("#seq4VoiceConfirmBtn");
    const startBtn = modal.querySelector("#seq4VoiceStartBtn");
    const retryBtn = modal.querySelector("#seq4VoiceRetryBtn");
    const cancelBtn = modal.querySelector("#seq4VoiceCancelBtn");
    const closeBtn = modal.querySelector("#seq4VoiceCloseBtn");

    function syncConfirmVisibility() {
      const hasText = Boolean(textarea && textarea.value && textarea.value.trim().length > 0);
      state.hasValidProposal = hasText;
      if (confirmBtn) {
        confirmBtn.style.display = hasText ? "inline-flex" : "none";
        confirmBtn.style.alignItems = "center";
      }
    }

    if (textarea) {
      textarea.addEventListener("input", () => {
        state.transcript = textarea.value;
        syncConfirmVisibility();
      });
    }
    if (startBtn) {
      startBtn.addEventListener("click", () => startRecognition());
    }
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        if (textarea) textarea.value = "";
        state.transcript = "";
        syncConfirmVisibility();
        startRecognition();
      });
    }
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => confirmCurrent());
    }
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => close());
    }
    if (closeBtn) {
      closeBtn.addEventListener("click", () => close());
    }

    return modal;
  }

  function renderView() {
    const modal = ensureFloatingDom();
    if (!modal) return;
    modal.style.display = state.isOpen ? "block" : "none";

    const scopeMap = {
      logbook: "仕込みノート（当日記録・メモ）",
      recipe: "味噌仕込みレシピ",
      weather: "仕込み日と気温設定",
      helper: "仕込みヘルパー",
    };
    const scopeEl = modal.querySelector("#seq4VoiceScopeBadge");
    if (scopeEl) {
      scopeEl.textContent = `対象スコープ: ${scopeMap[state.scope] || "仕込みノート"}`;
    }
    const statusEl = modal.querySelector("#seq4VoiceStatusText");
    if (statusEl) {
      statusEl.textContent = state.statusMessage;
    }
    const textarea = modal.querySelector("#seq4VoiceDraftInput");
    if (textarea && textarea.value !== state.transcript) {
      textarea.value = state.transcript;
    }
    const confirmBtn = modal.querySelector("#seq4VoiceConfirmBtn");
    const hasValid = Boolean(state.transcript && state.transcript.trim().length > 0);
    if (confirmBtn) {
      confirmBtn.style.display = hasValid ? "inline-flex" : "none";
      confirmBtn.style.alignItems = "center";
    }
  }

  function stopRecognition() {
    state.isListening = false;
    if (recognition) {
      try {
        recognition.stop();
      } catch (_) {}
    }
  }

  function startRecognition() {
    const settings = readVoiceSettingsSafe();
    if (settings && settings.enabled === false) {
      state.statusMessage = "設定で音声入力がOFFになっています。手入力をご利用ください。";
      renderView();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      state.statusMessage = "この環境では音声認識APIが未対応のため、下の入力欄から手入力してください。";
      renderView();
      const ta = document.getElementById("seq4VoiceDraftInput");
      if (ta) ta.focus();
      return;
    }

    stopRecognition();
    try {
      recognition = new Ctor();
      recognition.lang = settings?.lang || "ja-JP";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      state.isListening = true;
      state.statusMessage = "🎙️ 聞き取り中... 話しかけてください";
      renderView();

      recognition.onresult = (event) => {
        const text = event?.results?.[0]?.[0]?.transcript || "";
        state.transcript = text.trim();
        state.statusMessage = state.transcript
          ? "認識結果を確認し、「✓ 確定して反映」を押してください。"
          : "音声を認識できませんでした。やり直すか手入力してください。";
        renderView();
      };

      recognition.onerror = () => {
        state.isListening = false;
        state.statusMessage = "音声認識に失敗しました。「↻ やり直す」または手入力をご利用ください。";
        renderView();
      };

      recognition.onend = () => {
        state.isListening = false;
        if (!state.transcript && state.statusMessage.startsWith("🎙️")) {
          state.statusMessage = "聞き取りを終了しました。やり直すか手入力してください。";
          renderView();
        }
      };

      recognition.start();
    } catch (_) {
      state.isListening = false;
      state.statusMessage = "音声認識を開始できませんでした。手入力をご利用ください。";
      renderView();
    }
  }

  function confirmCurrent() {
    const textarea = document.getElementById("seq4VoiceDraftInput");
    const text = ((textarea ? textarea.value : state.transcript) || "").trim();
    if (!text) {
      state.statusMessage = "反映するテキストが空のため確定できません。";
      renderView();
      return;
    }
    const payload = {
      scope: state.scope,
      logIdx: state.logIdx,
      phase: state.phase,
      text,
      applyMode: readVoiceSettingsSafe()?.applyMode || "direct_timeline",
    };
    if (onApplyCallback) {
      onApplyCallback(payload);
    }
    close();
  }

  function open(nextCtx = {}) {
    ensureFloatingTriggerButton();
    const requestedScope = nextCtx.scope || state.scope;
    state.scope = ALLOWED_SCOPES.has(requestedScope) ? requestedScope : defaultScope;
    if (Number.isInteger(nextCtx.logIdx)) state.logIdx = nextCtx.logIdx;
    if (typeof nextCtx.phase === "string" && nextCtx.phase) state.phase = nextCtx.phase;
    if (typeof nextCtx.initialText === "string") state.transcript = nextCtx.initialText;
    state.isOpen = true;
    state.statusMessage = "音声入力または手入力で内容を作成してください。";
    renderView();
    if (nextCtx.autoStart) {
      startRecognition();
    }
  }

  function close() {
    stopRecognition();
    state.isOpen = false;
    renderView();
  }

  function setOnApply(fn) {
    onApplyCallback = typeof fn === "function" ? fn : null;
  }

  syncFloatingTriggerVisibility();

  if (typeof window !== "undefined") {
    window.syncVoiceHelperSettings = () => syncFloatingTriggerVisibility();
  }

  return {
    open,
    close,
    setOnApply,
    syncSettings: syncFloatingTriggerVisibility,
    getState: () => ({ ...state }),
  };
}
