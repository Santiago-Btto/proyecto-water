import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminGate, ErrorBoundary, LoginGate, ProfileSelect, UpdateRequiredScreen } from "./App";
import AdminApp from "./components/AdminApp";
import RepartidorApp, { guardarClienteDeRepartidor } from "./components/RepartidorApp";
import ClienteForm from "./components/ClienteForm";
import ClienteHistorial from "./components/ClienteHistorial";
import VisitaSheet, { ClienteVisitaCard, construirVisitaParaGuardar } from "./components/VisitaSheet";
import { applyDeliveryVisitMutation, submitVisit } from "./operationalIntegrity";
import { collectBatchOperations } from "./firestorePersistence";
import AvisosRepartidoresCard from "./components/AvisosRepartidoresCard";
import RemitoFrioCalorSheet from "./components/RemitoFrioCalorSheet";
import AvisoAdminSheet from "./components/AvisoAdminSheet";
import RecuperarRepartidoresCard from "./components/RecuperarRepartidoresCard";
import { DEFAULT_CONFIG } from "./constants";
import { dismissRecoveryNotice, getRecoverySignature } from "./driverRecovery";
import { hoyISO } from "./utils/formatters";
import { getPendingClientAdminAlerts } from "./clientAdminAlerts";

function daysAgoISO(days) {
  const [y, m, d] = hoyISO().split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return dt.toISOString().slice(0, 10);
}

