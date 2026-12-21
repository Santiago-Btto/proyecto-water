import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronRight,
  Home as HomeIcon,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Truck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { C, PRODUCTOS, PRODUCTOS_RETORNABLES } from "../constants";
import {
  aplicarDeltaEnvases,
  aplicarRetiroPermanentes,
  calcularDeltaExtras,
  calcularDeltaStockEnvases,
  clone,
  diaSemanaHoy,
  envasesExtraDe,
  envasesPermanentesDe,
  envasesVacio,
  fechaLegible,
  formatMoney,
  hoyISO,
  indexarVisitasPorCliente,
  stockDeRepartidor,
  stockVacio,
  textoEnvasesPrestados,
  totalEnvasesPrestados,
  uid,
  urlGoogleMaps,
  urlWhatsApp,
} from "../utils/formatters";
import {
  applyDeliveryVisitMutation,
} from "../operationalIntegrity";
import {
  formatClientAddress,
} from "../mendozaDepartments";
import {
  CLIENTES_POR_BLOQUE,
  clientesVisiblesEnRecorrido,
  siguienteLimiteVisible,
} from "../routeListPagination";
import {
  buscarClientesParaRepartidor,
  filtrarYAgruparClientesOtrosDias,
} from "../routeSearch";
import {
  buildDriverClientMutation,
} from "../driverClientSave";
import { Badge, Btn, Card, EmptyState, Screen, Sheet, TopBar } from "./ui";
import {
  moverClienteEnDia,
  ordenClienteEnDia,
  ordenarClientesPorDia,
} from "../dayRouteOrdering";
import { getClientDebtAging, getClientExtraContainersAging, getLastClientOrder } from "../clientDeliveryInsights";
import ClienteForm from "./ClienteForm";
import ClienteHistorial from "./ClienteHistorial";
import VisitaSheet, { ClienteVisitaCard, MostrarMasClientes, esVolverMasTarde } from "./VisitaSheet";

export function guardarClienteDeRepartidor({ db, mutate, repartidorId, formData }) {
  const next = clone(db);
  const result = buildDriverClientMutation({
    clientes: next.clientes,
    repartidorId,
    formData,
    newId: uid(),
    todayISO: hoyISO(),
    emptyContainersFn: envasesVacio,
    envasesPermanentesDeFn: envasesPermanentesDe,
    envasesExtraDeFn: envasesExtraDe,
  });

  if (!result.ok) return result;
  next.clientes = result.clientes;
  mutate(next);
  return result;
}

