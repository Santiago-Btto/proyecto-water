import { describe, expect, it, vi } from "vitest";
import {
  applyDeliveryVisitMutation,
  deleteClientGuard,
  deleteClientMutation,
  deleteDeliveryVisitMutation,
  deleteDriverGuard,
  deleteDriverMutation,
  deriveVisitEffects,
  isValidSale,
  saveDeliveryVisit,
  saveVisitAtomically,
  submitVisit,
  totalStreetDebt,
} from "./operationalIntegrity";

describe("isValidSale", () => {
  it("rejects a sale without a positive-quantity item", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [{ tipo: "b20", cantidad: 0, precioUnitario: 5000 }],
        total: 5000,
      })
    ).toBe(false);
  });

  it("rejects a sale with a zero calculated total", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [{ tipo: "b20", cantidad: 1, precioUnitario: 0 }],
        total: 0,
      })
    ).toBe(false);
  });

  it("accepts a free delivery explicitly configured for that client", () => {
    expect(isValidSale({
      vendio: true,
      items: [{ tipo: "b20", cantidad: 1, precioUnitario: 0 }],
      total: 0,
      freeProductKeys: ["b20"],
    })).toBe(true);
  });

  it("does not allow an unconfigured free product to slip into a zero-total sale", () => {
    expect(isValidSale({
      vendio: true,
      items: [
        { tipo: "b20", cantidad: 1, precioUnitario: 0 },
        { tipo: "sifon", cantidad: 1, precioUnitario: 0 },
      ],
      total: 0,
      freeProductKeys: ["b20"],
    })).toBe(false);
  });

  it("accepts a sale with a positive item and total", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [{ tipo: "b20", cantidad: 1, precioUnitario: 5000 }],
        total: 5000,
      })
    ).toBe(true);
  });

  it("accepts a zero-price visit when it delivers bidons covered by a subscription", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [{ tipo: "b20", cantidad: 0, precioUnitario: 5000 }],
        total: 0,
        subscriptionAttribution: { subscriptionId: "plan-1", cantidadX20: 2 },
      })
    ).toBe(true);
  });

  it("accepts a visit charging only broken containers without water products", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [],
        envasesRotos: { b20: 1, b12: 0, sifon: 0 },
        montoEnvasesRotos: 15000,
        total: 15000,
      })
    ).toBe(true);
  });

  it("rejects a broken-container-only visit when amount or broken units are zero", () => {
    expect(
      isValidSale({
        vendio: true,
        items: [],
        envasesRotos: { b20: 1 },
        montoEnvasesRotos: 0,
        total: 0,
      })
    ).toBe(false);

    expect(
      isValidSale({
        vendio: true,
        items: [],
        envasesRotos: { b20: 0, b12: 0, sifon: 0 },
        montoEnvasesRotos: 15000,
        total: 15000,
      })
    ).toBe(false);
  });
});

