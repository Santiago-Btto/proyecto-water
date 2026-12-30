import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminGate, ErrorBoundary, LoginGate, ProfileSelect, UpdateRequiredScreen } from "./App";
import AdminApp from "./components/AdminApp";
import RepartidorApp, { guardarClienteDeRepartidor } from "./components/RepartidorApp";
import ClienteForm from "./components/ClienteForm";
import ClienteHistorial from "./components/ClienteHistorial";
import RecuperarRepartidoresCard from "./components/RecuperarRepartidoresCard";
import VisitaSheet, { ClienteVisitaCard, construirVisitaParaGuardar } from "./components/VisitaSheet";
import { DEFAULT_CONFIG } from "./constants";
import { applyDeliveryVisitMutation, submitVisit } from "./operationalIntegrity";
import { dismissRecoveryNotice, getRecoverySignature } from "./driverRecovery";
import { hoyISO } from "./utils/formatters";

function daysAgoISO(days) {
  const [y, m, d] = hoyISO().split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return dt.toISOString().slice(0, 10);
}

function createFixtureDb() {
  const rep = { id: "rep-1", nombre: "Marcos" };
  const clientOld = {
    id: "cli-1",
    nombre: "María Gómez",
    direccion: "San Martín 120",
    departamento: "Godoy Cruz",
    telefono: "2615551111",
    repartidorId: "rep-1",
    diasVisita: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
    ordenPorDia: {
      Lunes: 1,
      Martes: 1,
      Miércoles: 1,
      Jueves: 1,
      Viernes: 1,
      Sábado: 1,
      Domingo: 1,
    },
    deudaAcumulada: 4500,
    envasesPermanentes: { b20: 2, b12: 0, sifon: 0 },
    envasesExtra: { b20: 1, b12: 0, sifon: 0 },
    creadoEl: daysAgoISO(40),
  };

  const clientInactive = {
    id: "cli-2",
    nombre: "Carlos Dormido",
    direccion: "Belgrano 450",
    departamento: "Ciudad",
    telefono: "2614442222",
    repartidorId: "rep-1",
    diasVisita: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
    ordenPorDia: {
      Lunes: 2,
      Martes: 2,
      Miércoles: 2,
      Jueves: 2,
      Viernes: 2,
      Sábado: 2,
      Domingo: 2,
    },
    deudaAcumulada: 0,
    envasesPermanentes: { b20: 1, b12: 0, sifon: 0 },
    envasesExtra: { b20: 0, b12: 0, sifon: 0 },
    creadoEl: daysAgoISO(60),
  };

  const visitas = [
    {
      id: "vis-1",
      fecha: daysAgoISO(7),
      timestamp: 1000,
      clienteId: "cli-1",
      repartidorId: "rep-1",
      vendio: true,
      items: [{ tipo: "b20", cantidad: 2, precioUnitario: 3500 }],
      total: 7000,
      metodoPago: "deuda",
      deudaGenerada: 7000,
      deudaCobrada: 0,
      extrasPrestados: { b20: 1, b12: 0, sifon: 0 },
      pagos: { efectivo: 0, mercadopago: 0 },
      notas: "",
    },
    {
      id: "vis-2",
      fecha: daysAgoISO(22),
      timestamp: 500,
      clienteId: "cli-2",
      repartidorId: "rep-1",
      vendio: true,
      items: [{ tipo: "b20", cantidad: 1, precioUnitario: 3500 }],
      total: 3500,
      metodoPago: "efectivo",
      deudaGenerada: 0,
      deudaCobrada: 0,
      pagos: { efectivo: 3500, mercadopago: 0 },
      notas: "",
    },
  ];

  const config = {
    ...DEFAULT_CONFIG,
    repartidores: [rep],
    precios: {
      b20: 3500,
      b12: 2600,
      sifon: 1200,
      jugo: 2000,
      jugo5: 4000,
      dispenserNatural: 18000,
    },
    stockActivo: true,
    stockTotal: { b20: 40, b12: 20, sifon: 60, esqueletos: 10 },
  };

  return {
    clientes: [clientOld, clientInactive],
    visitas,
    gastos: [],
    stock: [{ id: "rep-1", b20: 10, b12: 5, sifon: 12 }],
    promotions: [],
    subscriptions: [],
    config,
  };
}

