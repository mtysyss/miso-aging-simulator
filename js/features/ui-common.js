// [F-SYS-03..07] 丸型ⓘポップアップ・3色アコーディオンジャンプ・トップへ戻る・経験レベル4段階UI・アプリ利用設定
import {
  loadAppSettings,
  saveAppSettings,
  getStorageUsageSummary,
} from "../core/storage.js";

const MOBILE_BREAKPOINT = 640;

function ensurePopupBackdrop() {
  let backdrop = document.getElementById("misoPopupBackdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "misoPopupBackdrop";
    backdrop.className = "miso-popup-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    document.body.appendChild(backdrop);
  }
  return backdrop;
}

export function syncPopupBackdrop() {
  const backdrop = ensurePopupBackdrop();
  const hasOpenTip = document.querySelector(".miso-tip-wrap.is-open") !== null;
  const hasOpenChartPop = document.querySelector(".chart-legend-popover.is-visible") !== null;
  const hasOpenSettings = document.getElementById("appSettingsModal")?.classList.contains("is-open") === true;
  backdrop.classList.toggle("is-active", hasOpenTip || hasOpenChartPop || hasOpenSettings);
}

function isTouchOrNarrowViewport() {
  const vw = typeof window !== "undefined" ? (window.innerWidth || document.documentElement.clientWidth || 0) : 0;
  const coarseOrNoHover = typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(hover: none), (pointer: coarse)").matches
    : false;
  return coarseOrNoHover || vw <= MOBILE_BREAKPOINT;
}

function resetTipInlineStyles(wrap) {
  const bubble = wrap.querySelector(".miso-tip-bubble");
  if (!bubble) return;
  bubble.style.removeProperty("transition");
  bubble.style.removeProperty("opacity");
  bubble.style.removeProperty("visibility");
  bubble.style.removeProperty("pointer-events");
  bubble.style.removeProperty("left");
  bubble.style.removeProperty("right");
  bubble.style.removeProperty("transform");
}

export function closeTipWrap(wrap, suppressHover = false) {
  if (!wrap) return;
  wrap.classList.remove("is-open");
  if (suppressHover) {
    wrap.setAttribute("data-tip-suppressed", "1");
  }
  resetTipInlineStyles(wrap);
  if (
    document.activeElement &&
    wrap.contains(document.activeElement) &&
    typeof document.activeElement.blur === "function"
  ) {
    document.activeElement.blur();
  }
  syncPopupBackdrop();
}

export function closeAllPopups(clearSuppression = false) {
  // [F-SYS-05_INV-TIP01] 開いている吹き出しを閉じつつ、他要素の data-tip-suppressed は保持する
  document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => {
    el.classList.remove("is-open");
    resetTipInlineStyles(el);
    if (
      document.activeElement &&
      el.contains(document.activeElement) &&
      typeof document.activeElement.blur === "function"
    ) {
      document.activeElement.blur();
    }
  });
  if (clearSuppression) {
    document.querySelectorAll(".miso-tip-wrap[data-tip-suppressed='1']").forEach((el) => {
      el.removeAttribute("data-tip-suppressed");
    });
  }
  const chartPop = document.querySelector(".chart-legend-popover.is-visible");
  const wrapper = document.querySelector(".canvas-wrapper.legend-open");
  if (chartPop) chartPop.classList.remove("is-visible");
  if (wrapper) wrapper.classList.remove("legend-open");
  const settingsModal = document.getElementById("appSettingsModal");
  if (settingsModal) {
    settingsModal.style.display = "none";
    settingsModal.classList.remove("is-open");
  }
  syncPopupBackdrop();
}


export async function pickSaveDirectoryOrFallback() {
  if (typeof window.showDirectoryPicker === "function") {
    const handle = await window.showDirectoryPicker({ mode: "readwrite" });
    return { ok: true, mode: "directoryHandle", handle, folderName: handle.name || "選択フォルダ" };
  }
  return {
    ok: false,
    mode: "unsupported",
    message: "このブラウザではフォルダ選択ダイアログ（showDirectoryPicker）に非対応のため、保存先を選択できません。",
  };
}