describe("deriveVisitEffects", () => {
  it("derives client balances and enabled stock for a new visit", () => {
    const { client, stockDelta } = deriveVisitEffects({
      client: {
        id: "cliente-1",
        deudaAcumulada: 100,
        envasesPrestados: { b20: 3 },
      },
      previousVisit: null,
      visit: {
        ajusteDeudaManual: 10,
        deudaCobrada: 20,
        deudaGenerada: 40,
        extrasPrestados: { b20: 2, b12: 1 },
        extrasRetirados: { b20: 1 },
        permanentesRetirados: { b20: 1 },
      },
    });

    expect(client.deudaAcumulada).toBe(130);
    expect(client.envasesPermanentes).toMatchObject({ b20: 2 });
    expect(client.envasesExtra).toMatchObject({ b20: 1, b12: 1 });
    expect(client.envasesPrestados).toBeUndefined();
    expect(stockDelta).toEqual({ b20: 0, b12: 1, sifon: 0 });
  });

  it("replaces the previous visit effect when editing", () => {
    const { client, stockDelta } = deriveVisitEffects({
      client: {
        id: "cliente-1",
        deudaAcumulada: 135,
        envasesPermanentes: { b20: 4 },
        envasesExtra: { b20: 2 },
      },
      previousVisit: {
        ajusteDeudaManual: 10,
        deudaCobrada: 5,
        deudaGenerada: 30,
        extrasPrestados: { b20: 2 },
        extrasRetirados: {},
        permanentesRetirados: { b20: 1 },
      },
      visit: {
        ajusteDeudaManual: 0,
        deudaCobrada: 0,
        deudaGenerada: 20,
        extrasPrestados: { b20: 1 },
        extrasRetirados: { b20: 1 },
        permanentesRetirados: { b20: 2 },
      },
    });

    expect(client.deudaAcumulada).toBe(120);
    expect(client.envasesPermanentes).toMatchObject({ b20: 3 });
    expect(client.envasesExtra).toMatchObject({ b20: 0 });
    expect(stockDelta).toEqual({ b20: -3, b12: 0, sifon: 0 });
  });

  it("replaces persisted fiado with a Mercado Pago prior-debt payment", () => {
    const { client } = deriveVisitEffects({
      client: { id: "cliente-1", deudaAcumulada: 1500 },
      previousVisit: { deudaGenerada: 500 },
      visit: { deudaCobrada: 1000, metodoDeuda: "mercadoPago" },
    });

    expect(client.deudaAcumulada).toBe(0);
  });

  it("deducts broken containers from client without returning them to truck stockDelta, and reverses on edit/delete", () => {
    const created = deriveVisitEffects({
      client: {
        id: "cliente-1",
        deudaAcumulada: 0,
        envasesExtra: { b20: 1, b12: 0, sifon: 2 },
        envasesPermanentes: { b20: 2, b12: 1, sifon: 0 },
      },
      previousVisit: null,
      visit: {
        extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
        extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
        permanentesRetirados: { b20: 0, b12: 0, sifon: 0 },
        envasesRotos: { b20: 2, b12: 0, sifon: 1 },
        extrasRotos: { b20: 1, b12: 0, sifon: 1 },
        permanentesRotos: { b20: 1, b12: 0, sifon: 0 },
      },
    });

    expect(created.client.envasesExtra).toMatchObject({ b20: 0, b12: 0, sifon: 1 });
    expect(created.client.envasesPermanentes).toMatchObject({ b20: 1, b12: 1, sifon: 0 });
    expect(created.stockDelta).toEqual({ b20: 0, b12: 0, sifon: 0 });

    const edited = deriveVisitEffects({
      client: created.client,
      previousVisit: {
        extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
        extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
        permanentesRetirados: { b20: 0, b12: 0, sifon: 0 },
        envasesRotos: { b20: 2, b12: 0, sifon: 1 },
        extrasRotos: { b20: 1, b12: 0, sifon: 1 },
        permanentesRotos: { b20: 1, b12: 0, sifon: 0 },
      },
      visit: {
        extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
        extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
        permanentesRetirados: { b20: 0, b12: 0, sifon: 0 },
        envasesRotos: { b20: 1, b12: 0, sifon: 0 },
        extrasRotos: { b20: 1, b12: 0, sifon: 0 },
        permanentesRotos: { b20: 0, b12: 0, sifon: 0 },
      },
    });

    expect(edited.client.envasesExtra).toMatchObject({ b20: 0, b12: 0, sifon: 2 });
    expect(edited.client.envasesPermanentes).toMatchObject({ b20: 2, b12: 1, sifon: 0 });
    expect(edited.stockDelta).toEqual({ b20: 0, b12: 0, sifon: 0 });

    const deleted = deriveVisitEffects({
      client: edited.client,
      previousVisit: {
        extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
        extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
        permanentesRetirados: { b20: 0, b12: 0, sifon: 0 },
        envasesRotos: { b20: 1, b12: 0, sifon: 0 },
        extrasRotos: { b20: 1, b12: 0, sifon: 0 },
        permanentesRotos: { b20: 0, b12: 0, sifon: 0 },
      },
      visit: {},
    });

    expect(deleted.client.envasesExtra).toMatchObject({ b20: 1, b12: 0, sifon: 2 });
    expect(deleted.client.envasesPermanentes).toMatchObject({ b20: 2, b12: 1, sifon: 0 });
    expect(deleted.stockDelta).toEqual({ b20: 0, b12: 0, sifon: 0 });
  });
});

