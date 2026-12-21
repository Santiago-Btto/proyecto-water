import { describe, expect, it, vi } from "vitest";
import {
  buildUpdatedMinAppVersionsConfig,
  clearVersionQueryParam,
  compareVersions,
  consumeAutoReloadAllowance,
  fetchPublishedVersion,
  forceAppUpdate,
  isOutdatedVersion,
  parseSemver,
  resolveVersionUpdateState,
} from "./versionGuard";

describe("versionGuard", () => {
  it("compara versiones semver numéricamente evitando errores lexicográficos", () => {
    expect(parseSemver("1.1.12")).toEqual([1, 1, 12]);
    expect(parseSemver("v1.0.19")).toEqual([1, 0, 19]);
    expect(parseSemver("<html>404</html>")).toBeNull();

    expect(compareVersions("1.1.9", "1.1.10")).toBe(-1);
    expect(compareVersions("1.1.12", "1.1.12")).toBe(0);
    expect(compareVersions("1.2.0", "1.1.99")).toBe(1);

    expect(isOutdatedVersion("1.1.9", "1.1.10")).toBe(true);
    expect(isOutdatedVersion("1.1.13", "1.1.12")).toBe(false);
    expect(isOutdatedVersion("1.1.12", "invalida")).toBe(false);
  });

  it("detecta actualización obligatoria desde servidor o Firestore respetando la variante", () => {
    expect(
      resolveVersionUpdateState({
        currentVersion: "1.1.12",
        currentVariant: "agua-lukas",
        serverPayload: { version: "1.1.13", variant: "agua-lukas" },
        firestoreMinAppVersions: { "agua-lukas": "1.1.12", main: "2.0.0" },
      })
    ).toEqual({
      updateRequired: true,
      targetVersion: "1.1.13",
      currentVersion: "1.1.12",
    });

    // Ignora variantes distintas aunque convivan en configuraciones compartidas.
    expect(
      resolveVersionUpdateState({
        currentVersion: "1.0.18",
        currentVariant: "main",
        serverPayload: { version: "1.1.13", variant: "agua-lukas" },
        firestoreMinAppVersions: { "agua-lukas": "1.1.13", main: "1.0.18" },
      })
    ).toEqual({
      updateRequired: false,
      targetVersion: "1.0.18",
      currentVersion: "1.0.18",
    });

    expect(
      resolveVersionUpdateState({
        currentVersion: "1.0.18",
        currentVariant: "main",
        serverPayload: null,
        firestoreMinAppVersions: { main: "1.0.19" },
      })
    ).toEqual({
      updateRequired: true,
      targetVersion: "1.0.19",
      currentVersion: "1.0.18",
    });
  });

  it("sincroniza config.minAppVersions solo en producción autenticada y verificada", () => {
    expect(
      buildUpdatedMinAppVersionsConfig({
        config: { minAppVersions: { main: "1.0.18" } },
        variant: "main",
        currentVersion: "1.0.19",
        serverVersion: "1.0.19",
        isProd: false,
        isOffline: false,
        isAuthenticated: true,
      })
    ).toBeNull();

    expect(
      buildUpdatedMinAppVersionsConfig({
        config: { minAppVersions: { main: "1.0.18" } },
        variant: "main",
        currentVersion: "1.0.19",
        serverVersion: "1.0.18",
        isProd: true,
        isOffline: false,
        isAuthenticated: true,
      })
    ).toBeNull();

    expect(
      buildUpdatedMinAppVersionsConfig({
        config: { adminPin: "1234", minAppVersions: { main: "1.0.18" } },
        variant: "main",
        currentVersion: "1.0.19",
        serverVersion: "1.0.19",
        isProd: true,
        isOffline: false,
        isAuthenticated: true,
      })
    ).toEqual({
      adminPin: "1234",
      minAppVersions: { main: "1.0.19" },
    });

    expect(
      buildUpdatedMinAppVersionsConfig({
        config: { minAppVersions: { main: "1.0.19" } },
        variant: "main",
        currentVersion: "1.0.19",
        serverVersion: "1.0.19",
        isProd: true,
        isOffline: false,
        isAuthenticated: true,
      })
    ).toBeNull();
  });

  it("consulta /version.json sin caché y descarta respuestas inválidas", async () => {
    const validFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: "1.1.13", variant: "agua-lukas" }),
    });
    const okRes = await fetchPublishedVersion({ fetchFn: validFetch, now: 12345 });
    expect(validFetch).toHaveBeenCalledWith(
      "/version.json?t=12345",
      expect.objectContaining({ cache: "no-store" })
    );
    expect(okRes).toEqual({
      ok: true,
      payload: { version: "1.1.13", variant: "agua-lukas" },
    });

    const invalidFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ version: "not-a-version" }),
    });
    expect(await fetchPublishedVersion({ fetchFn: invalidFetch })).toEqual({ ok: false });

    const offlineFetch = vi.fn().mockRejectedValue(new Error("network offline"));
    expect(await fetchPublishedVersion({ fetchFn: offlineFetch })).toEqual({ ok: false });
  });

  it("evita bucles de recarga automática y limpia service workers y cachés al forzar actualización", async () => {
    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    };
    expect(consumeAutoReloadAllowance({ storage, targetVersion: "1.1.13" })).toBe(true);
    expect(consumeAutoReloadAllowance({ storage, targetVersion: "1.1.13" })).toBe(false);
    expect(consumeAutoReloadAllowance({ storage, targetVersion: "1.1.14" })).toBe(true);

    const unregister = vi.fn().mockResolvedValue(true);
    const cacheDelete = vi.fn().mockResolvedValue(true);
    const replace = vi.fn();
    const reload = vi.fn();

    await forceAppUpdate({
      targetVersion: "1.1.13",
      nav: { serviceWorker: { getRegistrations: async () => [{ unregister }] } },
      cachesObj: { keys: async () => ["workbox-v1"], delete: cacheDelete },
      win: { location: { href: "https://ejemplo.vercel.app/", replace, reload } },
      cacheBust: true,
      now: 999,
    });

    expect(unregister).toHaveBeenCalledTimes(1);
    expect(cacheDelete).toHaveBeenCalledWith("workbox-v1");
    expect(replace).toHaveBeenCalledWith("https://ejemplo.vercel.app/?_v=1.1.13&_ts=999");

    const replaceState = vi.fn();
    const cleaned = clearVersionQueryParam({
      location: { href: "https://ejemplo.vercel.app/?_v=1.1.13&_ts=999" },
      history: { replaceState },
    });
    expect(cleaned).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(null, "", "/");
  });
});
