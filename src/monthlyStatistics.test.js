import { describe, expect, it } from "vitest";
import {
  buildMonthlyStatsPrintableHtml,
  computeComparisonDelta,
  computeMonthlyStatistics,
  formatMonthLabel,
  getNewClientsForDate,
  getPreviousMonthPeriod,
} from "./monthlyStatistics";
import { calcularResumenBultosVendidos } from "./sodaBulkCalculation";

const PRODUCTOS = [
  { key: "b20", label: "Bidón 20L", corto: "20L", retornable: true },
  { key: "b12", label: "Bidón 12L", corto: "12L", retornable: true },
  { key: "sifon", label: "Sifón", corto: "Sifón", retornable: true },
  { key: "jugo", label: "Jugo", corto: "Jugo", retornable: false },
];

describe("monthly period helpers", () => {
  it("computes the previous month period across year boundaries", () => {
    expect(getPreviousMonthPeriod("2026-11")).toBe("2026-10");
    expect(getPreviousMonthPeriod("2026-01")).toBe("2025-12");
  });

  it("formats month labels in Spanish", () => {
    expect(formatMonthLabel("2026-11")).toBe("Noviembre 2026");
    expect(formatMonthLabel("2026-01")).toBe("Enero 2026");
  });

  it("computes comparison deltas accurately for positive, negative, and zero baselines", () => {
    expect(computeComparisonDelta(120, 100)).toEqual({
      actual: 120,
      anterior: 100,
      diferencia: 20,
      porcentaje: 20,
    });
    expect(computeComparisonDelta(80, 100)).toEqual({
      actual: 80,
      anterior: 100,
      diferencia: -20,
      porcentaje: -20,
    });
    expect(computeComparisonDelta(50, 0)).toEqual({
      actual: 50,
      anterior: 0,
      diferencia: 50,
      porcentaje: 100,
    });
    expect(computeComparisonDelta(0, 0)).toEqual({
      actual: 0,
      anterior: 0,
      diferencia: 0,
      porcentaje: 0,
    });
  });
});

describe("getNewClientsForDate", () => {
  it("returns clients created on the requested ISO date with driver names", () => {
    const clientes = [
      {
        id: "c1",
        nombre: "Familia Pérez",
        direccion: "Mitre 120",
        departamento: "Godoy Cruz",
        telefono: "2615551111",
        repartidorId: "r1",
        diasVisita: ["Martes", "Viernes"],
        creadoEl: "2026-11-10",
      },
      {
        id: "c2",
        nombre: "Kiosco Sol",
        direccion: "Las Heras 50",
        repartidorId: "r-missing",
        diasVisita: ["Martes"],
        creadoEl: "2026-11-10",
      },
      {
        id: "c3",
        nombre: "Otro día",
        direccion: "Colón 300",
        repartidorId: "r1",
        diasVisita: ["Lunes"],
        creadoEl: "2026-11-09",
      },
    ];
    const repartidores = [{ id: "r1", nombre: "Lucas" }];

    const result = getNewClientsForDate(clientes, "2026-11-10", repartidores);

    expect(result.fecha).toBe("2026-11-10");
    expect(result.count).toBe(2);
    expect(result.items).toEqual([
      {
        id: "c1",
        nombre: "Familia Pérez",
        direccion: "Mitre 120",
        departamento: "Godoy Cruz",
        telefono: "2615551111",
        repartidorNombre: "Lucas",
        diasVisita: ["Martes", "Viernes"],
      },
      {
        id: "c2",
        nombre: "Kiosco Sol",
        direccion: "Las Heras 50",
        departamento: "",
        telefono: "",
        repartidorNombre: "Sin repartidor",
        diasVisita: ["Martes"],
      },
    ]);
  });

  it("returns empty summary when no clients were created on that date", () => {
    expect(getNewClientsForDate([], "2026-11-10", [])).toEqual({
      fecha: "2026-11-10",
      count: 0,
      items: [],
    });
  });
});

