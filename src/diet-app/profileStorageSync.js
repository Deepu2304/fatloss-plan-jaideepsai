function parseStored(storage, key) {
  try {
    const value = storage?.getItem(key);
    return value === null || value === undefined ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function readLocalProfileState(profileId, storage = globalThis.localStorage, date = new Date()) {
  if (!storage) return {};
  const prefix = `diet-user-${profileId}-`;
  const legacy = profileId === "deepu" ? {
    doneMeals: "diet-done-meals",
    profile: "diet-profile",
    progressLogs: "diet-progress-logs",
    symptoms: "diet-symptoms",
    groceryChecks: "diet-grocery-checks",
    water: `diet-water-${localDateKey(date)}`,
  } : {};
  const keys = {
    doneMeals: `${prefix}doneMeals`,
    water: `${prefix}water-${localDateKey(date)}`,
    profile: `${prefix}profile`,
    progressLogs: `${prefix}progressLogs`,
    symptoms: `${prefix}symptoms`,
    groceryChecks: `${prefix}groceryChecks`,
  };
  return Object.fromEntries(Object.entries(keys).flatMap(([name, key]) => {
    const value = parseStored(storage, key) ?? parseStored(storage, legacy[name]);
    return value === undefined ? [] : [[name, value]];
  }));
}

export function readLocalProfileDetails(profileId, storage = globalThis.localStorage) {
  const details = parseStored(storage, `nuvyra-local-profile-${profileId}`);
  return details && typeof details === "object" && !Array.isArray(details) ? details : {};
}

function mergeRecords(localRows = [], cloudRows = [], keyOf) {
  const rows = new Map();
  for (const row of [...localRows, ...cloudRows]) {
    if (!row || typeof row !== "object") continue;
    rows.set(keyOf(row), row);
  }
  return [...rows.values()].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

export function mergeProfileState(cloud = {}, local = {}) {
  const merged = { ...local, ...cloud };
  for (const field of ["doneMeals", "profile", "groceryChecks"]) {
    if (local[field] || cloud[field]) merged[field] = { ...(local[field] || {}), ...(cloud[field] || {}) };
  }
  if (local.water !== undefined || cloud.water !== undefined) merged.water = cloud.water ?? local.water;
  if (local.progressLogs || cloud.progressLogs) {
    merged.progressLogs = mergeRecords(local.progressLogs || [], cloud.progressLogs || [], (row) => row.date || JSON.stringify(row));
  }
  if (local.symptoms || cloud.symptoms) {
    merged.symptoms = mergeRecords(local.symptoms || [], cloud.symptoms || [], (row) => `${row.date || ""}|${(row.tags || []).slice().sort().join(",")}|${row.note || ""}`);
  }
  return merged;
}

export function mergeProfileDetails(cloud = {}, local = {}) {
  return { ...local, ...cloud };
}
