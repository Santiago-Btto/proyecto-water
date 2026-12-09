import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRECIOS_ENVASES_ROTOS,
  calcularTotalEnvasesRotos,
  normalizarEnvasesRotos,
  normalizarPreciosEnvasesRotos,
  separarEnvasesRotosDeCliente,
  textoEnvasesRotos,
} from "./brokenContainerCharges";

describe("brokenContainerCharges", () => {
  it("exports default zero prices for returnable container types", () => {
    expect(DEFAULT_PRECIOS_ENVASES_ROTOS).toEqual({ b20: 0, b12: 0, sifon: 0 });
  });

  it("normalizes broken container prices to non-negative numbers", () => {
    expect(
      normalizarPreciosEnvasesRotos({ b20: "15000", b12: -500, sifon: "abc" })
    ).toEqual({
      b20: 15000,
      b12: 0,
      sifon: 0,
    });
    expect(normalizarPreciosEnvasesRotos()).toEqual({ b20: 0, b12: 0, sifon: 0 });
  });

  it("normalizes broken container quantities to non-negative integers", () => {
    expect(
      normalizarEnvasesRotos({ b20: 2.9, b12: -3, sifon: "4" })
    ).toEqual({
      b20: 2,
      b12: 0,
      sifon: 4,
    });
    expect(normalizarEnvasesRotos()).toEqual({ b20: 0, b12: 0, sifon: 0 });
  });

  it("calculates totals from quantities and configured prices", () => {
    const result = calcularTotalEnvasesRotos({
      rotos: { b20: 1, b12: 2, sifon: 3 },
      preciosRotos: { b20: 15000, b12: 10000, sifon: 2500 },
    });

    expect(result).toEqual({
      totalUnidades: 6,
      montoTotal: 42500,
      detallePorTipo: {
        b20: 15000,
        b12: 20000,
        sifon: 7500,
      },
    });
  });

  it("applies montoOverride when provided and there is at least one broken container", () => {
    const overridden = calcularTotalEnvasesRotos({
      rotos: { b20: 1 },
      preciosRotos: { b20: 15000, b12: 10000, sifon: 2500 },
      montoOverride: 12000,
    });
    expect(overridden.totalUnidades).toBe(1);
    expect(overridden.montoTotal).toBe(12000);

    const zeroOverride = calcularTotalEnvasesRotos({
      rotos: { b20: 1 },
      preciosRotos: { b20: 15000 },
      montoOverride: "0",
    });
    expect(zeroOverride.montoTotal).toBe(0);

    const ignoredWithoutUnits = calcularTotalEnvasesRotos({
      rotos: { b20: 0, b12: 0, sifon: 0 },
      preciosRotos: { b20: 15000 },
      montoOverride: 9999,
    });
    expect(ignoredWithoutUnits.totalUnidades).toBe(0);
    expect(ignoredWithoutUnits.montoTotal).toBe(0);
  });

  it("deducts broken containers from extras first, then permanents, without going negative", () => {
    expect(
      separarEnvasesRotosDeCliente({
        rotos: { b20: 3, b12: 1, sifon: 2 },
        extrasDisponibles: { b20: 1, b12: 2, sifon: 0 },
        permanentesDisponibles: { b20: 1, b12: 3, sifon: 1 },
      })
    ).toEqual({
      extrasRotos: { b20: 1, b12: 1, sifon: 0 },
      permanentesRotos: { b20: 1, b12: 0, sifon: 1 },
    });

    expect(
      separarEnvasesRotosDeCliente({
        rotos: { b20: 2 },
        extrasDisponibles: {},
        permanentesDisponibles: {},
      })
    ).toEqual({
      extrasRotos: { b20: 0, b12: 0, sifon: 0 },
      permanentesRotos: { b20: 0, b12: 0, sifon: 0 },
    });
  });

  it("formats broken containers summary from envasesRotos or fallback split fields", () => {
    const productos = [
      { key: "b20", corto: "20L" },
      { key: "b12", corto: "12L" },
      { key: "sifon", corto: "Sifón" },
    ];

    expect(
      textoEnvasesRotos({ envasesRotos: { b20: 1, b12: 0, sifon: 2 } }, productos)
    ).toBe("1× 20L, 2× Sifón");

    expect(
      textoEnvasesRotos(
        {
          extrasRotos: { b20: 1, b12: 1 },
          permanentesRotos: { b20: 1, sifon: 0 },
        },
        productos
      )
    ).toBe("2× 20L, 1× 12L");

    expect(textoEnvasesRotos({ envasesRotos: { b20: 0 } }, productos)).toBe("");
    expect(textoEnvasesRotos(null, productos)).toBe("");
  });

  it("handles edge cases: negative override, non-finite inputs, and default product labels", () => {
    expect(
      normalizarPreciosEnvasesRotos({ b20: Infinity, b12: NaN, sifon: 1200.5 })
    ).toEqual({ b20: 0, b12: 0, sifon: 1200.5 });

    expect(
      calcularTotalEnvasesRotos({
        rotos: { sifon: 2 },
        preciosRotos: { sifon: 3000 },
        montoOverride: -100,
      })
    ).toEqual({
      totalUnidades: 2,
      montoTotal: 0,
      detallePorTipo: { b20: 0, b12: 0, sifon: 6000 },
    });

    expect(textoEnvasesRotos({ envasesRotos: { b12: 1, sifon: 3 } })).toBe(
      "1× 12L, 3× Sifón"
    );
  });
});
