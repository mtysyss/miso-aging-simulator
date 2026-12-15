// [F-LOG-01, F-LOG-03, F-LOG-04, F-LOG-05, F-LOG-06] localStorage + IndexedDB 永続化・JSONバックアップ（DOM非依存）
export const STORAGE_KEY = "pcc_miso_simulator_v1";
export const LOGS_KEY = "pcc_miso_logs_v1";
export const APP_SETTINGS_KEY = "pcc_miso_app_settings_v1";

const IDB_NAME = "miso_aging_media_v1";
const IDB_VERSION = 1;
const IDB_PHOTO_STORE = "photos";

// メモリフォールバック（IndexedDB非対応・プライベート制限時用）
const memoryPhotoFallback = new Map();

export const PHOTO_PRESETS = Object.freeze({
  light: Object.freeze({ id: "light", label: "軽量（容量優先）", maxDimensionPx: 800, jpegQuality: 0.7 }),
  standard: Object.freeze({ id: "standard", label: "標準（推奨）", maxDimensionPx: 1024, jpegQuality: 0.78 }),
  high: Object.freeze({ id: "high", label: "高精細", maxDimensionPx: 1600, jpegQuality: 0.85 }),
});

export function createDefaultAppSettings() {
  return {
    schemaVersion: "1.3.0",
    experienceLevel: "beginner", // "beginner" | "novice" | "intermediate" | "pro"
    photoSettings: {
      maxPhotosPerBatch: 5,
      resizePreset: "standard", // "light" | "standard" | "high"
    },
    voiceSettings: {
      enabled: true,
      targetScope: "both", // "both" | "comment"
      applyMode: "direct_timeline", // "direct_timeline" | "draft_form"
      lang: "ja-JP",
      requireConfirmBeforeApply: true,
    },
    optInAiSettings: {
      enabled: false, // 既定OFF（明示的オプトイン）
      provider: "gemini", // "gemini" | "chatgpt" | "copilot" | "custom"
      responseMode: "screen", // "screen" | "screen_and_tts"
      customLabel: "",
    },
  };
}

export function normalizeAppSettings(raw) {
  const def = createDefaultAppSettings();
  const src = raw && typeof raw === "object" ? raw : {};
  const validLevels = new Set(["beginner", "novice", "intermediate", "pro"]);
  const expLevel = validLevels.has(src.experienceLevel) ? src.experienceLevel : def.experienceLevel;

  const pSrc = src.photoSettings && typeof src.photoSettings === "object" ? src.photoSettings : {};
  const presetKey = PHOTO_PRESETS[pSrc.resizePreset] ? pSrc.resizePreset : def.photoSettings.resizePreset;
  const maxPhotosRaw = Number(pSrc.maxPhotosPerBatch);
  const maxPhotosPerBatch = Number.isFinite(maxPhotosRaw)
    ? Math.max(1, Math.min(20, Math.round(maxPhotosRaw)))
    : def.photoSettings.maxPhotosPerBatch;

  const vSrc = src.voiceSettings && typeof src.voiceSettings === "object" ? src.voiceSettings : {};
  const targetScope = vSrc.targetScope === "comment" ? "comment" : "both";
  const applyMode = vSrc.applyMode === "draft_form" ? "draft_form" : "direct_timeline";

  const aiSrc = src.optInAiSettings && typeof src.optInAiSettings === "object" ? src.optInAiSettings : {};
  const validProviders = new Set(["gemini", "chatgpt", "copilot", "custom"]);
  const provider = validProviders.has(aiSrc.provider) ? aiSrc.provider : def.optInAiSettings.provider;
  const responseMode = aiSrc.responseMode === "screen_and_tts" ? "screen_and_tts" : "screen";

  return {
    schemaVersion: "1.3.0",
    experienceLevel: expLevel,
    photoSettings: {
      maxPhotosPerBatch,
      resizePreset: presetKey,
    },
    voiceSettings: {
      enabled: vSrc.enabled !== undefined ? Boolean(vSrc.enabled) : def.voiceSettings.enabled,
      targetScope,
      applyMode,
      lang: typeof vSrc.lang === "string" && vSrc.lang.trim() ? vSrc.lang.trim() : def.voiceSettings.lang,
      requireConfirmBeforeApply:
        vSrc.requireConfirmBeforeApply !== undefined
          ? Boolean(vSrc.requireConfirmBeforeApply)
          : def.voiceSettings.requireConfirmBeforeApply,
    },
    optInAiSettings: {
      enabled: Boolean(aiSrc.enabled),
      provider,
      responseMode,
      customLabel: typeof aiSrc.customLabel === "string" ? aiSrc.customLabel.slice(0, 40) : "",
    },
  };
}

