// [F-WTH-01..04] 気象台プリセット・JMA CSV解析・日内正弦波気温モデル（DOM非依存）
export const STATION_PRESETS = {
  sapporo: {
    name: "札幌（北海道）",
    tAvg: [-3.2, -2.7, 1.1, 7.3, 13.0, 17.0, 21.1, 22.3, 18.6, 12.1, 5.2, -0.9],
    diurnal: [6.8, 7.2, 7.4, 8.6, 9.2, 8.8, 8.1, 8.0, 8.4, 8.6, 7.2, 6.5],
  },
  sendai: {
    name: "仙台（東北）",
    tAvg: [2.0, 2.4, 5.4, 10.7, 15.8, 19.3, 23.0, 24.5, 21.1, 15.6, 9.8, 4.5],
    diurnal: [7.6, 8.1, 8.8, 9.5, 9.2, 7.8, 7.2, 7.3, 7.6, 8.4, 8.4, 7.8],
  },
  tokyo: {
    name: "東京（関東）",
    tAvg: [5.4, 6.1, 9.4, 14.3, 18.8, 21.9, 25.7, 26.9, 23.3, 18.0, 12.5, 7.7],
    diurnal: [8.9, 9.2, 9.6, 9.8, 9.4, 7.9, 7.6, 7.8, 7.6, 8.0, 8.5, 8.8],
  },
  osaka: {
    name: "大阪（関西・瀬戸内）",
    tAvg: [6.2, 6.6, 9.9, 15.2, 20.1, 23.5, 27.4, 28.8, 25.0, 19.2, 13.6, 8.6],
    diurnal: [7.8, 8.2, 9.0, 9.8, 9.8, 8.4, 7.9, 8.3, 8.1, 8.4, 8.3, 7.9],
  },
  fukuoka: {
    name: "福岡（九州）",
    tAvg: [6.6, 7.4, 10.6, 15.4, 19.9, 23.2, 27.3, 28.4, 24.7, 19.5, 14.1, 8.9],
    diurnal: [6.8, 7.4, 8.3, 9.1, 9.1, 7.8, 7.3, 7.6, 7.6, 8.2, 7.9, 7.0],
  },
};

export function createSeededRng(seed = 20260201) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function parseCustomWeatherCsv(csvText) {
  if (!csvText || !csvText.trim()) return [];
  const lines = csvText.trim().split(/\r?\n/);
  const records = [];
  for (const rawLine of lines) {
    const cols = rawLine.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 2) continue;
    const dateMatch = cols[0].match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (!dateMatch) continue;
    const y = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const d = Number(dateMatch[3]);
    const isoDate = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const nums = cols.slice(1).map((v) => Number(v)).filter((v) => !Number.isNaN(v));
    if (nums.length === 0) continue;
    const tAvg = nums[0];
    const tMax = nums.length >= 2 ? nums[1] : tAvg + 4.0;
    const tMin = nums.length >= 3 ? nums[2] : tAvg - 4.0;
    records.push({ dateStr: isoDate, monthIdx: m - 1, tAvg, tMax, tMin });
  }
  return records;
}

export function generateDailyWeather(params) {
  const station = STATION_PRESETS[params.station] || STATION_PRESETS.tokyo;
  const startDateObj = params.startDate ? new Date(`${params.startDate}T00:00:00`) : new Date("2026-02-01T00:00:00");
  const validStart = Number.isNaN(startDateObj.getTime()) ? new Date("2026-02-01T00:00:00") : startDateObj;
  const simDays = Math.max(30, Math.min(1095, Number(params.simDays) || 300));
  const tempOffset = Number(params.tempOffset) || 0;
  const noiseLevel = Number(params.noiseLevel) || 0;
  const customRecords = Array.isArray(params.customWeatherRecords) ? params.customWeatherRecords : [];
  const customMap = new Map(customRecords.map((r) => [r.dateStr, r]));

  const rand = createSeededRng(20261206);
  const weather = [];

  for (let d = 0; d <= simDays; d++) {
    const curDate = new Date(validStart.getTime() + d * 86400000);
    const yyyy = curDate.getFullYear();
    const mm = String(curDate.getMonth() + 1).padStart(2, "0");
    const dd = String(curDate.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const mIdx = curDate.getMonth();

    let tAvg, tMax, tMin;
    if (customMap.has(dateStr)) {
      const rec = customMap.get(dateStr);
      tAvg = rec.tAvg + tempOffset;
      tMax = rec.tMax + tempOffset;
      tMin = rec.tMin + tempOffset;
    } else {
      const nextMIdx = (mIdx + 1) % 12;
      const frac = (curDate.getDate() - 1) / 30;
      const baseAvg = station.tAvg[mIdx] * (1 - frac) + station.tAvg[nextMIdx] * frac;
      const baseDiurnal = station.diurnal[mIdx] * (1 - frac) + station.diurnal[nextMIdx] * frac;
      const u1 = Math.max(1e-6, rand());
      const u2 = rand();
      const gauss = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      const noise = gauss * noiseLevel;
      tAvg = baseAvg + tempOffset + noise;
      tMax = tAvg + baseDiurnal * 0.5 + (rand() - 0.5) * 0.8;
      tMin = tAvg - baseDiurnal * 0.5 - (rand() - 0.5) * 0.8;
    }
    weather.push({ day: d, date: curDate, dateStr, tAvg, tMax, tMin });
  }
  return weather;
}

export function interpolateIntradayTemp(dayWeather, stepIndex) {
  // 4ステップ (0: 03時=最低付近, 1: 09時=平均付近, 2: 15時=最高付近, 3: 21時=平均付近)
  const phases = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  const amp = Math.max(0, (dayWeather.tMax - dayWeather.tMin) * 0.5);
  return dayWeather.tAvg + amp * Math.sin(phases[stepIndex % 4]);
}
