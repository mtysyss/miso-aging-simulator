// [F-RCP-01..03] 4種麹プロファイル・ご当地7種プリセット・合わせ麹ブレンド（DOM非依存）
export const KOJI_PROFILES = {
  rice: {
    name: "米麹",
    proScale: 1.0,
    amyScale: 1.0,
    maxAmino: 1.2,
    maxSugar: 3.5,
    awOffset: 0.0,
    viscFactor: 1.0,
    browningBias: 0.0,
    weights: { amino: 0.45, sugar: 0.2, aroma: 0.2, color: 0.15 },
    colorTone: "rice",
  },
  barley: {
    name: "麦麹",
    proScale: 1.15,
    amyScale: 1.2,
    maxAmino: 1.35,
    maxSugar: 3.1,
    awOffset: -0.012,
    viscFactor: 1.18,
    browningBias: 0.15,
    weights: { amino: 0.4, sugar: 0.25, aroma: 0.2, color: 0.15 },
    colorTone: "barley",
  },
  soy: {
    name: "豆麹",
    proScale: 1.75,
    amyScale: 0.3,
    maxAmino: 2.1,
    maxSugar: 0.65,
    awOffset: -0.015,
    viscFactor: 1.35,
    browningBias: 0.85,
    weights: { amino: 0.55, sugar: 0.05, aroma: 0.22, color: 0.18 },
    colorTone: "soy",
  },
  blend: {
    name: "合わせ麹",
    proScale: 1.08,
    amyScale: 1.1,
    maxAmino: 1.28,
    maxSugar: 3.3,
    awOffset: -0.006,
    viscFactor: 1.09,
    browningBias: 0.08,
    weights: { amino: 0.42, sugar: 0.23, aroma: 0.2, color: 0.15 },
    colorTone: "rice",
  },
};

export const LOCAL_PRESETS = {
  shinshu: {
    kojiType: "rice",
    kojiRatio: 10,
    saltPct: 12.0,
    waterPct: 48.0,
    crushLevel: 3,
    turnDay: 120,
    simDays: 300,
    desc: "信州風・定番米味噌：最も失敗が少なくバランスの良い基本配合です。",
  },
  sendai: {
    kojiType: "rice",
    kojiRatio: 7,
    saltPct: 13.0,
    waterPct: 47.0,
    crushLevel: 3,
    turnDay: 150,
    simDays: 365,
    desc: "東北・仙台風 辛口赤味噌：塩分高めでじっくり熟成させ、コクと香りを引き出します。",
  },
  saikyo: {
    kojiType: "rice",
    kojiRatio: 20,
    saltPct: 6.4,
    waterPct: 50.0,
    crushLevel: 5,
    turnDay: 0,
    simDays: 90,
    desc: "京風・甘口白味噌：麹たっぷりで甘く、1〜2ヶ月で早く食べられます（冷蔵保管推奨）。",
  },
  kyushu: {
    kojiType: "barley",
    kojiRatio: 18,
    saltPct: 10.6,
    waterPct: 50.0,
    crushLevel: 3,
    turnDay: 90,
    simDays: 240,
    desc: "九州風・甘口麦味噌：麦麹の香ばしさと自然な甘みが引き立つ配合です。",
  },
  awase: {
    kojiType: "blend",
    blendRatio: 50,
    kojiRatio: 14,
    saltPct: 11.2,
    waterPct: 49.0,
    crushLevel: 3,
    turnDay: 100,
    simDays: 240,
    desc: "瀬戸内・四国風 合わせ味噌：米麹の甘みと麦麹の香ばしさを両立した配合です。",
  },
  hatcho: {
    kojiType: "soy",
    kojiRatio: 10,
    saltPct: 11.4,
    waterPct: 44.0,
    crushLevel: 2,
    turnDay: 0,
    simDays: 540,
    desc: "東海風・長期熟成豆味噌：大豆100%の豆麹を使い、天地返しなしでじっくり寝かせます。",
  },
  lowsalt: {
    kojiType: "rice",
    kojiRatio: 15,
    saltPct: 9.5,
    waterPct: 49.0,
    crushLevel: 4,
    turnDay: 90,
    simDays: 180,
    desc: "現代家庭向け 減塩・甘口チャレンジ：塩分9.5%のため涼しい場所〜冷蔵管理が安心です。",
  },
};

export function resolveKojiProfile(kojiType = "rice", blendRatio = 50) {
  if (kojiType !== "blend") {
    return KOJI_PROFILES[kojiType] || KOJI_PROFILES.rice;
  }
  const rWeight = Math.max(0, Math.min(1, Number(blendRatio) / 100));
  const bWeight = 1 - rWeight;
  const r = KOJI_PROFILES.rice;
  const b = KOJI_PROFILES.barley;
  return {
    name: `合わせ麹（米${Math.round(rWeight * 100)}%:麦${Math.round(bWeight * 100)}%）`,
    proScale: r.proScale * rWeight + b.proScale * bWeight,
    amyScale: r.amyScale * rWeight + b.amyScale * bWeight,
    maxAmino: r.maxAmino * rWeight + b.maxAmino * bWeight,
    maxSugar: r.maxSugar * rWeight + b.maxSugar * bWeight,
    awOffset: r.awOffset * rWeight + b.awOffset * bWeight,
    viscFactor: r.viscFactor * rWeight + b.viscFactor * bWeight,
    browningBias: r.browningBias * rWeight + b.browningBias * bWeight,
    weights: {
      amino: r.weights.amino * rWeight + b.weights.amino * bWeight,
      sugar: r.weights.sugar * rWeight + b.weights.sugar * bWeight,
      aroma: 0.2,
      color: 0.15,
    },
    colorTone: bWeight > 0.6 ? "barley" : "rice",
  };
}