describe("applyDeliveryVisitMutation", () => {
  const previousVisit = { id: "visita-1", clienteId: "cliente-1", deudaGenerada: 500 };
  const replacementVisit = {
    id: "visita-1",
    clienteId: "cliente-1",
    deudaCobrada: 1000,
    metodoDeuda: "mercadoPago",
  };

  it("replaces the visit and its client debt together through one local mutation", () => {
    const mutate = vi.fn();
    const state = {
      clientes: [{ id: "cliente-1", deudaAcumulada: 1500 }],
      visitas: [previousVisit],
      stock: [],
      config: { stockActivo: false },
    };

    expect(
      applyDeliveryVisitMutation({ state, visit: replacementVisit, mutate })
    ).toEqual({ ok: true });

    expect(mutate).toHaveBeenCalledOnce();
    const [nextState, options] = mutate.mock.calls[0];
    expect(options).toEqual({ history: false });
    expect(nextState.visitas).toEqual([replacementVisit]);
    expect(nextState.clientes[0].deudaAcumulada).toBe(0);
  });

  it("does not report a partial save when the affected client is missing", () => {
    const mutate = vi.fn();

    expect(
      applyDeliveryVisitMutation({
        state: { clientes: [], visitas: [previousVisit], stock: [], config: {} },
        visit: replacementVisit,
        mutate,
      })
    ).toMatchObject({ ok: false, error: expect.stringMatching(/guardar/i) });

    expect(mutate).not.toHaveBeenCalled();
  });

  it("updates enabled worker stock in the same local mutation", () => {
    const mutate = vi.fn();
    const state = {
      clientes: [{ id: "cliente-1", deudaAcumulada: 0 }],
      visitas: [],
      stock: [{ id: "repartidor-1", b20: 5 }],
      config: { stockActivo: true },
    };

    expect(
      applyDeliveryVisitMutation({
        state,
        visit: { id: "visita-2", clienteId: "cliente-1", repartidorId: "repartidor-1", extrasPrestados: { b20: 1 } },
        mutate,
      })
    ).toEqual({ ok: true });

    expect(mutate.mock.calls[0][0].stock[0]).toMatchObject({ b20: 4 });
  });

  it("updates an explicitly attributed subscription with the visit in the same local mutation", () => {
    const mutate = vi.fn();
    const state = {
      clientes: [{ id: "cliente-1", deudaAcumulada: 0 }], visitas: [], stock: [{ id: "repartidor-1", b20: 5 }],
      subscriptions: [{ id: "cliente-1-2026-08", clienteId: "cliente-1", periodo: "2026-08", cantidadX20: 4, cantidadConsumida: 1 }],
      config: { stockActivo: true },
    };
    const visit = { id: "visita-sub", clienteId: "cliente-1", repartidorId: "repartidor-1", subscriptionAttribution: { subscriptionId: "cliente-1-2026-08", periodo: "2026-08", cantidadX20: 2 }, extrasPrestados: { b20: 2 } };

    expect(applyDeliveryVisitMutation({ state, visit, mutate })).toEqual({ ok: true });
    const next = mutate.mock.calls[0][0];
    expect(next.subscriptions[0]).toMatchObject({ cantidadConsumida: 3, cantidadRestante: 1 });
    expect(next.clientes[0].subscriptionSummary).toMatchObject({ subscriptionId: "cliente-1-2026-08", cantidadConsumida: 3, cantidadRestante: 1 });
    expect(next.visitas[0].subscriptionAttribution).toEqual(visit.subscriptionAttribution);
  });

  it("reverses the old attributed quantity on edit without changing fiado debt", () => {
    const mutate = vi.fn();
    const oldVisit = { id: "visita-sub", clienteId: "cliente-1", subscriptionAttribution: { subscriptionId: "s", cantidadX20: 2 }, deudaGenerada: 500 };
    const state = { clientes: [{ id: "cliente-1", deudaAcumulada: 500 }], visitas: [oldVisit], stock: [], subscriptions: [{ id: "s", clienteId: "cliente-1", cantidadX20: 4, cantidadConsumida: 2 }], config: { stockActivo: false } };

    applyDeliveryVisitMutation({ state, visit: { ...oldVisit, subscriptionAttribution: { subscriptionId: "s", cantidadX20: 1 }, deudaGenerada: 500 }, mutate });
    expect(mutate.mock.calls[0][0].subscriptions[0]).toMatchObject({ cantidadConsumida: 1, cantidadRestante: 3 });
    expect(mutate.mock.calls[0][0].clientes[0].deudaAcumulada).toBe(500);
  });

  it("moves attribution between periods by reversing the old subscription first", () => {
    const mutate = vi.fn();
    const oldVisit = { id: "visita-sub", clienteId: "cliente-1", subscriptionAttribution: { subscriptionId: "julio", cantidadX20: 2 } };
    const state = { clientes: [{ id: "cliente-1", deudaAcumulada: 0 }], visitas: [oldVisit], stock: [], subscriptions: [{ id: "julio", clienteId: "cliente-1", cantidadX20: 4, cantidadConsumida: 2 }, { id: "agosto", clienteId: "cliente-1", cantidadX20: 4, cantidadConsumida: 0 }], config: { stockActivo: false } };
    applyDeliveryVisitMutation({ state, visit: { ...oldVisit, subscriptionAttribution: { subscriptionId: "agosto", cantidadX20: 1 } }, mutate });
    expect(mutate.mock.calls[0][0].subscriptions).toMatchObject([{ id: "julio", cantidadConsumida: 0 }, { id: "agosto", cantidadConsumida: 1 }]);
  });

  it("keeps the newest subscription summary when correcting a delivery from an older period", () => {
    const mutate = vi.fn();
    const oldVisit = {
      id: "visita-agosto",
      clienteId: "cliente-1",
      subscriptionAttribution: { subscriptionId: "agosto", cantidadX20: 2 },
    };
    const state = {
      clientes: [{
        id: "cliente-1",
        deudaAcumulada: 0,
        subscriptionSummary: { subscriptionId: "septiembre", periodo: "2026-09" },
      }],
      visitas: [oldVisit],
      stock: [],
      subscriptions: [
        { id: "agosto", clienteId: "cliente-1", periodo: "2026-08", cantidadX20: 4, cantidadConsumida: 2 },
        { id: "septiembre", clienteId: "cliente-1", periodo: "2026-09", cantidadX20: 6, cantidadConsumida: 1 },
      ],
      config: { stockActivo: false },
    };

    applyDeliveryVisitMutation({
      state,
      visit: { ...oldVisit, subscriptionAttribution: { subscriptionId: "agosto", cantidadX20: 1 } },
      mutate,
    });

    const next = mutate.mock.calls[0][0];
    expect(next.subscriptions[0]).toMatchObject({ cantidadConsumida: 1, cantidadRestante: 3 });
    expect(next.clientes[0].subscriptionSummary).toMatchObject({
      subscriptionId: "septiembre",
      periodo: "2026-09",
      cantidadConsumida: 1,
      cantidadRestante: 5,
    });
  });

  it("deletes an attributed visit and restores only its consumed quota", () => {
    const mutate = vi.fn();
    const visit = { id: "visita-sub", clienteId: "cliente-1", subscriptionAttribution: { subscriptionId: "s", cantidadX20: 2 }, deudaGenerada: 500 };
    const state = { clientes: [{ id: "cliente-1", deudaAcumulada: 500 }], visitas: [visit], stock: [], subscriptions: [{ id: "s", clienteId: "cliente-1", cantidadX20: 4, cantidadConsumida: 2 }], config: { stockActivo: false } };
    expect(deleteDeliveryVisitMutation({ state, visitId: visit.id, mutate })).toEqual({ ok: true });
    expect(mutate.mock.calls[0][0].visitas).toEqual([]);
    expect(mutate.mock.calls[0][0].subscriptions[0]).toMatchObject({ cantidadConsumida: 0, cantidadRestante: 4 });
    expect(mutate.mock.calls[0][0].clientes[0].deudaAcumulada).toBe(0);
  });

  it("materializes the new month subscription on the fly when saving a delivery before background renewal synced", () => {
    const mutate = vi.fn();
    const state = {
      clientes: [{
        id: "cliente-1",
        maquinaFrioCalor: true,
        deudaAcumulada: 0,
        subscriptionSummary: {
          subscriptionId: "cliente-1-2026-10",
          periodo: "2026-10",
          cantidadConsumida: 4,
          cantidadRestante: 0,
        },
      }],
      visitas: [],
      stock: [],
      subscriptions: [{
        id: "cliente-1-2026-10",
        clienteId: "cliente-1",
        periodo: "2026-10",
        promocionId: "plan-4",
        promocionNombre: "Plan 4",
        cantidadX20: 4,
        cantidadConsumida: 4,
        cantidadRestante: 0,
        precioMensual: 12000,
        estadoPago: "pagada",
      }],
      config: { stockActivo: false },
    };

    const visit = {
      id: "visita-noviembre",
      clienteId: "cliente-1",
      fecha: "2026-11-11",
      vendio: true,
      items: [{ tipo: "b20", cantidad: 0, precioUnitario: 3500 }],
      total: 0,
      subscriptionAttribution: {
        subscriptionId: "cliente-1-2026-11",
        periodo: "2026-11",
        cantidadX20: 2,
      },
    };

    expect(applyDeliveryVisitMutation({ state, visit, mutate })).toEqual({ ok: true });
    const next = mutate.mock.calls[0][0];
    expect(next.subscriptions).toHaveLength(2);
    expect(next.subscriptions[1]).toMatchObject({
      id: "cliente-1-2026-11",
      periodo: "2026-11",
      promocionId: "plan-4",
      promocionNombre: "Plan 4",
      cantidadX20: 4,
      cantidadConsumida: 2,
      cantidadRestante: 2,
      renovadaAutomaticamente: true,
    });
    expect(next.clientes[0].subscriptionSummary).toMatchObject({
      subscriptionId: "cliente-1-2026-11",
      periodo: "2026-11",
      promocionId: "plan-4",
      promocionNombre: "Plan 4",
      cantidadConsumida: 2,
      cantidadRestante: 2,
    });
  });

  it("converts a visit mistakenly saved as a normal sale into an attributed subscription delivery on edit", () => {
    const mutate = vi.fn();
    const mistakenNormalVisit = {
      id: "visita-hoy",
      clienteId: "cliente-1",
      fecha: "2026-11-11",
      vendio: true,
      items: [{ tipo: "b20", cantidad: 2, precioUnitario: 3500 }],
      total: 7000,
      deudaGenerada: 7000,
      subscriptionAttribution: null,
    };
    const state = {
      clientes: [{
        id: "cliente-1",
        maquinaFrioCalor: true,
        deudaAcumulada: 7000,
      }],
      visitas: [mistakenNormalVisit],
      stock: [],
      subscriptions: [{
        id: "cliente-1-2026-10",
        clienteId: "cliente-1",
        periodo: "2026-10",
        promocionId: "plan-4",
        promocionNombre: "Plan 4",
        cantidadX20: 4,
        cantidadConsumida: 4,
        cantidadRestante: 0,
        precioMensual: 12000,
        estadoPago: "pagada",
      }],
      config: { stockActivo: false },
    };

    const correctedVisit = {
      ...mistakenNormalVisit,
      items: [{ tipo: "b20", cantidad: 0, precioUnitario: 3500 }],
      total: 0,
      deudaGenerada: 0,
      subscriptionAttribution: {
        subscriptionId: "cliente-1-2026-11",
        periodo: "2026-11",
        cantidadX20: 2,
      },
    };

    expect(applyDeliveryVisitMutation({ state, visit: correctedVisit, mutate })).toEqual({ ok: true });
    const next = mutate.mock.calls[0][0];
    expect(next.clientes[0].deudaAcumulada).toBe(0);
    expect(next.subscriptions[1]).toMatchObject({
      id: "cliente-1-2026-11",
      periodo: "2026-11",
      cantidadConsumida: 2,
      cantidadRestante: 2,
    });
  });

  it("restores subscription quota on delete even when the current month subscription was synthesized from the previous month", () => {
    const mutate = vi.fn();
    const visit = {
      id: "visita-nov",
      clienteId: "cliente-1",
      fecha: "2026-11-11",
      subscriptionAttribution: {
        subscriptionId: "cliente-1-2026-11",
        periodo: "2026-11",
        cantidadX20: 2,
      },
    };
    const state = {
      clientes: [{
        id: "cliente-1",
        maquinaFrioCalor: true,
        deudaAcumulada: 0,
      }],
      visitas: [visit],
      stock: [],
      subscriptions: [{
        id: "cliente-1-2026-10",
        clienteId: "cliente-1",
        periodo: "2026-10",
        promocionId: "plan-6",
        promocionNombre: "Abono 6 bidones",
        cantidadX20: 6,
        cantidadConsumida: 6,
        cantidadRestante: 0,
        precioMensual: 15000,
        estadoPago: "pagada",
      }],
      config: { stockActivo: false },
    };

    expect(deleteDeliveryVisitMutation({ state, visitId: visit.id, mutate })).toEqual({ ok: true });
    const next = mutate.mock.calls[0][0];
    expect(next.visitas).toEqual([]);
    expect(next.subscriptions[1]).toMatchObject({
      id: "cliente-1-2026-11",
      cantidadConsumida: 0,
      cantidadRestante: 6,
    });
  });

  it("updates and reverts config.stockTotal for broken containers when stockActivo is true without returning them to truck stock", () => {
    const mutate = vi.fn();
    const initialState = {
      clientes: [
        {
          id: "cliente-1",
          deudaAcumulada: 0,
          envasesExtra: { b20: 1, b12: 0, sifon: 0 },
          envasesPermanentes: { b20: 2, b12: 0, sifon: 3 },
        },
      ],
      visitas: [],
      stock: [{ id: "repartidor-1", b20: 10, b12: 5, sifon: 12 }],
      config: {
        stockActivo: true,
        stockTotal: { b20: 100, b12: 50, sifon: 60, esqueletos: 10 },
      },
    };

    const visitCreate = {
      id: "visita-rota",
      clienteId: "cliente-1",
      repartidorId: "repartidor-1",
      extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
      extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
      permanentesRetirados: { b20: 0, b12: 0, sifon: 0 },
      envasesRotos: { b20: 2, b12: 0, sifon: 1 },
      extrasRotos: { b20: 1, b12: 0, sifon: 0 },
      permanentesRotos: { b20: 1, b12: 0, sifon: 1 },
      montoEnvasesRotos: 33000,
    };

    expect(
      applyDeliveryVisitMutation({ state: initialState, visit: visitCreate, mutate })
    ).toEqual({ ok: true });

    const afterCreate = mutate.mock.calls[0][0];
    expect(afterCreate.stock[0]).toMatchObject({ b20: 10, b12: 5, sifon: 12 });
    expect(afterCreate.config.stockTotal).toEqual({
      b20: 98,
      b12: 50,
      sifon: 59,
      esqueletos: 10,
    });
    expect(afterCreate.clientes[0].envasesExtra).toMatchObject({ b20: 0, sifon: 0 });
    expect(afterCreate.clientes[0].envasesPermanentes).toMatchObject({ b20: 1, sifon: 2 });

    // Edit visit: reduce b20 broken from 2 to 1, remove sifon broken
    const visitEdit = {
      ...visitCreate,
      envasesRotos: { b20: 1, b12: 0, sifon: 0 },
      extrasRotos: { b20: 1, b12: 0, sifon: 0 },
      permanentesRotos: { b20: 0, b12: 0, sifon: 0 },
      montoEnvasesRotos: 15000,
    };

    expect(
      applyDeliveryVisitMutation({ state: afterCreate, visit: visitEdit, mutate })
    ).toEqual({ ok: true });

    const afterEdit = mutate.mock.calls[1][0];
    expect(afterEdit.config.stockTotal).toEqual({
      b20: 99,
      b12: 50,
      sifon: 60,
      esqueletos: 10,
    });
    expect(afterEdit.clientes[0].envasesExtra).toMatchObject({ b20: 0, sifon: 0 });
    expect(afterEdit.clientes[0].envasesPermanentes).toMatchObject({ b20: 2, sifon: 3 });

    // Delete visit: restores remaining b20 broken back to 100
    expect(
      deleteDeliveryVisitMutation({ state: afterEdit, visitId: visitCreate.id, mutate })
    ).toEqual({ ok: true });

    const afterDelete = mutate.mock.calls[2][0];
    expect(afterDelete.config.stockTotal).toEqual({
      b20: 100,
      b12: 50,
      sifon: 60,
      esqueletos: 10,
    });
    expect(afterDelete.stock[0]).toMatchObject({ b20: 10, b12: 5, sifon: 12 });
    expect(afterDelete.clientes[0].envasesExtra).toMatchObject({ b20: 1, sifon: 0 });
    expect(afterDelete.clientes[0].envasesPermanentes).toMatchObject({ b20: 2, sifon: 3 });
  });

  it("keeps warehouse inventory (Total - Camionetas - EnClientes) balanced when combining loans, returns, and broken containers", () => {
    const mutate = vi.fn();
    // Initial: Total b20=100, Camionetas=20, EnClientes=3 (2 perm + 1 extra) -> Galpon=77
    const state = {
      clientes: [
        {
          id: "cliente-1",
          deudaAcumulada: 0,
          envasesExtra: { b20: 1, b12: 0, sifon: 0 },
          envasesPermanentes: { b20: 2, b12: 0, sifon: 0 },
        },
      ],
      visitas: [],
      stock: [{ id: "repartidor-1", b20: 20, b12: 0, sifon: 0 }],
      config: {
        stockActivo: true,
        stockTotal: { b20: 100, b12: 0, sifon: 0, esqueletos: 0 },
      },
    };

    // Lends 2 extras (truck -2, client +2), returns 1 permanent (truck +1, client -1), breaks 1 extra (total -1, client -1, truck unchanged)
    const visit = {
      id: "visita-mixta",
      clienteId: "cliente-1",
      repartidorId: "repartidor-1",
      extrasPrestados: { b20: 2, b12: 0, sifon: 0 },
      extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
      permanentesRetirados: { b20: 1, b12: 0, sifon: 0 },
      envasesRotos: { b20: 1, b12: 0, sifon: 0 },
      extrasRotos: { b20: 1, b12: 0, sifon: 0 },
      permanentesRotos: { b20: 0, b12: 0, sifon: 0 },
      montoEnvasesRotos: 15000,
    };

    expect(applyDeliveryVisitMutation({ state, visit, mutate })).toEqual({ ok: true });
    const next = mutate.mock.calls[0][0];
    const totalB20 = next.config.stockTotal.b20; // 99
    const truckB20 = next.stock[0].b20; // 20 - (2 - 1) = 19
    const clientB20 =
      next.clientes[0].envasesExtra.b20 + next.clientes[0].envasesPermanentes.b20; // (1+2-1)=2 + (2-1)=1 = 3
    expect(totalB20).toBe(99);
    expect(truckB20).toBe(19);
    expect(clientB20).toBe(3);
    expect(totalB20 - truckB20 - clientB20).toBe(77); // Galpón unchanged!
  });
});

