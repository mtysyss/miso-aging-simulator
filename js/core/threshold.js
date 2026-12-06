// [F-LOG-03] マイ美味しい基準の4ステップ統一スナップショット算出・学習・到達日探索（DOM非依存）
import { generateDailyWeather } from "./weather.js";
import { simulateAging } from "./aging-engine.js";

export const EVAL_MULTIPLIERS = {
  young: 1.15,   // 「まだ若め」→ もう少し熟成が進んだスコアを目標基準にする
  perfect: 1.0,  // 「バッチリ！」→ 開封時点のスコアをそのまま基準にする
  aged: 0.88,    // 「少し深め」→ 少し手前のスコアを目標基準にする
};

/**
 * 過去仕込み記録のレシピと経過日数から、メインと同一の6時間刻み4ステップ計算エンジンで
 * 指定日数目のスナップショットを算出する。
 */
export function computeSnapshotAtDay(recipe, targetDay) {
  const safeDays = Math.max(1, Math.min(1095, Math.round(Number(targetDay) || 180)));
  const simParams = {
    station: recipe?.station || "tokyo",
    startDate: recipe?.startDate || "2026-02-01",
    simDays: safeDays,
    tempOffset: Number(recipe?.tempOffset ?? 0),
    noiseLevel: 0, // 過去記録の再現は再現性のため平年値基準（ノイズ0）で統一
    kojiType: recipe?.kojiType || "rice",
    blendRatio: Number(recipe?.blendRatio ?? 50),
    kojiRatio: Number(recipe?.kojiRatio ?? 10),
    saltPct: Number(recipe?.saltPct ?? 12.0),
    waterPct: Number(recipe?.waterPct ?? 48.0),
    crushLevel: Number(recipe?.crushLevel ?? 3),
    turnDay: Number(recipe?.turnDay ?? 120),
    starterLevel: Number(recipe?.starterLevel ?? 1),
    theoryKinetic: recipe?.theoryKinetic || "arrhenius",
    theoryEnzyme: recipe?.theoryEnzyme || "active",
    theorySpatial: recipe?.theorySpatial || "uniform",
  };

  const weatherSeries = generateDailyWeather(simParams);
  const result = simulateAging(simParams, weatherSeries);
  const pt = result.series[safeDays] || result.finalPoint;

  return {
    days: safeDays,
    score: pt.score,
    amino: pt.amino,
    sugar: pt.sugar,
    cumTemp: pt.cumTemp,
    Lstar: pt.Lstar,
    pH: pt.pH,
  };
}

export function deriveTargetFromEvaluation(snapshot, evalType = "perfect") {
  const mult = EVAL_MULTIPLIERS[evalType] ?? 1.0;
  return {
    score: Number(Math.min(99, Math.max(10, snapshot.score * mult)).toFixed(1)),
    amino: Number((snapshot.amino * mult).toFixed(2)),
    cumTemp: Math.round(snapshot.cumTemp * mult),
  };
}

export function recalculateMyThreshold(logs) {
  const evaluated = (Array.isArray(logs) ? logs : []).filter((item) => item && item.evalType && item.snapshot);
  if (evaluated.length === 0) {
    return { enabled: false, score: null, amino: null, cumTemp: null, sourceLogId: null, sampleCount: 0 };
  }

  // 「バッチリ！」があれば優先して平均化し、無ければ全評価記録の補正値平均を使う
  const perfects = evaluated.filter((item) => item.evalType === "perfect");
  const pool = perfects.length > 0 ? perfects : evaluated;

  let sumScore = 0;
  let sumAmino = 0;
  let sumCumTemp = 0;
  for (const item of pool) {
    const derived = deriveTargetFromEvaluation(item.snapshot, item.evalType);
    sumScore += derived.score;
    sumAmino += derived.amino;
    sumCumTemp += derived.cumTemp;
  }

  const n = pool.length;
  const latest = pool[pool.length - 1];
  return {
    enabled: true,
    score: Number((sumScore / n).toFixed(1)),
    amino: Number((sumAmino / n).toFixed(2)),
    cumTemp: Math.round(sumCumTemp / n),
    sourceLogId: latest.id || null,
    sampleCount: n,
  };
}

export function findTargetDayForThreshold(series, myThreshold) {
  if (!myThreshold || !myThreshold.enabled || myThreshold.score == null || !Array.isArray(series)) {
    return null;
  }
  const hit = series.find((pt) => pt.score >= Number(myThreshold.score));
  return hit || null;
}
