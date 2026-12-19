import { describe, expect, it } from "vitest";
import {
  CLIENT_ALERT_REASONS,
  applyClientAdminAlertMutation,
  buildClientAdminAlert,
  clientAlertReasonLabel,
  getPendingClientAdminAlerts,
  hasActiveClientAlert,
  resolveClientAdminAlertMutation,
  validateClientAlertInput,
} from "./clientAdminAlerts";
import { applyDeliveryVisitMutation } from "./operationalIntegrity";
import { buildDriverClientMutation } from "./driverClientSave";

describe("clientAdminAlerts", () => {
  it("exposes predefined driver-to-admin alert reasons", () => {
    expect(CLIENT_ALERT_REASONS.map((r) => r.key)).toEqual([
      "eliminar",
      "datos",
      "abono_precio",
      "deuda_envases",
      "otro",
    ]);
    expect(clientAlertReasonLabel("eliminar")).toBe("Dar de baja / eliminar");
    expect(clientAlertReasonLabel("desconocido", "Otro")).toBe("Otro");
  });

  it("requires a note when reason is 'otro', while allowing preset reasons without note", () => {
    expect(validateClientAlertInput({ motivo: "otro", nota: "   " })).toEqual({
      ok: false,
      error: "Escribí una breve nota explicando qué hay que revisar o corregir.",
    });

    expect(validateClientAlertInput({ motivo: "eliminar", nota: "" })).toEqual({
      ok: true,
      motivo: "eliminar",
      nota: "",
    });
  });

  it("builds a Firestore-safe alert object without undefined fields", () => {
    const built = buildClientAdminAlert({
      motivo: "abono_precio",
      nota: "  Tiene precio viejo de 20L  ",
      repartidorId: "rep-lucas",
      repartidorNombre: "Lucas",
      fechaISO: "2026-12-19",
      timestamp: 1700000000000,
    });

    expect(built.ok).toBe(true);
    expect(built.alerta).toEqual({
      activa: true,
      motivo: "abono_precio",
      motivoLabel: "Revisar abono o precio",
      nota: "Tiene precio viejo de 20L",
      creadaEl: "2026-12-19",
      creadaTimestamp: 1700000000000,
      repartidorId: "rep-lucas",
      repartidorNombre: "Lucas",
    });
    expect(Object.values(built.alerta).some((v) => v === undefined)).toBe(false);
  });

  it("applies and resolves an internal alert on a client immutably", () => {
    const clientes = [
      { id: "c1", nombre: "Juan Pérez", repartidorId: "rep-1", deudaAcumulada: 0 },
      { id: "c2", nombre: "Ana Gómez", repartidorId: "rep-1", deudaAcumulada: 500 },
    ];

    const applied = applyClientAdminAlertMutation({
      clientes,
      clientId: "c1",
      motivo: "eliminar",
      nota: "Se mudó, no pide más",
      repartidorId: "rep-1",
      repartidorNombre: "Lucas",
      fechaISO: "2026-12-19",
      timestamp: 123456,
    });

    expect(applied.ok).toBe(true);
    expect(hasActiveClientAlert(applied.cliente)).toBe(true);
    expect(hasActiveClientAlert(clientes[0])).toBe(false);
    expect(applied.clientes[1]).toBe(clientes[1]);

    const resolved = resolveClientAdminAlertMutation({
      clientes: applied.clientes,
      clientId: "c1",
    });

    expect(resolved.ok).toBe(true);
    expect(hasActiveClientAlert(resolved.cliente)).toBe(false);
    expect("alertaAdmin" in resolved.cliente).toBe(false);
    expect(resolved.cliente.nombre).toBe("Juan Pérez");
  });

  it("returns error when targeting a missing client", () => {
    expect(
      applyClientAdminAlertMutation({
        clientes: [],
        clientId: "missing",
        motivo: "eliminar",
      }).ok
    ).toBe(false);

    expect(
      resolveClientAdminAlertMutation({
        clientes: [],
        clientId: "missing",
      }).ok
    ).toBe(false);
  });

  it("summarizes and sorts pending admin alerts newest first with driver fallback", () => {
    const clientes = [
      {
        id: "c1",
        nombre: "Carlos",
        repartidorId: "rep-1",
        alertaAdmin: {
          activa: true,
          motivo: "datos",
          nota: "Teléfono viejo",
          creadaEl: "2026-12-18",
          creadaTimestamp: 100,
          repartidorId: "rep-1",
          repartidorNombre: "",
        },
      },
      {
        id: "c2",
        nombre: "Beatriz",
        repartidorId: "rep-1",
      },
      {
        id: "c3",
        nombre: "Elena",
        repartidorId: "rep-2",
        alertaAdmin: {
          activa: true,
          motivo: "eliminar",
          nota: "Cliente duplicado",
          creadaEl: "2026-12-19",
          creadaTimestamp: 200,
          repartidorId: "rep-2",
          repartidorNombre: "Lucas",
        },
      },
    ];

    const summary = getPendingClientAdminAlerts(clientes, [
      { id: "rep-1", nombre: "Reparto Centro" },
      { id: "rep-2", nombre: "Lucas" },
    ]);

    expect(summary.count).toBe(2);
    expect(summary.items.map((item) => item.cliente.id)).toEqual(["c3", "c1"]);
    expect(summary.items[0].motivoLabel).toBe("Dar de baja / eliminar");
    expect(summary.items[0].repartidorNombre).toBe("Lucas");
    expect(summary.items[1].repartidorNombre).toBe("Reparto Centro");
  });

  it("preserves alertaAdmin across visit registration and driver client edits", () => {
    const baseClient = {
      id: "c1",
      nombre: "Juan Pérez",
      repartidorId: "rep-1",
      deudaAcumulada: 0,
      envasesPermanentes: { b20: 1, b12: 0, sifon: 0, jugo: 0 },
      envasesExtra: { b20: 0, b12: 0, sifon: 0, jugo: 0 },
    };

    const alerted = applyClientAdminAlertMutation({
      clientes: [baseClient],
      clientId: "c1",
      motivo: "datos",
      nota: "Corregir teléfono",
      repartidorId: "rep-1",
      repartidorNombre: "Lucas",
      fechaISO: "2026-12-19",
      timestamp: 500,
    });

    let nextState = null;
    const visitResult = applyDeliveryVisitMutation({
      state: {
        clientes: alerted.clientes,
        visitas: [],
        stock: [],
        subscriptions: [],
        config: { stockActivo: false },
      },
      visit: {
        id: "v1",
        clienteId: "c1",
        repartidorId: "rep-1",
        fecha: "2026-12-19",
        vendio: true,
        items: [{ tipo: "b20", cantidad: 1, precioUnitario: 3500 }],
        total: 3500,
        pagos: { efectivo: 3500, mercadopago: 0 },
      },
      mutate: (s) => {
        nextState = s;
      },
    });

    expect(visitResult.ok).toBe(true);
    expect(hasActiveClientAlert(nextState.clientes[0])).toBe(true);
    expect(nextState.clientes[0].alertaAdmin.nota).toBe("Corregir teléfono");

    const edited = buildDriverClientMutation({
      clientes: nextState.clientes,
      repartidorId: "rep-1",
      formData: {
        id: "c1",
        nombre: "Juan Pérez",
        direccion: "San Martín 123",
      },
      emptyContainersFn: () => ({ b20: 0, b12: 0, sifon: 0, jugo: 0 }),
      envasesPermanentesDeFn: (c) => c.envasesPermanentes,
      envasesExtraDeFn: (c) => c.envasesExtra,
    });

    expect(edited.ok).toBe(true);
    expect(hasActiveClientAlert(edited.cliente)).toBe(true);
  });
});
