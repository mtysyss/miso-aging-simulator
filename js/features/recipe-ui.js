// [F-RCP-01..07, F-ENG-01] レシピ入力UI・スライダー目盛り＆[-][+]・ご当地7種プリセット・低塩警告
import { LOCAL_PRESETS, resolveKojiProfile } from "../core/koji-presets.js";
import { evaluateHurdleSafety } from "../core/aging-engine.js";

const CRUSH_LABELS = {
  1: "1：つぶつぶ食感",
  2: "2：粗つぶし",
  3: "3：標準なめらか",
  4: "4：しっかり潰し",
  5: "5：なめらかペースト",
};

const STARTER_LABELS = {
  0: "0：無添加（蔵付き自然発酵）",
  1: "1：標準（種味噌 5%目安）",
  2: "2：強化（種味噌＋耐塩性酵母）",
};

export function readRecipeParams() {
  const kojiType = document.getElementById("kojiType")?.value || "rice";
  const blendRatio = Number(document.getElementById("blendRatio")?.value ?? 50);
  const kojiRatio = Number(document.getElementById("kojiRatio")?.value ?? 10);
  const saltPct = Number(document.getElementById("saltPct")?.value ?? 12.0);
  const waterPct = Number(document.getElementById("waterPct")?.value ?? 48.0);
  const crushLevel = Number(document.getElementById("crushLevel")?.value ?? 3);
  const turnDay = Number(document.getElementById("turnDay")?.value ?? 120);
  const starterLevel = Number(document.getElementById("starterLevel")?.value ?? 1);

  const theoryKinetic =
    document.querySelector('input[name="kineticsModel"]:checked')?.value ||
    document.querySelector('input[name="theoryKinetic"]:checked')?.value ||
    "arrhenius";
  const theoryEnzyme =
    document.querySelector('input[name="enzymeModel"]:checked')?.value ||
    document.querySelector('input[name="theoryEnzyme"]:checked')?.value ||
    "deactivation";
  const theorySpatial =
    document.querySelector('input[name="spaceModel"]:checked')?.value ||
    document.querySelector('input[name="theorySpatial"]:checked')?.value ||
    "two_layer";

  return {
    kojiType,
    blendRatio,
    kojiRatio,
    saltPct,
    waterPct,
    crushLevel,
    turnDay,
    starterLevel,
    theoryKinetic,
    theoryEnzyme,
    theorySpatial,
  };
}

export function syncRecipeLabels() {
  const p = readRecipeParams();
  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt("val-koji", p.kojiType === "soy" ? "豆麹100%（10割相当）" : `${p.kojiRatio} 割`);
  const valSaltEl = document.getElementById("val-salt");
  if (valSaltEl) {
    valSaltEl.textContent = `${p.saltPct.toFixed(1)} %`;
    valSaltEl.classList.toggle("warn-low-salt", p.saltPct < 9.0);
  }
  setTxt("val-water", `${p.waterPct.toFixed(1)} %`);
  setTxt("val-crush", CRUSH_LABELS[p.crushLevel] || `${p.crushLevel}`);
  setTxt("val-turn", p.turnDay === 0 ? "なし（0日）" : `${p.turnDay} 日目`);
  setTxt("val-starter", STARTER_LABELS[p.starterLevel] || `${p.starterLevel}`);

  // 合わせ麹スライダーの表示・ラベル同期
  const blendGroup = document.getElementById("blendRatioGroup") || document.getElementById("blendControls");
  if (blendGroup) {
    blendGroup.style.display = p.kojiType === "blend" ? "block" : "none";
  }
  const rPct = Math.round(p.blendRatio);
  setTxt("val-blendRatio", `米麹 ${rPct}% ： 麦麹 ${100 - rPct}%`);

  // 低塩分警告バッジ同期
  const kProf = resolveKojiProfile(p.kojiType, p.blendRatio);
  const hurdle = evaluateHurdleSafety(p, kProf);
  const badge = document.getElementById("saltRiskBadge");
  if (badge) {
    if (p.saltPct < 9.0) {
      badge.style.display = "inline-block";
      badge.textContent = `⚠️ 低塩注意（対水塩分 ${hurdle.saltInWater.toFixed(1)}%・冷蔵管理推奨）`;
    } else if (p.saltPct < 10.5) {
      badge.style.display = "inline-block";
      badge.textContent = `⚡ 中塩甘口（対水塩分 ${hurdle.saltInWater.toFixed(1)}%）`;
    } else {
      badge.style.display = "none";
    }
  }
}