export default function RepartidorApp({
  db,
  mutate,
  repartidor,
  onLogout,
  offline,
  initialVista = "inicio",
}) {
  const [vista, setVista] = useState(initialVista); // inicio | clientes | recorrido

  const misClientes = db.clientes.filter(
    (c) => c.repartidorId === repartidor.id
  );

  const hoy = diaSemanaHoy();
  const fechaHoy = hoyISO();

  const deHoy = misClientes
    .filter((c) => c.diasVisita.includes(hoy))
    .sort(
      (a, b) =>
        ordenClienteEnDia(a, hoy) - ordenClienteEnDia(b, hoy) ||
        a.nombre.localeCompare(b.nombre)
    );

  const visitasHoy = db.visitas.filter(
    (v) => v.repartidorId === repartidor.id && v.fecha === fechaHoy
  );

  // Tomamos la visita más reciente de hoy para cada cliente.
  const visitaHoyPorCliente = new Map();
  visitasHoy
    .slice()
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .forEach((v) => {
      visitaHoyPorCliente.set(v.clienteId, v);
    });

  // Última visita ANTERIOR a hoy de cada cliente.
  // Si esa última visita quedó en "Volver más tarde", el pendiente se
  // arrastra al recorrido de hoy aunque el cliente no tenga hoy asignado.
  const ultimaVisitaAnteriorPorCliente = new Map();
  db.visitas
    .filter((v) => v.fecha < fechaHoy)
    .slice()
    .sort((a, b) => {
      const porFecha = (a.fecha || "").localeCompare(b.fecha || "");
      if (porFecha !== 0) return porFecha;
      return (a.timestamp || 0) - (b.timestamp || 0);
    })
    .forEach((v) => {
      ultimaVisitaAnteriorPorCliente.set(v.clienteId, v);
    });

  const pendientesAnteriores = misClientes
    .map((c) => {
      const visitaAnterior = ultimaVisitaAnteriorPorCliente.get(c.id);
      if (!esVolverMasTarde(visitaAnterior)) return null;

      return {
        ...c,
        // Dato solo visual: no se persiste en Firebase.
        pendienteDesde: visitaAnterior.fecha,
      };
    })
    .filter(Boolean);

  // Citas puntuales programadas con "Volver el sábado".
  // Solo aparecen en la fecha exacta del sábado y NO se arrastran después.
  const idsCitaSabadoHoy = new Set(
    db.visitas
      .filter((v) => v.volverSabadoFecha === fechaHoy)
      .map((v) => v.clienteId)
  );

  const pendienteAnteriorPorId = new Map(
    pendientesAnteriores.map((c) => [c.id, c.pendienteDesde])
  );

  // Los clientes programados para hoy conservan marcas especiales.
  const clientesHoyConPendientes = deHoy.map((c) => {
    const pendienteDesde = pendienteAnteriorPorId.get(c.id);
    return {
      ...c,
      ...(pendienteDesde ? { pendienteDesde } : {}),
      citaSabado: idsCitaSabadoHoy.has(c.id),
    };
  });

  // Sumamos los pendientes viejos que no estaban programados para hoy.
  const idsDeHoy = new Set(deHoy.map((c) => c.id));
  const pendientesAnterioresExtra = pendientesAnteriores
    .filter((c) => !idsDeHoy.has(c.id))
    .map((c) => ({
      ...c,
      citaSabado: idsCitaSabadoHoy.has(c.id),
    }));

  const idsYaIncluidos = new Set([
    ...clientesHoyConPendientes.map((c) => c.id),
    ...pendientesAnterioresExtra.map((c) => c.id),
  ]);

  const citasSabadoExtra = misClientes
    .filter(
      (c) =>
        idsCitaSabadoHoy.has(c.id) &&
        !idsYaIncluidos.has(c.id)
    )
    .map((c) => ({ ...c, citaSabado: true }))
    .sort(
      (a, b) =>
        ordenClienteEnDia(a, hoy) - ordenClienteEnDia(b, hoy) ||
        (a.nombre || "").localeCompare(b.nombre || "")
    );

  const clientesRecorrido = [
    ...clientesHoyConPendientes,
    ...pendientesAnterioresExtra,
    ...citasSabadoExtra,
  ];

  // Todavía no tuvo visita hoy y no viene de un día anterior ni de cita sábado.
  const pendientes = clientesRecorrido.filter(
    (c) =>
      !visitaHoyPorCliente.has(c.id) &&
      !c.pendienteDesde &&
      !c.citaSabado
  );

  // Citas especiales del sábado que todavía no fueron atendidas hoy.
  const citasSabadoActivas = clientesRecorrido.filter(
    (c) => !visitaHoyPorCliente.has(c.id) && !!c.citaSabado
  );

  // Pendientes de días anteriores que aún no fueron atendidos hoy.
  const pendientesAnterioresActivos = clientesRecorrido.filter(
    (c) =>
      !visitaHoyPorCliente.has(c.id) &&
      !!c.pendienteDesde &&
      !c.citaSabado
  );

  // Hoy ya se visitó, pero nuevamente quedó para volver más tarde.
  const volverMasTarde = clientesRecorrido.filter((c) =>
    esVolverMasTarde(visitaHoyPorCliente.get(c.id))
  );

  // Visitas de hoy ya finalizadas, con o sin venta.
  const visitadosFinalizados = clientesRecorrido.filter((c) => {
    const visita = visitaHoyPorCliente.get(c.id);
    return visita && !esVolverMasTarde(visita);
  });

 

  const completadosCount = visitadosFinalizados.length;

  const enProgreso =
    completadosCount > 0 ||
    volverMasTarde.length > 0 ||
    pendientesAnterioresActivos.length > 0 ||
    citasSabadoActivas.length > 0;

  return (
    <Screen>
      <TopBar
        title={repartidor.nombre}
        subtitle={fechaLegible(fechaHoy) + " · " + hoy}
        tone="dark"
        right={
          <div className="flex items-center gap-1">
            <span className="flex items-center gap-1 px-1.5 mr-1">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: offline ? C.warning : C.accent }}
              />
              <span
                className="text-[10px] font-bold"
                style={{ color: C.accentSoft }}
              >
                {offline ? "sin conexión" : "en vivo"}
              </span>
            </span>
            <button
              onClick={onLogout}
              className="p-2 rounded-full active:bg-white/10"
            >
              <LogOut size={16} color="#fff" />
            </button>
          </div>
        }
      />

      <div className="app-content flex-1 overflow-y-auto px-4 py-4">
        {vista === "inicio" && (
          <RepartidorInicio
            deHoy={deHoy}
            totalRecorridoCount={clientesRecorrido.length}
            pendientes={pendientes}
            pendientesAnterioresCount={pendientesAnterioresActivos.length}
            citasSabadoCount={citasSabadoActivas.length}
            visitadosCount={completadosCount}
            porReintentarCount={volverMasTarde.length}
            enProgreso={enProgreso}
            onEmpezar={() => setVista("recorrido")}
          />
        )}

        {vista === "clientes" && (
          <RepartidorClientes db={db} mutate={mutate} repartidor={repartidor} />
        )}

        {vista === "recorrido" && (
          <RepartidorRecorrido
            db={db}
            mutate={mutate}
            repartidor={repartidor}
            clientes={clientesRecorrido}
            todosLosClientes={misClientes}
            clientesParaBusqueda={db.clientes}
            visitasHoy={visitasHoy}
            onSalir={() => setVista("inicio")}
          />
        )}
      </div>

      {vista !== "recorrido" && (
        <div
          className="bottom-navigation flex-shrink-0 flex"
          style={{ background: C.surface, borderTop: `1px solid ${C.border}` }}
        >
          {[
            ["inicio", "Inicio", HomeIcon],
            ["clientes", "Mis clientes", Users],
          ].map(([key, label, Icon]) => {
            const active = vista === key;
            return (
              <button
                key={key}
                onClick={() => setVista(key)}
                className="flex-1 flex flex-col items-center gap-0.5 py-2.5"
              >
                <Icon
                  size={18}
                  color={active ? C.primary : C.mutedLight}
                  strokeWidth={active ? 2.4 : 2}
                />
                <span
                  className="text-xs font-semibold"
                  style={{ color: active ? C.primary : C.mutedLight }}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Screen>
  );
}

function RepartidorInicio({
  deHoy,
  totalRecorridoCount,
  pendientes,
  pendientesAnterioresCount = 0,
  citasSabadoCount = 0,
  visitadosCount,
  porReintentarCount = 0,
  enProgreso,
  onEmpezar,
}) {
  const quedanPorAtender =
    pendientes.length > 0 ||
    pendientesAnterioresCount > 0 ||
    citasSabadoCount > 0 ||
    porReintentarCount > 0;

  return (
    <div className="flex flex-col items-center justify-center text-center pt-10">
      <div
        className="w-20 h-20 rounded-3xl flex items-center justify-center mb-4"
        style={{ background: C.primaryDark }}
      >
        <Truck size={34} color="#fff" />
      </div>

      {totalRecorridoCount === 0 ? (
        <>
          <div className="font-bold text-base mb-1">
            No tenés clientes para hoy
          </div>
          <div className="text-xs mb-6" style={{ color: C.muted }}>
            Podés entrar igual para buscar o visitar clientes de otros días.
          </div>

          <Btn size="lg" onClick={onEmpezar} icon={Truck}>
            Abrir recorrido / Otros días
          </Btn>
        </>
      ) : (
        <>
          <div className="font-extrabold text-xl mb-1">
            {deHoy.length > 0
              ? `${deHoy.length} cliente${deHoy.length !== 1 ? "s" : ""} hoy`
              : `${totalRecorridoCount} cliente${
                  totalRecorridoCount !== 1 ? "s" : ""
                } en el recorrido`}
          </div>

          <div className="text-xs mb-6" style={{ color: C.muted }}>
            {visitadosCount > 0 ||
            pendientesAnterioresCount > 0 ||
            citasSabadoCount > 0 ||
            porReintentarCount > 0 ? (
              <>
                {visitadosCount} de {totalRecorridoCount} completados
                {pendientesAnterioresCount > 0 &&
                  ` · ${pendientesAnterioresCount} pendiente${
                    pendientesAnterioresCount !== 1 ? "s" : ""
                  } anterior${
                    pendientesAnterioresCount !== 1 ? "es" : ""
                  }`}
                {citasSabadoCount > 0 &&
                  ` · ${citasSabadoCount} para volver el sábado`}
                {porReintentarCount > 0 &&
                  ` · ${porReintentarCount} para volver hoy`}
              </>
            ) : (
              "Todavía no arrancaste el recorrido"
            )}
          </div>

          <Btn
            size="lg"
            onClick={onEmpezar}
            icon={!quedanPorAtender ? CheckCircle2 : Truck}
          >
            {!quedanPorAtender
              ? "Ver recorrido completo"
              : enProgreso
              ? "Continuar recorrido"
              : "Empezar recorrido"}
          </Btn>
        </>
      )}
    </div>
  );
}

function RepartidorClientes({ db, mutate, repartidor }) {
  const [sheet, setSheet] = useState(null);
  const [busca, setBusca] = useState("");
  const [detalleId, setDetalleId] = useState(null);
  const fechaHoy = hoyISO();

  const visitasPorCliente = useMemo(
    () => indexarVisitasPorCliente(db.visitas),
    [db.visitas]
  );

  // Base completa de clientes de este repartidor.
  // El historial solo puede abrirse para clientes que le pertenecen.
  const clientesDelRepartidor = db.clientes
    .filter((c) => c.repartidorId === repartidor.id);

  const misClientes = clientesDelRepartidor
    .filter((c) => {
      const texto = busca.toLowerCase();
      const nombre = (c.nombre || "").toLowerCase();
      const direccion = (c.direccion || "").toLowerCase();
      return nombre.includes(texto) || direccion.includes(texto);
    })
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));

  const clienteDetalle = detalleId
    ? clientesDelRepartidor.find((c) => c.id === detalleId)
    : null;

  function guardar(f) {
    const result = guardarClienteDeRepartidor({
      db,
      mutate,
      repartidorId: repartidor.id,
      formData: f,
    });
    if (result.ok) setSheet(null);
  }

  // Al tocar un cliente, primero mostramos su historial.
  // Desde ahí el repartidor todavía puede entrar a Editar.
  if (clienteDetalle) {
    return (
      <div>
        <ClienteHistorial
          cliente={clienteDetalle}
          db={db}
          onBack={() => setDetalleId(null)}
          onEditar={() => setSheet(clienteDetalle)}
        />

        {sheet && (
          <Sheet
            title="Editar cliente"
            onClose={() => setSheet(null)}
            closeOnBackdrop={false}
          >
            <ClienteForm
              initial={sheet === "nuevo" ? null : sheet}
              repartidores={db.config.repartidores}
              clientes={clientesDelRepartidor}
              isAdmin={false}
              onSave={guardar}
              onCancel={() => setSheet(null)}
            />
          </Sheet>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2 mb-3">
        <div className="flex-1 relative">
          <Search
            size={16}
            color={C.mutedLight}
            style={{ position: "absolute", left: 10, top: 11 }}
          />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar cliente…"
            className="w-full rounded-xl pl-8 pr-3 py-2.5 text-sm outline-none"
            style={{ background: C.surface, border: `1px solid ${C.border}` }}
          />
        </div>

        <Btn icon={Plus} onClick={() => setSheet("nuevo")}>
          Nuevo
        </Btn>
      </div>

      {misClientes.length === 0 ? (
        <EmptyState
          icon={Users}
          title={busca ? "Sin resultados" : "Todavía no tenés clientes"}
          text={
            busca
              ? "Probá con otro nombre o dirección."
              : "Agregá tu primer cliente para que aparezca en tu recorrido."
          }
          action={
            !busca && (
              <Btn icon={Plus} onClick={() => setSheet("nuevo")}>
                Nuevo cliente
              </Btn>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {misClientes.map((c) => {
            const visitasCli = visitasPorCliente.get(c.id) || [];
            const ultimoPedido = getLastClientOrder(visitasCli, PRODUCTOS);
            const antiguedadDeuda =
              c.deudaAcumulada > 0
                ? getClientDebtAging(c, visitasCli, fechaHoy)
                : null;
            const antiguedadExtras =
              totalEnvasesPrestados(envasesExtraDe(c)) > 0
                ? getClientExtraContainersAging(
                    c,
                    visitasCli,
                    PRODUCTOS_RETORNABLES.map((p) => p.key),
                    fechaHoy
                  )
                : null;

            return (
              <Card
                key={c.id}
                onClick={() => setDetalleId(c.id)}
                style={{ cursor: "pointer" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm">{c.nombre}</div>

                    <a
                      href={urlGoogleMaps(c.direccion, c.departamento)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs flex items-center gap-1 w-fit"
                      style={{ color: C.primary }}
                    >
                      <MapPin size={12} />
                      <span>{formatClientAddress(c.direccion, c.departamento)}</span>
                    </a>

                    {c.telefono && (
                      <a
                        href={urlWhatsApp(c.telefono)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs mt-1 flex items-center gap-1 w-fit"
                        style={{ color: C.success }}
                      >
                        <MessageCircle size={12} />
                        <span>{c.telefono}</span>
                      </a>
                    )}

                    {ultimoPedido && (
                      <div
                        className="text-[11px] mt-1 truncate"
                        style={{ color: C.muted }}
                      >
                        Último pedido: {ultimoPedido.summaryText}
                        {ultimoPedido.fecha
                          ? ` (${fechaLegible(ultimoPedido.fecha)})`
                          : ""}
                      </div>
                    )}

                    {c.deudaAcumulada > 0 && (
                      <div
                        className="rounded-xl px-3 py-2 mt-2"
                        style={{
                          background: C.dangerBg,
                          border: `1px solid ${C.danger}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="text-[10px] font-extrabold uppercase tracking-wide"
                            style={{ color: C.danger }}
                          >
                            Saldo pendiente
                          </div>
                          {antiguedadDeuda && (
                            <div
                              className="text-[10px] font-bold"
                              style={{ color: C.danger }}
                            >
                              {antiguedadDeuda.label}
                            </div>
                          )}
                        </div>
                        <div
                          className="font-mono font-extrabold text-base"
                          style={{ color: C.danger }}
                        >
                          {formatMoney(c.deudaAcumulada)}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(c.diasVisita || []).map((d) => (
                        <Badge key={d} tone="accent">
                          {d.slice(0, 3)}
                        </Badge>
                      ))}

                      {totalEnvasesPrestados(envasesPermanentesDe(c)) > 0 && (
                        <Badge tone="accent">
                          Permanentes: {textoEnvasesPrestados(envasesPermanentesDe(c))}
                        </Badge>
                      )}

                      {totalEnvasesPrestados(envasesExtraDe(c)) > 0 && (
                        <Badge tone="warning">
                          Extra: {textoEnvasesPrestados(envasesExtraDe(c))}
                          {antiguedadExtras ? ` (${antiguedadExtras.label})` : ""}
                        </Badge>
                      )}

                      {c.maquinaFrioCalor && (
                        <Badge tone="accent">Máquina F/C</Badge>
                      )}
                    </div>

                    <div
                      className="text-[10px] mt-2 font-semibold"
                      style={{ color: C.primary }}
                    >
                      Tocar para ver historial de compras
                    </div>
                  </div>

                  <ChevronRight size={18} color={C.mutedLight} />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {sheet && (
        <Sheet
          title={sheet === "nuevo" ? "Nuevo cliente" : "Editar cliente"}
          onClose={() => setSheet(null)}
          closeOnBackdrop={false}
        >
          <ClienteForm
            initial={sheet === "nuevo" ? null : sheet}
            repartidores={db.config.repartidores}
            clientes={clientesDelRepartidor}
            isAdmin={false}
            onSave={guardar}
            onCancel={() => setSheet(null)}
          />
        </Sheet>
      )}
    </div>
  );
}

/* ---------- Recorrido activo (repartidor) ---------- */
function RepartidorRecorrido({
  db,
  mutate,
  repartidor,
  clientes,
  todosLosClientes = [],
  clientesParaBusqueda = [],
  visitasHoy,
  onSalir,
}) {
  const [activo, setActivo] = useState(null);
  const [visitaEditando, setVisitaEditando] = useState(null);
  const [mostrarVisitados, setMostrarVisitados] = useState(false);
  const [busca, setBusca] = useState("");
  const [modoOrden, setModoOrden] = useState(false);
  const [limitesVisibles, setLimitesVisibles] = useState({
    pendientes: CLIENTES_POR_BLOQUE,
    pendientesAnteriores: CLIENTES_POR_BLOQUE,
    citasSabado: CLIENTES_POR_BLOQUE,
    volverMasTarde: CLIENTES_POR_BLOQUE,
    diasAnteriores: CLIENTES_POR_BLOQUE,
    visitados: CLIENTES_POR_BLOQUE,
  });
  const [mostrarDiasAnteriores, setMostrarDiasAnteriores] = useState(
    () => (clientes || []).length === 0
  );
  const [diaFiltroOtrosDias, setDiaFiltroOtrosDias] = useState("todos");
  const [buscaOtrosDias, setBuscaOtrosDias] = useState("");
  const [sheetNuevoCliente, setSheetNuevoCliente] = useState(false);
  const [avisoClienteAgregado, setAvisoClienteAgregado] = useState("");
  const diaActual = diaSemanaHoy();
  const fechaHoy = hoyISO();

  const visitasPorCliente = useMemo(
    () => indexarVisitasPorCliente(db.visitas),
    [db.visitas]
  );

  function moverEnRecorridoHoy(clientId, direccion) {
    const res = moverClienteEnDia({
      clientes: db.clientes,
      clientId,
      repartidorId: repartidor.id,
      dia: diaActual,
      direccion,
    });
    if (res.changed) {
      mutate({ ...db, clientes: res.clientes });
    }
  }

  const rutaDiaOrdenada = useMemo(
    () =>
      ordenarClientesPorDia(
        (todosLosClientes || []).filter((c) =>
          (c.diasVisita || []).includes(diaActual)
        ),
        diaActual
      ),
    [todosLosClientes, diaActual]
  );

  const posicionEnRutaHoy = useMemo(
    () => new Map(rutaDiaOrdenada.map((c, idx) => [c.id, idx])),
    [rutaDiaOrdenada]
  );

  useEffect(() => {
    if (!avisoClienteAgregado) return undefined;
    const timer = setTimeout(() => setAvisoClienteAgregado(""), 4500);
    return () => clearTimeout(timer);
  }, [avisoClienteAgregado]);

  function guardarNuevoClienteDesdeRecorrido(f) {
    const result = guardarClienteDeRepartidor({
      db,
      mutate,
      repartidorId: repartidor.id,
      formData: f,
    });
    if (!result.ok) return;
    setSheetNuevoCliente(false);
    const incluyeHoy = (f.diasVisita || []).includes(diaActual);
    setAvisoClienteAgregado(
      incluyeHoy
        ? "Cliente agregado ✓ (ya aparece en pendientes de hoy)"
        : "Cliente agregado ✓"
    );
  }

  // Si hubiese más de una visita del mismo cliente hoy, tomamos la más reciente.
  const visitaPorCliente = useMemo(() => {
    const visitas = new Map();

    (visitasHoy || [])
      .slice()
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .forEach((v) => {
        visitas.set(v.clienteId, v);
      });

    return visitas;
  }, [visitasHoy]);

  const textoBusqueda = busca.trim().toLowerCase();

  // ==========================================================
  // BUSCADOR GLOBAL DEL REPARTIDOR
  //
  // Busca entre TODOS los clientes, sin importar el repartidor
  // ni el día habitual de visita. Los clientes de otro recorrido
  // se muestran solo como referencia y con su responsable visible.
  //
  // Para clientes propios, si ya fue visitado hoy al tocarlo abrimos
  // esa visita; si no, permitimos una visita extraordinaria. Los de
  // otro repartidor se consultan sin permitir modificar su recorrido.
  // ==========================================================
  const resultadosBusqueda = useMemo(() => {
    if (!textoBusqueda) return [];

    return buscarClientesParaRepartidor({
      clientes: clientesParaBusqueda,
      repartidores: db.config.repartidores,
      repartidorId: repartidor.id,
      textoBusqueda,
    });
  }, [textoBusqueda, clientesParaBusqueda, db.config.repartidores, repartidor.id]);

  // Las listas normales del recorrido ya no dependen del buscador.
  // Cuando hay texto de búsqueda se ocultan visualmente y mostramos
  // una única lista global de resultados.
  const clientesFiltrados = clientes;

  // ==========================================================
  // CLIENTES DE OTROS DÍAS DE LA SEMANA
  //
  // Incluye todos los clientes del repartidor asignados a otros días
  // distintos de hoy (ej. Viernes o Sábado aunque hoy sea Lunes),
  // excluyendo los que ya están en el recorrido actual o visitados hoy.
  // Permite filtrar por un día específico (ej. Viernes) o buscar por
  // nombre, dirección o departamento.
  // ==========================================================
  const {
    grupos: gruposDiasAnteriores,
    clientes: clientesDiasAnteriores,
    conteoPorDia: conteoOtrosDiasPorDia,
    diasDisponibles: diasDisponiblesOtrosDias,
    totalDisponibles: totalDisponiblesOtrosDias,
  } = useMemo(
    () =>
      filtrarYAgruparClientesOtrosDias({
        clientes: todosLosClientes,
        diaActual,
        idsRecorridoActual: clientes.map((c) => c.id),
        idsVisitadosHoy: Array.from(visitaPorCliente.keys()),
        diaFiltro: diaFiltroOtrosDias,
        textoBusqueda: buscaOtrosDias,
      }),
    [
      todosLosClientes,
      diaActual,
      clientes,
      visitaPorCliente,
      diaFiltroOtrosDias,
      buscaOtrosDias,
    ]
  );

  // ==========================================
  // TOTALES REALES DEL RECORRIDO
  // No dependen del buscador.
  // ==========================================
  const pendientesTotales = clientes.filter(
    (c) =>
      !visitaPorCliente.has(c.id) &&
      !c.pendienteDesde &&
      !c.citaSabado
  );

  const citasSabadoTotales = clientes.filter(
    (c) => !visitaPorCliente.has(c.id) && !!c.citaSabado
  );

  const pendientesAnterioresTotales = clientes.filter(
    (c) =>
      !visitaPorCliente.has(c.id) &&
      !!c.pendienteDesde &&
      !c.citaSabado
  );

  const volverMasTardeTotales = clientes.filter((c) =>
    esVolverMasTarde(visitaPorCliente.get(c.id))
  );

  const visitadosFinalizadosTotales = clientes.filter((c) => {
    const visita = visitaPorCliente.get(c.id);
    return visita && !esVolverMasTarde(visita);
  });

  // ==========================================
  // LISTAS VISIBLES - respetan el buscador.
  // ==========================================
  const pendientes = clientesFiltrados.filter(
    (c) =>
      !visitaPorCliente.has(c.id) &&
      !c.pendienteDesde &&
      !c.citaSabado
  );

  const citasSabado = clientesFiltrados
    .filter((c) => !visitaPorCliente.has(c.id) && !!c.citaSabado)
    .sort((a, b) => {
      const ordenA = ordenClienteEnDia(a, diaActual);
      const ordenB = ordenClienteEnDia(b, diaActual);

      if (ordenA !== ordenB) return ordenA - ordenB;
      return (a.nombre || "").localeCompare(b.nombre || "");
    });

  const pendientesAnteriores = clientesFiltrados.filter(
    (c) =>
      !visitaPorCliente.has(c.id) &&
      !!c.pendienteDesde &&
      !c.citaSabado
  );

  const volverMasTarde = clientesFiltrados.filter((c) =>
    esVolverMasTarde(visitaPorCliente.get(c.id))
  );

  const visitadosFinalizados = clientesFiltrados.filter((c) => {
    const visita = visitaPorCliente.get(c.id);
    return visita && !esVolverMasTarde(visita);
  });

  // ==========================================================
  // CLIENTES ATENDIDOS HOY DE MANERA EXTRAORDINARIA
  // No estaban originalmente en el recorrido del día.
  // ==========================================================
  const idsRecorridoActual = new Set(
    clientes.map((c) => c.id)
  );

  const visitadosExtraHoy = todosLosClientes.filter((c) => {
    // Si ya estaba en el recorrido normal, no lo agregamos nuevamente.
    if (idsRecorridoActual.has(c.id)) return false;

    const visita = visitaPorCliente.get(c.id);

    // Solamente mostramos clientes que efectivamente tuvieron una visita hoy.
    if (!visita) return false;

    // Si quedó para volver más tarde, todavía no lo consideramos finalizado.
    if (esVolverMasTarde(visita)) return false;

    // Respetamos también el buscador general.
    if (textoBusqueda) {
      const nombre = (c.nombre || "").toLowerCase();
      const direccion = (c.direccion || "").toLowerCase();

      if (
        !nombre.includes(textoBusqueda) &&
        !direccion.includes(textoBusqueda)
      ) {
        return false;
      }
    }

    return true;
  });

  const visitadosParaMostrar = [
    ...visitadosFinalizados,
    ...visitadosExtraHoy,
  ];

  const pendientesVisibles = clientesVisiblesEnRecorrido(
    pendientes,
    limitesVisibles.pendientes
  );
  const pendientesAnterioresVisibles = clientesVisiblesEnRecorrido(
    pendientesAnteriores,
    limitesVisibles.pendientesAnteriores
  );
  const citasSabadoVisibles = clientesVisiblesEnRecorrido(
    citasSabado,
    limitesVisibles.citasSabado
  );
  const volverMasTardeVisibles = clientesVisiblesEnRecorrido(
    volverMasTarde,
    limitesVisibles.volverMasTarde
  );
  const clientesDiasAnterioresVisibles = clientesVisiblesEnRecorrido(
    clientesDiasAnteriores,
    limitesVisibles.diasAnteriores
  );
  const idsDiasAnterioresVisibles = new Set(
    clientesDiasAnterioresVisibles.map((c) => c.id)
  );
  const gruposDiasAnterioresVisibles = gruposDiasAnteriores
    .map(({ dia, clientes: clientesGrupo }) => ({
      dia,
      clientes: clientesGrupo.filter((c) =>
        idsDiasAnterioresVisibles.has(c.id)
      ),
    }))
    .filter((grupo) => grupo.clientes.length > 0);
  const visitadosVisibles = clientesVisiblesEnRecorrido(
    visitadosParaMostrar,
    limitesVisibles.visitados
  );

  function mostrarMasClientes(seccion, totalClientes) {
    setLimitesVisibles((limitesActuales) => ({
      ...limitesActuales,
      [seccion]: siguienteLimiteVisible(
        limitesActuales[seccion],
        totalClientes
      ),
    }));
  }

  function abrirNuevaVisita(cliente) {
    setActivo(cliente);
    setVisitaEditando(null);
  }

  function abrirVisitaExistente(cliente) {
    const visita = visitaPorCliente.get(cliente.id);
    if (!visita) return;
    setActivo(cliente);
    setVisitaEditando(visita);
  }

  // Devuelve al cliente al estado que tenía justo antes de la visita editada.
  function clienteAntesDeVisita(cliente, visita) {
    if (!visita) return cliente;

    const copia = clone(cliente);
    copia.deudaAcumulada = Math.max(
  0,
  (copia.deudaAcumulada || 0) -
    (visita.ajusteDeudaManual || 0) -
    (visita.deudaGenerada || 0) +
    (visita.deudaCobrada || 0)
);

    copia.envasesExtra = aplicarDeltaEnvases(
      envasesExtraDe(copia),
      calcularDeltaExtras(visita),
      -1
    );

    copia.envasesPermanentes = aplicarRetiroPermanentes(
      envasesPermanentesDe(copia),
      visita.permanentesRetirados,
      -1
    );

    return copia;
  }

  // Reconstruimos cuánto stock tenía la camioneta antes de la visita original.
  function stockAntesDeVisita(visita) {
    const actual = {
      ...stockVacio(),
      ...stockDeRepartidor(db, repartidor.id),
    };

    if (!visita) return actual;

    const deltaAnterior = calcularDeltaStockEnvases(visita);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      actual[p.key] =
        (actual[p.key] || 0) + (deltaAnterior[p.key] || 0);
    });

    return actual;
  }

  function guardarVisita(cliente, nuevaVisita) {
    const result = applyDeliveryVisitMutation({ state: db, visit: nuevaVisita, mutate });
    if (result.ok) {
      setActivo(null);
      setVisitaEditando(null);
    }
    return result;
  }

  const clienteParaSheet =
    activo && visitaEditando
      ? clienteAntesDeVisita(activo, visitaEditando)
      : activo;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={onSalir}
          className="text-xs font-bold flex items-center gap-1"
          style={{ color: C.primary }}
        >
          <ArrowLeft size={14} />
          Volver a inicio
        </button>

        <Badge tone="accent">
          {visitadosFinalizadosTotales.length}/{clientes.length} completados
        </Badge>
      </div>

      <div className="flex gap-2 mb-4 items-center">
        <div className="flex-1 relative">
          <Search
            size={16}
            color={C.mutedLight}
            style={{ position: "absolute", left: 11, top: 12 }}
          />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar cualquier cliente por nombre o dirección..."
            className="w-full rounded-xl pl-9 pr-9 py-2.5 text-sm outline-none"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
            }}
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca("")}
              style={{ position: "absolute", right: 10, top: 10 }}
            >
              <X size={18} color={C.muted} />
            </button>
          )}
        </div>
        <div className="flex-shrink-0">
          <Btn icon={UserPlus} onClick={() => setSheetNuevoCliente(true)}>
            + Nuevo cliente
          </Btn>
        </div>
      </div>

      {avisoClienteAgregado && (
        <Card
          className="mb-3 flex items-center justify-between gap-2 !py-2.5"
          style={{ background: C.successBg, border: `1px solid ${C.success}` }}
        >
          <div className="text-xs font-bold" style={{ color: C.success }}>
            {avisoClienteAgregado}
          </div>
          <button
            type="button"
            onClick={() => setAvisoClienteAgregado("")}
            aria-label="Cerrar aviso"
          >
            <X size={15} color={C.success} />
          </button>
        </Card>
      )}

      {/* =====================================================
          RESULTADOS DEL BUSCADOR GLOBAL
          Busca cualquier cliente del repartidor, sea del día que sea.
          ===================================================== */}
      {textoBusqueda && (
        <div className="mb-4">
          <div
            className="text-xs font-bold uppercase tracking-wide mb-2"
            style={{ color: C.primary }}
          >
            Resultados de búsqueda ({resultadosBusqueda.length})
          </div>

          {resultadosBusqueda.length === 0 ? (
            <Card>
              <div
                className="text-xs text-center"
                style={{ color: C.muted }}
              >
                No se encontraron clientes con "{busca}".
              </div>
            </Card>
          ) : (
            <div className="flex flex-col gap-2">
              {resultadosBusqueda.map((c) => {
                const visitaHoy = visitaPorCliente.get(c.id);
                const yaVisitadoHoy = !!visitaHoy;
                const quedoVolverMasTarde =
                  esVolverMasTarde(visitaHoy);
                const diasHabituales = c.diasVisita || [];
                const correspondeHoy =
                  diasHabituales.includes(diaActual);
                const ordenDeHoy = ordenClienteEnDia(c, diaActual);
                const esDeOtroRepartidor = c.esDeOtroRepartidor;

                return (
                  <Card
                    key={`busqueda-global-${c.id}`}
                    onClick={
                      esDeOtroRepartidor
                        ? undefined
                        : () =>
                            yaVisitadoHoy
                              ? abrirVisitaExistente(c)
                              : abrirNuevaVisita(c)
                    }
                    style={{ cursor: esDeOtroRepartidor ? "default" : "pointer" }}
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-xs"
                        style={{
                          background: yaVisitadoHoy
                            ? C.successBg
                            : C.accentSoft,
                          color: yaVisitadoHoy
                            ? C.success
                            : C.primary,
                        }}
                      >
                        {esDeOtroRepartidor ? (
                          <Users size={14} />
                        ) : correspondeHoy && Number.isFinite(ordenDeHoy) ? (
                          ordenDeHoy
                        ) : yaVisitadoHoy ? (
                          <Check size={15} />
                        ) : (
                          <Search size={14} />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className="font-bold text-sm">
                            {c.nombre}
                          </div>

                          {esDeOtroRepartidor && (
                            <Badge tone="warning">
                              Recorrido de {c.nombreRepartidor}
                            </Badge>
                          )}

                          {yaVisitadoHoy && (
                            <Badge
                              tone={
                                quedoVolverMasTarde
                                  ? "warning"
                                  : "success"
                              }
                            >
                              {quedoVolverMasTarde
                                ? "Volver más tarde"
                                : "Visitado hoy"}
                            </Badge>
                          )}

                          {!yaVisitadoHoy && correspondeHoy && !esDeOtroRepartidor && (
                            <Badge tone="success">
                              Corresponde hoy
                            </Badge>
                          )}
                        </div>

                        <a
                          href={urlGoogleMaps(c.direccion, c.departamento)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs flex items-center gap-1 w-fit mt-0.5"
                          style={{ color: C.primary }}
                        >
                          <MapPin size={12} />
                          <span>{formatClientAddress(c.direccion, c.departamento)}</span>
                        </a>

                        {(() => {
                          const visitasCli = visitasPorCliente.get(c.id) || [];
                          const ult = getLastClientOrder(visitasCli, PRODUCTOS, {
                            excludeVisitId: visitaHoy?.id || null,
                          });
                          return ult ? (
                            <div
                              className="text-[11px] mt-1 truncate"
                              style={{ color: C.muted }}
                            >
                              Último pedido: {ult.summaryText}
                              {ult.fecha ? ` (${fechaLegible(ult.fecha)})` : ""}
                            </div>
                          ) : null;
                        })()}

                        {/* Día/s habitual/es del cliente.
                            Esto permite saber enseguida si, por ejemplo,
                            estamos un miércoles buscando un cliente del sábado. */}
                        <div className="mt-2">
                          <div
                            className="text-[10px] font-bold uppercase tracking-wide mb-1"
                            style={{ color: C.muted }}
                          >
                            {diasHabituales.length === 1
                              ? "Día habitual"
                              : "Días habituales"}
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {diasHabituales.length === 0 ? (
                              <Badge tone="danger">
                                Sin día asignado
                              </Badge>
                            ) : (
                              diasHabituales.map((dia) => (
                                <Badge
                                  key={`${c.id}-${dia}`}
                                  tone={
                                    dia === diaActual
                                      ? "success"
                                      : "accent"
                                  }
                                >
                                  {dia === diaActual
                                    ? `${dia} · Hoy`
                                    : dia}
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>

                        {esDeOtroRepartidor ? (
                          <div
                            className="text-[10px] mt-1.5 font-semibold"
                            style={{ color: C.warning }}
                          >
                            Cliente asignado al recorrido de {c.nombreRepartidor}.
                          </div>
                        ) : !correspondeHoy && !yaVisitadoHoy && (
                          <div
                            className="text-[10px] mt-1.5 font-semibold"
                            style={{ color: C.warning }}
                          >
                            No corresponde al recorrido de hoy. Tocar para
                            registrar una visita extraordinaria.
                          </div>
                        )}

                        {Number(c.deudaAcumulada) > 0 && (
                          <div className="mt-1.5">
                            {(() => {
                              const ant = getClientDebtAging(
                                c,
                                visitasPorCliente.get(c.id) || [],
                                fechaHoy
                              );
                              return (
                                <Badge tone="danger">
                                  Debe {formatMoney(c.deudaAcumulada)}
                                  {ant ? ` · ${ant.label}` : ""}
                                </Badge>
                              );
                            })()}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {totalEnvasesPrestados(
                            envasesPermanentesDe(c)
                          ) > 0 && (
                            <Badge tone="accent">
                              Permanentes:{" "}
                              {textoEnvasesPrestados(
                                envasesPermanentesDe(c)
                              )}
                            </Badge>
                          )}

                          {totalEnvasesPrestados(
                            envasesExtraDe(c)
                          ) > 0 && (
                            <Badge tone="warning">
                              Extra:{" "}
                              {textoEnvasesPrestados(
                                envasesExtraDe(c)
                              )}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex gap-1 flex-shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.telefono && (
                          <a
                            href={urlWhatsApp(c.telefono)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg"
                            style={{
                              background: C.successBg,
                            }}
                            aria-label={`Abrir WhatsApp de ${c.nombre}`}
                          >
                            <MessageCircle
                              size={13}
                              color={C.success}
                            />
                          </a>
                        )}

                        <a
                          href={urlGoogleMaps(c.direccion, c.departamento)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg"
                          style={{ background: C.bg }}
                          aria-label={`Abrir ubicación de ${c.nombre}`}
                        >
                          <MapPin
                            size={13}
                            color={C.primary}
                          />
                        </a>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PENDIENTES NORMALES DE HOY */}
      {!textoBusqueda && pendientes.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div
              className="text-xs font-bold uppercase tracking-wide"
              style={{ color: C.muted }}
            >
              Pendientes ({pendientes.length})
            </div>

            {rutaDiaOrdenada.length > 1 && (
              <button
                type="button"
                onClick={() => setModoOrden((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                style={{
                  background: modoOrden ? C.primary : C.surface,
                  color: modoOrden ? "#fff" : C.primary,
                  border: `1px solid ${modoOrden ? C.primary : C.border}`,
                }}
              >
                <ArrowUpDown size={12} />
                <span>{modoOrden ? "Listo" : "Ordenar"}</span>
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2 mb-4">
            {pendientesVisibles.map((c) => {
              const posEnRuta = posicionEnRutaHoy.get(c.id);
              const tienePos = typeof posEnRuta === "number";
              return (
                <ClienteVisitaCard
                  key={c.id}
                  cliente={c}
                  visitasCliente={visitasPorCliente.get(c.id) || []}
                  modoOrden={modoOrden}
                  puedeSubir={tienePos && posEnRuta > 0}
                  puedeBajar={tienePos && posEnRuta < rutaDiaOrdenada.length - 1}
                  onMoverArriba={() => moverEnRecorridoHoy(c.id, "arriba")}
                  onMoverAbajo={() => moverEnRecorridoHoy(c.id, "abajo")}
                  onClick={() => abrirNuevaVisita(c)}
                />
              );
            })}
          </div>
          <MostrarMasClientes
            mostrados={pendientesVisibles.length}
            total={pendientes.length}
            onClick={() =>
              mostrarMasClientes("pendientes", pendientes.length)
            }
          />
        </>
      )}

      {/* PENDIENTES ARRASTRADOS DE DÍAS ANTERIORES */}
      {!textoBusqueda && pendientesAnteriores.length > 0 && (
        <>
          <div
            className="text-xs font-bold uppercase tracking-wide mb-2"
            style={{ color: C.warning }}
          >
            Pendientes de días anteriores ({pendientesAnteriores.length})
          </div>
          <div className="flex flex-col gap-2 mb-4">
            {pendientesAnterioresVisibles.map((c) => (
              <ClienteVisitaCard
                key={c.id}
                cliente={c}
                pendienteAnterior
                pendienteDesde={c.pendienteDesde}
                visitasCliente={visitasPorCliente.get(c.id) || []}
                onClick={() => abrirNuevaVisita(c)}
              />
            ))}
          </div>
          <MostrarMasClientes
            mostrados={pendientesAnterioresVisibles.length}
            total={pendientesAnteriores.length}
            onClick={() =>
              mostrarMasClientes(
                "pendientesAnteriores",
                pendientesAnteriores.length
              )
            }
          />
        </>
      )}

      {/* CITAS PUNTUALES: VOLVER EL SÁBADO */}
      {!textoBusqueda && citasSabado.length > 0 && (
        <>
          <div
            className="text-xs font-bold uppercase tracking-wide mb-2"
            style={{ color: C.warning }}
          >
            Volver el sábado ({citasSabado.length})
          </div>
          <div className="flex flex-col gap-2 mb-4">
            {citasSabadoVisibles.map((c) => (
              <ClienteVisitaCard
                key={c.id}
                cliente={c}
                citaSabado
                visitasCliente={visitasPorCliente.get(c.id) || []}
                onClick={() => abrirNuevaVisita(c)}
              />
            ))}
          </div>
          <MostrarMasClientes
            mostrados={citasSabadoVisibles.length}
            total={citasSabado.length}
            onClick={() =>
              mostrarMasClientes("citasSabado", citasSabado.length)
            }
          />
        </>
      )}

      {/* CLIENTES PARA VOLVER MÁS TARDE EN EL MISMO DÍA */}
      {!textoBusqueda && volverMasTarde.length > 0 && (
        <>
          <div
            className="text-xs font-bold uppercase tracking-wide mb-2"
            style={{ color: C.warning }}
          >
            Volver más tarde hoy ({volverMasTarde.length})
          </div>
          <div className="flex flex-col gap-2 mb-4">
            {volverMasTardeVisibles.map((c) => {
              const visita = visitaPorCliente.get(c.id);
              return (
                <ClienteVisitaCard
                  key={c.id}
                  cliente={c}
                  noVendido
                  volverMasTarde
                  visita={visita}
                  visitasCliente={visitasPorCliente.get(c.id) || []}
                  onClick={() => abrirVisitaExistente(c)}
                />
              );
            })}
          </div>
          <MostrarMasClientes
            mostrados={volverMasTardeVisibles.length}
            total={volverMasTarde.length}
            onClick={() =>
              mostrarMasClientes("volverMasTarde", volverMasTarde.length)
            }
          />
        </>
      )}

      {/* =====================================================
          CLIENTES DE OTROS DÍAS
          ===================================================== */}
      {!textoBusqueda && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setMostrarDiasAnteriores(!mostrarDiasAnteriores)}
            className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
            }}
          >
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{
                  background: C.accentSoft,
                }}
              >
                <Users size={16} color={C.primary} />
              </div>

              <div className="text-left">
                <div className="text-sm font-bold">Clientes de otros días</div>

                <div className="text-[10px]" style={{ color: C.muted }}>
                  {totalDisponiblesOtrosDias} cliente
                  {totalDisponiblesOtrosDias !== 1 ? "s" : ""} disponible
                  {totalDisponiblesOtrosDias !== 1 ? "s" : ""} (ej. Viernes u
                  otros días)
                </div>
              </div>
            </div>

            <ChevronRight
              size={17}
              color={C.muted}
              style={{
                transform: mostrarDiasAnteriores
                  ? "rotate(90deg)"
                  : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>

          {mostrarDiasAnteriores && (
            <div className="mt-2">
              <div className="relative mb-2">
                <Search
                  size={15}
                  color={C.mutedLight}
                  style={{ position: "absolute", left: 10, top: 10 }}
                />
                <input
                  value={buscaOtrosDias}
                  onChange={(e) => setBuscaOtrosDias(e.target.value)}
                  placeholder="Buscar cliente de otros días por nombre o dirección..."
                  className="w-full rounded-xl pl-8 pr-8 py-2 text-xs outline-none"
                  style={{
                    background: C.surface,
                    border: `1px solid ${C.border}`,
                    color: C.ink,
                  }}
                />
                {buscaOtrosDias && (
                  <button
                    type="button"
                    onClick={() => setBuscaOtrosDias("")}
                    style={{ position: "absolute", right: 8, top: 8 }}
                  >
                    <X size={16} color={C.muted} />
                  </button>
                )}
              </div>

              {diasDisponiblesOtrosDias.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  <button
                    type="button"
                    onClick={() => setDiaFiltroOtrosDias("todos")}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
                    style={{
                      background:
                        diaFiltroOtrosDias === "todos" ? C.primary : C.surface,
                      color: diaFiltroOtrosDias === "todos" ? "#fff" : C.ink,
                      border: `1px solid ${
                        diaFiltroOtrosDias === "todos" ? C.primary : C.border
                      }`,
                    }}
                  >
                    Todos ({totalDisponiblesOtrosDias})
                  </button>

                  {diasDisponiblesOtrosDias.map((dia) => {
                    const activoDia = diaFiltroOtrosDias === dia;
                    return (
                      <button
                        key={`filtro-otro-dia-${dia}`}
                        type="button"
                        onClick={() =>
                          setDiaFiltroOtrosDias(activoDia ? "todos" : dia)
                        }
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
                        style={{
                          background: activoDia ? C.primary : C.surface,
                          color: activoDia ? "#fff" : C.ink,
                          border: `1px solid ${
                            activoDia ? C.primary : C.border
                          }`,
                        }}
                      >
                        {dia} ({conteoOtrosDiasPorDia[dia] || 0})
                      </button>
                    );
                  })}
                </div>
              )}

              {clientesDiasAnteriores.length === 0 ? (
                <Card>
                  <div
                    className="text-xs text-center"
                    style={{
                      color: C.mutedLight,
                    }}
                  >
                    {buscaOtrosDias.trim() || diaFiltroOtrosDias !== "todos"
                      ? "No se encontraron clientes de otros días con ese filtro."
                      : "No hay clientes disponibles de otros días."}
                  </div>
                </Card>
              ) : (
                <div className="flex flex-col gap-4">
                  {gruposDiasAnterioresVisibles.map(
                    ({ dia, clientes: clientesGrupo }) => (
                      <div key={dia}>
                        <div
                          className="text-[10px] font-extrabold uppercase tracking-wide mb-2 px-1"
                          style={{
                            color: C.primary,
                          }}
                        >
                          {dia} ({clientesGrupo.length})
                        </div>

                        <div className="flex flex-col gap-2">
                          {clientesGrupo.map((c) => {
                            const ordenEnDia = ordenClienteEnDia(c, dia);
                            return (
                              <Card
                                key={`anterior-${dia}-${c.id}`}
                                onClick={() => abrirNuevaVisita(c)}
                                style={{
                                  cursor: "pointer",
                                }}
                              >
                                <div className="flex items-start gap-2">
                                  <div
                                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-extrabold text-xs"
                                    style={{
                                      background: C.accentSoft,
                                      color: C.primary,
                                    }}
                                  >
                                    {Number.isFinite(ordenEnDia) ? (
                                      ordenEnDia
                                    ) : (
                                      <Plus size={15} />
                                    )}
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <div className="font-bold text-sm">
                                        {c.nombre}
                                      </div>

                                      {(c.diasVisita || [dia]).map((d) => (
                                        <Badge
                                          key={`${c.id}-dia-${d}`}
                                          tone="accent"
                                        >
                                          {d.slice(0, 3)}
                                        </Badge>
                                      ))}
                                    </div>

                                    <a
                                      href={urlGoogleMaps(
                                        c.direccion,
                                        c.departamento
                                      )}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-xs flex items-center gap-1 w-fit mt-0.5"
                                      style={{ color: C.primary }}
                                    >
                                      <MapPin size={12} />
                                      <span>
                                        {formatClientAddress(
                                          c.direccion,
                                          c.departamento
                                        )}
                                      </span>
                                    </a>

                                    {(() => {
                                      const visitasCli =
                                        visitasPorCliente.get(c.id) || [];
                                      const ult = getLastClientOrder(
                                        visitasCli,
                                        PRODUCTOS
                                      );
                                      return ult ? (
                                        <div
                                          className="text-[11px] mt-1 truncate"
                                          style={{ color: C.muted }}
                                        >
                                          Último pedido: {ult.summaryText}
                                        </div>
                                      ) : null;
                                    })()}

                                    {Number(c.deudaAcumulada) > 0 && (
                                      <div className="mt-1">
                                        {(() => {
                                          const ant = getClientDebtAging(
                                            c,
                                            visitasPorCliente.get(c.id) || [],
                                            fechaHoy
                                          );
                                          return (
                                            <Badge tone="danger">
                                              Debe{" "}
                                              {formatMoney(c.deudaAcumulada)}
                                              {ant ? ` · ${ant.label}` : ""}
                                            </Badge>
                                          );
                                        })()}
                                      </div>
                                    )}

                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {totalEnvasesPrestados(
                                        envasesPermanentesDe(c)
                                      ) > 0 && (
                                        <Badge tone="accent">
                                          Permanentes:{" "}
                                          {textoEnvasesPrestados(
                                            envasesPermanentesDe(c)
                                          )}
                                        </Badge>
                                      )}

                                      {totalEnvasesPrestados(
                                        envasesExtraDe(c)
                                      ) > 0 && (
                                        <Badge tone="warning">
                                          Extra:{" "}
                                          {textoEnvasesPrestados(
                                            envasesExtraDe(c)
                                          )}
                                        </Badge>
                                      )}
                                    </div>

                                    <div
                                      className="text-[10px] mt-1.5"
                                      style={{
                                        color: C.mutedLight,
                                      }}
                                    >
                                      Tocar para registrar una visita
                                      extraordinaria hoy
                                    </div>
                                  </div>

                                  <ChevronRight
                                    size={17}
                                    color={C.mutedLight}
                                  />
                                </div>
                              </Card>
                            );
                          })}
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
              <MostrarMasClientes
                mostrados={clientesDiasAnterioresVisibles.length}
                total={clientesDiasAnteriores.length}
                onClick={() =>
                  mostrarMasClientes(
                    "diasAnteriores",
                    clientesDiasAnteriores.length
                  )
                }
              />
            </div>
          )}
        </div>
      )}

      {/* CLIENTES VISITADOS Y FINALIZADOS */}
      {!textoBusqueda && visitadosParaMostrar.length > 0 && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setMostrarVisitados(!mostrarVisitados)}
            className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
            }}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} color={C.success} />
              <span className="text-sm font-bold">
                Clientes visitados ({visitadosParaMostrar.length})
              </span>
            </div>

            <ChevronRight
              size={17}
              color={C.muted}
              style={{
                transform:
                  mostrarVisitados || busca.trim()
                    ? "rotate(90deg)"
                    : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>

          {(mostrarVisitados || busca.trim()) && (
            <>
              <div className="flex flex-col gap-2 mt-2">
                {visitadosVisibles.map((c) => {
                  const visita = visitaPorCliente.get(c.id);
                  const fueVenta = visita?.vendio === true;

                  return (
                    <ClienteVisitaCard
                      key={c.id}
                      cliente={c}
                      hecho={fueVenta}
                      noVendido={!fueVenta}
                      visita={visita}
                      visitasCliente={visitasPorCliente.get(c.id) || []}
                      onClick={() => abrirVisitaExistente(c)}
                    />
                  );
                })}
              </div>
              <MostrarMasClientes
                mostrados={visitadosVisibles.length}
                total={visitadosParaMostrar.length}
                onClick={() =>
                  mostrarMasClientes(
                    "visitados",
                    visitadosParaMostrar.length
                  )
                }
              />
            </>
          )}
        </div>
      )}

      {!textoBusqueda &&
        pendientesTotales.length === 0 &&
        pendientesAnterioresTotales.length === 0 &&
        citasSabadoTotales.length === 0 &&
        volverMasTardeTotales.length === 0 &&
        clientes.length > 0 && (
          <Card
            style={{ background: C.successBg, border: "none" }}
            className="mt-3 flex items-center gap-2"
          >
            <CheckCircle2 size={20} color={C.success} />
            <div className="text-sm font-bold" style={{ color: C.success }}>
              ¡Recorrido completo!
            </div>
          </Card>
        )}

      {clienteParaSheet && (
        <VisitaSheet
          cliente={clienteParaSheet}
          visitaInicial={visitaEditando}
          precios={db.config.precios}
          stockActivo={db.config.stockActivo}
          stockRepartidor={stockAntesDeVisita(visitaEditando)}
          historialVisitas={
            visitasPorCliente.get(clienteParaSheet.id) || []
          }
          subscriptions={db.subscriptions || []}
          onClose={() => {
            setActivo(null);
            setVisitaEditando(null);
          }}
          onGuardar={(visita) => guardarVisita(clienteParaSheet, visita)}
        />
      )}

      {sheetNuevoCliente && (
        <Sheet
          title="Nuevo cliente en recorrido"
          onClose={() => setSheetNuevoCliente(false)}
          closeOnBackdrop={false}
        >
          <ClienteForm
            initial={null}
            defaultDiasVisita={[diaActual]}
            repartidores={db.config.repartidores}
            clientes={todosLosClientes}
            isAdmin={false}
            onSave={guardarNuevoClienteDesdeRecorrido}
            onCancel={() => setSheetNuevoCliente(false)}
          />
        </Sheet>
      )}
    </div>
  );
}
