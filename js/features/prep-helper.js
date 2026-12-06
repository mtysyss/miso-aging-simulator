// [F-HLP-01..04] 仕込みヘルパー（4モード材料逆算・買い物メモ・段取りチェック・誤操作ロック）
let currentHelperMode = "bowls";
let isCookingLocked = false;

export function renderPrepHelper(recipe) {
  const kojiType = recipe?.kojiType || "rice";
  const blendRatio = Number(recipe?.blendRatio ?? 50);
  const kojiRatio = kojiType === "soy" ? 10 : Number(recipe?.kojiRatio ?? 10);
  const saltPct = Number(recipe?.saltPct ?? 12.0);
  const waterPct = Number(recipe?.waterPct ?? 48.0);

  const kojiPart = kojiType === "soy" ? 0 : kojiRatio * 10;

  let drySoyG = 1000;
  let kojiG = 1000;
  let boiledSoyG = 2250;
  let saltG = 0;
  let addedWaterG = 0;
  let totalFinishedG = 0;

  if (currentHelperMode === "onsite") {
    boiledSoyG = Math.max(100, Number(document.getElementById("helperBoiledSoyG")?.value || 2250));
    kojiG = Math.max(0, Number(document.getElementById("helperActualKojiG")?.value || 1000));
    drySoyG = Math.round(boiledSoyG / 2.25);
    const soyWater = boiledSoyG * 0.62;
    const kojiWater = kojiG * 0.25;
    const solidDry = boiledSoyG * 0.38 + kojiG * 0.75;
    const targetWaterFrac = waterPct / 100;
    const targetSaltFrac = saltPct / 100;
    const denom = Math.max(0.15, 1 - targetWaterFrac - targetSaltFrac);
    totalFinishedG = Math.round(solidDry / denom);
    saltG = Math.round(totalFinishedG * targetSaltFrac);
    addedWaterG = Math.max(0, Math.round(totalFinishedG * targetWaterFrac - (soyWater + kojiWater)));
  } else {
    if (currentHelperMode === "bowls") {
      const weekly = Number(document.getElementById("helperWeeklyBowls")?.value || 21);
      const months = Number(document.getElementById("helperMonths")?.value || 6);
      const totalBowls = Math.round(weekly * 4.33 * months);
      totalFinishedG = Math.max(500, totalBowls * 18);
      const noteEl = document.getElementById("helperBowlsNote");
      if (noteEl) {
        noteEl.textContent = `目安：合計 約${totalBowls}杯分（1杯＝味噌18g換算 → 仕上がり約${(totalFinishedG / 1000).toFixed(1)}kg）`;
      }
    } else if (currentHelperMode === "target") {
      const kg = Math.max(0.5, Number(document.getElementById("helperTargetKg")?.value || 4.0));
      totalFinishedG = Math.round(kg * 1000);
    } else {
      drySoyG = Math.max(100, Number(document.getElementById("helperDrySoyG")?.value || 1000));
    }

    const rawPreSaltG = 225 + kojiPart;
    const targetSaltFrac = saltPct / 100;
    const baseFinishedPer100 = rawPreSaltG / Math.max(0.5, 1 - targetSaltFrac);

    if (currentHelperMode !== "soy") {
      drySoyG = Math.round((totalFinishedG / baseFinishedPer100) * 100);
    }
    boiledSoyG = Math.round(drySoyG * 2.25);
    kojiG = kojiType === "soy" ? 0 : Math.round(drySoyG * (kojiRatio / 10));

    const soyWater = boiledSoyG * 0.62;
    const kojiWater = kojiG * 0.25;
    const solidDry = boiledSoyG * 0.38 + kojiG * 0.75;
    const targetWaterFrac = waterPct / 100;
    const denom = Math.max(0.15, 1 - targetWaterFrac - targetSaltFrac);
    totalFinishedG = Math.round(solidDry / denom);
    saltG = Math.round(totalFinishedG * targetSaltFrac);
    addedWaterG = Math.max(0, Math.round(totalFinishedG * targetWaterFrac - (soyWater + kojiWater)));
  }

  const mixSaltG = Math.round(saltG * 0.85);
  const topSaltG = Math.max(0, saltG - mixSaltG);
  const soakWaterMl = Math.round(drySoyG * 3.0);
  const weightStoneKg = ((totalFinishedG / 1000) * 0.25).toFixed(1);

  const outBadge = document.getElementById("helperTotalOutput");
  if (outBadge) {
    outBadge.textContent = `出来上がり: 約 ${(totalFinishedG / 1000).toFixed(2)} kg`;
  }

  let kojiLine = `🌾 米麹：<strong>${kojiG.toLocaleString()}g</strong>`;
  if (kojiType === "barley") {
    kojiLine = `🌾 麦麹：<strong>${kojiG.toLocaleString()}g</strong>`;
  } else if (kojiType === "soy") {
    kojiLine = `🫘 豆麹（仕込み用）：<strong>${Math.round(drySoyG * 2.25).toLocaleString()}g</strong>（大豆100%仕込み）`;
  } else if (kojiType === "blend") {
    const rG = Math.round(kojiG * (blendRatio / 100));
    const bG = kojiG - rG;
    kojiLine = `🌾 合わせ麹 計 <strong>${kojiG.toLocaleString()}g</strong>（米麹 ${rG.toLocaleString()}g ＋ 麦麹 ${bG.toLocaleString()}g）`;
  }

  const listEl = document.getElementById("helperIngredientsList");
  if (listEl) {
    const soyDesc =
      currentHelperMode === "onsite"
        ? `🫘 潰した煮大豆（実測）：<strong>${boiledSoyG.toLocaleString()}g</strong>`
        : `🫘 乾燥大豆：<strong>${drySoyG.toLocaleString()}g</strong>（茹で上がり目安 約${boiledSoyG.toLocaleString()}g）`;
    listEl.innerHTML = [
      `<div>${soyDesc}</div>`,
      `<div>${kojiLine}</div>`,
      `<div>🧂 粗塩 合計：<strong>${saltG.toLocaleString()}g</strong>（塩切り用 ${mixSaltG.toLocaleString()}g ／ 表面振り塩用 ${topSaltG.toLocaleString()}g）</div>`,
      `<div>💧 追加種水（冷ました煮汁・水）：<strong>${addedWaterG.toLocaleString()}ml</strong></div>`,
    ].join("");
  }

  const eqEl = document.getElementById("helperEquipmentInfo");
  if (eqEl) {
    const stoneTip = `<span class="miso-tip-wrap" tabindex="0"><span class="miso-tip-trigger" aria-label="重石なしで作る条件（振り塩・酒粕）">i</span><span class="miso-tip-bubble" role="tooltip"><span class="miso-tip-heading">重石なしで作る条件（振り塩・酒粕）</span><span class="miso-tip-body">空気をしっかり抜いて表面の「振り塩」または「酒粕」を薄く敷き詰め、ラップ密着・密閉容器を使う場合は、重石なし（または軽め）でも仕込めます。</span></span></span>`;
    eqEl.innerHTML = `📦 容器目安：${Math.max(2, Math.ceil((totalFinishedG / 1000) * 1.35))}L以上 ／ 浸水用の水：約${soakWaterMl.toLocaleString()}ml ／ 重石目安：約${weightStoneKg}kg ${stoneTip}`;
  }

  const schedEl = document.getElementById("helperScheduleBox");
  if (schedEl) {
    const startStr = recipe?.startDate || "2026-02-01";
    schedEl.textContent = `📅 仕込み予定日（${startStr}）の前日夕方までに乾燥大豆 ${drySoyG.toLocaleString()}g をたっぷりの水に浸水（18時間目安）してください。`;
  }
}

