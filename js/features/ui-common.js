// [F-SYS-03..05] 丸型ⓘツールチップ位置補正・3色アコーディオンジャンプ・強制更新制御
export function initUiCommon(ctx = {}) {
  // 1. 丸型ⓘツールチップの画面端はみ出し自動補正
  const adjustBubble = (wrap) => {
    const bubble = wrap.querySelector(".miso-tip-bubble");
    if (!bubble) return;
    bubble.style.left = "";
    bubble.style.right = "";
    bubble.style.transform = "";
    const rect = bubble.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    if (rect.left < 10) {
      bubble.style.left = "0px";
      bubble.style.transform = "none";
    } else if (rect.right > vw - 10) {
      bubble.style.left = "auto";
      bubble.style.right = "0px";
      bubble.style.transform = "none";
    }
  };

  document.querySelectorAll(".miso-tip-wrap").forEach((wrap) => {
    wrap.addEventListener("mouseenter", () => adjustBubble(wrap));
    wrap.addEventListener("focusin", () => adjustBubble(wrap));
    wrap.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = wrap.classList.contains("is-open");
      document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
      if (!isOpen) {
        wrap.classList.add("is-open");
        adjustBubble(wrap);
      }
    });
  });

  document.addEventListener("click", () => {
    document.querySelectorAll(".miso-tip-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
  });

  // 2. 3色アコーディオンチップのジャンプナビゲーション
  const jumpMap = {
    basic: () => document.querySelector("details.accordion-panel.sec-basic"),
    result: () => document.getElementById("forecastPanel") || document.querySelector("details.accordion-panel.sec-result"),
    theory: () => document.querySelector("details.accordion-panel.sec-theory"),
  };

  document.querySelectorAll("button.role-legend-chip[data-jump-target], .role-legend-chip[data-jump-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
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
}