export function loadAppSettings() {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (!raw) return createDefaultAppSettings();
    return normalizeAppSettings(JSON.parse(raw));
  } catch (_) {
    return createDefaultAppSettings();
  }
}

export function saveAppSettings(settings) {
  try {
    const normalized = normalizeAppSettings(settings);
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(normalized));
    return true;
  } catch (_) {
    return false;
  }
}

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

function normalizeLogItem(rawItem) {
  const item = rawItem && typeof rawItem === "object" ? rawItem : {};
  const timeline = Array.isArray(item.dayTimeline)
    ? item.dayTimeline.map((ev, idx) => ({
        id: String(ev?.id || `tl_${idx + 1}`),
        time: String(ev?.time || ""),
        phase: String(ev?.phase || ""),
        summary: String(ev?.summary || ""),
        comment: String(ev?.comment || ""),
        photoIds: Array.isArray(ev?.photoIds) ? ev.photoIds.map(String) : [],
        done: Boolean(ev?.done),
      }))
    : [];

  const env = item.dayEnvironment && typeof item.dayEnvironment === "object" ? item.dayEnvironment : {};
  return {
    ...item,
    dayEnvironment: {
      roomTempC: env.roomTempC ?? "",
      humidityPct: env.humidityPct ?? "",
      lotMemo: String(env.lotMemo || ""),
      agingStartDate: String(env.agingStartDate || item.recipe?.startDate || ""),
    },
    dayTimeline: timeline,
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
    const rawLogs = Array.isArray(parsed?.logs) ? parsed.logs : [];
    return {
      logs: rawLogs.map(normalizeLogItem),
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
    const def = createDefaultLogsState();
    const payload = {
      logs: Array.isArray(state?.logs) ? state.logs.map(normalizeLogItem) : [],
      myThreshold: {
        ...def.myThreshold,
        ...(state?.myThreshold && typeof state.myThreshold === "object" ? state.myThreshold : {}),
      },
    };
    localStorage.setItem(LOGS_KEY, JSON.stringify(payload));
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
    logs: parsed.logs.map(normalizeLogItem),
    myThreshold: {
      ...def.myThreshold,
      ...(parsed.myThreshold && typeof parsed.myThreshold === "object" ? parsed.myThreshold : {}),
    },
  };
}

// --- IndexedDB 写真バイナリ保存（非対応・失敗時はメモリフォールバック） ---
function openPhotoDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_PHOTO_STORE)) {
        db.createObjectStore(IDB_PHOTO_STORE, { keyPath: "photoId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open error"));
  });
}

export async function savePhotoRecord(record) {
  if (!record || !record.photoId) return false;
  const payload = {
    photoId: String(record.photoId),
    logId: String(record.logId || ""),
    entryId: String(record.entryId || ""),
    dataUrl: String(record.dataUrl || ""),
    byteSize: Number(record.byteSize || 0),
    capturedAt: String(record.capturedAt || new Date().toISOString()),
  };
  memoryPhotoFallback.set(payload.photoId, payload);
  try {
    const db = await openPhotoDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_PHOTO_STORE, "readwrite");
      tx.objectStore(IDB_PHOTO_STORE).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB put error"));
    });
    db.close();
    return true;
  } catch (_) {
    return true; // メモリフォールバックで継続
  }
}

export async function loadPhotoRecord(photoId) {
  const id = String(photoId || "");
  if (!id) return null;
  try {
    const db = await openPhotoDb();
    const res = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_PHOTO_STORE, "readonly");
      const req = tx.objectStore(IDB_PHOTO_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error("IndexedDB get error"));
    });
    db.close();
    if (res) return res;
  } catch (_) {}
  return memoryPhotoFallback.get(id) || null;
}