export function applyExperienceLevelToDom(level) {
  const valid = ["beginner", "novice", "intermediate", "pro"];
  const nextLevel = valid.includes(level) ? level : "beginner";
  document.body.dataset.expLevel = nextLevel;
  const badge = document.getElementById("currentExpLevelBadge");
  const labelMap = {
    beginner: "Lv.1 初めて",
    novice: "Lv.2 2、3回目",
    intermediate: "Lv.3 慣れたもの",
    pro: "Lv.4 ベテラン・プロ",
  };
  if (badge) badge.textContent = labelMap[nextLevel] || labelMap.beginner;
  return nextLevel;
}

function ensureAppSettingsModal(onSettingsSaved) {
  if (document.getElementById("appSettingsModal")) return;

  const modal = document.createElement("div");
  modal.id = "appSettingsModal";
  modal.className = "app-settings-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-label", "アプリ利用設定");
  modal.style.cssText =
    "display:none; position:fixed; inset:16px; margin:auto; max-width:520px; max-height:86vh; overflow:auto; z-index:120; background:#fbf8f3; border:2px solid #8c5327; border-radius:14px; padding:16px; box-shadow:0 12px 32px rgba(0,0,0,0.25);";

  modal.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #dfd4c5; padding-bottom:8px; margin-bottom:12px;">
      <strong style="color:#683b19; font-size:1rem;">⚙️ アプリ利用設定</strong>
      <button type="button" id="closeAppSettingsBtn" aria-label="設定を閉じる" style="border:1px solid #cbbba8; background:#fff; border-radius:8px; padding:4px 10px; font-weight:bold; cursor:pointer;">✕</button>
    </div>

    <div style="margin-bottom:12px;">
      <label for="optExpLevel" style="display:block; font-size:0.82rem; font-weight:bold; color:#5c4633; margin-bottom:4px;">経験レベル（4段階UI切替）</label>
      <select id="optExpLevel" style="width:100%; padding:8px; border-radius:8px; border:1px solid #cbbba8; background:#fff;">
        <option value="beginner">1. 初めて（ガイド・用語・目安を前面表示）</option>
        <option value="novice">2. 2、3回目（調整のコツ・比較観点を表示）</option>
        <option value="intermediate">3. 慣れたもの（要点を簡潔化・操作優先）</option>
        <option value="pro">4. ベテラン / プロ（詳細・理論・高密度表示）</option>
      </select>
    </div>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
      <div>
        <label for="optPhotoPreset" style="display:block; font-size:0.8rem; font-weight:bold; color:#5c4633; margin-bottom:4px;">写真保存プリセット</label>
        <select id="optPhotoPreset" style="width:100%; padding:8px; border-radius:8px; border:1px solid #cbbba8; background:#fff;">
          <option value="light">軽量（800px / Q0.70）</option>
          <option value="standard">標準（1024px / Q0.78・推奨）</option>
          <option value="high">高精細（1600px / Q0.85）</option>
        </select>
      </div>
      <div>
        <label for="optMaxPhotos" style="display:block; font-size:0.8rem; font-weight:bold; color:#5c4633; margin-bottom:4px;">1バッチ写真上限</label>
        <select id="optMaxPhotos" style="width:100%; padding:8px; border-radius:8px; border:1px solid #cbbba8; background:#fff;">
          <option value="3">最大 3枚</option>
          <option value="5">最大 5枚（既定）</option>
          <option value="10">最大 10枚</option>
        </select>
      </div>
    </div>

    <div style="background:#faf6f0; border:1px solid #e6dfd5; border-radius:10px; padding:10px; margin-bottom:12px;">
      <div style="font-size:0.82rem; font-weight:bold; color:#5c4633; margin-bottom:6px;">🎤 音声入力支援（文字起こし・確認前プレビュー）</div>
      <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; margin-bottom:6px;">
        <input type="checkbox" id="optVoiceEnabled"> 音声入力ボタンを有効にする
      </label>
      <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem;">
        <input type="checkbox" id="optVoiceConfirm"> 反映前にプレビュー確認を行う（推奨）
      </label>
      <label style="display:block; margin-top:8px; font-size:0.8rem; font-weight:bold; color:#5c4633;">
        音声入力の使い方（デフォルト）
        <select id="optVoiceApplyMode" style="display:block; width:100%; margin-top:4px; padding:7px 8px; border-radius:8px; border:1px solid #cbbba8; background:#fff; font-size:0.8rem;">
          <option value="direct_timeline">直接タイムラインへ追加（時刻自動・作業内容に保存）</option>
          <option value="draft_form">上部入力部へ反映（確認・修正してから追加）</option>
        </select>
      </label>
    </div>

    <div style="background:#fdf8f0; border:1px solid #d9b99b; border-radius:10px; padding:10px; margin-bottom:12px;">
      <div style="font-size:0.82rem; font-weight:bold; color:#8c5327; margin-bottom:6px;">🤖 オプトインAI音声応答（既定OFF・外部通信あり）</div>
      <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; margin-bottom:6px;">
        <input type="checkbox" id="optAiEnabled"> 明示的にオプトイン有効化する
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <select id="optAiProvider" style="padding:7px; border-radius:8px; border:1px solid #cbbba8; background:#fff; font-size:0.8rem;">
          <option value="gemini">Gemini</option>
          <option value="chatgpt">ChatGPT</option>
          <option value="copilot">Microsoft Copilot</option>
          <option value="custom">カスタム</option>
        </select>
        <select id="optAiResponseMode" style="padding:7px; border-radius:8px; border:1px solid #cbbba8; background:#fff; font-size:0.8rem;">
          <option value="screen">画面表示のみ</option>
          <option value="screen_and_tts">画面表示＋音声応答</option>
        </select>
      </div>
    </div>

    <div id="storageUsageBox" style="font-size:0.78rem; color:#5c4633; background:#f3ece2; padding:8px 10px; border-radius:8px; margin-bottom:12px;">
      ローカル保存使用量：計測中...
    </div>

    <div style="display:flex; justify-content:flex-end; gap:8px;">
      <button type="button" id="pickSaveDirBtn" style="background:#fff; color:#5c3a21; border:1px solid #cbbba8; border-radius:8px; padding:8px 12px; font-weight:bold; cursor:pointer;">📁 保存先フォルダを選択</button>
      <button type="button" id="saveAppSettingsBtn" style="background:#8c5327; color:#fff; border:none; border-radius:8px; padding:8px 16px; font-weight:bold; cursor:pointer;">設定を保存</button>
    </div>
  `;

  document.body.appendChild(modal);

  const syncFormFromStorage = async () => {
    const s = loadAppSettings();
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = String(v);
    };
    const setChk = (id, b) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(b);
    };
    setVal("optExpLevel", s.experienceLevel);
    setVal("optPhotoPreset", s.photoSettings.resizePreset);
    setVal("optMaxPhotos", s.photoSettings.maxPhotosPerBatch);
    setChk("optVoiceEnabled", s.voiceSettings.enabled);
    setChk("optVoiceConfirm", s.voiceSettings.requireConfirmBeforeApply);
    setVal("optVoiceApplyMode", s.voiceSettings.applyMode || "direct_timeline");
    setChk("optAiEnabled", s.optInAiSettings.enabled);
    setVal("optAiProvider", s.optInAiSettings.provider);
    setVal("optAiResponseMode", s.optInAiSettings.responseMode);

    const usageBox = document.getElementById("storageUsageBox");
    if (usageBox) {
      const u = await getStorageUsageSummary();
      const kb = (u.totalBytes / 1024).toFixed(1);
      usageBox.textContent = `ローカル保存使用量：合計 ${kb} KB（設定/ノート ${(u.localStorageBytes / 1024).toFixed(1)} KB ／ 写真 ${u.photoCount}枚・${(u.photoBytes / 1024).toFixed(1)} KB）`;
    }
  };

  const openModal = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeAllPopups();
    syncFormFromStorage();
    modal.style.display = "block";
    modal.classList.add("is-open");
    syncPopupBackdrop();
  };
  window.openAppSettingsModal = openModal;

  const openTriggerBtn = document.getElementById("openAppSettingsBtn");
  if (openTriggerBtn && !openTriggerBtn.dataset.settingsBound) {
    openTriggerBtn.dataset.settingsBound = "1";
    openTriggerBtn.addEventListener("click", openModal);
  }

  const closeModal = () => {
    modal.style.display = "none";
    modal.classList.remove("is-open");
    syncPopupBackdrop();
  };

  document.getElementById("closeAppSettingsBtn")?.addEventListener("click", closeModal);

  document.getElementById("pickSaveDirBtn")?.addEventListener("click", async () => {
    const usageBox = document.getElementById("storageUsageBox");
    try {
      const res = await pickSaveDirectoryOrFallback();
      if (usageBox) {
        usageBox.textContent = res.ok
          ? `選択中の保存先フォルダ：${res.folderName}`
          : res.message;
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        if (usageBox) usageBox.textContent = "フォルダ選択がキャンセルされました。";
        return;
      }
      if (usageBox) usageBox.textContent = "フォルダ選択中にエラーが発生しました。";
    }
  });

  document.getElementById("saveAppSettingsBtn")?.addEventListener("click", () => {
    const current = loadAppSettings();
    const next = {
      ...current,
      experienceLevel: document.getElementById("optExpLevel")?.value || "beginner",
      photoSettings: {
        ...current.photoSettings,
        resizePreset: document.getElementById("optPhotoPreset")?.value || "standard",
        maxPhotosPerBatch: Number(document.getElementById("optMaxPhotos")?.value || 5),
      },
      voiceSettings: {
        ...current.voiceSettings,
        enabled: Boolean(document.getElementById("optVoiceEnabled")?.checked),
        requireConfirmBeforeApply: Boolean(document.getElementById("optVoiceConfirm")?.checked),
        applyMode: document.getElementById("optVoiceApplyMode")?.value || "direct_timeline",
      },
      optInAiSettings: {
        ...current.optInAiSettings,
        enabled: Boolean(document.getElementById("optAiEnabled")?.checked),
        provider: document.getElementById("optAiProvider")?.value || "gemini",
        responseMode: document.getElementById("optAiResponseMode")?.value || "screen",
      },
    };
    saveAppSettings(next);
    applyExperienceLevelToDom(next.experienceLevel);
    closeModal();
    if (typeof onSettingsSaved === "function") onSettingsSaved(next);
  });
}


function hardenSummaryInteractiveGuards() {
  if (typeof document === "undefined" || document.__misoSummaryGuardBound) return;
  document.__misoSummaryGuardBound = true;
  document.addEventListener("click", (ev) => {
    const summaryEl = ev.target && typeof ev.target.closest === "function"
      ? ev.target.closest("summary")
      : null;
    if (!summaryEl) return;
    const interactiveEl = ev.target && typeof ev.target.closest === "function"
      ? ev.target.closest("button, a, input, select, textarea, [role='button'], .miso-tip-wrap, .miso-tip-trigger")
      : null;
    if (interactiveEl && summaryEl.contains(interactiveEl)) {
      ev.preventDefault();
    }
  }, true);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hardenSummaryInteractiveGuards, { once: true });
  } else {
    hardenSummaryInteractiveGuards();
  }
}

export function initUiCommon(ctx = {}) {
  const backdrop = ensurePopupBackdrop();
  ensureAppSettingsModal(ctx.onSettingsChanged);

  const initialApp = loadAppSettings();
  applyExperienceLevelToDom(initialApp.experienceLevel);

  backdrop.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllPopups();
  });

  document.addEventListener("focusin", (e) => {
    if (e.target.closest(".miso-tip-wrap") || e.target.closest(".chart-legend-popover") || e.target.closest("#appSettingsModal")) return;
    if (e.target.matches("input, select, textarea")) {
      closeAllPopups();
    }
  });

  const adjustBubble = (wrap) => {
    const bubble = wrap.querySelector(".miso-tip-bubble");
    if (!bubble) return;
    resetTipInlineStyles(wrap);
    if (isTouchOrNarrowViewport()) return;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const rect = bubble.getBoundingClientRect();
    if (rect.left < 10) {
      bubble.style.left = "0px";
      bubble.style.transform = "translateY(0)";
    } else if (rect.right > vw - 10) {
      bubble.style.left = "auto";
      bubble.style.right = "0px";
      bubble.style.transform = "translateY(0)";
    }
  };

  const ensureTipCloseButtons = () => {
    document.querySelectorAll(".miso-tip-wrap").forEach((wrap) => {
      let bubble = wrap.querySelector(".miso-tip-bubble");
      if (!bubble) {
        bubble = document.createElement("span");
        bubble.className = "miso-tip-bubble";
        bubble.setAttribute("role", "tooltip");
        const labelText = wrap.getAttribute("aria-label") || "補足説明";
        bubble.innerHTML = `<span class="miso-tip-heading">${labelText}</span><span class="miso-tip-body">${labelText}</span>`;
        wrap.appendChild(bubble);
      }
      if (!bubble.querySelector(".miso-tip-close")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "miso-tip-close";
        btn.setAttribute("aria-label", "閉じる");
        btn.textContent = "×";
        bubble.insertBefore(btn, bubble.firstChild);
      }
    });
  };
  ensureTipCloseButtons();
  requestAnimationFrame(ensureTipCloseButtons);

  // [F-SYS-05_INV-TIP01] 状態遷移の一本化（PC: closed -> hover -> pinned / スマホ: closed <-> pinned）
  document.addEventListener("pointerleave", (e) => {
    const wrap = e.target && typeof e.target.closest === "function" ? e.target.closest(".miso-tip-wrap") : null;
    if (!wrap) return;
    if (!wrap.classList.contains("is-open")) {
      wrap.removeAttribute("data-tip-suppressed");
      resetTipInlineStyles(wrap);
    }
  }, true);

  document.addEventListener("mouseover", (e) => {
    if (isTouchOrNarrowViewport()) return;
    const wrap = e.target && typeof e.target.closest === "function" ? e.target.closest(".miso-tip-wrap") : null;
    if (!wrap) return;
    if (wrap.getAttribute("data-tip-suppressed") === "1" || wrap.classList.contains("is-open")) return;
    ensureTipCloseButtons();
    adjustBubble(wrap);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllPopups(false);
    }
  });

  document.addEventListener("click", (e) => {
    const closeBtn = e.target && typeof e.target.closest === "function" ? e.target.closest(".miso-tip-close") : null;
    if (closeBtn) {
      e.preventDefault();
      e.stopPropagation();
      const targetWrap = closeBtn.closest(".miso-tip-wrap");
      closeTipWrap(targetWrap, true);
      return;
    }

    const wrap = e.target && typeof e.target.closest === "function" ? e.target.closest(".miso-tip-wrap") : null;
    if (wrap) {
      const isOpen = wrap.classList.contains("is-open");
      if (isOpen && e.target.closest(".miso-tip-bubble")) {
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      ensureTipCloseButtons();
      closeAllPopups(false);
      if (!isOpen) {
        wrap.removeAttribute("data-tip-suppressed");
        if (
          !isTouchOrNarrowViewport() &&
          document.activeElement &&
          wrap.contains(document.activeElement) &&
          typeof document.activeElement.blur === "function"
        ) {
          document.activeElement.blur();
        }
        wrap.classList.add("is-open");
        if (!isTouchOrNarrowViewport()) {
          adjustBubble(wrap);
        }
      }
      syncPopupBackdrop();
      return;
    }

    if (
      e.target &&
      typeof e.target.closest === "function" &&
      (e.target.closest(".miso-tip-bubble") ||
        e.target.closest("#appSettingsModal") ||
        e.target.closest("#openAppSettingsBtn"))
    ) {
      return;
    }
    closeAllPopups(false);
    syncPopupBackdrop();
  });

  const jumpMap = {
    basic: () => document.querySelector("details.accordion-panel.sec-basic"),
    result: () => document.getElementById("forecastPanel") || document.querySelector("details.accordion-panel.sec-result"),
    theory: () => document.querySelector("details.accordion-panel.sec-theory"),
  };

  document.querySelectorAll("button.role-legend-chip[data-jump-target], .role-legend-chip[data-jump-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeAllPopups();
      const key = btn.getAttribute("data-jump-target");
      const target = jumpMap[key] ? jumpMap[key]() : null;
      if (!target) return;
      target.open = true;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (typeof ctx.onPanelOpened === "function") ctx.onPanelOpened();
    });
  });

  document.querySelectorAll("details.accordion-panel").forEach((det) => {
    det.addEventListener("toggle", () => {
      if (det.open && typeof ctx.onPanelOpened === "function") {
        ctx.onPanelOpened();
      }
    });
  });

  const forceUpdateBtn = document.getElementById("forceUpdateAppBtn") || document.getElementById("btnForceUpdate");
  if (forceUpdateBtn) {
    forceUpdateBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (_) {}
      const url = new URL(window.location.href);
      url.searchParams.set("v", String(Date.now()));
      window.location.replace(url.toString());
    });
  }

  const backToTopBtn = document.getElementById("misoBackToTopBtn");
  if (backToTopBtn) {
    const updateTopBtn = () => {
      const y = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
      backToTopBtn.classList.toggle("is-visible", y > 240);
    };
    window.addEventListener("scroll", updateTopBtn, { passive: true });
    window.addEventListener("resize", updateTopBtn, { passive: true });
    updateTopBtn();
    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
}