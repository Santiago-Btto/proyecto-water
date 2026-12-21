import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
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
  calcularDeltaExtrasCliente,
  calcularDeltaStockEnvases,
  clone,
  combinarDescuentosPermanentes,
  diaSemanaHoy,
  envasesExtraDe,
  envasesPermanentesDe,
  envasesVacio,
  enviarAlertaAdminClienteEnDb,
  fechaLegible,
  formatMoney,
  hoyISO,
  indexarVisitasPorCliente,
  pasarExtrasAPermanentesEnDb,
  resolverAlertaAdminClienteEnDb,
  stockDeRepartidor,
  stockVacio,
  textoEnvasesPrestados,
  totalEnvasesPrestados,
  uid,
  urlGoogleMaps,
  urlWhatsApp,
} from "../utils/formatters";
import {
  moverClienteEnDia,
  ordenClienteEnDia,
  ordenarClientesPorDia,
} from "../dayRouteOrdering";
import {
  agruparClientesPorDiaDeReparto,
  buscarClientesParaRepartidor,
  filtrarYAgruparClientesOtrosDias,
} from "../routeSearch";
import {
  DIAS_REPARTO_DEUDA,
  SIN_DIA_ASIGNADO_LABEL,
  groupClientsWithDebtByRoute,
} from "../clientDebtSummary";
import {
  CLIENTES_POR_BLOQUE,
  clientesVisiblesEnRecorrido,
  siguienteLimiteVisible,
} from "../routeListPagination";
import { formatClientAddress } from "../mendozaDepartments";
import { getPendingExtraContainersAlert } from "../containerLoanAlerts";
import { hasActiveClientAlert } from "../clientAdminAlerts";
import { applyDeliveryVisitMutation } from "../operationalIntegrity";
import { buildDriverClientMutation } from "../driverClientSave";
import {
  getClientDebtAging,
  getClientExtraContainersAging,
  getLastClientOrder,
} from "../clientDeliveryInsights";
import { Badge, Btn, Card, EmptyState, Screen, Sheet, TopBar } from "./ui";
import ClienteForm from "./ClienteForm";
import ClienteHistorial from "./ClienteHistorial";
import VisitaSheet, {
  ClienteVisitaCard,
  MostrarMasClientes,
  esVolverMasTarde,
} from "./VisitaSheet";

