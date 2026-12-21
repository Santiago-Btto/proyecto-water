import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminGate, LoginGate, ProfileSelect } from "./App";
import AdminApp from "./components/AdminApp";
import RepartidorApp, { guardarClienteDeRepartidor } from "./components/RepartidorApp";
import ClienteForm from "./components/ClienteForm";
import ClienteHistorial from "./components/ClienteHistorial";
import VisitaSheet, { ClienteVisitaCard } from "./components/VisitaSheet";
import AvisosRepartidoresCard from "./components/AvisosRepartidoresCard";
import RemitoFrioCalorSheet from "./components/RemitoFrioCalorSheet";
import AvisoAdminSheet from "./components/AvisoAdminSheet";
import { DEFAULT_CONFIG } from "./constants";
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

    const pickerHtml = renderToStaticMarkup(
      <ProfileSelect
        config={db.config}
        alertasAdminCount={1}
        onPickAdmin={() => {}}
        onPickRepartidor={() => {}}
        onSignOut={() => {}}
      />
    );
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
    const adminHtml = renderToStaticMarkup(
      <AdminApp db={db} mutate={() => {}} onLogout={() => {}} offline={false} />
    );
    expect(adminHtml).toContain("Administrador");
    expect(adminHtml).toContain("Plata en la calle");

    const repHtml = renderToStaticMarkup(
      <RepartidorApp
        db={db}
        mutate={() => {}}
        repartidor={db.config.repartidores[0]}
        onLogout={() => {}}
        offline={false}
      />
    );
    expect(repHtml).toContain("Lucas");
    expect(repHtml).toContain("Empezar recorrido");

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
});