export function applyRecipeParams(data) {
  if (!data || typeof data !== "object") return;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el && v != null) el.value = String(v);
  };
  setVal("kojiType", data.kojiType);
  setVal("blendRatio", data.blendRatio);
  setVal("kojiRatio", data.kojiRatio);
  setVal("saltPct", data.saltPct);
  setVal("waterPct", data.waterPct);
  setVal("crushLevel", data.crushLevel);
  setVal("turnDay", data.turnDay);
  setVal("starterLevel", data.starterLevel);

  [
    ["theoryKinetic", "kineticsModel"],
    ["theoryEnzyme", "enzymeModel"],
    ["theorySpatial", "spaceModel"],
  ].forEach(([keyName, htmlName]) => {
    const val = data[keyName] || data[htmlName];
    if (val) {
      const radio =
        document.querySelector(`input[name="${htmlName}"][value="${val}"]`) ||
        document.querySelector(`input[name="${keyName}"][value="${val}"]`);
      if (radio) radio.checked = true;
    }
  });
  syncRecipeLabels();
}

export function enhanceStepSliders(onStepChange) {
  document.querySelectorAll('input[type="range"]').forEach((slider) => {
    if (slider.dataset.enhanced === "1") return;
    slider.dataset.enhanced = "1";

    const min = Number(slider.min || 0);
    const max = Number(slider.max || 100);
    const step = Number(slider.step || 1);
    const stepsCount = Math.round((max - min) / step);

    // 縦棒目盛りバーの生成（最大60本までに間引き描画）
    const tickWrap = document.createElement("div");
    tickWrap.className = "slider-ticks";
    tickWrap.style.cssText = "display:flex; justify-content:space-between; padding:2px 6px 0; pointer-events:none;";
    const renderCount = Math.min(stepsCount, 40);
    for (let i = 0; i <= renderCount; i++) {
      const tick = document.createElement("span");
      tick.className = "slider-tick-mark";
      tick.style.cssText = "width:1px; height:5px; background:#cbbba8; display:inline-block;";
      tickWrap.appendChild(tick);
    }

    // [ - ] [ + ] 微調整ボタン行
    const row = document.createElement("div");
    row.className = "slider-step-row";
    row.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:4px;";

    const makeBtn = (label, delta) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step-btn";
      btn.textContent = label;
      btn.setAttribute("aria-label", `${slider.id} ${label}`);
      btn.style.cssText = "min-width:34px; height:30px; border-radius:8px; border:1px solid #cbbba8; background:#fff; color:#5c4633; font-weight:bold; cursor:pointer;";
      btn.addEventListener("click", () => {
        const cur = Number(slider.value);
        const next = Math.max(min, Math.min(max, Number((cur + delta).toFixed(4))));
        slider.value = String(next);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        slider.dispatchEvent(new Event("change", { bubbles: true }));
        onStepChange();
      });
      return btn;
    };

    const minusBtn = makeBtn("−", -step);
    const plusBtn = makeBtn("＋", step);

    const sliderBox = document.createElement("div");
    sliderBox.style.cssText = "flex:1;";

    slider.parentNode.insertBefore(row, slider);
    sliderBox.appendChild(slider);
    sliderBox.appendChild(tickWrap);
    row.appendChild(minusBtn);
    row.appendChild(sliderBox);
    row.appendChild(plusBtn);
  });
}

export function initRecipeUi(ctx = {}) {
  const triggerChange = () => {
    syncRecipeLabels();
    if (typeof ctx.onChange === "function") ctx.onChange();
  };

  enhanceStepSliders(triggerChange);

  [
    "kojiType", "blendRatio", "kojiRatio", "saltPct",
    "waterPct", "crushLevel", "turnDay", "starterLevel",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", triggerChange);
    el.addEventListener("change", triggerChange);
  });

  document.querySelectorAll(
    'input[name="kineticsModel"], input[name="enzymeModel"], input[name="spaceModel"], input[name="theoryKinetic"], input[name="theoryEnzyme"], input[name="theorySpatial"]'
  ).forEach((r) => {
    r.addEventListener("change", triggerChange);
  });

  // ご当地味噌おまかせ7種プリセット連動
  const localSelect = document.getElementById("localPresetSelect");
  if (localSelect) {
    localSelect.addEventListener("change", () => {
      const preset = LOCAL_PRESETS[localSelect.value];
      if (!preset) return;
      applyRecipeParams(preset);
      const simDaysEl = document.getElementById("simDays");
      if (simDaysEl && preset.simDays) {
        simDaysEl.value = String(preset.simDays);
        const valDays = document.getElementById("val-days");
        if (valDays) valDays.textContent = `${preset.simDays}日`;
      }
      const descEl = document.getElementById("localPresetDesc");
      if (descEl) descEl.textContent = preset.desc || "";
      triggerChange();
    });
  }

  syncRecipeLabels();
}