export function guardarClienteDeRepartidor({
  db,
  mutate,
  repartidorId,
  formData,
}) {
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

  const misClientes = useMemo(
    () => (db.clientes || []).filter((c) => c.repartidorId === repartidor.id),
    [db.clientes, repartidor.id]
  );

  const hoy = diaSemanaHoy();
  const fechaHoy = hoyISO();

  const deHoy = useMemo(
    () =>
      misClientes
        .filter((c) => (c.diasVisita || []).includes(hoy))
        .sort(
          (a, b) =>
            ordenClienteEnDia(a, hoy) - ordenClienteEnDia(b, hoy) ||
            (a.nombre || "").localeCompare(b.nombre || "")
        ),
    [misClientes, hoy]
  );

  const visitasHoy = useMemo(
    () =>
      (db.visitas || []).filter(
        (v) => v.repartidorId === repartidor.id && v.fecha === fechaHoy
      ),
    [db.visitas, repartidor.id, fechaHoy]
  );

  const visitaHoyPorCliente = useMemo(() => {
    const mapa = new Map();
    visitasHoy
      .slice()
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .forEach((v) => {
        mapa.set(v.clienteId, v);
      });
    return mapa;
  }, [visitasHoy]);

  const ultimaVisitaAnteriorPorCliente = useMemo(() => {
    const mapa = new Map();
    (db.visitas || [])
      .filter((v) => v.fecha < fechaHoy)
      .slice()
      .sort((a, b) => {
        const porFecha = (a.fecha || "").localeCompare(b.fecha || "");
        if (porFecha !== 0) return porFecha;
        return (a.timestamp || 0) - (b.timestamp || 0);
      })
      .forEach((v) => {
        mapa.set(v.clienteId, v);
      });
    return mapa;
  }, [db.visitas, fechaHoy]);

  const {
    clientesRecorrido,
    pendientes,
    citasSabadoActivas,
    pendientesAnterioresActivos,
    volverMasTarde,
    visitadosFinalizados,
  } = useMemo(() => {
    const pendientesAnt = misClientes
      .map((c) => {
        const visitaAnterior = ultimaVisitaAnteriorPorCliente.get(c.id);
        if (!esVolverMasTarde(visitaAnterior)) return null;
        return {
          ...c,
          pendienteDesde: visitaAnterior.fecha,
        };
      })
      .filter(Boolean);

    const idsCitaSabadoHoy = new Set(
      (db.visitas || [])
        .filter((v) => v.volverSabadoFecha === fechaHoy)
        .map((v) => v.clienteId)
    );

    const pendienteAnteriorPorId = new Map(
      pendientesAnt.map((c) => [c.id, c.pendienteDesde])
    );

    const clientesHoyConPendientes = deHoy.map((c) => {
      const pendienteDesde = pendienteAnteriorPorId.get(c.id);
      return {
        ...c,
        ...(pendienteDesde ? { pendienteDesde } : {}),
        citaSabado: idsCitaSabadoHoy.has(c.id),
      };
    });

    const idsDeHoy = new Set(deHoy.map((c) => c.id));
    const pendientesAnterioresExtra = pendientesAnt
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
      .filter((c) => idsCitaSabadoHoy.has(c.id) && !idsYaIncluidos.has(c.id))
      .map((c) => ({ ...c, citaSabado: true }))
      .sort(
        (a, b) =>
          ordenClienteEnDia(a, hoy) - ordenClienteEnDia(b, hoy) ||
          (a.nombre || "").localeCompare(b.nombre || "")
      );

    const recorrido = [
      ...clientesHoyConPendientes,
      ...pendientesAnterioresExtra,
      ...citasSabadoExtra,
    ];

    return {
      clientesRecorrido: recorrido,
      pendientes: recorrido.filter(
        (c) => !visitaHoyPorCliente.has(c.id) && !c.pendienteDesde && !c.citaSabado
      ),
      citasSabadoActivas: recorrido.filter(
        (c) => !visitaHoyPorCliente.has(c.id) && !!c.citaSabado
      ),
      pendientesAnterioresActivos: recorrido.filter(
        (c) => !visitaHoyPorCliente.has(c.id) && !!c.pendienteDesde && !c.citaSabado
      ),
      volverMasTarde: recorrido.filter((c) =>
        esVolverMasTarde(visitaHoyPorCliente.get(c.id))
      ),
      visitadosFinalizados: recorrido.filter((c) => {
        const visita = visitaHoyPorCliente.get(c.id);
        return visita && !esVolverMasTarde(visita);
      }),
    };
  }, [
    misClientes,
    ultimaVisitaAnteriorPorCliente,
    db.visitas,
    fechaHoy,
    deHoy,
    hoy,
    visitaHoyPorCliente,
  ]);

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
              aria-label="Salir del perfil"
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
          <RepartidorClientes
            db={db}
            mutate={mutate}
            repartidor={repartidor}
          />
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
                  } anterior${pendientesAnterioresCount !== 1 ? "es" : ""}`}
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
  const [mostrarDeudores, setMostrarDeudores] = useState(false);
  const [filtroDeudaDia, setFiltroDeudaDia] = useState("todos");
  const [diasAbiertos, setDiasAbiertos] = useState(
    () => new Set([diaSemanaHoy()])
  );
  const [diaOrdenando, setDiaOrdenando] = useState(null);
  const [clientePedidoHoy, setClientePedidoHoy] = useState(null);
  const [visitaEditandoHoy, setVisitaEditandoHoy] = useState(null);

  const hoy = diaSemanaHoy();
  const fechaHoy = hoyISO();

  const visitasPorCliente = useMemo(
    () => indexarVisitasPorCliente(db.visitas),
    [db.visitas]
  );

  function toggleDia(dia) {
    setDiasAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(dia)) siguiente.delete(dia);
      else siguiente.add(dia);
      return siguiente;
    });
  }

  function moverEnDia(clientId, dia, direccion) {
    const res = moverClienteEnDia({
      clientes: db.clientes,
      clientId,
      repartidorId: repartidor.id,
      dia,
      direccion,
    });
    if (res.changed) {
      mutate({ ...db, clientes: res.clientes });
    }
  }

  const clientesDelRepartidor = useMemo(
    () => db.clientes.filter((c) => c.repartidorId === repartidor.id),
    [db.clientes, repartidor.id]
  );

  const visitaHoyPorCliente = useMemo(() => {
    const mapa = new Map();
    (db.visitas || [])
      .filter((v) => v.repartidorId === repartidor.id && v.fecha === fechaHoy)
      .slice()
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .forEach((v) => mapa.set(v.clienteId, v));
    return mapa;
  }, [db.visitas, repartidor.id, fechaHoy]);

  const {
    clientesFiltrados: misClientes,
    gruposPorDia,
    clientesSinDia,
  } = useMemo(
    () =>
      agruparClientesPorDiaDeReparto({
        clientes: clientesDelRepartidor,
        textoBusqueda: busca,
      }),
    [clientesDelRepartidor, busca]
  );

  const fiadoMisClientes = useMemo(
    () =>
      groupClientsWithDebtByRoute({
        clientes: clientesDelRepartidor,
        repartidores: db.config.repartidores,
        repartidorId: repartidor.id,
        dia: filtroDeudaDia,
      }),
    [clientesDelRepartidor, db.config.repartidores, repartidor.id, filtroDeudaDia]
  );

  const totalFiadoMio = useMemo(
    () =>
      clientesDelRepartidor.reduce(
        (acc, c) => acc + Math.max(0, Number(c.deudaAcumulada) || 0),
        0
      ),
    [clientesDelRepartidor]
  );

  const cantidadDeudoresMios = useMemo(
    () =>
      clientesDelRepartidor.filter((c) => Number(c.deudaAcumulada) > 0).length,
    [clientesDelRepartidor]
  );

  const clienteDetalle = detalleId
    ? clientesDelRepartidor.find((c) => c.id === detalleId)
    : null;

  function abrirPedidoDirecto(cliente) {
    const visitaExistente = visitaHoyPorCliente.get(cliente.id) || null;
    setClientePedidoHoy(cliente);
    setVisitaEditandoHoy(visitaExistente);
  }

  function clienteAntesDeVisitaLocal(cliente, visita) {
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
      calcularDeltaExtrasCliente(visita),
      -1
    );
    copia.envasesPermanentes = aplicarRetiroPermanentes(
      envasesPermanentesDe(copia),
      combinarDescuentosPermanentes(visita),
      -1
    );
    return copia;
  }

  function stockAntesDeVisitaLocal(visita) {
    const actual = {
      ...stockVacio(),
      ...stockDeRepartidor(db, repartidor.id),
    };
    if (!visita) return actual;
    const deltaAnterior = calcularDeltaStockEnvases(visita);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      actual[p.key] = (actual[p.key] || 0) + (deltaAnterior[p.key] || 0);
    });
    return actual;
  }

  function guardarVisitaDirecta(nuevaVisita) {
    const result = applyDeliveryVisitMutation({
      state: db,
      visit: nuevaVisita,
      mutate,
    });
    if (result.ok) {
      setClientePedidoHoy(null);
      setVisitaEditandoHoy(null);
    }
    return result;
  }

  function guardar(f) {
    const result = guardarClienteDeRepartidor({
      db,
      mutate,
      repartidorId: repartidor.id,
      formData: f,
    });
    if (result.ok) setSheet(null);
  }

  function renderTarjetaClienteRepartidor(
    c,
    diaGrupo = null,
    indiceEnDia = -1,
    totalEnDia = 0,
    modoOrdenDia = false
  ) {
    const visitaHoy = visitaHoyPorCliente.get(c.id);
    const yaVisitadoHoy = !!visitaHoy;
    const ordenDelDia = diaGrupo ? ordenClienteEnDia(c, diaGrupo) : Infinity;
    const alertaExtras = getPendingExtraContainersAlert(
      c,
      PRODUCTOS_RETORNABLES
    );
    const visitasCliente = visitasPorCliente.get(c.id) || [];
    const ultimoPedido = getLastClientOrder(visitasCliente, PRODUCTOS);
    const antiguedadDeuda =
      c.deudaAcumulada > 0
        ? getClientDebtAging(c, visitasCliente, fechaHoy)
        : null;
    const antiguedadExtras = alertaExtras.hasPendingExtras
      ? getClientExtraContainersAging(
          c,
          visitasCliente,
          PRODUCTOS_RETORNABLES.map((p) => p.key),
          fechaHoy
        )
      : null;

    return (
      <Card
        key={`${diaGrupo || "sin-dia"}-${c.id}`}
        onClick={modoOrdenDia ? undefined : () => setDetalleId(c.id)}
        style={{ cursor: modoOrdenDia ? "default" : "pointer" }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {Number.isFinite(ordenDelDia) && (
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold flex-shrink-0"
                  style={{
                    background: C.primaryDark,
                    color: "#fff",
                  }}
                >
                  Orden {ordenDelDia}
                </span>
              )}
              <div className="font-bold text-sm">{c.nombre}</div>
              {yaVisitadoHoy && <Badge tone="success">Visitado hoy</Badge>}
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
                {ultimoPedido.fecha ? ` (${fechaLegible(ultimoPedido.fecha)})` : ""}
              </div>
            )}

            {alertaExtras.hasPendingExtras && (
              <div
                className="rounded-xl px-2.5 py-1.5 mt-2 text-[11px] font-bold"
                style={{
                  background: C.warningBg,
                  border: `1px solid ${C.warning}`,
                  color: C.warning,
                }}
              >
                ⚠️ Envase prestado pendiente: {alertaExtras.summaryText}
                {antiguedadExtras ? ` (${antiguedadExtras.label})` : ""} ·
                Reclamar devolución o pasar a permanente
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
                <Badge key={d} tone={d === hoy ? "success" : "accent"}>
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
                </Badge>
              )}

              {c.maquinaFrioCalor && <Badge tone="accent">Máquina F/C</Badge>}
              {hasActiveClientAlert(c) && (
                <Badge tone="muted">Aviso a admin</Badge>
              )}
            </div>

            {!modoOrdenDia && (
              <div
                className="flex flex-wrap items-center gap-2 mt-2.5 pt-2"
                style={{ borderTop: `1px solid ${C.border}` }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => abrirPedidoDirecto(c)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  style={{
                    background: yaVisitadoHoy ? C.accentSoft : C.primary,
                    color: yaVisitadoHoy ? C.primary : "#fff",
                  }}
                >
                  <Plus size={14} />
                  {yaVisitadoHoy ? "Editar visita de hoy" : "Agregar pedido hoy"}
                </button>

                <button
                  type="button"
                  onClick={() => setDetalleId(c.id)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold"
                  style={{
                    background: C.bg,
                    color: C.primary,
                    border: `1px solid ${C.border}`,
                  }}
                >
                  Historial / Editar
                </button>
              </div>
            )}
          </div>

          {modoOrdenDia && diaGrupo ? (
            <div
              className="flex flex-col gap-1 flex-shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={indiceEnDia <= 0}
                onClick={() => moverEnDia(c.id, diaGrupo, "arriba")}
                className="p-2 rounded-lg disabled:opacity-30"
                style={{
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  color: C.primary,
                }}
                aria-label={`Subir a ${c.nombre} en ${diaGrupo}`}
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                disabled={indiceEnDia < 0 || indiceEnDia >= totalEnDia - 1}
                onClick={() => moverEnDia(c.id, diaGrupo, "abajo")}
                className="p-2 rounded-lg disabled:opacity-30"
                style={{
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  color: C.primary,
                }}
                aria-label={`Bajar a ${c.nombre} en ${diaGrupo}`}
              >
                <ArrowDown size={15} />
              </button>
            </div>
          ) : (
            <ChevronRight size={18} color={C.mutedLight} />
          )}
        </div>
      </Card>
    );
  }

  if (clienteDetalle) {
    return (
      <div>
        <ClienteHistorial
          cliente={clienteDetalle}
          db={db}
          onBack={() => setDetalleId(null)}
          onEditar={() => setSheet(clienteDetalle)}
          onEnviarAlertaAdmin={({ motivo, nota }) =>
            enviarAlertaAdminClienteEnDb(db, mutate, {
              clientId: clienteDetalle.id,
              motivo,
              nota,
              repartidor,
            })
          }
          onCancelarAlertaAdmin={() =>
            resolverAlertaAdminClienteEnDb(db, mutate, clienteDetalle.id)
          }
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

  const clienteActualSheet = clientePedidoHoy
    ? db.clientes.find((c) => c.id === clientePedidoHoy.id) || clientePedidoHoy
    : null;
  const clienteParaVisitaSheet =
    clienteActualSheet && visitaEditandoHoy
      ? clienteAntesDeVisitaLocal(clienteActualSheet, visitaEditandoHoy)
      : clienteActualSheet;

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
            placeholder="Buscar cliente de cualquier día para agregar pedido…"
            className="w-full rounded-xl pl-8 pr-8 py-2.5 text-sm outline-none"
            style={{ background: C.surface, border: `1px solid ${C.border}` }}
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca("")}
              style={{ position: "absolute", right: 9, top: 10 }}
            >
              <X size={16} color={C.muted} />
            </button>
          )}
        </div>

        <Btn icon={Plus} onClick={() => setSheet("nuevo")}>
          Nuevo
        </Btn>
      </div>

      {cantidadDeudoresMios > 0 && (
        <Card
          className="mb-3"
          style={{ background: C.dangerBg, border: `1px solid ${C.danger}` }}
        >
          <button
            type="button"
            onClick={() => setMostrarDeudores((abierto) => !abierto)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: C.danger }}
              >
                Fiado de mis clientes por reparto
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                {cantidadDeudoresMios} cliente
                {cantidadDeudoresMios !== 1 ? "s" : ""} · Total{" "}
                {formatMoney(totalFiadoMio)}
              </div>
            </div>
            <ChevronRight
              size={18}
              color={C.danger}
              style={{
                transform: mostrarDeudores ? "rotate(90deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>

          {mostrarDeudores && (
            <div
              className="mt-3 pt-2 flex flex-col gap-2"
              style={{ borderTop: `1px solid ${C.danger}` }}
            >
              <div>
                <div
                  className="text-[10px] font-bold uppercase mb-1"
                  style={{ color: C.muted }}
                >
                  Filtrar por día de reparto
                </div>
                <select
                  value={filtroDeudaDia}
                  onChange={(e) => setFiltroDeudaDia(e.target.value)}
                  className="w-full rounded-xl px-2.5 py-2 text-xs font-bold outline-none"
                  style={{
                    background: C.surface,
                    border: `1px solid ${C.border}`,
                    color: C.ink,
                  }}
                >
                  <option value="todos">Todos mis días</option>
                  {DIAS_REPARTO_DEUDA.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value={SIN_DIA_ASIGNADO_LABEL}>
                    {SIN_DIA_ASIGNADO_LABEL}
                  </option>
                </select>
              </div>

              {fiadoMisClientes.grupos.map((grupo) => (
                <div key={grupo.dia} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1 pt-1">
                    <span
                      className="text-[11px] font-extrabold uppercase tracking-wide"
                      style={{ color: C.danger }}
                    >
                      {grupo.dia} ({grupo.clientes.length})
                    </span>
                    <span
                      className="font-mono text-xs font-bold"
                      style={{ color: C.danger }}
                    >
                      Subtotal {formatMoney(grupo.subtotalDeuda)}
                    </span>
                  </div>

                  {grupo.clientes.map((c) => {
                    const ant = getClientDebtAging(
                      c,
                      visitasPorCliente.get(c.id) || [],
                      fechaHoy
                    );
                    return (
                      <div
                        key={`deuda-rep-${grupo.dia}-${c.id}`}
                        className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                        style={{
                          background: C.surface,
                          border: `1px solid ${C.border}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setDetalleId(c.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {c.ordenEnDia !== null && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-extrabold"
                                style={{
                                  background: C.primaryDark,
                                  color: "#fff",
                                }}
                              >
                                Orden {c.ordenEnDia}
                              </span>
                            )}
                            <span className="text-sm font-bold truncate">
                              {c.nombre}
                            </span>
                          </div>
                          <div
                            className="text-[10px] truncate"
                            style={{ color: C.muted }}
                          >
                            {formatClientAddress(c.direccion, c.departamento)}
                          </div>
                          {ant && (
                            <div
                              className="text-[10px] font-semibold mt-0.5"
                              style={{ color: C.danger }}
                            >
                              {ant.label}
                            </div>
                          )}
                        </button>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div
                            className="font-mono font-extrabold text-sm"
                            style={{ color: C.danger }}
                          >
                            {formatMoney(c.deudaAcumulada)}
                          </div>
                          <button
                            type="button"
                            onClick={() => abrirPedidoDirecto(c)}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold"
                            style={{ background: C.primary, color: "#fff" }}
                          >
                            Pedido
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {misClientes.length === 0 ? (
        <EmptyState
          icon={Users}
          title={busca ? "Sin resultados" : "Todavía no tenés clientes"}
          text={
            busca
              ? "Probá con otro nombre, dirección o departamento."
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
        <div className="flex flex-col gap-3">
          {gruposPorDia.map(({ dia, clientes: clientesDia }) => {
            if (clientesDia.length === 0) return null;
            const abierto = busca.trim() ? true : diasAbiertos.has(dia);
            const esHoy = dia === hoy;
            const modoOrdenDia = !busca.trim() && diaOrdenando === dia;

            return (
              <div key={dia}>
                <button
                  type="button"
                  onClick={() => toggleDia(dia)}
                  className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
                  style={{
                    background: esHoy ? C.accentSoft : C.surface,
                    border: `1px solid ${esHoy ? C.accent : C.border}`,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center font-extrabold text-xs"
                      style={{
                        background: esHoy ? C.primary : C.bg,
                        color: esHoy ? "#fff" : C.primary,
                      }}
                    >
                      {dia.slice(0, 3)}
                    </div>

                    <div className="text-left">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">
                          Reparto {dia}
                        </span>
                        {esHoy && <Badge tone="accent">Hoy</Badge>}
                      </div>
                      <div className="text-[10px]" style={{ color: C.muted }}>
                        {clientesDia.length} cliente
                        {clientesDia.length !== 1 ? "s" : ""} · en orden de
                        recorrido
                      </div>
                    </div>
                  </div>

                  <ChevronRight
                    size={18}
                    color={C.muted}
                    style={{
                      transform: abierto ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform 0.2s",
                    }}
                  />
                </button>

                {abierto && (
                  <div className="flex flex-col gap-2 mt-2">
                    {!busca.trim() && clientesDia.length > 1 && (
                      <div className="flex items-center justify-between px-1">
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: C.muted }}
                        >
                          {modoOrdenDia
                            ? "Usá ↑ y ↓ para acomodar la ruta del día"
                            : "Tocá un cliente para ver historial"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDiaOrdenando((actual) =>
                              actual === dia ? null : dia
                            )
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                          style={{
                            background: modoOrdenDia ? C.primary : C.surface,
                            color: modoOrdenDia ? "#fff" : C.primary,
                            border: `1px solid ${
                              modoOrdenDia ? C.primary : C.border
                            }`,
                          }}
                        >
                          <ArrowUpDown size={12} />
                          <span>{modoOrdenDia ? "Listo" : "Ordenar ruta"}</span>
                        </button>
                      </div>
                    )}

                    {clientesDia.map((c, idx) =>
                      renderTarjetaClienteRepartidor(
                        c,
                        dia,
                        idx,
                        clientesDia.length,
                        modoOrdenDia
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {clientesSinDia.length > 0 && (
            <div>
              <div
                className="text-xs font-bold uppercase tracking-wide mb-2"
                style={{ color: C.danger }}
              >
                Sin día asignado ({clientesSinDia.length})
              </div>
              <div className="flex flex-col gap-2">
                {clientesSinDia.map((c) =>
                  renderTarjetaClienteRepartidor(c, null)
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {clienteParaVisitaSheet && (
        <VisitaSheet
          cliente={clienteParaVisitaSheet}
          visitaInicial={visitaEditandoHoy}
          precios={db.config.precios}
          preciosEnvasesRotos={db.config.preciosEnvasesRotos}
          stockActivo={db.config.stockActivo}
          stockRepartidor={stockAntesDeVisitaLocal(visitaEditandoHoy)}
          historialVisitas={
            visitasPorCliente.get(clienteParaVisitaSheet.id) || []
          }
          subscriptions={db.subscriptions || []}
          onPasarExtrasAPermanentes={(clienteId) => {
            const actualizado = pasarExtrasAPermanentesEnDb(
              db,
              mutate,
              clienteId
            );
            if (actualizado) setClientePedidoHoy(actualizado);
          }}
          onEnviarAlertaAdmin={({ motivo, nota }) => {
            const result = enviarAlertaAdminClienteEnDb(db, mutate, {
              clientId: clienteParaVisitaSheet.id,
              motivo,
              nota,
              repartidor,
            });
            if (result.ok && result.cliente) setClientePedidoHoy(result.cliente);
            return result;
          }}
          onCancelarAlertaAdmin={() => {
            const result = resolverAlertaAdminClienteEnDb(
              db,
              mutate,
              clienteParaVisitaSheet.id
            );
            if (result.ok && result.cliente) setClientePedidoHoy(result.cliente);
            return result;
          }}
          onClose={() => {
            setClientePedidoHoy(null);
            setVisitaEditandoHoy(null);
          }}
          onGuardar={guardarVisitaDirecta}
        />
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

  const resultadosBusqueda = useMemo(() => {
    if (!textoBusqueda) return [];
    return buscarClientesParaRepartidor({
      clientes: clientesParaBusqueda,
      repartidores: db.config.repartidores,
      repartidorId: repartidor.id,
      textoBusqueda,
    });
  }, [
    textoBusqueda,
    clientesParaBusqueda,
    db.config.repartidores,
    repartidor.id,
  ]);

  const clientesFiltrados = clientes;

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

  const pendientesTotales = clientes.filter(
    (c) => !visitaPorCliente.has(c.id) && !c.pendienteDesde && !c.citaSabado
  );

  const citasSabadoTotales = clientes.filter(
    (c) => !visitaPorCliente.has(c.id) && !!c.citaSabado
  );

  const pendientesAnterioresTotales = clientes.filter(
    (c) => !visitaPorCliente.has(c.id) && !!c.pendienteDesde && !c.citaSabado
  );

  const volverMasTardeTotales = clientes.filter((c) =>
    esVolverMasTarde(visitaPorCliente.get(c.id))
  );

  const visitadosFinalizadosTotales = clientes.filter((c) => {
    const visita = visitaPorCliente.get(c.id);
    return visita && !esVolverMasTarde(visita);
  });

  const pendientes = clientesFiltrados.filter(
    (c) => !visitaPorCliente.has(c.id) && !c.pendienteDesde && !c.citaSabado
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
    (c) => !visitaPorCliente.has(c.id) && !!c.pendienteDesde && !c.citaSabado
  );

  const volverMasTarde = clientesFiltrados.filter((c) =>
    esVolverMasTarde(visitaPorCliente.get(c.id))
  );

  const visitadosFinalizados = clientesFiltrados.filter((c) => {
    const visita = visitaPorCliente.get(c.id);
    return visita && !esVolverMasTarde(visita);
  });

  const idsRecorridoActual = new Set(clientes.map((c) => c.id));

  const visitadosExtraHoy = todosLosClientes.filter((c) => {
    if (idsRecorridoActual.has(c.id)) return false;
    const visita = visitaPorCliente.get(c.id);
    if (!visita) return false;
    if (esVolverMasTarde(visita)) return false;
    if (textoBusqueda) {
      const nombre = (c.nombre || "").toLowerCase();
      const direccion = (c.direccion || "").toLowerCase();
      if (!nombre.includes(textoBusqueda) && !direccion.includes(textoBusqueda)) {
        return false;
      }
    }
    return true;
  });

  const visitadosParaMostrar = [...visitadosFinalizados, ...visitadosExtraHoy];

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
      clientes: clientesGrupo.filter((c) => idsDiasAnterioresVisibles.has(c.id)),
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
      calcularDeltaExtrasCliente(visita),
      -1
    );
    copia.envasesPermanentes = aplicarRetiroPermanentes(
      envasesPermanentesDe(copia),
      combinarDescuentosPermanentes(visita),
      -1
    );
    return copia;
  }

  function stockAntesDeVisita(visita) {
    const actual = {
      ...stockVacio(),
      ...stockDeRepartidor(db, repartidor.id),
    };
    if (!visita) return actual;
    const deltaAnterior = calcularDeltaStockEnvases(visita);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      actual[p.key] = (actual[p.key] || 0) + (deltaAnterior[p.key] || 0);
    });
    return actual;
  }

  function guardarVisita(cliente, nuevaVisita) {
    const result = applyDeliveryVisitMutation({
      state: db,
      visit: nuevaVisita,
      mutate,
    });
    if (result.ok) {
      setActivo(null);
      setVisitaEditando(null);
    }
    return result;
  }

  const activoActual = activo
    ? (db.clientes || []).find((c) => c.id === activo.id) || activo
    : null;

  const clienteParaSheet =
    activoActual && visitaEditando
      ? clienteAntesDeVisita(activoActual, visitaEditando)
      : activoActual;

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
                const quedoVolverMasTarde = esVolverMasTarde(visitaHoy);
                const diasHabituales = c.diasVisita || [];
                const correspondeHoy = diasHabituales.includes(diaActual);
                const ordenDeHoy = ordenClienteEnDia(c, diaActual);
                const esDeOtroRepartidor = c.esDeOtroRepartidor;
                const visitasCli = visitasPorCliente.get(c.id) || [];
                const ultimoPedido = getLastClientOrder(visitasCli, PRODUCTOS, {
                  excludeVisitId: visitaHoy?.id || null,
                });
                const antiguedadDeuda =
                  Number(c.deudaAcumulada) > 0
                    ? getClientDebtAging(c, visitasCli, fechaHoy)
                    : null;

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
                    style={{
                      cursor: esDeOtroRepartidor ? "default" : "pointer",
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-xs"
                        style={{
                          background: yaVisitadoHoy
                            ? C.successBg
                            : C.accentSoft,
                          color: yaVisitadoHoy ? C.success : C.primary,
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
                          <div className="font-bold text-sm">{c.nombre}</div>

                          {esDeOtroRepartidor && (
                            <Badge tone="warning">
                              Recorrido de {c.nombreRepartidor}
                            </Badge>
                          )}

                          {yaVisitadoHoy && (
                            <Badge
                              tone={
                                quedoVolverMasTarde ? "warning" : "success"
                              }
                            >
                              {quedoVolverMasTarde
                                ? "Volver más tarde"
                                : "Visitado hoy"}
                            </Badge>
                          )}

                          {!yaVisitadoHoy &&
                            correspondeHoy &&
                            !esDeOtroRepartidor && (
                              <Badge tone="success">Corresponde hoy</Badge>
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
                          <span>
                            {formatClientAddress(c.direccion, c.departamento)}
                          </span>
                        </a>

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
                              <Badge tone="danger">Sin día asignado</Badge>
                            ) : (
                              diasHabituales.map((dia) => (
                                <Badge
                                  key={`${c.id}-${dia}`}
                                  tone={dia === diaActual ? "success" : "accent"}
                                >
                                  {dia === diaActual ? `${dia} · Hoy` : dia}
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
                            Cliente asignado al recorrido de{" "}
                            {c.nombreRepartidor}.
                          </div>
                        ) : (
                          !correspondeHoy &&
                          !yaVisitadoHoy && (
                            <div
                              className="text-[10px] mt-1.5 font-semibold"
                              style={{ color: C.warning }}
                            >
                              No corresponde al recorrido de hoy. Podés agregarle
                              un pedido extraordinario acá mismo.
                            </div>
                          )
                        )}

                        {getPendingExtraContainersAlert(
                          c,
                          PRODUCTOS_RETORNABLES
                        ).hasPendingExtras && (
                          <div
                            className="rounded-xl px-2.5 py-1.5 mt-1.5 text-[11px] font-bold"
                            style={{
                              background: C.warningBg,
                              border: `1px solid ${C.warning}`,
                              color: C.warning,
                            }}
                          >
                            ⚠️ Envase prestado pendiente:{" "}
                            {
                              getPendingExtraContainersAlert(
                                c,
                                PRODUCTOS_RETORNABLES
                              ).summaryText
                            }{" "}
                            · Reclamar devolución o pasar a permanente
                          </div>
                        )}

                        {Number(c.deudaAcumulada) > 0 && (
                          <div className="mt-1.5">
                            <Badge tone="danger">
                              Debe {formatMoney(c.deudaAcumulada)}
                              {antiguedadDeuda
                                ? ` · ${antiguedadDeuda.label}`
                                : ""}
                            </Badge>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {totalEnvasesPrestados(envasesPermanentesDe(c)) >
                            0 && (
                            <Badge tone="accent">
                              Permanentes:{" "}
                              {textoEnvasesPrestados(envasesPermanentesDe(c))}
                            </Badge>
                          )}

                          {totalEnvasesPrestados(envasesExtraDe(c)) > 0 && (
                            <Badge tone="warning">
                              Extra: {textoEnvasesPrestados(envasesExtraDe(c))}
                            </Badge>
                          )}
                        </div>

                        {!esDeOtroRepartidor && (
                          <div
                            className="mt-2 pt-2"
                            style={{ borderTop: `1px solid ${C.border}` }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                yaVisitadoHoy
                                  ? abrirVisitaExistente(c)
                                  : abrirNuevaVisita(c)
                              }
                              className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                              style={{
                                background: yaVisitadoHoy
                                  ? C.accentSoft
                                  : C.primary,
                                color: yaVisitadoHoy ? C.primary : "#fff",
                              }}
                            >
                              <Plus size={14} />
                              {yaVisitadoHoy
                                ? "Editar visita de hoy"
                                : "Agregar pedido hoy"}
                            </button>
                          </div>
                        )}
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
                            style={{ background: C.successBg }}
                            aria-label={`Abrir WhatsApp de ${c.nombre}`}
                          >
                            <MessageCircle size={13} color={C.success} />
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
                          <MapPin size={13} color={C.primary} />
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
                  puedeBajar={
                    tienePos && posEnRuta < rutaDiaOrdenada.length - 1
                  }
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
                style={{ background: C.accentSoft }}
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
                    style={{ color: C.mutedLight }}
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
                          style={{ color: C.primary }}
                        >
                          {dia} ({clientesGrupo.length})
                        </div>

                        <div className="flex flex-col gap-2">
                          {clientesGrupo.map((c) => {
                            const ordenEnDia = ordenClienteEnDia(c, dia);
                            const visitasCli = visitasPorCliente.get(c.id) || [];
                            const ultimoPedido = getLastClientOrder(
                              visitasCli,
                              PRODUCTOS
                            );
                            const antiguedadDeuda =
                              Number(c.deudaAcumulada) > 0
                                ? getClientDebtAging(c, visitasCli, fechaHoy)
                                : null;

                            return (
                              <Card
                                key={`anterior-${dia}-${c.id}`}
                                onClick={() => abrirNuevaVisita(c)}
                                style={{ cursor: "pointer" }}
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

                                    {ultimoPedido && (
                                      <div
                                        className="text-[11px] mt-1 truncate"
                                        style={{ color: C.muted }}
                                      >
                                        Último pedido: {ultimoPedido.summaryText}
                                      </div>
                                    )}

                                    {Number(c.deudaAcumulada) > 0 && (
                                      <div className="mt-1">
                                        <Badge tone="danger">
                                          Debe {formatMoney(c.deudaAcumulada)}
                                          {antiguedadDeuda
                                            ? ` · ${antiguedadDeuda.label}`
                                            : ""}
                                        </Badge>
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
                                      style={{ color: C.mutedLight }}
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
          preciosEnvasesRotos={db.config.preciosEnvasesRotos}
          stockActivo={db.config.stockActivo}
          stockRepartidor={stockAntesDeVisita(visitaEditando)}
          historialVisitas={
            visitasPorCliente.get(clienteParaSheet.id) || []
          }
          subscriptions={db.subscriptions || []}
          onPasarExtrasAPermanentes={(clienteId) => {
            const actualizado = pasarExtrasAPermanentesEnDb(
              db,
              mutate,
              clienteId
            );
            if (actualizado) setActivo(actualizado);
          }}
          onEnviarAlertaAdmin={({ motivo, nota }) => {
            const result = enviarAlertaAdminClienteEnDb(db, mutate, {
              clientId: clienteParaSheet.id,
              motivo,
              nota,
              repartidor,
            });
            if (result.ok && result.cliente) setActivo(result.cliente);
            return result;
          }}
          onCancelarAlertaAdmin={() => {
            const result = resolverAlertaAdminClienteEnDb(
              db,
              mutate,
              clienteParaSheet.id
            );
            if (result.ok && result.cliente) setActivo(result.cliente);
            return result;
          }}
          onClose={() => {
            setActivo(null);
            setVisitaEditando(null);
          }}
          onGuardar={(visita) => guardarVisita(activoActual, visita)}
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
