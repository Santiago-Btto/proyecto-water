export const FONT_SIZE_STORAGE_KEY = "reparto_tamano_letra_v1";

export const FONT_SIZE_OPTIONS = Object.freeze([
  Object.freeze({ key: "normal", label: "Normal", scale: 1 }),
  Object.freeze({ key: "grande", label: "Grande", scale: 1.16 }),
  Object.freeze({ key: "muy-grande", label: "Muy grande", scale: 1.3 }),
]);

const VALID_KEYS = new Set(FONT_SIZE_OPTIONS.map((o) => o.key));

export function isValidFontSizeKey(value) {
  return typeof value === "string" && VALID_KEYS.has(value);
}

export function getDefaultFontSizeForVariant(variant = "") {
  return variant === "oeste-argentino" ? "grande" : "normal";
}

export function normalizeFontSizePreference(value, variant = "") {
  if (isValidFontSizeKey(value)) return value;
  return getDefaultFontSizeForVariant(variant);
}

export function getFontSizeScale(value, variant = "") {
  const key = normalizeFontSizePreference(value, variant);
  const found = FONT_SIZE_OPTIONS.find((o) => o.key === key);
  return found ? found.scale : 1;
}

export function readCachedFontSize(
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(FONT_SIZE_STORAGE_KEY);
    return isValidFontSizeKey(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function resolveEffectiveFontSize({
  configValue,
  cachedValue,
  variant = "",
} = {}) {
  if (isValidFontSizeKey(configValue)) return configValue;
  if (isValidFontSizeKey(cachedValue)) return cachedValue;
  return getDefaultFontSizeForVariant(variant);
}

export function applyFontSizeToDocument(
  value,
  {
    variant = "",
    doc = typeof document !== "undefined" ? document : null,
    storage = typeof localStorage !== "undefined" ? localStorage : null,
    persist = true,
  } = {}
) {
  const normalized = normalizeFontSizePreference(value, variant);
  const scale = getFontSizeScale(normalized, variant);

  if (doc?.documentElement) {
    doc.documentElement.setAttribute?.("data-font-size", normalized);
    doc.documentElement.style?.setProperty?.(
      "--app-font-scale",
      String(scale)
    );
  }

  if (persist && storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(FONT_SIZE_STORAGE_KEY, normalized);
    } catch {
      // Ignorar bloqueo de almacenamiento en modo privado o SSR.
    }
  }

  return normalized;
}

export function initInitialFontSize(variant = "") {
  const initial = resolveEffectiveFontSize({
    configValue: undefined,
    cachedValue: readCachedFontSize(),
    variant,
  });
  return applyFontSizeToDocument(initial, { variant, persist: false });
}