describe("computeMonthlyStatistics", () => {
  const repartidores = [
    { id: "r1", nombre: "Lucas" },
    { id: "r2", nombre: "Martín" },
  ];

  const clientes = [
    { id: "c1", nombre: "Ana", deudaAcumulada: 1500, creadoEl: "2026-11-05" },
    { id: "c2", nombre: "Beto", deudaAcumulada: 500, creadoEl: "2026-11-18" },
    { id: "c3", nombre: "Carla", deudaAcumulada: 0, creadoEl: "2026-10-12" },
  ];

  const visitas = [
    // November 2026
    {
      id: "v1",
      fecha: "2026-11-03",
      repartidorId: "r1",
      clienteId: "c1",
      vendio: true,
      total: 10000,
      pagos: { efectivo: 6000, mercadopago: 4000 },
      deudaGenerada: 0,
      deudaCobrada: 500,
      items: [
        { tipo: "b20", cantidad: 2, precioUnitario: 3500 },
        { tipo: "sifon", cantidad: 6, precioUnitario: 500 },
      ],
    },
    {
      id: "v2",
      fecha: "2026-11-03",
      repartidorId: "r2",
      clienteId: "c2",
      vendio: true,
      total: 5000,
      pagos: { efectivo: 0, mercadopago: 2000 },
      deudaGenerada: 3000,
      deudaCobrada: 0,
      items: [{ tipo: "b12", cantidad: 2, precioUnitario: 2500 }],
      subscriptionAttribution: { cantidadX20: 1 },
    },
    {
      id: "v3",
      fecha: "2026-11-15",
      repartidorId: "r1",
      clienteId: "c3",
      vendio: false,
      total: 0,
      pagos: { efectivo: 0, mercadopago: 0 },
      deudaGenerada: 0,
      deudaCobrada: 0,
      items: [],
    },
    // October 2026
    {
      id: "v4",
      fecha: "2026-10-10",
      repartidorId: "r1",
      clienteId: "c3",
      vendio: true,
      total: 10000,
      pagos: { efectivo: 5000, mercadopago: 5000 },
      deudaGenerada: 0,
      deudaCobrada: 0,
      items: [
        { tipo: "b20", cantidad: 2, precioUnitario: 3500 },
        { tipo: "sifon", cantidad: 3, precioUnitario: 1000 },
      ],
    },
  ];

  const gastos = [
    { id: "g1", fecha: "2026-11-04", categoria: "combustible", monto: 3000 },
    { id: "g2", fecha: "2026-11-20", categoria: "compras", monto: 1000 },
    { id: "g3", fecha: "2026-10-08", categoria: "combustible", monto: 2000 },
  ];

  const subscriptions = [
    {
      id: "s1",
      clienteId: "c2",
      reciboPago: { fecha: "2026-11-02T10:00:00Z", monto: 12000, metodo: "efectivo" },
    },
    {
      id: "s2",
      clienteId: "c3",
      reciboPago: { fecha: "2026-10-05", monto: 10000, metodo: "mercadopago" },
    },
  ];

  it("computes complete monthly metrics, daily series, driver breakdown, and comparisons", () => {
    const stats = computeMonthlyStatistics({
      period: "2026-11",
      visitas,
      gastos,
      clientes,
      subscriptions,
      repartidores,
      productos: PRODUCTOS,
    });

    expect(stats.period).toBe("2026-11");
    expect(stats.prevPeriod).toBe("2026-10");
    expect(stats.label).toBe("Noviembre 2026");
    expect(stats.prevLabel).toBe("Octubre 2026");

    expect(stats.facturado).toBe(15000);
    expect(stats.efectivo).toBe(6000);
    expect(stats.mercadopago).toBe(6000);
    expect(stats.fiadoGenerado).toBe(3000);
    expect(stats.deudaCobrada).toBe(500);
    expect(stats.gastosTotal).toBe(4000);
    expect(stats.balanceNeto).toBe(8000);

    expect(stats.visitasTotales).toBe(3);
    expect(stats.visitasConVenta).toBe(2);
    expect(stats.tasaConversion).toBe(66.7);
    expect(stats.ticketPromedio).toBe(7500);

    expect(stats.abonosCobrados).toBe(12000);
    expect(stats.abonosCantidadPagos).toBe(1);
    expect(stats.abonosBidonesEntregados).toBe(1);

    expect(stats.clientesNuevosMes).toBe(2);
    expect(stats.clientesTotales).toBe(3);
    expect(stats.deudaCalleActual).toBe(2000);

    // Default unit counting mode (1 unit = 1 bulto)
    expect(stats.bultosPorProducto).toEqual({ b20: 2, b12: 2, sifon: 6, jugo: 0 });
    expect(stats.totalBultos).toBe(10);

    expect(stats.gastosPorCategoria).toEqual([
      { categoria: "combustible", monto: 3000, porcentaje: 75, cantidad: 1 },
      { categoria: "compras", monto: 1000, porcentaje: 25, cantidad: 1 },
    ]);

    expect(stats.serieDiaria).toHaveLength(30);
    expect(stats.serieDiaria[2]).toEqual({
      dia: 3,
      fechaISO: "2026-11-03",
      facturado: 15000,
      efectivo: 6000,
      mercadopago: 6000,
      fiado: 3000,
      gastos: 0,
      visitasVenta: 2,
    });
    expect(stats.serieDiaria[3].gastos).toBe(3000);

    expect(stats.porRepartidor).toEqual([
      {
        id: "r1",
        nombre: "Lucas",
        facturado: 10000,
        efectivo: 6000,
        mercadopago: 4000,
        fiado: 0,
        deudaCobrada: 500,
        visitasVenta: 1,
        bultos: 8,
      },
      {
        id: "r2",
        nombre: "Martín",
        facturado: 5000,
        efectivo: 0,
        mercadopago: 2000,
        fiado: 3000,
        deudaCobrada: 0,
        visitasVenta: 1,
        bultos: 2,
      },
    ]);

    expect(stats.comparacion.facturado).toEqual({
      actual: 15000,
      anterior: 10000,
      diferencia: 5000,
      porcentaje: 50,
    });
    expect(stats.comparacion.totalBultos).toEqual({
      actual: 10,
      anterior: 5,
      diferencia: 5,
      porcentaje: 100,
    });
    expect(stats.comparacionBultos.sifon).toEqual({
      actual: 6,
      anterior: 3,
      diferencia: 3,
      porcentaje: 100,
    });
  });

  it("supports custom calcularBultosFn (e.g. Agua Lukas 6 sifones = 1 bulto)", () => {
    const stats = computeMonthlyStatistics({
      period: "2026-11",
      visitas,
      gastos,
      clientes,
      subscriptions,
      repartidores,
      productos: PRODUCTOS,
      calcularBultosFn: calcularResumenBultosVendidos,
    });

    // 2 b20 + 2 b12 + (6/6=1) sifon = 5 bultos in Nov; 2 b20 + (3/6=0.5) sifon = 2.5 in Oct
    expect(stats.bultosPorProducto).toEqual({ b20: 2, b12: 2, sifon: 1, jugo: 0 });
    expect(stats.totalBultos).toBe(5);
    expect(stats.comparacion.totalBultos).toEqual({
      actual: 5,
      anterior: 2.5,
      diferencia: 2.5,
      porcentaje: 100,
    });
    expect(stats.porRepartidor[0].bultos).toBe(3); // 2 b20 + 1 sifon bulto
  });

  it("handles leap-year and non-leap-year February lengths", () => {
    const feb2024 = computeMonthlyStatistics({ period: "2024-02" });
    const feb2026 = computeMonthlyStatistics({ period: "2026-02" });
    expect(feb2024.serieDiaria).toHaveLength(29);
    expect(feb2026.serieDiaria).toHaveLength(28);
  });

  it("excludes fiado generado from balanceNeto (efectivo + mercadopago - gastosTotal)", () => {
    const stats = computeMonthlyStatistics({
      period: "2026-11",
      visitas: [
        {
          id: "v-fiado",
          fecha: "2026-11-10",
          repartidorId: "r1",
          vendio: true,
          total: 25000,
          pagos: { efectivo: 5000, mercadopago: 3000 },
          deudaGenerada: 17000,
          items: [{ tipo: "b20", cantidad: 5, precioUnitario: 5000 }],
        },
      ],
      gastos: [{ id: "g1", fecha: "2026-11-11", categoria: "combustible", monto: 2000 }],
    });

    expect(stats.efectivo).toBe(5000);
    expect(stats.mercadopago).toBe(3000);
    expect(stats.fiadoGenerado).toBe(17000);
    expect(stats.gastosTotal).toBe(2000);
    expect(stats.balanceNeto).toBe(6000);

    const onlyFiado = computeMonthlyStatistics({
      period: "2026-11",
      visitas: [
        {
          id: "v-only-fiado",
          fecha: "2026-11-12",
          repartidorId: "r1",
          vendio: true,
          total: 10000,
          pagos: { efectivo: 0, mercadopago: 0 },
          deudaGenerada: 10000,
          items: [{ tipo: "b20", cantidad: 2, precioUnitario: 5000 }],
        },
        {
          id: "v-prev-fiado",
          fecha: "2026-10-12",
          repartidorId: "r1",
          vendio: true,
          total: 10000,
          pagos: { efectivo: 2000, mercadopago: 0 },
          deudaGenerada: 8000,
          items: [{ tipo: "b20", cantidad: 2, precioUnitario: 5000 }],
        },
      ],
      gastos: [{ id: "g1", fecha: "2026-11-12", categoria: "combustible", monto: 1500 }],
    });

    expect(onlyFiado.balanceNeto).toBe(-1500);
    expect(onlyFiado.anterior.balanceNeto).toBe(2000);
  });
});

