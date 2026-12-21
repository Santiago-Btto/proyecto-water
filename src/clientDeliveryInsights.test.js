import { describe, expect, it } from "vitest";
import {
  diffDaysISO,
  getClientDebtAging,
  getClientExtraContainersAging,
  getInactiveClients,
  getLastClientOrder,
} from "./clientDeliveryInsights";

const CATALOGO = [
  { key: "b20", label: "Bidón 20L", corto: "20L" },
  { key: "b12", label: "Bidón 12L", corto: "12L" },
  { key: "sifon", label: "Sifón", corto: "Sifón" },
  { key: "jugo", label: "Jugo", corto: "Jugo" },
];

describe("clientDeliveryInsights", () => {
  it("computes UTC date diffs safely", () => {
    expect(diffDaysISO("2026-12-01", "2026-12-21")).toBe(20);
    expect(diffDaysISO("2026-12-21", "2026-12-19")).toBe(0);
    expect(diffDaysISO("invalid", "2026-12-21")).toBeNull();
  });

  it("extracts last delivered order skipping no-sale visits and combining abono + excess", () => {
    const visitas = [
      {
        id: "v1",
        clienteId: "c1",
        fecha: "2026-12-07",
        timestamp: 100,
        vendio: true,
        items: [{ tipo: "b20", cantidad: 1 }],
        metodoPago: "efectivo",
      },
      {
        id: "v2",
        clienteId: "c1",
        fecha: "2026-12-14",
        timestamp: 200,
        vendio: true,
        items: [
          { tipo: "b20", cantidad: 1 },
          { tipo: "sifon", cantidad: 2 },
        ],
        subscriptionAttribution: { productoKey: "b20", cantidadX20: 2 },
        metodoPago: "mercadopago",
      },
      {
        id: "v3",
        clienteId: "c1",
        fecha: "2026-12-21",
        timestamp: 300,
        vendio: false,
        notas: "No estaba",
      },
    ];

    const last = getLastClientOrder(visitas, CATALOGO);
    expect(last).toMatchObject({
      visitId: "v2",
      fecha: "2026-12-14",
      quantitiesByKey: { b20: 3, sifon: 2 },
      metodoPago: "mercadopago",
      paymentLabel: "Mercado Pago",
    });
    expect(last.summaryText).toContain("2× 20L (Abono)");
    expect(last.summaryText).toContain("2× Sifón");
    expect(last.summaryText).toContain("Mercado Pago");

    const excludingV2 = getLastClientOrder(visitas, CATALOGO, {
      excludeVisitId: "v2",
    });
    expect(excludingV2.visitId).toBe("v1");
  });

  it("calculates debt aging accurately across partial payments", () => {
    const cliente = { id: "c1", deudaAcumulada: 3000 };
    const visitas = [
      { id: "v1", clienteId: "c1", fecha: "2026-11-10", timestamp: 100, deudaGenerada: 4000 },
      { id: "v2", clienteId: "c1", fecha: "2026-12-01", timestamp: 200, deudaGenerada: 2000 },
      { id: "v3", clienteId: "c1", fecha: "2026-12-15", timestamp: 300, deudaGenerada: 1000 },
    ];

    // Total debt = 3000 => covered by v3 (1000) + v2 (2000) => oldest unpaid is 2026-12-01 (20 days)
    const aging = getClientDebtAging(cliente, visitas, "2026-12-21");
    expect(aging).toEqual({
      sinceISO: "2026-12-01",
      days: 20,
      label: "hace 20 días",
    });

    expect(getClientDebtAging({ id: "c1", deudaAcumulada: 0 }, visitas, "2026-12-21")).toBeNull();
  });

  it("calculates extra container loan aging accurately", () => {
    const cliente = {
      id: "c1",
      envasesExtra: { b20: 1, b12: 0, sifon: 2 },
    };
    const visitas = [
      {
        id: "v1",
        clienteId: "c1",
        fecha: "2026-12-05",
        timestamp: 100,
        extrasPrestados: { b20: 2, sifon: 0 },
      },
      {
        id: "v2",
        clienteId: "c1",
        fecha: "2026-12-18",
        timestamp: 200,
        extrasPrestados: { b20: 0, sifon: 2 },
      },
    ];

    const aging = getClientExtraContainersAging(
      cliente,
      visitas,
      ["b20", "b12", "sifon"],
      "2026-12-21"
    );
    expect(aging).toEqual({
      sinceISO: "2026-12-05",
      days: 16,
      label: "hace 16 días",
    });
  });

  it("identifies inactive clients by days since last purchase or 3+ consecutive misses", () => {
    const clientes = [
      { id: "c1", nombre: "Dormido 25d", repartidorId: "r1", diasVisita: ["Lunes"], creadoEl: "2026-10-01" },
      { id: "c2", nombre: "Activo reciente", repartidorId: "r1", diasVisita: ["Lunes"], creadoEl: "2026-10-01" },
      { id: "c3", nombre: "Nuevo de ayer", repartidorId: "r1", diasVisita: ["Lunes"], creadoEl: "2026-12-20" },
      { id: "c4", nombre: "Tres veces ausente", repartidorId: "r2", diasVisita: ["Martes"], creadoEl: "2026-12-10" },
    ];
    const visitas = [
      { id: "v1", clienteId: "c1", fecha: "2026-11-26", timestamp: 100, vendio: true },
      { id: "v2", clienteId: "c2", fecha: "2026-12-18", timestamp: 200, vendio: true },
      { id: "v3", clienteId: "c4", fecha: "2026-12-12", timestamp: 300, vendio: false, notas: "No estaba" },
      { id: "v4", clienteId: "c4", fecha: "2026-12-15", timestamp: 400, vendio: false, notas: "No estaba" },
      { id: "v5", clienteId: "c4", fecha: "2026-12-19", timestamp: 500, vendio: false, notas: "No quiso hoy" },
    ];

    const result = getInactiveClients({
      clientes,
      visitas,
      repartidores: [
        { id: "r1", nombre: "Marcos" },
        { id: "r2", nombre: "Lucas" },
      ],
      todayISO: "2026-12-21",
      minDaysInactive: 15,
    });

    expect(result.count).toBe(2);
    expect(result.items.map((item) => item.cliente.id)).toEqual(["c1", "c4"]);
    expect(result.items[0].daysWithoutPurchase).toBe(25);
    expect(result.items[1].consecutiveNoSaleVisits).toBe(3);
    expect(result.items[1].lastNoSaleNote).toBe("No quiso hoy");
  });
});
