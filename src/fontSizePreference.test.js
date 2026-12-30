import { describe, expect, it } from "vitest";
import {
  FONT_SIZE_OPTIONS,
  FONT_SIZE_STORAGE_KEY,
  applyFontSizeToDocument,
  getDefaultFontSizeForVariant,
  getFontSizeScale,
  normalizeFontSizePreference,
  resolveEffectiveFontSize,
} from "./fontSizePreference";

describe("preferencia de tamaño de letra", () => {
  it("expone las tres opciones claras para Ajustes", () => {
    expect(FONT_SIZE_OPTIONS.map((o) => o.key)).toEqual([
      "normal",
      "grande",
      "muy-grande",
    ]);
  });

  it("usa Grande por defecto para Cristian (oeste-argentino) y Normal para Marcos/Lucas", () => {
    expect(getDefaultFontSizeForVariant("oeste-argentino")).toBe("grande");
    expect(getDefaultFontSizeForVariant("main")).toBe("normal");
    expect(getDefaultFontSizeForVariant("agua-lukas")).toBe("normal");
    expect(getDefaultFontSizeForVariant("")).toBe("normal");
  });

  it("normaliza valores inválidos o vacíos respetando el default de cada variante", () => {
    expect(normalizeFontSizePreference("muy-grande", "main")).toBe("muy-grande");
    expect(normalizeFontSizePreference("grande", "agua-lukas")).toBe("grande");
    expect(normalizeFontSizePreference("normal", "oeste-argentino")).toBe("normal");
    expect(normalizeFontSizePreference(undefined, "oeste-argentino")).toBe("grande");
    expect(normalizeFontSizePreference("gigante", "main")).toBe("normal");
  });

  it("prioriza config de Firestore sobre caché local, y caché local sobre el default de variante", () => {
    expect(
      resolveEffectiveFontSize({
        configValue: "muy-grande",
        cachedValue: "normal",
        variant: "main",
      })
    ).toBe("muy-grande");

    expect(
      resolveEffectiveFontSize({
        configValue: undefined,
        cachedValue: "grande",
        variant: "main",
      })
    ).toBe("grande");

    expect(
      resolveEffectiveFontSize({
        configValue: undefined,
        cachedValue: null,
        variant: "oeste-argentino",
      })
    ).toBe("grande");
  });

  it("aplica atributo data-font-size, variable CSS --app-font-scale y guarda en storage", () => {
    const attrs = {};
    const props = {};
    const store = {};
    const fakeDoc = {
      documentElement: {
        setAttribute: (k, v) => {
          attrs[k] = v;
        },
        style: {
          setProperty: (k, v) => {
            props[k] = v;
          },
        },
      },
    };
    const fakeStorage = {
      setItem: (k, v) => {
        store[k] = v;
      },
    };

    const applied = applyFontSizeToDocument("grande", {
      variant: "oeste-argentino",
      doc: fakeDoc,
      storage: fakeStorage,
    });

    expect(applied).toBe("grande");
    expect(attrs["data-font-size"]).toBe("grande");
    expect(props["--app-font-scale"]).toBe(String(getFontSizeScale("grande")));
    expect(Number(props["--app-font-scale"])).toBeGreaterThan(1);
    expect(store[FONT_SIZE_STORAGE_KEY]).toBe("grande");
  });
});