export async function deletePhotoRecord(photoId) {
  const id = String(photoId || "");
  if (!id) return false;
  memoryPhotoFallback.delete(id);
  try {
    const db = await openPhotoDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_PHOTO_STORE, "readwrite");
      tx.objectStore(IDB_PHOTO_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(req.error || new Error("IndexedDB delete error"));
    });
    db.close();
  } catch (_) {}
  return true;
}

export async function getStorageUsageSummary() {
  let localStorageBytes = 0;
  try {
    for (const key of [STORAGE_KEY, LOGS_KEY, APP_SETTINGS_KEY]) {
      const val = localStorage.getItem(key);
      if (val) localStorageBytes += new Blob([val]).size;
    }
  } catch (_) {}

  let photoBytes = 0;
  let photoCount = 0;
  try {
    const db = await openPhotoDb();
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_PHOTO_STORE, "readonly");
      const req = tx.objectStore(IDB_PHOTO_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error || new Error("IndexedDB getAll error"));
    });
    db.close();
    photoCount = all.length;
    photoBytes = all.reduce((acc, r) => acc + Number(r?.byteSize || 0), 0);
  } catch (_) {
    photoCount = memoryPhotoFallback.size;
    for (const r of memoryPhotoFallback.values()) {
      photoBytes += Number(r?.byteSize || 0);
    }
  }

  return {
    localStorageBytes,
    photoBytes,
    photoCount,
    totalBytes: localStorageBytes + photoBytes,
  };
}


// === [Seq-3] 仕込みタイムライン・1項目1写真（標準1024px/Q0.78）・miso+日付フォルダ設計 ===
export const SEQ3_PHOTO_POLICY = Object.freeze({
  maxPhotosPerTimelineItem: 1,
  preset: "standard",
  maxDimensionPx: 1024,
  jpegQuality: 0.78,
});

export const TIMELINE_PHASES = Object.freeze([
  { id: "plan", label: "計画・調達" },
  { id: "prep", label: "前日・当日準備" },
  { id: "work", label: "当日仕込み作業" },
  { id: "aging", label: "熟成・天地返し・味噌開き" },
]);

export function buildMisoDateFolderName(prepDateStr, existingFolderNames = []) {
  const m = String(prepDateStr || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  const datePart = m ? m[1] : new Date().toISOString().slice(0, 10);
  const base = `miso${datePart}`;
  const existingSet = new Set(
    (Array.isArray(existingFolderNames) ? existingFolderNames : []).map((x) => String(x || "").trim())
  );
  if (!existingSet.has(base)) return base;
  let seq = 2;
  while (existingSet.has(`${base}_${String(seq).padStart(2, "0")}`)) {
    seq += 1;
  }
  return `${base}_${String(seq).padStart(2, "0")}`;
}

export function classifyExistingMisoFolder(folderName, hasAppMetaFile = false) {
  return {
    folderName: String(folderName || ""),
    isAppManaged: Boolean(hasAppMetaFile),
    recommendedAction: hasAppMetaFile ? "append_or_sequence" : "create_new_or_reselect",
  };
}

export function normalizeTimelineEntry(raw = {}) {
  const validPhases = new Set(TIMELINE_PHASES.map((p) => p.id));
  const phase = validPhases.has(raw.phase) ? raw.phase : "work";
  const photo = raw.photo && typeof raw.photo === "object" && raw.photo.dataUrl
    ? {
        id: String(raw.photo.id || `ph_${Date.now()}`),
        dataUrl: String(raw.photo.dataUrl),
        width: Number(raw.photo.width) || 0,
        height: Number(raw.photo.height) || 0,
        byteSize: Number(raw.photo.byteSize) || 0,
      }
    : null;

  return {
    id: String(raw.id || `tl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    phase,
    timeText: String(raw.timeText || "").trim(),
    summary: String(raw.summary || "").trim(),
    comment: String(raw.comment || "").trim(),
    photo,
    createdAt: String(raw.createdAt || new Date().toISOString()),
  };
}
