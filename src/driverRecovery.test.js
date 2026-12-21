import { describe, expect, it } from "vitest";
import {
  dismissRecoveryNotice,
  findOrphanedDriverProfiles,
  getRecoverySignature,
  hasAnyConfiguredPrice,
  hasNonEmptyStock,
  inferPricesFromVisits,
  isRecoveryDismissed,
  restoreDriverProfile,
} from "./driverRecovery";

describe("driverRecovery", () => {
  it("detecta repartidores huérfanos en clientes, visitas y stock y preserva su ID al restaurar", () => {
    const orphans = findOrphanedDriverProfiles({
      repartidores: [],
      clientes: [
        { id: "c1", repartidorId: "rep-lucas" },
        { id: "c2", repartidorId: "rep-lucas" },
      ],
      visitas: [{ id: "v1", repartidorId: "rep-lucas" }],
      stock: [{ id: "rep-lucas", b20: 12, b12: 4, sifon: 10, esqueletos: 1 }],
    });

    expect(orphans).toEqual([
      {
        id: "rep-lucas",
        clientesCount: 2,
        visitasCount: 1,
        hasStock: true,
        stock: { b20: 12, b12: 4, sifon: 10, esqueletos: 1 },
      },
    ]);

    const restored = restoreDriverProfile({
      config: { repartidores: [], adminPin: "1234" },
      id: "rep-lucas",
      nombre: "Lucas",
    });

    expect(restored.ok).toBe(true);
    expect(restored.config.repartidores).toEqual([
      { id: "rep-lucas", nombre: "Lucas" },
    ]);

    // No permite duplicados una vez restaurado
    expect(
      findOrphanedDriverProfiles({
        repartidores: restored.config.repartidores,
        clientes: [{ id: "c1", repartidorId: "rep-lucas" }],
      })
    ).toEqual([]);
  });

  it("infiere precios estándar desde visitas recientes ignorando precios especiales", () => {
    const clientes = [
      { id: "c-normal", preciosEspeciales: {} },
      { id: "c-especial", preciosEspeciales: { b20: 2500 } },
    ];
    const visitas = [
      {
        id: "v-esp",
        clienteId: "c-especial",
        fecha: "2026-12-20",
        vendio: true,
        items: [{ tipo: "b20", cantidad: 2, precioUnitario: 2500 }],
      },
      {
        id: "v-norm-1",
        clienteId: "c-normal",
        fecha: "2026-12-19",
        vendio: true,
        items: [
          { tipo: "b20", cantidad: 1, precioUnitario: 3500 },
          { tipo: "sifon", cantidad: 2, precioUnitario: 1200 },
        ],
      },
      {
        id: "v-norm-2",
        clienteId: "c-normal",
        fecha: "2026-12-18",
        vendio: true,
        items: [{ tipo: "b20", cantidad: 3, precioUnitario: 3500 }],
      },
    ];

    expect(
      inferPricesFromVisits({
        visitas,
        clientes,
        productKeys: ["b20", "b12", "sifon"],
      })
    ).toEqual({ b20: 3500, b12: 0, sifon: 1200 });

    expect(hasAnyConfiguredPrice({ b20: 0, sifon: 0 })).toBe(false);
    expect(hasAnyConfiguredPrice({ b20: 3500 })).toBe(true);
    expect(hasNonEmptyStock([{ id: "rep-1", b20: 0 }])).toBe(false);
    expect(hasNonEmptyStock([{ id: "rep-1", b20: 5 }])).toBe(true);
  });

  it("permite ocultar la notificación de recuperación guardando su firma en config", () => {
    const signature = getRecoverySignature({
      orphanIds: ["rep-1"],
      needsPrices: true,
      needsStock: false,
    });
    expect(signature).toBe("drivers:rep-1|prices");
    expect(isRecoveryDismissed({ config: {}, signature })).toBe(false);

    const updatedConfig = dismissRecoveryNotice({
      config: { adminPin: "1234" },
      signature,
    });
    expect(isRecoveryDismissed({ config: updatedConfig, signature })).toBe(true);
    expect(
      isRecoveryDismissed({
        config: updatedConfig,
        signature: "drivers:rep-2",
      })
    ).toBe(false);
  });
});
