// [F-LOG-01, F-LOG-03, F-LOG-04, F-LOG-05] localStorage 永続化・JSONバックアップ（DOM非依存）
export const STORAGE_KEY = "pcc_miso_simulator_v1";
export const LOGS_KEY = "pcc_miso_logs_v1";

export function createDefaultLogsState() {
  return {
    logs: [],
    myThreshold: {
      enabled: false,
      score: null,
      amino: null,
      cumTemp: null,
      sourceLogId: null,
      sampleCount: 0,
    },
  };
}

export function loadRecipeSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (e) {
    return null;
  }
}

export function saveRecipeSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch (e) {
    return false;
  }
}

export function clearRecipeSettings() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

export function loadMisoLogsState() {
  try {
    const raw = localStorage.getItem(LOGS_KEY);
    if (!raw) return createDefaultLogsState();
    const parsed = JSON.parse(raw);
    const def = createDefaultLogsState();
    return {
      logs: Array.isArray(parsed?.logs) ? parsed.logs : [],
      myThreshold: {
        ...def.myThreshold,
        ...(parsed?.myThreshold && typeof parsed.myThreshold === "object" ? parsed.myThreshold : {}),
      },
    };
  } catch (e) {
    return createDefaultLogsState();
  }
}

export function saveMisoLogsState(state) {
  try {
    localStorage.setItem(LOGS_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    return false;
  }
}

export function serializeLogsToJson(state) {
  return JSON.stringify(state, null, 2);
}

export function parseLogsFromJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !Array.isArray(parsed.logs)) {
    throw new Error("不正な仕込みノートJSON形式です（logs配列が見つかりません）。");
  }
  const def = createDefaultLogsState();
  return {
    logs: parsed.logs,
    myThreshold: {
      ...def.myThreshold,
      ...(parsed.myThreshold && typeof parsed.myThreshold === "object" ? parsed.myThreshold : {}),
    },
  };
}