describe("deleteClientGuard & deleteClientMutation", () => {
  it("blocks deleting a client with pending debt even when they have no containers", () => {
    const mutate = vi.fn();
    const client = {
      id: "cliente-deudor",
      nombre: "Juan Pérez",
      deudaAcumulada: 4500,
      envasesPermanentes: { b20: 0, b12: 0, sifon: 0 },
      envasesExtra: { b20: 0, b12: 0, sifon: 0 },
    };
    const guard = deleteClientGuard(client);
    expect(guard.canDelete).toBe(false);
    expect(guard.hasDebt).toBe(true);
    expect(guard.debt).toBe(4500);
    expect(guard.hasContainers).toBe(false);

    const result = deleteClientMutation({
      state: { clientes: [client] },
      clientId: client.id,
      mutate,
    });
    expect(result.ok).toBe(false);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("blocks deleting a client with containers and allows deleting when both debt and containers are zero", () => {
    const mutate = vi.fn();
    const withContainers = {
      id: "c1",
      nombre: "Con envases",
      deudaAcumulada: 0,
      envasesPermanentes: { b20: 2, b12: 0, sifon: 0 },
      envasesExtra: { b20: 0, b12: 0, sifon: 1 },
    };
    const cleanClient = {
      id: "c2",
      nombre: "Al día",
      deudaAcumulada: 0,
      envasesPermanentes: { b20: 0, b12: 0, sifon: 0 },
      envasesExtra: { b20: 0, b12: 0, sifon: 0 },
    };

    expect(deleteClientGuard(withContainers)).toMatchObject({
      canDelete: false,
      hasContainers: true,
      hasDebt: false,
    });
    expect(
      deleteClientMutation({
        state: { clientes: [withContainers, cleanClient] },
        clientId: "c1",
        mutate,
      }).ok
    ).toBe(false);

    expect(
      deleteClientMutation({
        state: { clientes: [withContainers, cleanClient] },
        clientId: "c2",
        mutate,
      })
    ).toEqual({ ok: true });
    expect(mutate.mock.calls[0][0].clientes).toEqual([withContainers]);
  });
});

describe("deleteDriverGuard & deleteDriverMutation", () => {
  it("blocks deleting a driver who still has stock loaded in their truck", () => {
    const mutate = vi.fn();
    const state = {
      config: {
        repartidores: [
          { id: "rep-1", nombre: "Nico" },
          { id: "rep-2", nombre: "Santi" },
        ],
      },
      stock: [{ id: "rep-1", b20: 12, b12: 0, sifon: 4, esqueletos: 0 }],
      clientes: [],
    };

    const guard = deleteDriverGuard({
      driverId: "rep-1",
      stock: state.stock,
      clients: state.clientes,
      drivers: state.config.repartidores,
    });
    expect(guard.canDelete).toBe(false);
    expect(guard.hasTruckStock).toBe(true);
    expect(guard.truckStock).toEqual({ b20: 12, b12: 0, sifon: 4, esqueletos: 0 });

    const result = deleteDriverMutation({
      state,
      driverId: "rep-1",
      mutate,
    });
    expect(result.ok).toBe(false);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("requires reassigning clients when other drivers exist and reassigns them on delete", () => {
    const mutate = vi.fn();
    const state = {
      config: {
        repartidores: [
          { id: "rep-1", nombre: "Nico" },
          { id: "rep-2", nombre: "Santi" },
        ],
      },
      stock: [{ id: "rep-1", b20: 0, b12: 0, sifon: 0, esqueletos: 0 }],
      clientes: [
        { id: "c1", nombre: "Ana", repartidorId: "rep-1" },
        { id: "c2", nombre: "Luis", repartidorId: "rep-2" },
      ],
    };

    expect(
      deleteDriverMutation({
        state,
        driverId: "rep-1",
        reassignToDriverId: "",
        mutate,
      }).ok
    ).toBe(false);
    expect(mutate).not.toHaveBeenCalled();

    expect(
      deleteDriverMutation({
        state,
        driverId: "rep-1",
        reassignToDriverId: "rep-2",
        mutate,
      })
    ).toEqual({ ok: true });

    const next = mutate.mock.calls[0][0];
    expect(next.config.repartidores).toEqual([{ id: "rep-2", nombre: "Santi" }]);
    expect(next.stock).toEqual([]);
    expect(next.clientes).toEqual([
      { id: "c1", nombre: "Ana", repartidorId: "rep-2" },
      { id: "c2", nombre: "Luis", repartidorId: "rep-2" },
    ]);
  });

  it("blocks deleting a driver when only esqueletos are in the truck, and allows deleting the last driver with 0 stock by clearing client assignment", () => {
    const mutate = vi.fn();
    const withEsqueletos = {
      config: { repartidores: [{ id: "rep-1", nombre: "Nico" }] },
      stock: [{ id: "rep-1", b20: 0, b12: 0, sifon: 0, esqueletos: 3 }],
      clientes: [{ id: "c1", nombre: "Ana", repartidorId: "rep-1" }],
    };

    expect(
      deleteDriverMutation({
        state: withEsqueletos,
        driverId: "rep-1",
        mutate,
      }).ok
    ).toBe(false);

    const lastDriverZeroStock = {
      config: { repartidores: [{ id: "rep-1", nombre: "Nico" }] },
      stock: [{ id: "rep-1", b20: 0, b12: 0, sifon: 0, esqueletos: 0 }],
      clientes: [{ id: "c1", nombre: "Ana", repartidorId: "rep-1" }],
    };

    expect(
      deleteDriverMutation({
        state: lastDriverZeroStock,
        driverId: "rep-1",
        mutate,
      })
    ).toEqual({ ok: true });
    expect(mutate.mock.calls[0][0].clientes[0].repartidorId).toBe("");
  });
});

describe("totalStreetDebt", () => {
  it("reports zero Plata en la calle after a fiado replacement", () => {
    expect(totalStreetDebt([{ id: "cliente-1", deudaAcumulada: 0 }])).toBe(0);
  });

  it("adds debt across clients", () => {
    expect(totalStreetDebt([{ deudaAcumulada: 500 }, { deudaAcumulada: 1000 }])).toBe(1500);
  });
});

describe("saveVisitAtomically", () => {
  const visit = {
    id: "visita-1",
    clienteId: "cliente-1",
    repartidorId: "repartidor-1",
    ajusteDeudaManual: 0,
    deudaCobrada: 0,
    deudaGenerada: 20,
    extrasPrestados: { b20: 1 },
    extrasRetirados: {},
    permanentesRetirados: {},
  };

  it("writes the visit, client, and enabled stock in one transaction", async () => {
    const refs = { client: { id: "client" }, visit: { id: "visit" }, stock: { id: "stock" } };
    const writes = [];
    const transaction = {
      get: async (ref) => {
        if (ref === refs.client) return { exists: () => true, data: () => ({ id: "cliente-1", deudaAcumulada: 100 }) };
        if (ref === refs.visit) return { exists: () => false };
        return { exists: () => true, data: () => ({ id: "repartidor-1", b20: 10 }) };
      },
      set: (ref, value) => writes.push([ref, value]),
    };

    const result = await saveVisitAtomically({
      runTransaction: async (_db, callback) => callback(transaction),
      db: {},
      refs,
      stockActive: true,
      visit,
    });

    expect(result).toEqual({ ok: true });
    expect(writes).toHaveLength(3);
    expect(writes).toContainEqual([refs.visit, visit]);
    expect(writes).toContainEqual([refs.client, expect.objectContaining({ deudaAcumulada: 120 })]);
    expect(writes).toContainEqual([refs.stock, expect.objectContaining({ b20: 9 })]);
  });

  it("reports a transaction failure without reporting a save", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await saveVisitAtomically({
      runTransaction: async () => {
        throw new Error("unavailable");
      },
      db: {},
      refs: {},
      stockActive: true,
      visit,
    });
    errorSpy.mockRestore();

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/No se pudo guardar/i);
  });

  it("persists the corrected debt when fiado is replaced by a Mercado Pago debt payment", async () => {
    const refs = { client: { id: "client" }, visit: { id: "visit" } };
    const writes = [];
    const transaction = {
      get: async (ref) => {
        if (ref === refs.client) {
          return { exists: () => true, data: () => ({ id: "cliente-1", deudaAcumulada: 1500 }) };
        }
        return { exists: () => true, data: () => ({ deudaGenerada: 500 }) };
      },
      set: (ref, value) => writes.push([ref, value]),
    };

    const result = await saveVisitAtomically({
      runTransaction: async (_db, callback) => callback(transaction),
      db: {},
      refs,
      stockActive: false,
      visit: { ...visit, deudaGenerada: 0, deudaCobrada: 1000, metodoDeuda: "mercadoPago" },
    });

    expect(result).toEqual({ ok: true });
    expect(writes).toContainEqual([refs.client, expect.objectContaining({ deudaAcumulada: 0 })]);
  });
});

describe("saveDeliveryVisit", () => {
  it("delegates a delivery save to the atomic path and returns its result", async () => {
    const refs = { client: { id: "client" }, visit: { id: "visit" } };
    const result = { ok: false, error: "unavailable" };
    const saveAtomically = vi.fn().mockResolvedValue(result);

    await expect(
      saveDeliveryVisit({
        saveAtomically,
        db: {},
        refs,
        stockActive: false,
        visit: { id: "visita-1" },
      })
    ).resolves.toEqual(result);

    expect(saveAtomically).toHaveBeenCalledWith({
      db: {},
      refs,
      stockActive: false,
      visit: { id: "visita-1" },
    });
  });
});

describe("submitVisit", () => {
  it("rejects an invalid sale without invoking persistence and returns inline feedback", async () => {
    const save = vi.fn();

    await expect(
      submitVisit({
        sale: {
          vendio: true,
          items: [{ tipo: "b20", cantidad: 0, precioUnitario: 5000 }],
          total: 0,
        },
        save,
      })
    ).resolves.toMatchObject({ ok: false, inlineError: expect.stringMatching(/cantidad.*total/i) });

    expect(save).not.toHaveBeenCalled();
  });

  it("keeps a failed save retryable with its returned feedback", async () => {
    const save = vi.fn().mockResolvedValue({ ok: false, error: "No se pudo confirmar la operación." });

    await expect(
      submitVisit({
        sale: { vendio: true, items: [{ tipo: "b20", cantidad: 1 }], total: 5000 },
        save,
      })
    ).resolves.toEqual({ ok: false, inlineError: "No se pudo confirmar la operación." });
  });

  it("makes a returned connection failure actionable", async () => {
    const save = vi.fn().mockResolvedValue({ ok: false, error: "offline" });

    await expect(
      submitVisit({
        sale: { vendio: true, items: [{ tipo: "b20", cantidad: 1 }], total: 5000 },
        save,
      })
    ).resolves.toMatchObject({
      ok: false,
      inlineError: expect.stringMatching(/conexi.n.*reintent/i),
    });
  });

  it("converts a thrown connection failure into actionable inline feedback", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Failed to fetch: offline"));
    const setPending = vi.fn();

    await expect(
      submitVisit({
        sale: { vendio: true, items: [{ tipo: "b20", cantidad: 1 }], total: 5000 },
        save,
        setPending,
      })
    ).resolves.toMatchObject({
      ok: false,
      inlineError: expect.stringMatching(/conexi.n.*reintent/i),
    });

    expect(setPending).toHaveBeenNthCalledWith(1, true);
    expect(setPending).toHaveBeenLastCalledWith(false);
  });

  it("accepts one x20 bidon sold fiado with a positive total and reaches the save callback", async () => {
    const result = { ok: true };
    const save = vi.fn().mockResolvedValue(result);

    await expect(
      submitVisit({
        sale: {
          vendio: true,
          items: [{ tipo: "b20", cantidad: 1, precioUnitario: 5000 }],
          total: 5000,
          metodoPago: "deuda",
        },
        save,
      })
    ).resolves.toEqual(result);

    expect(save).toHaveBeenCalledOnce();
  });
});
