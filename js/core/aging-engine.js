// [F-ENG-01..04, F-OUT-05] 6時間刻み4ステップ物理化学・発酵数値積分エンジン（DOM非依存）
import { interpolateIntradayTemp } from "./weather.js";
import { resolveKojiProfile } from "./koji-presets.js";

export function evaluateHurdleSafety(params, kProf) {
  const saltPct = Number(params.saltPct) || 12.0;
  const waterPct = Number(params.waterPct) || 48.0;
  const saltInWater = (saltPct / Math.max(1, saltPct + waterPct)) * 100;
  const aw = Math.max(0.7, Math.min(0.99, 0.992 - 0.0058 * saltInWater + (kProf.awOffset || 0)));

  let level = "safe";
  let title = "安全圏（カビ・腐敗リスク低）";
  let detail = `対水塩分 ${saltInWater.toFixed(1)}% / 水分活性 Aw ${aw.toFixed(3)} で雑菌抑制が効いています。`;

  if (saltPct < 9.0 || saltInWater < 14.5) {
    level = "danger";
    title = "要注意：低塩分リスク（冷蔵・酒粕カバー推奨）";
    detail = `塩分 ${saltPct.toFixed(1)}%（対水塩分 ${saltInWater.toFixed(1)}%）は雑菌・産膜酵母が繁殖しやすい領域です。`;
  } else if (saltPct < 10.5 || saltInWater < 16.5) {
    level = "warn";
    title = "やや甘口・中塩領域（温度上昇期の管理注意）";
    detail = `対水塩分 ${saltInWater.toFixed(1)}%（Aw ${aw.toFixed(3)}）。夏場の高温期は冷暗所管理が安心です。`;
  }

  return { saltInWater, aw, level, title, detail };
}