describe("buildMonthlyStatsPrintableHtml", () => {
  it("renders a single-page A4 printable HTML report with SVG chart, tables, and print script", () => {
    const stats = computeMonthlyStatistics({
      period: "2026-11",
      visitas: [
        {
          id: "v1",
          fecha: "2026-11-03",
          repartidorId: "r1",
          vendio: true,
          total: 10000,
          pagos: { efectivo: 6000, mercadopago: 4000 },
          deudaGenerada: 0,
          items: [{ tipo: "b20", cantidad: 2, precioUnitario: 5000 }],
        },
      ],
      gastos: [{ id: "g1", fecha: "2026-11-04", categoria: "combustible", monto: 2000 }],
      clientes: [{ id: "c1", nombre: "Cliente <Uno>", deudaAcumulada: 1500, creadoEl: "2026-11-01" }],
      repartidores: [{ id: "r1", nombre: "Lucas & Co" }],
      productos: PRODUCTOS,
    });

    const html = buildMonthlyStatsPrintableHtml(stats, {
      businessName: "Agua Lukas",
      generatedAt: "02/12/2026",
    });

    expect(html).toContain("@page { size: A4 portrait; margin: 10mm; }");
    expect(html).toContain("print-color-adjust: exact");
    expect(html).toContain("Agua Lukas");
    expect(html).toContain("Noviembre 2026 vs. Octubre 2026");
    expect(html).toContain("02/12/2026");
    expect(html).toContain("<svg");
    expect(html).toContain("Productos vendidos (bultos)");
    expect(html).toContain("Rendimiento por repartidor");
    expect(html).toContain("Plata en la calle actual");
    expect(html).toContain("Abonos del mes");
    expect(html).toContain("Gastos por categoría");
    expect(html).toContain("window.print()");
    expect(html).toContain("no-print");
    expect(html).toContain("Lucas &amp; Co");
    expect(html).toContain("Efectivo + Mercado Pago - Gastos");
  });

  it("handles empty datasets cleanly without NaN or broken markup", () => {
    const emptyStats = computeMonthlyStatistics({
      period: "2026-12",
      visitas: [],
      gastos: [],
      clientes: [],
      subscriptions: [],
      repartidores: [],
      productos: PRODUCTOS,
    });

    expect(emptyStats.facturado).toBe(0);
    expect(emptyStats.tasaConversion).toBe(0);
    expect(emptyStats.ticketPromedio).toBe(0);
    expect(emptyStats.gastosPorCategoria).toEqual([]);
    expect(emptyStats.porRepartidor).toEqual([]);

    const html = buildMonthlyStatsPrintableHtml(emptyStats);
    expect(html).toContain("Reparto de Agua");
    expect(html).toContain("Sin repartidores configurados");
    expect(html).toContain("Sin gastos registrados en el mes");
    expect(html).not.toContain("NaN");
  });
});
