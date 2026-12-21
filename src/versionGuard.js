const AUTO_RELOAD_STORAGE_KEY = "repartoAgua_autoReloadTarget";

/**
 * Convierte un texto semver (`1.2.3` o `v1.2.3`) en `[major, minor, patch]`.
 * Devuelve `null` si no cumple el formato para evitar falsos bloqueos.
 */
export function parseSemver(version) {
  if (typeof version !== "string") return null;
  const match = /^\s*v?(\d+)\.(\d+)\.(\d+)\s*$/i.exec(version);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Compara dos versiones semver numéricamente (`1.1.10` > `1.1.9`).
 * Devuelve `-1`, `0`, `1` o `null` si alguna versión es inválida.
 */
export function compareVersions(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] < pb[i]) return -1;
    if (pa[i] > pb[i]) return 1;
  }
  return 0;
}

export function isOutdatedVersion(currentVersion, targetVersion) {
  const cmp = compareVersions(currentVersion, targetVersion);
  return cmp !== null && cmp < 0;
}

/**
 * Determina si hace falta actualizar comparando la versión en memoria contra
 * `/version.json` del servidor y `config.minAppVersions[variant]` de Firestore.
 */
export function resolveVersionUpdateState({
  currentVersion,
  currentVariant,
  serverPayload = null,
  firestoreMinAppVersions = null,
} = {}) {
  const candidates = [];

  if (
    serverPayload &&
    parseSemver(serverPayload.version) &&
    (!serverPayload.variant || serverPayload.variant === currentVariant)
  ) {
    candidates.push(serverPayload.version.trim());
  }

  const firestoreMin =
    currentVariant && firestoreMinAppVersions
      ? firestoreMinAppVersions[currentVariant]
      : null;
  if (parseSemver(firestoreMin)) {
    candidates.push(String(firestoreMin).trim());
  }

  let highest = null;
  for (const candidate of candidates) {
    if (isOutdatedVersion(currentVersion, candidate)) {
      if (!highest || compareVersions(highest, candidate) < 0) {
        highest = candidate;
      }
    }
  }

  return {
    updateRequired: Boolean(highest),
    targetVersion: highest || currentVersion,
    currentVersion,
  };
}

/**
 * Publica la versión vigente en `config.minAppVersions[variant]` únicamente desde
 * builds productivos online verificados contra `/version.json`.
 */
export function buildUpdatedMinAppVersionsConfig({
  config = {},
  variant,
  currentVersion,
  serverVersion = null,
  isProd = false,
  isOffline = false,
  isAuthenticated = false,
} = {}) {
  if (!isAuthenticated || isOffline || !isProd || !variant) return null;
  if (!parseSemver(currentVersion) || !parseSemver(serverVersion)) return null;
  if (compareVersions(serverVersion, currentVersion) !== 0) return null;

  const currentMap =
    config?.minAppVersions && typeof config.minAppVersions === "object"
      ? config.minAppVersions
      : {};
  const existing = currentMap[variant];

  if (existing && !isOutdatedVersion(existing, currentVersion)) {
    return null;
  }

  return {
    ...config,
    minAppVersions: {
      ...currentMap,
      [variant]: currentVersion,
    },
  };
}

export async function fetchPublishedVersion({
  fetchFn = typeof fetch === "function" ? fetch : null,
  now = Date.now(),
  timeoutMs = 4500,
} = {}) {
  if (!fetchFn) return { ok: false };

  const controller =
    typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetchFn(`/version.json?t=${now}`, {
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
      },
      signal: controller ? controller.signal : undefined,
    });
    if (!response?.ok) return { ok: false };

    const data = await response.json();
    if (!parseSemver(data?.version)) return { ok: false };

    return {
      ok: true,
      payload: {
        version: String(data.version).trim(),
        variant: data?.variant ? String(data.variant).trim() : null,
      },
    };
  } catch {
    return { ok: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function refreshServiceWorkers(
  nav = typeof navigator !== "undefined" ? navigator : null
) {
  try {
    if (!nav?.serviceWorker?.getRegistrations) return false;
    const registrations = await nav.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map((reg) =>
        typeof reg?.update === "function" ? reg.update().catch(() => {}) : null
      )
    );
    return true;
  } catch {
    return false;
  }
}

export function consumeAutoReloadAllowance({
  storage = typeof sessionStorage !== "undefined" ? sessionStorage : null,
  targetVersion,
} = {}) {
  if (!targetVersion) return false;
  try {
    if (!storage) return false;
    const prev = storage.getItem(AUTO_RELOAD_STORAGE_KEY);
    if (prev === targetVersion) return false;
    storage.setItem(AUTO_RELOAD_STORAGE_KEY, targetVersion);
    return true;
  } catch {
    return false;
  }
}

export async function forceAppUpdate({
  targetVersion = "",
  nav = typeof navigator !== "undefined" ? navigator : null,
  cachesObj = typeof globalThis !== "undefined" && "caches" in globalThis
    ? globalThis.caches
    : null,
  win = typeof window !== "undefined" ? window : null,
  cacheBust = false,
  now = Date.now(),
} = {}) {
  try {
    if (nav?.serviceWorker?.getRegistrations) {
      const registrations = await nav.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((reg) =>
          typeof reg?.unregister === "function"
            ? reg.unregister().catch(() => false)
            : false
        )
      );
    }
  } catch {
    // Continuar aunque el navegador restrinja Service Worker APIs.
  }

  try {
    if (cachesObj?.keys && cachesObj?.delete) {
      const keys = await cachesObj.keys();
      await Promise.all(keys.map((key) => cachesObj.delete(key).catch(() => false)));
    }
  } catch {
    // Continuar con recarga aunque CacheStorage falle.
  }

  if (!win?.location) return false;

  if (cacheBust && typeof win.location.replace === "function" && win.location.href) {
    try {
      const nextUrl = new URL(win.location.href);
      if (targetVersion) nextUrl.searchParams.set("_v", targetVersion);
      nextUrl.searchParams.set("_ts", String(now));
      win.location.replace(nextUrl.toString());
      return true;
    } catch {
      // Fallback a reload simple.
    }
  }

  win.location.reload();
  return true;
}

export function clearVersionQueryParam(
  win = typeof window !== "undefined" ? window : null
) {
  try {
    if (!win?.location?.href || !win?.history?.replaceState) return false;
    const url = new URL(win.location.href);
    if (!url.searchParams.has("_v") && !url.searchParams.has("_ts")) return false;
    url.searchParams.delete("_v");
    url.searchParams.delete("_ts");
    const cleanPath = `${url.pathname}${url.search}${url.hash}` || "/";
    win.history.replaceState(null, "", cleanPath);
    return true;
  } catch {
    return false;
  }
}