export function simulateAging(params, weatherSeries) {
  const kojiTypeKey = params.kojiType || "rice";
  const kProf = resolveKojiProfile(kojiTypeKey, params.blendRatio ?? 50);
  const kojiRatio = kojiTypeKey === "soy" ? 10 : Number(params.kojiRatio ?? 10);
  const saltPct = Number(params.saltPct ?? 12.0);
  const waterPct = Number(params.waterPct ?? 48.0);
  const crushLevel = Number(params.crushLevel ?? 3);
  const turnDay = Number(params.turnDay ?? 120);
  const starterLevel = Number(params.starterLevel ?? 1);

  const theoryKinetic = params.theoryKinetic || "arrhenius"; // arrhenius | wlf
  const theoryEnzyme = params.theoryEnzyme || "active";      // active | thermal_decay
  const theorySpatial = params.theorySpatial || "uniform";   // uniform | two_layer

  const hurdle = evaluateHurdleSafety(params, kProf);
  const kojiFactor = Math.pow(kojiRatio / 10, 0.72);
  const crushFactor = 0.82 + crushLevel * 0.06;
  const starterFactor = starterLevel === 0 ? 0.65 : starterLevel === 2 ? 1.35 : 1.0;

  let amino = 0.12;
  let sugar = 1.5;
  let ethanol = 0.0;
  let lacticAcid = 0.05;
  let pH = 6.35;
  let cumTemp = 0.0;
  let enzymeActiveRatio = 1.0;
  let surfacePenalty = 0.0;

  const series = [];
  let peakDay = 0;
  let peakScore = -1;

  const dt = 0.25; // 6時間刻み（1日4ステップ）

  for (let i = 0; i < weatherSeries.length; i++) {
    const w = weatherSeries[i];
    const day = w.day;

    // 天地返しイベント（空間不均一・表面劣化のリセットと酸素供給）
    if (turnDay > 0 && day === turnDay) {
      surfacePenalty *= 0.25;
      ethanol += 0.04;
    }

    for (let step = 0; step < 4; step++) {
      const T = interpolateIntradayTemp(w, step);
      const effTemp = Math.max(0, T);
      cumTemp += effTemp * dt;

      // 温度依存係数（アレニウス型 vs WLF粘弾性型）
      const kelvins = T + 273.15;
      const refK = 298.15;
      let tempRate = Math.exp((5200 / 8.314) * (1 / refK - 1 / kelvins));
      if (theoryKinetic === "wlf") {
        const visc = (0.5 * amino + 0.3 * sugar) * kProf.viscFactor;
        tempRate *= 1 / (1 + 0.12 * visc);
      }

      // 酵素熱失活モデル
      if (theoryEnzyme === "thermal_decay" && T > 28) {
        enzymeActiveRatio = Math.max(0.25, enzymeActiveRatio - (T - 28) * 0.0025 * dt);
      }

      // 2層空間モデル（表層と中心層の酸素・乾燥勾配）
      let spatialFactor = 1.0;
      if (theorySpatial === "two_layer") {
        if (T > 24 && (turnDay === 0 || day > turnDay + 90)) {
          surfacePenalty = Math.min(0.22, surfacePenalty + (T - 24) * 0.0004 * dt);
        }
        spatialFactor = 1.0 - surfacePenalty * 0.45;
      }

      const saltInhib = Math.max(0.32, 1.18 - hurdle.saltInWater * 0.032);
      const proActivity = 0.0042 * tempRate * enzymeActiveRatio * kojiFactor * crushFactor * saltInhib * spatialFactor;
      const amyActivity = 0.0115 * tempRate * enzymeActiveRatio * kojiFactor * crushFactor * saltInhib * spatialFactor;

      const dAmino = proActivity * kProf.proScale * Math.max(0.0, kProf.maxAmino - amino) * dt;
      const dSugarGen = amyActivity * kProf.amyScale * Math.max(0.0, kProf.maxSugar - sugar) * dt;

      // 乳酸菌・酵母による糖消費と有機酸・アルコール生成
      const microbeRate = 0.0038 * tempRate * starterFactor * Math.max(0.25, 1.25 - hurdle.saltInWater * 0.04);
      const sugarConsumed = Math.min(sugar * 0.15, microbeRate * sugar * dt);

      amino += dAmino;
      sugar = Math.max(0.05, sugar + dSugarGen - sugarConsumed * 0.65);
      lacticAcid = Math.min(1.4, lacticAcid + sugarConsumed * 0.32);
      ethanol = Math.min(2.6, ethanol + sugarConsumed * 0.38);
      pH = Math.max(4.65, 6.35 - lacticAcid * 1.15);

      // メイラード褐変進行度
      const maillardDrive = 0.00042 * tempRate * (amino * (sugar + kProf.browningBias)) * dt;
      if (!w._colorL) w._colorL = 0;
      w._colorL = (series.length > 0 && step === 0 ? series[series.length - 1]._rawColorL : (w._colorL || 0)) + maillardDrive;
    }

    const rawColorL = w._colorL || 0;
    const colorL = Math.min(34, rawColorL * 18);
    const Lstar = Math.max(22, 74 - colorL * 1.35);

    const aminoScore = Math.min(100, (amino / (kojiTypeKey === "soy" ? 1.45 : 0.85)) * 100);
    const sugarScore = Math.min(100, (sugar / (kojiTypeKey === "soy" ? 0.45 : 1.8)) * 100);
    const aromaScore = Math.min(100, (ethanol / 1.1) * 70 + (lacticAcid / 0.65) * 30);
    const colorScore = Math.min(100, (colorL / 22) * 100);

    let totalScore =
      aminoScore * kProf.weights.amino +
      sugarScore * kProf.weights.sugar +
      aromaScore * kProf.weights.aroma +
      colorScore * kProf.weights.color;

    if (kojiTypeKey !== "soy" && sugar > 1.8) {
      totalScore = Math.min(100, totalScore + 1.5);
    }
    totalScore = Math.max(0, Math.min(100, Number(totalScore.toFixed(1))));

    const rCol = Math.round(Math.max(55, 224 - colorL * (kProf.colorTone === "soy" ? 2.1 : 2.3)));
    const gCol = Math.round(Math.max(30, 178 - colorL * (kProf.colorTone === "soy" ? 1.05 : 1.4)));
    const bCol = Math.round(Math.max(18, 112 - colorL * (kProf.colorTone === "soy" ? 0.42 : 0.5)));

    if (totalScore > peakScore) {
      peakScore = totalScore;
      peakDay = day;
    }

    series.push({
      day,
      dateStr: w.dateStr,
      tAvg: Number(w.tAvg.toFixed(1)),
      cumTemp: Math.round(cumTemp),
      amino: Number(amino.toFixed(2)),
      sugar: Number(sugar.toFixed(2)),
      ethanol: Number(ethanol.toFixed(2)),
      lacticAcid: Number(lacticAcid.toFixed(2)),
      pH: Number(pH.toFixed(2)),
      Lstar: Number(Lstar.toFixed(1)),
      score: totalScore,
      rgb: `rgb(${rCol}, ${gCol}, ${bCol})`,
      _rawColorL: rawColorL,
    });
  }

  return {
    params,
    kojiProfile: kProf,
    hurdle,
    series,
    peakDay,
    peakScore,
    finalPoint: series[series.length - 1],
  };
}

export function seriesToCsv(series) {
  const header = "day,date,tAvg_C,cumTemp_Cday,score_pct,amino_pct,sugar_pct,ethanol_pct,lacticAcid_pct,pH,Lstar";
  const rows = series.map((r) =>
    [r.day, r.dateStr, r.tAvg, r.cumTemp, r.score, r.amino, r.sugar, r.ethanol, r.lacticAcid, r.pH, r.Lstar].join(",")
  );
  return [header, ...rows].join("\n");
}