describe("SSR renderizado de componentes modulares e insights (main)", () => {
  it("renderiza pantallas de acceso y selector de perfil", () => {
    const db = createFixtureDb();
    const loginHtml = renderToStaticMarkup(<LoginGate onLogin={async () => ({ ok: true })} />);
    expect(loginHtml).toContain("Reparto de Agua");

    const pickerHtml = renderToStaticMarkup(
      <ProfileSelect
        config={db.config}
        onPickAdmin={() => {}}
        onPickRepartidor={() => {}}
        onSignOut={() => {}}
      />
    );
    expect(pickerHtml).toContain("Marcos");
    expect(pickerHtml).toContain("Administrador");

    const gateHtml = renderToStaticMarkup(
      <AdminGate config={db.config} onUnlock={() => {}} onBack={() => {}} onSetPin={() => {}} />
    );
    expect(gateHtml).toContain("Creá un PIN");
  });

  it("renderiza ClienteForm con aviso no bloqueante de posible duplicado", () => {
    const db = createFixtureDb();
    const html = renderToStaticMarkup(
      <ClienteForm
        initial={{ nombre: "María", direccion: "Otra", telefono: "2615551111" }}
        repartidores={db.config.repartidores}
        clientes={db.clientes}
        precios={db.config.precios}
        isAdmin
        onSave={() => {}}
        onCancel={() => {}}
      />
    );
    expect(html).toContain("Posible cliente duplicado");
    expect(html).toContain("María Gómez");
  });

  it("renderiza ClienteVisitaCard y VisitaSheet con último pedido, antigüedad y controles de orden", () => {
    const db = createFixtureDb();
    const cliente = db.clientes[0];
    const visitasCli = db.visitas.filter((v) => v.clienteId === cliente.id);

    const cardHtml = renderToStaticMarkup(
      <ClienteVisitaCard
        cliente={cliente}
        visitasCliente={visitasCli}
        modoOrden
        puedeSubir={false}
        puedeBajar
        onMoverArriba={() => {}}
        onMoverAbajo={() => {}}
        onClick={() => {}}
      />
    );
    expect(cardHtml).toContain("Último pedido:");
    expect(cardHtml).toContain("hace 7 días");
    expect(cardHtml).toContain("Subir a María Gómez");
    expect(cardHtml).toContain("Bajar a María Gómez");

    const sheetHtml = renderToStaticMarkup(
      <VisitaSheet
        cliente={cliente}
        precios={db.config.precios}
        stockActivo={db.config.stockActivo}
        stockRepartidor={{ b20: 10, b12: 5, sifon: 12 }}
        historialVisitas={visitasCli}
        subscriptions={db.subscriptions}
        onClose={() => {}}
        onGuardar={() => ({ ok: true })}
      />
    );
    expect(sheetHtml).toContain("Repetir");
    expect(sheetHtml).toContain("Saldo pendiente");
    expect(sheetHtml).toContain("hace 7 días");
    expect(sheetHtml).toContain("Deuda anterior");
    expect(sheetHtml).toContain('inputMode="numeric"');
    expect(sheetHtml).toContain('pattern="[0-9]*"');
    expect(sheetHtml).toContain('aria-label="Sifón"');
  });

  it("renderiza ClienteHistorial, todas las pestañas de AdminApp y vistas de RepartidorApp", () => {
    const db = createFixtureDb();
    db.stock = [{ id: "rep-1", b20: 10, b12: 5, sifon: 12, esqueletos: 1 }];
    const histHtml = renderToStaticMarkup(
      <ClienteHistorial
        cliente={db.clientes[0]}
        db={db}
        onBack={() => {}}
        onEditar={() => {}}
      />
    );
    expect(histHtml).toContain("María Gómez");
    expect(histHtml).toContain("hace 7 días");

    const boundaryHtml = renderToStaticMarkup(
      <ErrorBoundary onReset={() => {}}>
        <div>Contenido seguro</div>
      </ErrorBoundary>
    );
    expect(boundaryHtml).toContain("Contenido seguro");

    const updateHtml = renderToStaticMarkup(
      <UpdateRequiredScreen
        currentVersion="1.0.18"
        targetVersion="1.0.19"
        offline={false}
        updating={false}
        onUpdate={() => {}}
      />
    );
    expect(updateHtml).toContain("Actualización obligatoria");
    expect(updateHtml).toContain("1.0.19");
    expect(updateHtml).toContain("Actualizar ahora");

    const dbSinRep = {
      ...db,
      stock: [{ id: "rep-1", b20: 8, b12: 2, sifon: 5, esqueletos: 1 }],
      config: { ...DEFAULT_CONFIG, repartidores: [] },
    };
    const recHtml = renderToStaticMarkup(
      <RecuperarRepartidoresCard
        db={dbSinRep}
        mutate={() => {}}
        defaultDriverName="Marcos"
      />
    );
    expect(recHtml).toContain("Recuperación de perfiles y ajustes");
    expect(recHtml).toContain("Marcos");
    expect(recHtml).toContain("Restaurar estos precios");
    expect(recHtml).toContain("Activar stock");
    expect(recHtml).toContain("Quitar este aviso");

    const sig = getRecoverySignature({
      orphanIds: ["rep-1"],
      needsPrices: true,
      needsStock: true,
    });
    const recDismissedHtml = renderToStaticMarkup(
      <RecuperarRepartidoresCard
        db={{
          ...dbSinRep,
          config: dismissRecoveryNotice({
            config: dbSinRep.config,
            signature: sig,
          }),
        }}
        mutate={() => {}}
        defaultDriverName="Marcos"
      />
    );
    expect(recDismissedHtml).toBe("");

    const adminTabs = [
      { tab: "inicio", text: "Plata en la calle" },
      { tab: "estadisticas", text: "Estadísticas" },
      { tab: "clientes", text: "María Gómez" },
      { tab: "historial", text: "Movimientos de envases" },
      { tab: "stock", text: "Stock" },
      { tab: "gastos", text: "Gastos" },
      { tab: "suscripciones", text: "Promociones de máquina F/C" },
      { tab: "ajustes", text: "Ajustes" },
    ];
    for (const { tab, text } of adminTabs) {
      const html = renderToStaticMarkup(
        <AdminApp
          db={db}
          mutate={() => {}}
          onLogout={() => {}}
          offline={false}
          initialTab={tab}
        />
      );
      expect(html).toContain("Administrador");
      expect(html).toContain(text);
      if (tab === "ajustes") {
        expect(html).toContain("Tamaño de letra");
        expect(html).toContain("Normal");
        expect(html).toContain("Grande");
        expect(html).toContain("Muy grande");
      }
    }

    const repViews = [
      { vista: "inicio", text: "Empezar recorrido" },
      { vista: "clientes", text: "María Gómez" },
      { vista: "recorrido", text: "Volver a inicio" },
    ];
    for (const { vista, text } of repViews) {
      const repHtml = renderToStaticMarkup(
        <RepartidorApp
          db={db}
          mutate={() => {}}
          repartidor={db.config.repartidores[0]}
          onLogout={() => {}}
          offline={false}
          initialVista={vista}
        />
      );
      expect(repHtml).toContain("Marcos");
      expect(repHtml).toContain(text);
    }

    let savedDb = null;
    const saveRes = guardarClienteDeRepartidor({
      db,
      mutate: (next) => {
        savedDb = next;
      },
      repartidorId: "rep-1",
      formData: {
        nombre: "Nuevo Cliente Smoke",
        direccion: "Mitre 100",
        diasVisita: ["Lunes"],
      },
    });
    expect(saveRes.ok).toBe(true);
    expect(savedDb.clientes.some((c) => c.nombre === "Nuevo Cliente Smoke")).toBe(true);
  });

  it("construye y guarda visitas con venta, fiado/cobro, no-venta y valida stock o retiros", async () => {
    const db = createFixtureDb();
    db.stock = [{ id: "rep-1", b20: 10, b12: 5, sifon: 12 }];
    const cliente = db.clientes[0];

    const construida = construirVisitaParaGuardar({
      cliente,
      items: [{ tipo: "b20", cantidad: 2, precioUnitario: 3500 }],
      extrasPrestados: { b20: 1, b12: 0, sifon: 0 },
      extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
      permanentes: cliente.envasesPermanentes,
      saldoActual: cliente.envasesExtra,
      stockActivo: true,
      stockRepartidor: db.stock[0],
      registraVenta: true,
      quotaPreview: { excess: 2, attribution: null },
      totalVentaNormal: 7000,
      metodoPagoFinal: "efectivo",
      pagadoFinal: 7000,
      deudaCobradaPrevista: 4500,
      deudaGeneradaPrevista: 0,
      saldoBaseEditado: 4500,
      deudaBase: 4500,
      cobrarDeuda: true,
      montoDeuda: 4500,
      metodoDeuda: "efectivo",
      nuevoId: "vis-nueva",
      fechaHoy: "2026-10-21",
      diaHoy: "Miércoles",
      now: 2000,
    });
    expect(construida.ok).toBe(true);
    expect(construida.visita.total).toBe(7000);
    expect(construida.visita.pagos).toEqual({ efectivo: 11500 });

    let nextDb = null;
    const submitRes = await submitVisit({
      sale: {
        vendio: true,
        items: construida.visita.items,
        total: construida.visita.total,
        subscriptionAttribution: null,
        freeProductKeys: [],
      },
      save: () =>
        applyDeliveryVisitMutation({
          state: db,
          visit: construida.visita,
          mutate: (updated) => {
            nextDb = updated;
          },
        }),
    });
    expect(submitRes.ok).toBe(true);
    expect(nextDb.visitas.some((v) => v.id === "vis-nueva")).toBe(true);
    expect(nextDb.clientes.find((c) => c.id === cliente.id).deudaAcumulada).toBe(0);
    expect(nextDb.stock[0].b20).toBe(9);

    const noVenta = construirVisitaParaGuardar({
      cliente,
      items: [],
      permanentes: cliente.envasesPermanentes,
      saldoActual: cliente.envasesExtra,
      stockActivo: true,
      stockRepartidor: db.stock[0],
      registraVenta: false,
      saldoBaseEditado: 4500,
      deudaBase: 4500,
      notas: "Volver más tarde",
      nuevoId: "vis-noventa",
    });
    expect(noVenta.ok).toBe(true);
    const submitNoVenta = await submitVisit({
      sale: { vendio: false, items: [], total: 0 },
      save: () => ({ ok: true }),
    });
    expect(submitNoVenta.ok).toBe(true);

    const sinStock = construirVisitaParaGuardar({
      cliente,
      extrasPrestados: { b20: 99, b12: 0, sifon: 0 },
      permanentes: cliente.envasesPermanentes,
      saldoActual: cliente.envasesExtra,
      stockActivo: true,
      stockRepartidor: db.stock[0],
      registraVenta: false,
    });
    expect(sinStock.ok).toBe(false);
    expect(sinStock.error).toContain("No hay suficientes Bidón 20L");

    const retiroExcesivo = construirVisitaParaGuardar({
      cliente,
      extrasRetirados: { b20: 10, b12: 0, sifon: 0 },
      permanentes: cliente.envasesPermanentes,
      saldoActual: cliente.envasesExtra,
      stockActivo: false,
      registraVenta: false,
    });
    expect(retiroExcesivo.ok).toBe(false);
    expect(retiroExcesivo.error).toContain("No podés retirar 10");

    const ventaVacia = await submitVisit({
      sale: { vendio: true, items: [], total: 0 },
      save: () => ({ ok: true }),
    });
    expect(ventaVacia.ok).toBe(false);
    expect(ventaVacia.inlineError).toContain("necesita al menos un producto");
  });
});
