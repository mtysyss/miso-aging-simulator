// [F-SYS-03..05] 丸型ⓘツールチップ位置補正（スマホ中央モーダル対応）・3色アコーディオンジャンプ・強制更新制御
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
  backdrop.classList.toggle("is-active", hasOpenTip || hasOpenChartPop);
}

export function closeAllPopups() {
  document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
  const chartPop = document.querySelector(".chart-legend-popover.is-visible");
  const wrapper = document.querySelector(".canvas-wrapper.legend-open");
  if (chartPop) chartPop.classList.remove("is-visible");
  if (wrapper) wrapper.classList.remove("legend-open");
  syncPopupBackdrop();
}

export function initUiCommon(ctx = {}) {
  const backdrop = ensurePopupBackdrop();
  let lastOpenedAt = 0;

  // バックドロップタップで全吹き出しを閉じる
  backdrop.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllPopups();
  });

  // 他の入力欄（input / select / textarea）へフォーカスが移ったら吹き出しを自動クローズ
  document.addEventListener("focusin", (e) => {
    if (e.target.closest(".miso-tip-wrap") || e.target.closest(".chart-legend-popover")) return;
    if (e.target.matches("input, select, textarea")) {
      closeAllPopups();
    }
  });

  // 吹き出しを開いた直後の自動スクロールを除き、ユーザーが画面スクロールしたら自動クローズ

  // 1. 丸型ⓘツールチップの位置補正（PCは近傍クランプ、スマホ<=640pxはCSSの画面中央固定）
  const adjustBubble = (wrap) => {
    const bubble = wrap.querySelector(".miso-tip-bubble");
    if (!bubble) return;
    bubble.style.left = "";
    bubble.style.right = "";
    bubble.style.transform = "";

    const vw = window.innerWidth || document.documentElement.clientWidth;
    if (vw <= MOBILE_BREAKPOINT) {
      return;
    }

    const rect = bubble.getBoundingClientRect();
    if (rect.left < 10) {
      bubble.style.left = "0px";
      bubble.style.transform = "none";
    } else if (rect.right > vw - 10) {
      bubble.style.left = "auto";
      bubble.style.right = "0px";
      bubble.style.transform = "none";
    }
  };

  const ensureTipCloseButtons = () => {
    document.querySelectorAll(".miso-tip-bubble").forEach((bubble) => {
      if (bubble.querySelector(".miso-tip-close")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "miso-tip-close";
      btn.setAttribute("aria-label", "吹き出しを閉じる");
      btn.textContent = "×";
      bubble.insertBefore(btn, bubble.firstChild);
    });
  };
  ensureTipCloseButtons();

  document.addEventListener("mouseover", (e) => {
    const wrap = e.target.closest(".miso-tip-wrap");
    if (!wrap) return;
    ensureTipCloseButtons();
    if ((window.innerWidth || document.documentElement.clientWidth) > MOBILE_BREAKPOINT) {
      adjustBubble(wrap);
    }
  });

  document.addEventListener("click", (e) => {
    const closeBtn = e.target.closest(".miso-tip-close");
    if (closeBtn) {
      e.stopPropagation();
      closeAllPopups();
      return;
    }

    const wrap = e.target.closest(".miso-tip-wrap");
    if (wrap) {
      if (e.target.closest(".miso-tip-bubble")) {
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      ensureTipCloseButtons();
      const isOpen = wrap.classList.contains("is-open");
      closeAllPopups();
      if (!isOpen) {
        lastOpenedAt = Date.now();
        wrap.classList.add("is-open");
        adjustBubble(wrap);
      }
      syncPopupBackdrop();
      return;
    }

    if (e.target.closest(".miso-tip-bubble")) return;
    document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
    syncPopupBackdrop();
  });

  // 2. 3色アコーディオンチップのジャンプナビゲーション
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

  // 3. アコーディオン開閉時のグラフ再描画通知
  document.querySelectorAll("details.accordion-panel").forEach((det) => {
    det.addEventListener("toggle", () => {
      if (det.open && typeof ctx.onPanelOpened === "function") {
        ctx.onPanelOpened();
      }
    });
  });

  // 4. 強制アップデートリンク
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

  // 5. 右下「トップへ戻る」浮動ボタン制御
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