export function initPrepHelper(ctx = {}) {
  const refresh = () => {
    const recipe = typeof ctx.getRecipe === "function" ? ctx.getRecipe() : {};
    renderPrepHelper(recipe);
  };

  document.querySelectorAll(".helper-tab-btn[data-hmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentHelperMode = btn.getAttribute("data-hmode") || "bowls";
      document.querySelectorAll(".helper-tab-btn[data-hmode]").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.style.background = active ? "#8c5327" : "#fff";
        b.style.color = active ? "#fff" : "#5c4633";
        b.style.borderColor = active ? "#8c5327" : "#d9b99b";
      });
      document.querySelectorAll(".hmode-box").forEach((box) => {
        box.style.display = box.id === `hmode-${currentHelperMode}` ? "block" : "none";
      });
      refresh();
    });
  });

  document.querySelectorAll("#hmode-soy button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const txt = btn.textContent || "";
      const input = document.getElementById("helperDrySoyG");
      if (!input) return;
      if (txt.includes("500")) input.value = "500";
      else if (txt.includes("1kg")) input.value = "1000";
      else if (txt.includes("2kg")) input.value = "2000";
      refresh();
    });
  });

  [
    "helperWeeklyBowls", "helperMonths", "helperTargetKg",
    "helperDrySoyG", "helperBoiledSoyG", "helperActualKojiG",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", refresh);
    el.addEventListener("change", refresh);
  });

  const containerSel = document.getElementById("helperContainerPreset");
  if (containerSel) {
    containerSel.addEventListener("change", () => {
      const targetInput = document.getElementById("helperTargetKg");
      if (targetInput) targetInput.value = containerSel.value;
      refresh();
    });
  }

  const copyBtn = document.getElementById("copyShoppingListBtn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const listTxt = document.getElementById("helperIngredientsList")?.innerText || "";
      const outTxt = document.getElementById("helperTotalOutput")?.innerText || "";
      const clipText = `【手前味噌 買い物メモ】\n${outTxt}\n${listTxt}`;
      try {
        await navigator.clipboard.writeText(clipText);
      } catch (_) {}
      const msg = document.getElementById("copyShoppingMsg");
      if (msg) {
        msg.textContent = "✅ コピーしました！";
        setTimeout(() => { msg.textContent = ""; }, 2500);
      }
    });
  }

  const lockBtn = document.getElementById("toggleCookingLockBtn");
  if (lockBtn) {
    lockBtn.addEventListener("click", () => {
      isCookingLocked = !isCookingLocked;
      document.body.classList.toggle("cooking-locked", isCookingLocked);
      document.querySelectorAll('input[type="range"], .step-btn, select').forEach((el) => {
        el.disabled = isCookingLocked;
      });
      lockBtn.textContent = isCookingLocked ? "🔒 ロック中（タップで解除）" : "🔓 誤操作ロック";
      lockBtn.classList.toggle("is-locked", isCookingLocked);
    });
  }
}