function createFixtureDb() {
  const rep = { id: "rep-1", nombre: "Lucas" };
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
    alertaAdmin: {
      activa: true,
      motivo: "datos_incorrectos",
      nota: "Cambió de timbre",
      repartidorId: "rep-1",
      repartidorNombre: "Lucas",
      creadaEl: daysAgoISO(1),
    },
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

describe("SSR renderizado de componentes modulares e insights", () => {
  it("renderiza pantallas de acceso y selector de perfil", () => {
    const db = createFixtureDb();
    const loginHtml = renderToStaticMarkup(<LoginGate onLogin={async () => ({ ok: true })} />);
    expect(loginHtml).toContain("Reparto de Agua");
    expect(loginHtml).toContain("Oeste Argentino");

    const pickerHtml = renderToStaticMarkup(
      <ProfileSelect
        config={db.config}
        alertasAdminCount={1}
        onPickAdmin={() => {}}
        onPickRepartidor={() => {}}
        onSignOut={() => {}}
      />
    );
    expect(pickerHtml).toContain("Oeste Argentino");
    expect(pickerHtml).toContain("Lucas");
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

  it("renderiza ClienteHistorial, Avisos, AvisoAdminSheet y RemitoFrioCalorSheet", () => {
    const db = createFixtureDb();
    const histHtml = renderToStaticMarkup(
      <ClienteHistorial
        cliente={db.clientes[0]}
        db={db}
        isAdmin
        onBack={() => {}}
        onEditar={() => {}}
      />
    );
    expect(histHtml).toContain("María Gómez");
    expect(histHtml).toContain("hace 7 días");

    const alertas = getPendingClientAdminAlerts(db.clientes, db.config.repartidores);
    const avisosHtml = renderToStaticMarkup(
      <AvisosRepartidoresCard alertas={alertas} onVerCliente={() => {}} onResolver={() => {}} />
    );
    expect(avisosHtml).toContain("Carlos Dormido");

    const sheetAvisoHtml = renderToStaticMarkup(
      <AvisoAdminSheet
        cliente={db.clientes[1]}
        onSubmit={() => ({ ok: true })}
        onClose={() => {}}
      />
    );
    expect(sheetAvisoHtml).toContain("Aviso al administrador");
    expect(sheetAvisoHtml).toContain("Actualizar aviso");

    const remitoHtml = renderToStaticMarkup(
      <RemitoFrioCalorSheet
        cliente={db.clientes[0]}
        subscription={null}
        repartidorNombre="Lucas"
        onClose={() => {}}
      />
    );
    expect(remitoHtml).toContain("Remito");
  });

  it("renderiza AdminApp y RepartidorApp completos sin errores de runtime ni imports faltantes", () => {
    const db = createFixtureDb();
    for (const tab of [
      "inicio",
      "estadisticas",
      "clientes",
      "historial",
      "stock",
      "gastos",
      "suscripciones",
      "ajustes",
    ]) {
      const html = renderToStaticMarkup(
        <AdminApp db={db} mutate={() => {}} onLogout={() => {}} offline={false} initialTab={tab} />
      );
      expect(html).toContain("Administrador");
      if (tab === "ajustes") {
        expect(html).toContain("Tamaño de letra");
        expect(html).toContain("Normal");
        expect(html).toContain("Grande");
        expect(html).toContain("Muy grande");
      }
    }

    for (const vista of ["inicio", "clientes", "recorrido"]) {
      const html = renderToStaticMarkup(
        <RepartidorApp
          db={db}
          mutate={() => {}}
          repartidor={db.config.repartidores[0]}
          onLogout={() => {}}
          offline={false}
          initialVista={vista}
        />
      );
      expect(html).toContain("Lucas");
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

  it("construye y guarda visitas completas sin bloquear ventas normales ni con envases rotos", async () => {
    const db = createFixtureDb();
    const cliente = db.clientes[0];

    const built = construirVisitaParaGuardar({
      cliente,
      stockActivo: db.config.stockActivo,
      stockRepartidor: { b20: 10, b12: 5, sifon: 12 },
      saldoActual: cliente.envasesExtra,
      permanentes: cliente.envasesPermanentes,
      extrasPrestados: { b20: 0, b12: 0, sifon: 0 },
      extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
      envasesRotos: { b20: 1, b12: 0, sifon: 0 },
      tieneEnvasesRotos: true,
      montoEnvasesRotos: 5000,
      saldoBaseEditado: cliente.deudaAcumulada,
      deudaBase: cliente.deudaAcumulada,
      vendio: true,
      registraVenta: true,
      items: [{ tipo: "b20", cantidad: 2, precioUnitario: 3500 }],
      quotaPreview: { excess: 2 },
      importeVentaHoy: 12000,
      metodoPagoFinal: "efectivo",
      pagadoFinal: 12000,
      notas: "Todo ok",
    });

    expect(built.ok).toBe(true);
    expect(built.visita.extrasRotos.b20).toBe(1);
    expect(built.visita.permanentesRotos.b20).toBe(0);

    let nextState = null;
    const submitRes = await submitVisit({
      sale: {
        vendio: built.visita.vendio,
        items: built.visita.items,
        total: built.visita.total,
        envasesRotos: built.visita.envasesRotos,
        montoEnvasesRotos: built.visita.montoEnvasesRotos,
        subscriptionAttribution: built.visita.subscriptionAttribution,
        freeProductKeys: [],
      },
      save: () =>
        applyDeliveryVisitMutation({
          state: db,
          visit: built.visita,
          mutate: (updated) => {
            nextState = updated;
          },
        }),
    });

    expect(submitRes.ok).toBe(true);
    expect(nextState.visitas.some((v) => v.id === built.visita.id)).toBe(true);
    const ops = collectBatchOperations(db, nextState);
    expect(ops.some((op) => op.collectionKey === "visitas" && op.id === built.visita.id)).toBe(true);
    expect(ops.some((op) => op.collectionKey === "clientes" && op.id === cliente.id)).toBe(true);
  });

  it("bloquea el guardado cuando intenta prestar más envases que los disponibles en camioneta", () => {
    const db = createFixtureDb();
    const cliente = db.clientes[0];
    const blocked = construirVisitaParaGuardar({
      cliente,
      stockActivo: true,
      stockRepartidor: { b20: 1, b12: 0, sifon: 0 },
      saldoActual: cliente.envasesExtra,
      permanentes: cliente.envasesPermanentes,
      extrasPrestados: { b20: 3, b12: 0, sifon: 0 },
      extrasRetirados: { b20: 0, b12: 0, sifon: 0 },
      vendio: true,
      registraVenta: true,
      items: [{ tipo: "b20", cantidad: 3, precioUnitario: 3500 }],
      quotaPreview: { excess: 3 },
      importeVentaHoy: 10500,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("No hay suficientes");

    const boundaryHtml = renderToStaticMarkup(
      <ErrorBoundary onReset={() => {}}>
        <div>Contenido seguro</div>
      </ErrorBoundary>
    );
    expect(boundaryHtml).toContain("Contenido seguro");

    const updateHtml = renderToStaticMarkup(
      <UpdateRequiredScreen
        currentVersion="1.1.12"
        targetVersion="1.1.13"
        offline={false}
        updating={false}
        onUpdate={() => {}}
      />
    );
    expect(updateHtml).toContain("Actualización obligatoria");
    expect(updateHtml).toContain("1.1.13");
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
        defaultDriverName="Lucas"
      />
    );
    expect(recHtml).toContain("Recuperación de perfiles y ajustes");
    expect(recHtml).toContain("Lucas");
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
        defaultDriverName="Lucas"
      />
    );
    expect(recDismissedHtml).toBe("");
  });
});
