import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Boxes,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Download,
  Edit2,
  LogOut,
  MapPin,
  MessageCircle,
  PieChart,
  Plus,
  Printer,
  Receipt,
  Save,
  Search,
  Settings2,
  Trash2,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
} from "lucide-react";
import { C, CATEGORIAS_GASTO, DIAS, PRODUCTOS, PRODUCTOS_RETORNABLES } from "../constants";
import {
  aplicarDeltaEnvases,
  aplicarRetiroPermanentes,
  calcularDeltaExtrasCliente,
  calcularDeltaStockEnvases,
  categoriaDeGasto,
  clone,
  combinarDescuentosPermanentes,
  diaSemanaDeFecha,
  diaSemanaHoy,
  envasesExtraDe,
  envasesPermanentesDe,
  envasesVacio,
  exportarClientesCSV,
  exportarGastosCSV,
  exportarVisitasCSV,
  fechaLegible,
  formatMoney,
  hoyISO,
  indexarVisitasPorCliente,
  pasarExtrasAPermanentesEnDb,
  resolverAlertaAdminClienteEnDb,
  resumenExtrasVisitas,
  resumenPreciosEspeciales,
  stockDeRepartidor,
  stockExtraClientes,
  stockPermanenteClientes,
  stockPrestadoClientes,
  textoDevoluciones,
  textoEnvasesPrestados,
  textoExtrasPrestados,
  textoExtrasRetirados,
  textoPermanentesRetirados,
  totalEnvasesCliente,
  totalEnvasesPrestados,
  uid,
  urlGoogleMaps,
  urlWhatsApp,
} from "../utils/formatters";
import {
  APP_BRAND_NAME,
  APP_DEFAULT_DRIVER_NAME,
  APP_VARIANT,
  APP_VERSION,
} from "../appVersion";
import {
  FONT_SIZE_OPTIONS,
  normalizeFontSizePreference,
} from "../fontSizePreference";
import {
  applyDeliveryVisitMutation,
  deleteClientGuard,
  deleteClientMutation,
  deleteDeliveryVisitMutation,
  deleteDriverGuard,
  deleteDriverMutation,
  totalStreetDebt,
} from "../operationalIntegrity";
import {
  SUBSCRIPTION_CONTAINER_TYPES,
  SUBSCRIPTION_QUOTAS,
  changeSubscriptionPromotion,
  canSelectSubscription,
  clientSubscriptionSummaryView,
  createSubscription,
  deletePromotion,
  formatVisitProductsText,
  getPeriod,
  recordSubscriptionPayment,
  removeClientSubscription,
  resetClientSubscription,
  resolveClientSubscriptionForPeriod,
  subscriptionMetrics,
  subscriptionPeriodMetrics,
  subscriptionProductFullLabel,
  subscriptionProductKey,
  subscriptionProductShortLabel,
  subscriptionSummaryFrom,
  subscriptionUsageHistory,
  upsertPromotion,
  validatePromotion,
} from "../dispenserSubscriptions";
import {
  isDashboardDateInRange,
} from "../dashboardCalendarFilters";
import {
  formatClientAddress,
} from "../mendozaDepartments";
import {
  DIAS_REPARTO_DEUDA,
  SIN_DIA_ASIGNADO_LABEL,
  groupClientsWithDebtByRoute,
  summarizeClientsWithDebt,
} from "../clientDebtSummary";
import {
  clientSpecialPriceEntries,
  isComplimentaryVisit,
} from "../specialPricing";
import {
  createInstallmentPlan,
  generateInstallmentExpenses,
  installmentPlanProgress,
} from "../installmentExpenses";
import {
  METODOS_PAGO_GASTO,
  metodoPagoDeGasto,
  obtenerDetalleMedidorDashboard,
  resumenGastosPorMetodoPago,
} from "../dashboardPaymentBreakdowns";
import {
  CLIENTES_POR_BLOQUE,
  clientesVisiblesEnRecorrido,
  siguienteLimiteVisible,
} from "../routeListPagination";
import {
  moverClienteEnDia,
  ordenClienteEnDia,
  ordenarClientesPorDia,
  ubicarClienteEnDia,
} from "../dayRouteOrdering";
import {
  normalizarPreciosEnvasesRotos,
  textoEnvasesRotos,
} from "../brokenContainerCharges";
import {
  ENVASES_FILTRABLES,
  PERIODOS_MOVIMIENTOS_ENVASES,
  movimientosDeEnvases,
} from "../containerMovementHistory";
import {
  ARTICULOS_STOCK,
  calcularStockEnCamionetas,
  calcularStockEnGalpon,
  combinarStockAdminConSalidas,
  stockInventarioDeRepartidor,
  stockInventarioVacio,
} from "../stockInventory";
import {
  calcularResumenBultosVendidos,
  formatearNumeroBultos,
} from "../sodaBulkCalculation";
import {
  buildClientCalendarReminderUrl,
} from "../googleCalendarLink";
import {
  buildMonthlyStatsPrintableHtml,
  computeMonthlyStatistics,
  getNewClientsForDate,
  getPreviousMonthPeriod,
} from "../monthlyStatistics";
import {
  clientAlertReasonLabel,
  getPendingClientAdminAlerts,
  hasActiveClientAlert,
} from "../clientAdminAlerts";
import { getClientDebtAging, getInactiveClients } from "../clientDeliveryInsights";
import { Badge, Btn, Card, EmptyState, Field, Input, Meter, Screen, Sheet, TopBar } from "./ui";
import RemitoFrioCalorSheet from "./RemitoFrioCalorSheet";
import AvisosRepartidoresCard from "./AvisosRepartidoresCard";
import RecuperarRepartidoresCard from "./RecuperarRepartidoresCard";
import ClienteForm from "./ClienteForm";
import ClienteHistorial from "./ClienteHistorial";
import VisitaSheet, { MostrarMasClientes } from "./VisitaSheet";

function AdminSuscripciones({ db, mutate }) {
  const [nombre, setNombre] = useState("");
  const [cantidadX20, setCantidadX20] = useState("4");
  const [productoKey, setProductoKey] = useState("b20");
  const [precioMensual, setPrecioMensual] = useState("");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [historialAbierto, setHistorialAbierto] = useState(null);
  const [planPersonalizadoClienteId, setPlanPersonalizadoClienteId] =
    useState(null);
  const [customCantidad, setCustomCantidad] = useState("6");
  const [customProductoKey, setCustomProductoKey] = useState("b20");
  const [customPrecio, setCustomPrecio] = useState("");
  const [remitoTarget, setRemitoTarget] = useState(null);
  const periodoActual = getPeriod();
  const metrics = subscriptionMetrics((db.subscriptions || []).filter((subscription) => subscription.periodo === periodoActual));

  function parsearImporteLimpio(valor) {
    const limpio = String(valor ?? "").replace(/[^\d]/g, "");
    return Number(limpio) || 0;
  }

  function savePromotion() {
    const cantNum = Number(String(cantidadX20).trim());
    const precioNum = parsearImporteLimpio(precioMensual);
    const shortLabel = subscriptionProductShortLabel({ productoKey });
    const promotion = {
      id: uid(),
      nombre: (nombre || "").trim() || `Plan ${cantNum} bidones ${shortLabel}`,
      cantidadX20: cantNum,
      precioMensual: precioNum,
      productoKey,
      activo: true,
    };
    const validation = validatePromotion(promotion);
    if (!validation.ok) {
      setOkMsg("");
      return setError(validation.error);
    }
    mutate({ ...db, promotions: upsertPromotion(db.promotions || [], promotion) });
    setNombre("");
    setPrecioMensual("");
    setError("");
    setOkMsg("Promoción creada ✓");
  }

  function crearYAsignarPlanPersonalizado(client, currentSubscription) {
    const cantNum = Number(String(customCantidad).trim());
    const precioNum = parsearImporteLimpio(customPrecio);
    const shortLabel = subscriptionProductShortLabel({ productoKey: customProductoKey });
    const promotion = {
      id: uid(),
      nombre: `Plan ${cantNum} bidones ${shortLabel} (${client.nombre})`,
      cantidadX20: cantNum,
      precioMensual: precioNum,
      productoKey: customProductoKey,
      activo: true,
    };
    const validation = validatePromotion(promotion);
    if (!validation.ok) {
      setOkMsg("");
      return setError(validation.error);
    }

    try {
      const nextPromotions = upsertPromotion(db.promotions || [], promotion);
      let nextSubscriptions = (db.subscriptions || []).slice();
      let targetSub;

      if (currentSubscription) {
        targetSub = changeSubscriptionPromotion({
          subscription: currentSubscription,
          promotion,
        });
        const exists = nextSubscriptions.some(
          (item) => item.id === currentSubscription.id
        );
        nextSubscriptions = exists
          ? nextSubscriptions.map((item) =>
              item.id === currentSubscription.id ? targetSub : item
            )
          : [...nextSubscriptions, targetSub];
      } else {
        targetSub = createSubscription({
          client,
          promotion,
          subscriptions: nextSubscriptions,
        });
        nextSubscriptions = [...nextSubscriptions, targetSub];
      }

      const nextClients = db.clientes.map((item) =>
        item.id === client.id
          ? {
              ...item,
              abonoCancelado: false,
              subscriptionSummary: subscriptionSummaryFrom(targetSub),
            }
          : item
      );

      mutate({
        ...db,
        promotions: nextPromotions,
        subscriptions: nextSubscriptions,
        clientes: nextClients,
      });
      setPlanPersonalizadoClienteId(null);
      setCustomPrecio("");
      setError("");
      setOkMsg(`Plan de ${cantNum}×${shortLabel} asignado a ${client.nombre} ✓`);
    } catch (cause) {
      setError(cause.message);
    }
  }

  function selectSubscription(client, promotion) {
    try {
      const subscription = createSubscription({ client, promotion, subscriptions: db.subscriptions || [] });
      const clients = db.clientes.map((item) =>
        item.id === client.id
          ? {
              ...item,
              abonoCancelado: false,
              subscriptionSummary: subscriptionSummaryFrom(subscription),
            }
          : item
      );
      mutate({ ...db, clientes: clients, subscriptions: [...(db.subscriptions || []), subscription] });
      setError("");
    } catch (cause) { setError(cause.message); }
  }

  function pay(subscription, metodo) {
    const paid = recordSubscriptionPayment(subscription, { metodo });
    const subscriptions = db.subscriptions.map((item) => item.id === subscription.id ? paid : item);
    const clientes = db.clientes.map((client) => client.id === subscription.clienteId && client.subscriptionSummary?.subscriptionId === subscription.id ? { ...client, subscriptionSummary: { ...client.subscriptionSummary, estadoPago: "pagada" } } : client);
    mutate({ ...db, subscriptions, clientes });
  }

  function changePlan(subscription, promotion) {
    try {
      const changed = changeSubscriptionPromotion({ subscription, promotion });
      const existing = db.subscriptions || [];
      const exists = existing.some((item) => item.id === subscription.id);
      const subscriptions = exists
        ? existing.map((item) => (item.id === subscription.id ? changed : item))
        : [...existing, changed];
      const clientes = db.clientes.map((client) =>
        client.id === subscription.clienteId
          ? {
              ...client,
              abonoCancelado: false,
              subscriptionSummary: subscriptionSummaryFrom(changed),
            }
          : client
      );
      mutate({ ...db, clientes, subscriptions });
      setError("");
    } catch (cause) { setError(cause.message); }
  }

  function eliminarPromocion(promotionId) {
    mutate({
      ...db,
      promotions: deletePromotion(db.promotions || [], promotionId),
    });
    setError("");
    setOkMsg("Promoción eliminada ✓");
  }

  function reiniciarAbonoCliente(client, subscription) {
    try {
      const {
        subscription: resetSub,
        client: updatedClient,
        visits: updatedVisits,
      } = resetClientSubscription({
        subscription,
        client,
        visits: db.visitas || [],
      });
      const existing = db.subscriptions || [];
      const exists = existing.some((item) => item.id === resetSub.id);
      const nextSubscriptions = exists
        ? existing.map((item) => (item.id === resetSub.id ? resetSub : item))
        : [...existing, resetSub];
      const nextClients = db.clientes.map((item) =>
        item.id === client.id ? updatedClient : item
      );
      mutate({
        ...db,
        clientes: nextClients,
        subscriptions: nextSubscriptions,
        visitas: updatedVisits,
      });
      setError("");
      setOkMsg(`Abono de ${client.nombre} reiniciado a 0/${resetSub.cantidadX20} ✓`);
    } catch (cause) {
      setError(cause.message);
    }
  }

  function quitarAbonoCliente(client) {
    try {
      const {
        client: updatedClient,
        subscriptions: nextSubscriptions,
        visits: nextVisits,
      } = removeClientSubscription({
        client,
        subscriptions: db.subscriptions || [],
        visits: db.visitas || [],
        period: periodoActual,
      });
      const nextClients = db.clientes.map((item) =>
        item.id === client.id ? updatedClient : item
      );
      mutate({
        ...db,
        clientes: nextClients,
        subscriptions: nextSubscriptions,
        visitas: nextVisits,
      });
      setError("");
      setOkMsg(`Abono quitado a ${client.nombre} ✓`);
    } catch (cause) {
      setError(cause.message);
    }
  }

  return <div className="space-y-3">
    <Card><div className="font-bold text-sm mb-2">Promociones de máquina F/C</div>
      <Field label="Nombre (opcional)"><Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Plan 6 bidones o Plan empresa" /></Field>
      <Field label="Tipo de bidón del plan">
        <div className="flex gap-1.5">
          {SUBSCRIPTION_CONTAINER_TYPES.map((tipo) => {
            const activo = productoKey === tipo.key;
            return (
              <button
                key={tipo.key}
                type="button"
                onClick={() => setProductoKey(tipo.key)}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{
                  background: activo ? C.primary : C.bg,
                  color: activo ? "#fff" : C.ink,
                  border: `1px solid ${activo ? C.primary : C.border}`,
                }}
              >
                {tipo.label}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label={`Cantidad rápida o personalizada de bidones ${subscriptionProductShortLabel({ productoKey })}`}>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {SUBSCRIPTION_QUOTAS.map((n) => {
            const activo = Number(cantidadX20) === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => setCantidadX20(String(n))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{
                  background: activo ? C.primary : C.bg,
                  color: activo ? "#fff" : C.ink,
                  border: `1px solid ${activo ? C.primary : C.border}`,
                }}
              >
                {n}×{subscriptionProductShortLabel({ productoKey })}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[10px] font-semibold mb-1" style={{ color: C.muted }}>Bidones {subscriptionProductShortLabel({ productoKey })} (cualquier cantidad)</div>
            <Input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={cantidadX20}
              onChange={(e) => setCantidadX20(e.target.value)}
              placeholder="Ej: 5"
            />
          </div>
          <div>
            <div className="text-[10px] font-semibold mb-1" style={{ color: C.muted }}>Total mensual ($)</div>
            <Input
              type="number"
              inputMode="numeric"
              min="1"
              value={precioMensual}
              onChange={(e) => setPrecioMensual(e.target.value)}
              placeholder="Ej: 18000"
            />
          </div>
        </div>
      </Field>
      {error && <div className="text-xs font-semibold mb-2" style={{ color: C.danger }}>{error}</div>}
      {okMsg && <div className="text-xs font-semibold mb-2" style={{ color: C.success }}>{okMsg}</div>}
      <Btn size="sm" onClick={savePromotion} icon={Save}>Guardar promoción</Btn>
      {(db.promotions || []).map((promotion) => (
        <div key={promotion.id} className="flex items-center justify-between gap-2 text-xs mt-3">
          <span>
            {promotion.nombre}: {promotion.cantidadX20}×{subscriptionProductShortLabel(promotion)} · {formatMoney(promotion.precioMensual)}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                mutate({
                  ...db,
                  promotions: upsertPromotion(db.promotions, {
                    ...promotion,
                    activo: !promotion.activo,
                  }),
                })
              }
              className="font-semibold"
              style={{ color: C.primary }}
            >
              {promotion.activo ? "Desactivar" : "Activar"}
            </button>
            <button
              type="button"
              onClick={() => eliminarPromocion(promotion.id)}
              className="inline-flex items-center gap-1 font-semibold"
              style={{ color: C.danger }}
            >
              <Trash2 size={13} />
              Eliminar
            </button>
          </div>
        </div>
      ))}
    </Card>
    <Card><div className="font-bold text-sm mb-2">Resumen de suscripciones · {periodoActual}</div><div className="text-xs" style={{ color: C.muted }}>Pagado {formatMoney(metrics.paidTotal)} · Pendiente {formatMoney(metrics.pendingTotal)} · Vencido {formatMoney(metrics.overdueTotal)} · Cupo restante {metrics.remainingTotal}</div><div className="text-[10px] mt-2" style={{ color: C.muted }}>Los abonos se renuevan automáticamente al comenzar cada mes.</div></Card>
    {(db.clientes || []).filter((client) => client.maquinaFrioCalor).map((client) => {
      const summary = client.subscriptionSummary;
      const current = client.abonoCancelado
        ? null
        : resolveClientSubscriptionForPeriod({
            client,
            subscriptions: db.subscriptions || [],
            period: periodoActual,
          }) ||
          (db.subscriptions || []).find((item) => item.id === summary?.subscriptionId);
      const view = clientSubscriptionSummaryView({ client, subscription: current });
      const selectable = canSelectSubscription({ client, subscriptions: db.subscriptions || [] });
      const promocionesActivas = (db.promotions || []).filter((item) => item.activo);
      const promocionesParaCambio = current
        ? promocionesActivas.filter(
            (promotion) =>
              promotion.id !== current.promocionId &&
              !(
                Number(promotion.cantidadX20) === Number(current.cantidadX20) &&
                subscriptionProductKey(promotion) === subscriptionProductKey(current) &&
                (promotion.nombre === current.promocionNombre ||
                  Number(promotion.precioMensual) === Number(current.precioMensual))
              )
          )
        : [];
      const history = subscriptionUsageHistory({ clientId: client.id, subscriptions: db.subscriptions || [], visits: db.visitas || [] });
      const open = historialAbierto === client.id;
      const creandoPersonalizado = planPersonalizadoClienteId === client.id;
      const rep = (db.config.repartidores || []).find((r) => r.id === client.repartidorId);

      return <Card key={client.id}>
        <div className="flex items-start justify-between gap-2">
          <div className="font-bold text-sm">{client.nombre}</div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setRemitoTarget({ client, subscription: current, repartidorNombre: rep?.nombre || APP_BRAND_NAME })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
              style={{ background: C.accentSoft, color: C.primary }}
            >
              Remito y Firma F/C
            </button>
            <a
              href={buildClientCalendarReminderUrl({
                cliente: client,
                fechaISO: hoyISO(),
                motivo: "Abono y mantenimiento Frío/Calor",
              })}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              style={{ background: C.bg, color: C.primary, border: `1px solid ${C.border}` }}
            >
              <CalendarDays size={12} />
              Calendar
            </a>
          </div>
        </div>
        {!current ? <>
          <div className="text-xs my-1" style={{ color: C.muted }}>{view.label}</div>
          {selectable.ok && <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${C.border}` }}>
            <div className="text-[10px] font-bold mb-1" style={{ color: C.muted }}>Asignar plan de abono</div>
            {promocionesActivas.length > 0 ? <div className="flex flex-wrap gap-2">{promocionesActivas.map((promotion) => <button key={promotion.id} onClick={() => selectSubscription(client, promotion)} className="text-xs font-semibold" style={{ color: C.primary }}>Asignar {promotion.nombre} ({promotion.cantidadX20}×{subscriptionProductShortLabel(promotion)})</button>)}</div> : <div className="text-xs" style={{ color: C.muted }}>Creá o activá una promoción arriba o armá un plan personalizado acá abajo.</div>}
          </div>}
        </> : <>
          <div className="text-xs mt-1" style={{ color: C.muted }}>{view.period} · {view.label} · {view.consumed}/{current.cantidadX20}×{subscriptionProductShortLabel(current)} entregados · quedan {view.remaining}</div>
          {current.estadoPago !== "pagada" && <div className="mt-1"><button className="text-xs font-semibold mr-2" onClick={() => pay(current, "efectivo")} style={{ color: C.primary }}>Cobrar efectivo</button><button className="text-xs font-semibold" onClick={() => pay(current, "mercadopago")} style={{ color: C.primary }}>Cobrar Mercado Pago</button></div>}
          {promocionesParaCambio.length > 0 && <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${C.border}` }}><div className="text-[10px] font-bold mb-1" style={{ color: C.muted }}>Cambiar plan de abono</div><div className="flex flex-wrap gap-2">{promocionesParaCambio.map((promotion) => <button key={promotion.id} onClick={() => changePlan(current, promotion)} className="text-xs font-semibold" style={{ color: C.primary }}>Cambiar a {promotion.nombre} ({promotion.cantidadX20}×{subscriptionProductShortLabel(promotion)})</button>)}</div></div>}
          <div className="mt-2 pt-2 flex flex-wrap gap-2" style={{ borderTop: `1px solid ${C.border}` }}>
            <button
              type="button"
              onClick={() => reiniciarAbonoCliente(client, current)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold"
              style={{ background: C.accentSoft, color: C.primary }}
            >
              Reiniciar abono (0 entregados)
            </button>
            <button
              type="button"
              onClick={() => quitarAbonoCliente(client)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1"
              style={{ background: C.dangerBg, color: C.danger }}
            >
              <Trash2 size={13} />
              Eliminar / Quitar abono
            </button>
          </div>
        </>}

        <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${C.border}` }}>
          {!creandoPersonalizado ? (
            <button
              type="button"
              onClick={() => {
                setPlanPersonalizadoClienteId(client.id);
                setCustomCantidad(String(current?.cantidadX20 || 6));
                setCustomProductoKey(subscriptionProductKey(current));
                setCustomPrecio(String(current?.precioMensual || ""));
              }}
              className="text-xs font-bold"
              style={{ color: C.primary }}
            >
              + Crear plan personalizado para este cliente
            </button>
          ) : (
            <div className="rounded-xl p-2.5" style={{ background: C.bg }}>
              <div className="text-[11px] font-bold mb-2" style={{ color: C.primary }}>
                Plan personalizado para {client.nombre}
              </div>
              <div className="flex gap-1.5 mb-2">
                {SUBSCRIPTION_CONTAINER_TYPES.map((tipo) => {
                  const activo = customProductoKey === tipo.key;
                  return (
                    <button
                      key={tipo.key}
                      type="button"
                      onClick={() => setCustomProductoKey(tipo.key)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold"
                      style={{
                        background: activo ? C.primary : C.surface,
                        color: activo ? "#fff" : C.ink,
                        border: `1px solid ${activo ? C.primary : C.border}`,
                      }}
                    >
                      {tipo.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={customCantidad}
                  onChange={(e) => setCustomCantidad(e.target.value)}
                  placeholder={`Bidones ${subscriptionProductShortLabel({ productoKey: customProductoKey })}`}
                />
                <Input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={customPrecio}
                  onChange={(e) => setCustomPrecio(e.target.value)}
                  placeholder="Precio mensual $"
                />
              </div>
              <div className="flex gap-2">
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => setPlanPersonalizadoClienteId(null)}
                >
                  Cancelar
                </Btn>
                <Btn
                  size="sm"
                  onClick={() => crearYAsignarPlanPersonalizado(client, current)}
                >
                  Crear y asignar plan
                </Btn>
              </div>
            </div>
          )}
        </div>

        {history.length > 0 && <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${C.border}` }}>
          <button className="w-full flex items-center justify-between text-xs font-bold" onClick={() => setHistorialAbierto(open ? null : client.id)} style={{ color: C.primary }}><span>Historial de consumo</span><ChevronRight size={15} style={{ transform: open ? "rotate(90deg)" : "none" }} /></button>
          {open && <div className="mt-2 space-y-2">{history.map((subscription) => <div key={subscription.id} className="rounded-lg p-2 text-xs" style={{ background: C.soft }}><div className="font-bold">{subscription.periodo} · {subscription.promocionNombre || `${subscription.cantidadX20} bidones`}</div><div style={{ color: C.muted }}>{subscription.cantidadConsumida}/{subscription.cantidadX20} entregados · quedan {Math.max(0, Number(subscription.cantidadX20) - Number(subscription.cantidadConsumida || 0))} · {subscription.estadoPago === "pagada" ? "Pagado" : subscription.estadoPago === "vencida" ? "Vencido" : "Pendiente"}</div>{subscription.deliveries.length > 0 ? <div className="mt-1" style={{ color: C.muted }}>{subscription.deliveries.map((delivery, index) => <div key={`${delivery.fecha}-${index}`}>{String(delivery.fecha || "").split("T")[0]} · {delivery.cantidadX20} bidón{delivery.cantidadX20 === 1 ? "" : "es"}</div>)}</div> : <div className="mt-1" style={{ color: C.muted }}>Sin entregas registradas.</div>}</div>)}</div>}
        </div>}
      </Card>;
    })}
    {remitoTarget && (
      <RemitoFrioCalorSheet
        cliente={remitoTarget.client}
        subscription={remitoTarget.subscription}
        repartidorNombre={remitoTarget.repartidorNombre}
        onClose={() => setRemitoTarget(null)}
      />
    )}
  </div>;
}

export default function AdminApp({ db, mutate, onLogout, offline, initialTab = "inicio" }) {
  const [tab, setTab] = useState(initialTab);
  const [clienteAlertDestinoId, setClienteAlertDestinoId] = useState(null);

  const alertasClientesCount = useMemo(
    () =>
      getPendingClientAdminAlerts(db.clientes, db.config.repartidores).count,
    [db.clientes, db.config.repartidores]
  );

  function abrirClienteDesdeAlerta(clienteId) {
    setClienteAlertDestinoId(clienteId);
    setTab("clientes");
  }

  const tabs = [
    { key: "inicio", label: "Inicio", icon: BarChart3 },
    { key: "estadisticas", label: "Estadísticas", icon: TrendingUp },
    { key: "clientes", label: "Clientes", icon: Users, badge: alertasClientesCount },
    { key: "historial", label: "Recorridos", icon: ClipboardList },
    { key: "stock", label: "Stock", icon: Boxes },
    { key: "gastos", label: "Gastos", icon: Receipt },
    { key: "suscripciones", label: "Abono", icon: CreditCard },
    { key: "ajustes", label: "Ajustes", icon: Settings2 },
  ];

  return (
    <Screen>
      <TopBar
        title="Administrador"
        subtitle={fechaLegible(hoyISO()) + " · " + diaSemanaHoy()}
        tone="dark"
        right={
          <div className="flex items-center gap-1">
            <span className="flex items-center gap-1 px-1.5 mr-1">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: offline ? C.warning : C.accent }} />
              <span className="text-[10px] font-bold" style={{ color: C.accentSoft }}>{offline ? "sin conexión" : "en vivo"}</span>
            </span>
            <span
              className="text-[10px] font-semibold mr-1 whitespace-nowrap"
              style={{ color: "#B8CBD1" }}
            >
              Versión {APP_VERSION}
            </span>
            <button onClick={onLogout} className="p-2 rounded-full active:bg-white/10"><LogOut size={16} color="#fff" /></button>
          </div>
        }
      />
      <div className="app-content flex-1 overflow-y-auto px-4 py-4">
        <RecuperarRepartidoresCard
          db={db}
          mutate={mutate}
          defaultDriverName={APP_DEFAULT_DRIVER_NAME}
        />
        {tab === "inicio" && (
          <AdminDashboard
            db={db}
            mutate={mutate}
            onAbrirClienteAlerta={abrirClienteDesdeAlerta}
          />
        )}
        {tab === "estadisticas" && <AdminEstadisticas db={db} />}
        {tab === "clientes" && (
          <AdminClientes
            db={db}
            mutate={mutate}
            clienteInicialId={clienteAlertDestinoId}
            onConsumirClienteInicial={() => setClienteAlertDestinoId(null)}
          />
        )}
        {tab === "historial" && <AdminHistorial db={db} mutate={mutate} />}
        {tab === "stock" && <AdminStock db={db} mutate={mutate} />}
        {tab === "gastos" && <AdminGastos db={db} mutate={mutate} />}
        {tab === "suscripciones" && <AdminSuscripciones db={db} mutate={mutate} />}
        {tab === "ajustes" && <AdminAjustes db={db} mutate={mutate} />}
      </div>
      <div className="bottom-navigation flex-shrink-0 flex overflow-x-auto" style={{ background: C.surface, borderTop: `1px solid ${C.border}` }}>
        {tabs.map((t) => {
          const active = tab === t.key;
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className="flex-1 flex flex-col items-center gap-0.5 py-2.5 flex-shrink-0 relative"
              style={{ minWidth: 58 }}
            >
              <div className="relative">
                <Icon size={18} color={active ? C.primary : C.mutedLight} strokeWidth={active ? 2.4 : 2} />
                {t.badge > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center"
                    style={{ background: C.warning, color: "#fff" }}
                  >
                    {t.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold whitespace-nowrap" style={{ color: active ? C.primary : C.mutedLight }}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </Screen>
  );
}

/* ---------- Dashboard ---------- */
function CalendarioAdmin({ fechaSeleccionada, onSeleccionar, visitas, gastos }) {
  const [ySel, mSel, dSel] = fechaSeleccionada.split("-").map(Number);
  const [mesVisible, setMesVisible] = useState(
    () => new Date(ySel, mSel - 1, 1)
  );

  useEffect(() => {
    setMesVisible(new Date(ySel, mSel - 1, 1));
  }, [ySel, mSel]);

  const actividadPorFecha = useMemo(() => {
    const mapa = new Map();

    (visitas || []).forEach((v) => {
      if (!v.fecha) return;
      const actual = mapa.get(v.fecha) || { visitas: 0, gastos: 0 };
      actual.visitas += 1;
      mapa.set(v.fecha, actual);
    });

    (gastos || []).forEach((g) => {
      if (!g.fecha) return;
      const actual = mapa.get(g.fecha) || { visitas: 0, gastos: 0 };
      actual.gastos += 1;
      mapa.set(g.fecha, actual);
    });

    return mapa;
  }, [visitas, gastos]);

  const anio = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  const nombresMeses = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ];

  const primerDia = new Date(anio, mes, 1);
  // Convertimos domingo=0 a una grilla que empieza en lunes.
  const espaciosIniciales = (primerDia.getDay() + 6) % 7;
  const cantidadDias = new Date(anio, mes + 1, 0).getDate();
  const hoy = hoyISO();

  function isoDelDia(dia) {
    return (
      anio +
      "-" +
      String(mes + 1).padStart(2, "0") +
      "-" +
      String(dia).padStart(2, "0")
    );
  }

  function moverMes(delta) {
    setMesVisible(new Date(anio, mes + delta, 1));
  }

  const celdas = [
    ...Array(espaciosIniciales).fill(null),
    ...Array.from({ length: cantidadDias }, (_, i) => i + 1),
  ];

  while (celdas.length % 7 !== 0) celdas.push(null);

  return (
    <Card className="mb-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Calendario
          </div>
          <div className="text-sm font-bold mt-0.5">
            {diaSemanaDeFecha(fechaSeleccionada)} {fechaLegible(fechaSeleccionada)}
          </div>
        </div>

        {fechaSeleccionada !== hoy && (
          <Btn size="sm" variant="subtle" onClick={() => onSeleccionar(hoy)}>
            Hoy
          </Btn>
        )}
      </div>

      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={() => moverMes(-1)}
          className="w-9 h-9 rounded-xl font-extrabold text-lg"
          style={{ background: C.bg, color: C.primary, border: `1px solid ${C.border}` }}
          aria-label="Mes anterior"
        >
          ‹
        </button>

        <div className="font-extrabold text-sm">
          {nombresMeses[mes]} {anio}
        </div>

        <button
          type="button"
          onClick={() => moverMes(1)}
          className="w-9 h-9 rounded-xl font-extrabold text-lg"
          style={{ background: C.bg, color: C.primary, border: `1px solid ${C.border}` }}
          aria-label="Mes siguiente"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map((d) => (
          <div
            key={d}
            className="text-[10px] font-extrabold text-center py-1"
            style={{ color: C.mutedLight }}
          >
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {celdas.map((dia, idx) => {
          if (!dia) return <div key={`vacio-${idx}`} className="h-10" />;

          const iso = isoDelDia(dia);
          const seleccionado = iso === fechaSeleccionada;
          const esHoy = iso === hoy;
          const actividad = actividadPorFecha.get(iso);
          const tieneActividad = !!actividad && (actividad.visitas > 0 || actividad.gastos > 0);

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSeleccionar(iso)}
              className="h-10 rounded-xl flex flex-col items-center justify-center relative font-bold text-xs"
              style={{
                background: seleccionado ? C.primary : C.bg,
                color: seleccionado ? "#fff" : C.ink,
                border: `1px solid ${
                  seleccionado ? C.primary : esHoy ? C.accent : C.border
                }`,
              }}
            >
              <span>{dia}</span>

              {tieneActividad && (
                <span
                  className="w-1.5 h-1.5 rounded-full absolute bottom-1"
                  style={{ background: seleccionado ? "#fff" : C.accent }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="text-[10px] mt-2" style={{ color: C.mutedLight }}>
        Los días con un punto tienen visitas o gastos registrados.
      </div>
    </Card>
  );
}

function AdminDashboard({ db, mutate, onAbrirClienteAlerta = null }) {
  const hoy = hoyISO();
  const [rango, setRango] = useState("hoy"); // hoy | semana | mes | todo | dia
  const [fechaSeleccionada, setFechaSeleccionada] = useState(hoy);
  const [mostrarCalendario, setMostrarCalendario] = useState(false);
  const [mostrarVisitas, setMostrarVisitas] = useState(false);
  const [mostrarAbonos, setMostrarAbonos] = useState(false);
  const [mostrarNuevosHoy, setMostrarNuevosHoy] = useState(false);
  const [medidorDetalleTipo, setMedidorDetalleTipo] = useState(null);
  const [visitaEditandoId, setVisitaEditandoId] = useState(null);

  const nuevosClientesHoy = useMemo(
    () => getNewClientsForDate(db.clientes, hoy, db.config.repartidores),
    [db.clientes, hoy, db.config.repartidores]
  );

  const visitasPorCliente = useMemo(
    () => indexarVisitasPorCliente(db.visitas),
    [db.visitas]
  );

  const alertasClientes = useMemo(
    () => getPendingClientAdminAlerts(db.clientes, db.config.repartidores),
    [db.clientes, db.config.repartidores]
  );

  function toggleMedidorDetalle(tipo) {
    setMedidorDetalleTipo((actual) => (actual === tipo ? null : tipo));
  }

  const visitaEditando = db.visitas.find((visit) => visit.id === visitaEditandoId) || null;
  const clienteDeVisitaEditando = visitaEditando
    ? db.clientes.find((client) => client.id === visitaEditando.clienteId) || null
    : null;

  function clienteAntesDeCorreccion(cliente, visita) {
    if (!cliente || !visita) return cliente;

    const copia = clone(cliente);
    copia.deudaAcumulada = Math.max(
      0,
      (Number(copia.deudaAcumulada) || 0) -
        (Number(visita.ajusteDeudaManual) || 0) -
        (Number(visita.deudaGenerada) || 0) +
        (Number(visita.deudaCobrada) || 0)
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

  function stockAntesDeCorreccion(visita) {
    const actual = stockDeRepartidor(db, visita.repartidorId);
    const deltaAnterior = calcularDeltaStockEnvases(visita);
    PRODUCTOS_RETORNABLES.forEach((producto) => {
      actual[producto.key] =
        (Number(actual[producto.key]) || 0) +
        (Number(deltaAnterior[producto.key]) || 0);
    });
    return actual;
  }

  function guardarCorreccion(visita) {
    const result = applyDeliveryVisitMutation({ state: db, visit: visita, mutate });
    if (result.ok) setVisitaEditandoId(null);
    return result;
  }

  function perteneceAlRango(fecha) {
    if (!fecha) return false;

    if (rango === "dia") return fecha === fechaSeleccionada;
    if (rango === "hoy") return fecha === hoy;

    if (rango === "semana" || rango === "mes") {
      return isDashboardDateInRange({
        date: fecha,
        range: rango,
        currentDate: hoy,
        weekStartsOn: db.config.inicioSemana,
      });
    }

    return true;
  }

  const visitasFiltradas = useMemo(
    () =>
      db.visitas
        .filter((v) => perteneceAlRango(v.fecha))
        .slice()
        .sort(
          (a, b) =>
            (b.fecha || "").localeCompare(a.fecha || "") ||
            (b.timestamp || 0) - (a.timestamp || 0)
        ),
    [db.visitas, db.config.inicioSemana, rango, fechaSeleccionada, hoy]
  );

  const gastosFiltrados = useMemo(
    () =>
      db.gastos
        .filter((g) => perteneceAlRango(g.fecha))
        .slice()
        .sort(
          (a, b) =>
            (b.fecha || "").localeCompare(a.fecha || "") ||
            (b.timestamp || 0) - (a.timestamp || 0)
        ),
    [db.gastos, db.config.inicioSemana, rango, fechaSeleccionada, hoy]
  );

  const pagosAbonosFiltrados = useMemo(
    () =>
      (db.subscriptions || [])
        .filter((subscription) => {
          const fechaPago = subscription.reciboPago?.fecha?.slice(0, 10);
          return perteneceAlRango(fechaPago);
        })
        .slice()
        .sort((a, b) =>
          (b.reciboPago?.fecha || "").localeCompare(a.reciboPago?.fecha || "")
        ),
    [db.subscriptions, db.config.inicioSemana, rango, fechaSeleccionada, hoy]
  );

  const entregasAbonosFiltradas = useMemo(
    () => visitasFiltradas.filter((visit) => visit.subscriptionAttribution),
    [visitasFiltradas]
  );

  const resumenAbonos = useMemo(
    () =>
      subscriptionPeriodMetrics({
        payments: pagosAbonosFiltrados,
        deliveries: entregasAbonosFiltradas,
      }),
    [pagosAbonosFiltrados, entregasAbonosFiltradas]
  );

  const efectivo = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.pagos?.efectivo) || 0),
    0
  );
  const mp = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.pagos?.mercadopago) || 0),
    0
  );
  const fiado = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.deudaGenerada) || 0),
    0
  );
  const facturado = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.total) || 0),
    0
  );
  const deudaCobrada = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.deudaCobrada) || 0),
    0
  );
  const ajustesDeuda = visitasFiltradas.reduce(
    (s, v) => s + (Number(v.ajusteDeudaManual) || 0),
    0
  );
  const totalGastos = gastosFiltrados.reduce(
    (s, g) => s + (Number(g.monto) || 0),
    0
  );

  // Fórmula pedida:
  // Efectivo + Mercado Pago - Gastos.
  const balance = efectivo + mp - totalGastos;
  const movimientosExtras = resumenExtrasVisitas(visitasFiltradas);

  // ======================================================
  // BULTOS VENDIDOS EN EL PERÍODO SELECCIONADO
  // Solo cuenta productos de visitas donde hubo venta.
  // Para sifón: 6 unidades = 1 bulto.
  // ======================================================
  const resumenBultosVendidos = useMemo(
    () => calcularResumenBultosVendidos(visitasFiltradas, PRODUCTOS),
    [visitasFiltradas]
  );

  const bultosVendidos = resumenBultosVendidos.bultosPorProducto;
  const totalBultosVendidos = resumenBultosVendidos.totalBultos;

  const deudaTotalClientes = totalStreetDebt(db.clientes);
  const envasesEnCalle = db.clientes.reduce(
    (s, c) => s + totalEnvasesCliente(c),
    0
  );

  const detalleMedidorActivo = useMemo(
    () =>
      medidorDetalleTipo
        ? obtenerDetalleMedidorDashboard({
            tipo: medidorDetalleTipo,
            visitas: visitasFiltradas,
            clientes: db.clientes,
            repartidores: db.config.repartidores,
            productosCatalogo: PRODUCTOS,
          })
        : null,
    [medidorDetalleTipo, visitasFiltradas, db.clientes, db.config.repartidores]
  );

  const preciosSinConfigurar = Object.values(db.config.precios).some((p) => !p);
  const esHoy = rango === "hoy";

  const etiquetaRango =
    rango === "hoy"
      ? "Hoy"
      : rango === "semana"
      ? `Semana (${db.config.inicioSemana === "lunes" ? "lunes a domingo" : "domingo a sábado"})`
      : rango === "mes"
      ? "Este mes"
      : rango === "todo"
      ? "Todo el historial"
      : `${diaSemanaDeFecha(fechaSeleccionada)} ${fechaLegible(fechaSeleccionada)}`;

  useEffect(() => {
    setMostrarVisitas(false);
    setMostrarAbonos(false);
  }, [rango, fechaSeleccionada]);

  function elegirRango(nuevoRango) {
    setRango(nuevoRango);
    if (nuevoRango === "hoy") setFechaSeleccionada(hoy);
  }

  function elegirDia(fecha) {
    setFechaSeleccionada(fecha);
    setRango(fecha === hoy ? "hoy" : "dia");
    setMostrarCalendario(false);
  }

  return (
    <div>
      {preciosSinConfigurar && (
        <Card style={{ background: C.warningBg, border: "none" }} className="mb-3">
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: C.warning }}>
            <AlertCircle size={16} /> Todavía tenés precios en $0. Configurálos en Ajustes.
          </div>
        </Card>
      )}

      <AvisosRepartidoresCard
        alertas={alertasClientes}
        onVerCliente={onAbrirClienteAlerta}
        onResolver={(clientId) => resolverAlertaAdminClienteEnDb(db, mutate, clientId)}
      />

      {/* FILTROS RÁPIDOS */}
      <div className="flex gap-2 mb-3 overflow-x-auto">
        {[
          ["hoy", "Hoy"],
          ["semana", "Semana"],
          ["mes", "Mes"],
          ["todo", "Todo"],
        ].map(([k, label]) => {
          const activo = rango === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => elegirRango(k)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold flex-shrink-0"
              style={{
                background: activo ? C.primary : C.surface,
                color: activo ? "#fff" : C.muted,
                border: `1px solid ${activo ? C.primary : C.border}`,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* CALENDARIO DESPLEGABLE */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setMostrarCalendario(!mostrarCalendario)}
          className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
          style={{
            background: rango === "dia" ? C.accentSoft : C.surface,
            border: `1px solid ${rango === "dia" ? C.accent : C.border}`,
          }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: rango === "dia" ? C.primary : C.bg }}
            >
              <CalendarDays
                size={17}
                color={rango === "dia" ? "#fff" : C.primary}
              />
            </div>

            <div className="text-left">
              <div className="text-xs font-bold" style={{ color: C.ink }}>
                {rango === "dia" ? "Día seleccionado" : "Elegir día específico"}
              </div>
              <div className="text-[10px]" style={{ color: C.muted }}>
                {rango === "dia"
                  ? `${diaSemanaDeFecha(fechaSeleccionada)} ${fechaLegible(fechaSeleccionada)}`
                  : "Abrir calendario"}
              </div>
            </div>
          </div>

          <ChevronRight
            size={18}
            color={C.muted}
            style={{
              transform: mostrarCalendario ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
          />
        </button>

        {mostrarCalendario && (
          <div className="mt-2">
            <CalendarioAdmin
              fechaSeleccionada={fechaSeleccionada}
              onSeleccionar={elegirDia}
              visitas={db.visitas}
              gastos={db.gastos}
            />
          </div>
        )}
      </div>

      {/* AVISO CLIENTES NUEVOS HOY */}
      <Card
        className="mb-4"
        onClick={() => nuevosClientesHoy.count > 0 && setMostrarNuevosHoy((v) => !v)}
        style={{
          background: nuevosClientesHoy.count > 0 ? C.accentSoft : C.surface,
          border: `1px solid ${nuevosClientesHoy.count > 0 ? C.accent : C.border}`,
          cursor: nuevosClientesHoy.count > 0 ? "pointer" : "default",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{
                background: nuevosClientesHoy.count > 0 ? C.primary : C.bg,
              }}
            >
              <UserPlus
                size={17}
                color={nuevosClientesHoy.count > 0 ? "#fff" : C.muted}
              />
            </div>
            <div className="min-w-0">
              <div
                className="text-[10px] font-extrabold uppercase tracking-wide"
                style={{ color: nuevosClientesHoy.count > 0 ? C.primary : C.muted }}
              >
                Clientes nuevos hoy
              </div>
              <div className="text-xs font-bold mt-0.5" style={{ color: C.ink }}>
                {nuevosClientesHoy.count === 0
                  ? "Hoy todavía no se agregaron clientes nuevos"
                  : `Hoy sumaste ${nuevosClientesHoy.count} ${
                      nuevosClientesHoy.count === 1 ? "cliente nuevo" : "clientes nuevos"
                    }`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <Badge tone={nuevosClientesHoy.count > 0 ? "accent" : "muted"}>
              {nuevosClientesHoy.count} hoy
            </Badge>
            {nuevosClientesHoy.count > 0 && (
              <ChevronRight
                size={18}
                color={C.primary}
                style={{
                  transform: mostrarNuevosHoy ? "rotate(90deg)" : "rotate(0deg)",
                  transition: "transform 0.2s",
                }}
              />
            )}
          </div>
        </div>

        {mostrarNuevosHoy && nuevosClientesHoy.count > 0 && (
          <div
            className="mt-3 pt-2.5 flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
            style={{ borderTop: `1px solid ${C.accent}` }}
          >
            {nuevosClientesHoy.items.map((c) => (
              <div
                key={`nuevo-hoy-${c.id}`}
                className="rounded-xl px-3 py-2 flex items-start justify-between gap-2"
                style={{ background: C.surface, border: `1px solid ${C.border}` }}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs truncate">{c.nombre}</div>
                  <div className="text-[11px] truncate" style={{ color: C.muted }}>
                    {formatClientAddress(c.direccion, c.departamento)}
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: C.primary }}>
                    Cargado por {c.repartidorNombre}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 justify-end max-w-[140px]">
                  {c.diasVisita.length === 0 ? (
                    <Badge tone="muted">Sin día</Badge>
                  ) : (
                    c.diasVisita.map((d) => (
                      <Badge key={`${c.id}-${d}`} tone="accent">
                        {d.slice(0, 3)}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Resumen
          </div>
          <div className="text-sm font-bold">{etiquetaRango}</div>
        </div>
        {esHoy && <Badge tone="accent">Hoy</Badge>}
        {rango === "dia" && <Badge tone="accent">Día específico</Badge>}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <Meter
          label="Facturado"
          value={formatMoney(facturado)}
          active={medidorDetalleTipo === "facturado"}
          onClick={() => toggleMedidorDetalle("facturado")}
        />
        <Meter
          label="Efectivo"
          value={formatMoney(efectivo)}
          active={medidorDetalleTipo === "efectivo"}
          onClick={() => toggleMedidorDetalle("efectivo")}
        />
        <Meter
          label="Mercado Pago"
          value={formatMoney(mp)}
          active={medidorDetalleTipo === "mercadopago"}
          onClick={() => toggleMedidorDetalle("mercadopago")}
        />
        <Meter
          label="Fiado generado"
          value={formatMoney(fiado)}
          active={medidorDetalleTipo === "fiado"}
          onClick={() => toggleMedidorDetalle("fiado")}
        />
      </div>

      {detalleMedidorActivo && medidorDetalleTipo !== "plata_en_la_calle" && (
        <Card className="mb-4" style={{ border: `1.5px solid ${C.accent}` }}>
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div>
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: C.primary }}
              >
                {detalleMedidorActivo.titulo}
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                {etiquetaRango} · {detalleMedidorActivo.items.length} registro
                {detalleMedidorActivo.items.length !== 1 ? "s" : ""} · Total{" "}
                {formatMoney(detalleMedidorActivo.total)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMedidorDetalleTipo(null)}
              className="text-xs font-bold px-2 py-1 rounded-lg"
              style={{ background: C.bg, color: C.muted }}
            >
              Cerrar
            </button>
          </div>

          {detalleMedidorActivo.items.length === 0 ? (
            <div className="text-xs text-center py-3" style={{ color: C.mutedLight }}>
              No hay registros en este medio para {etiquetaRango.toLowerCase()}.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {detalleMedidorActivo.items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => item.visitaId && setVisitaEditandoId(item.visitaId)}
                  className="rounded-xl px-3 py-2.5 flex items-center justify-between gap-3"
                  style={{
                    background: C.bg,
                    border: `1px solid ${C.border}`,
                    cursor: item.visitaId ? "pointer" : "default",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs truncate">
                      {item.clienteNombre}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: C.ink }}>
                      {item.detalle}
                    </div>
                    <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                      {fechaLegible(item.fecha)} · {item.repartidorNombre}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div
                      className="font-mono font-extrabold text-sm"
                      style={{
                        color:
                          medidorDetalleTipo === "fiado" ? C.danger : C.primary,
                      }}
                    >
                      {formatMoney(item.monto)}
                    </div>
                    {item.visitaId && (
                      <div
                        className="text-[10px] font-semibold"
                        style={{ color: C.primary }}
                      >
                        Ver visita ›
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* =====================================================
          PLATA EN LA CALLE
          Es el saldo ACTUAL de todos los clientes.
          No depende del filtro Hoy / Semana / Mes / Todo.
          ===================================================== */}
      <Card
        className="mb-4"
        onClick={() => toggleMedidorDetalle("plata_en_la_calle")}
        style={{
          background: deudaTotalClientes > 0 ? C.dangerBg : C.successBg,
          border: `1px solid ${
            deudaTotalClientes > 0 ? C.danger : C.success
          }`,
          cursor: "pointer",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{
                color: deudaTotalClientes > 0 ? C.danger : C.success,
              }}
            >
              Plata en la calle
            </div>

            <div
              className="text-[10px] mt-1"
              style={{ color: C.muted }}
            >
              Saldo pendiente actual de todos los clientes
            </div>

            <div
              className="text-[10px] mt-0.5"
              style={{ color: C.mutedLight }}
            >
              Tocar para {medidorDetalleTipo === "plata_en_la_calle" ? "ocultar" : "ver"} quiénes deben · No cambia con el filtro del período.
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="font-mono font-extrabold text-2xl text-right"
              style={{
                color: deudaTotalClientes > 0 ? C.danger : C.success,
              }}
            >
              {formatMoney(deudaTotalClientes)}
            </div>
            <ChevronRight
              size={18}
              color={deudaTotalClientes > 0 ? C.danger : C.success}
              style={{
                transform:
                  medidorDetalleTipo === "plata_en_la_calle"
                    ? "rotate(90deg)"
                    : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </div>
        </div>

        {detalleMedidorActivo && medidorDetalleTipo === "plata_en_la_calle" && (
          <div
            className="mt-3 pt-3 flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
            style={{
              borderTop: `1px solid ${
                deudaTotalClientes > 0 ? C.danger : C.success
              }`,
            }}
          >
            {detalleMedidorActivo.items.length === 0 ? (
              <div className="text-xs text-center py-2" style={{ color: C.muted }}>
                Ningún cliente registra deuda pendiente actualmente.
              </div>
            ) : (
              detalleMedidorActivo.items.map((item) => {
                const cli = db.clientes.find((c) => c.id === item.clienteId);
                const ant = cli
                  ? getClientDebtAging(
                      cli,
                      visitasPorCliente.get(cli.id) || [],
                      hoy
                    )
                  : null;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl px-3 py-2 flex items-center justify-between gap-3"
                    style={{
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs truncate">
                        {item.clienteNombre}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                        {item.repartidorNombre}
                        {item.diasTexto ? ` · ${item.diasTexto}` : ""}
                      </div>
                      {ant && (
                        <div
                          className="text-[10px] font-semibold mt-0.5"
                          style={{ color: C.danger }}
                        >
                          Pendiente {ant.label}
                        </div>
                      )}
                      {item.direccion && (
                        <div
                          className="text-[10px] truncate"
                          style={{ color: C.mutedLight }}
                        >
                          {item.direccion}
                        </div>
                      )}
                    </div>
                    <div
                      className="font-mono font-extrabold text-sm flex-shrink-0"
                      style={{ color: C.danger }}
                    >
                      {formatMoney(item.monto)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </Card>

      <Card
        className="mb-4"
        style={{
          background: balance >= 0 ? C.successBg : C.dangerBg,
          border: "none",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{ color: balance >= 0 ? C.success : C.danger }}
            >
              Balance
            </div>
            <div className="text-[11px] mt-1" style={{ color: C.muted }}>
              Efectivo + Mercado Pago - Gastos
            </div>
          </div>

          <div
            className="font-mono font-extrabold text-xl text-right"
            style={{ color: balance >= 0 ? C.success : C.danger }}
          >
            {formatMoney(balance)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-xl p-2" style={{ background: C.surface }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
              Gastos
            </div>
            <div className="font-mono font-bold text-sm">{formatMoney(totalGastos)}</div>
          </div>
          <div className="rounded-xl p-2" style={{ background: C.surface }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
              Cobro deuda anterior
            </div>
            <div className="font-mono font-bold text-sm">{formatMoney(deudaCobrada)}</div>
          </div>
        </div>
      </Card>

      <Card
        className="mb-4"
        onClick={() => setMostrarAbonos((visible) => !visible)}
        style={{
          background: C.accentSoft,
          border: "none",
          cursor: "pointer",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{ color: C.primary }}
            >
              Abonos
            </div>
            <div className="text-[10px] mt-1" style={{ color: C.muted }}>
              Cobros y bidones entregados · {etiquetaRango}
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: C.mutedLight }}>
              No se suma a la rendición ni al balance general.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase" style={{ color: C.muted }}>
                Cobrado
              </div>
              <div className="font-mono font-extrabold text-lg" style={{ color: C.primary }}>
                {formatMoney(resumenAbonos.collectedTotal)}
              </div>
            </div>
            <ChevronRight
              size={18}
              color={C.primary}
              style={{
                transform: mostrarAbonos ? "rotate(90deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-xl p-2" style={{ background: C.surface }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
              Pagos
            </div>
            <div className="font-mono font-bold text-sm">{resumenAbonos.paymentCount}</div>
          </div>
          <div className="rounded-xl p-2" style={{ background: C.surface }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
              Bidones 20 L entregados
            </div>
            <div className="font-mono font-bold text-sm">{resumenAbonos.deliveredB20}</div>
          </div>
        </div>
      </Card>

      {mostrarAbonos && (
        <div className="mb-4 space-y-2">
          {pagosAbonosFiltrados.length === 0 && entregasAbonosFiltradas.length === 0 ? (
            <Card>
              <div className="text-xs text-center" style={{ color: C.mutedLight }}>
                No hay cobros ni bidones de abono registrados para este período.
              </div>
            </Card>
          ) : (
            <>
              {pagosAbonosFiltrados.length > 0 && (
                <Card>
                  <div className="text-xs font-extrabold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
                    Cobros de abonos
                  </div>
                  <div className="space-y-2">
                    {pagosAbonosFiltrados.map((subscription) => {
                      const client = db.clientes.find((item) => item.id === subscription.clienteId);
                      const receipt = subscription.reciboPago;
                      return (
                        <div key={subscription.id} className="flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold truncate">{client?.nombre || "Cliente eliminado"}</div>
                            <div style={{ color: C.muted }}>
                              {subscription.promocionNombre || `${subscription.cantidadX20} bidones`} · {receipt.metodo === "mercadopago" ? "Mercado Pago" : "Efectivo"}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono font-bold" style={{ color: C.primary }}>{formatMoney(receipt.monto)}</div>
                            <div className="text-[10px]" style={{ color: C.mutedLight }}>{fechaLegible(receipt.fecha.slice(0, 10))}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}

              {entregasAbonosFiltradas.length > 0 && (
                <Card>
                  <div className="text-xs font-extrabold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
                    Bidones de abono entregados
                  </div>
                  <div className="space-y-2">
                    {entregasAbonosFiltradas.map((visit) => {
                      const client = db.clientes.find((item) => item.id === visit.clienteId);
                      const quantity = Number(visit.subscriptionAttribution?.cantidadX20) || 0;
                      return (
                        <div key={visit.id} className="flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold truncate">{client?.nombre || visit.clienteNombre || "Cliente eliminado"}</div>
                            <div style={{ color: C.muted }}>{fechaLegible(visit.fecha)}</div>
                          </div>
                          <Badge tone="accent">{quantity} × {subscriptionProductFullLabel(visit.subscriptionAttribution)}</Badge>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {ajustesDeuda !== 0 && (
        <Card
          className="mb-4"
          style={{
            background: ajustesDeuda > 0 ? C.dangerBg : C.successBg,
            border: "none",
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold" style={{ color: C.muted }}>
                Ajustes manuales de deuda
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: C.mutedLight }}>
                No forman parte del fiado generado por ventas.
              </div>
            </div>
            <div
              className="font-mono font-extrabold"
              style={{ color: ajustesDeuda > 0 ? C.danger : C.success }}
            >
              {ajustesDeuda > 0 ? "+" : ""}{formatMoney(ajustesDeuda)}
            </div>
          </div>
        </Card>
      )}

      {/* =====================================================
    BULTOS VENDIDOS
    ===================================================== */}
<Card className="mb-4">
  <div className="flex items-start justify-between gap-3 mb-3">
    <div>
      <div
        className="text-xs font-extrabold uppercase tracking-wide"
        style={{ color: C.muted }}
      >
        Bultos vendidos
      </div>

      <div
        className="text-[10px] mt-0.5"
        style={{ color: C.mutedLight }}
      >
        {etiquetaRango}
      </div>
    </div>

    <div
      className="rounded-xl px-3 py-2 text-center"
      style={{
        background: C.primaryDark,
        minWidth: 74,
      }}
    >
      <div
        className="text-[9px] font-bold uppercase"
        style={{
          color: C.accentSoft,
          opacity: 0.8,
        }}
      >
        Total
      </div>

      <div
        className="font-mono font-extrabold text-xl"
        style={{ color: "#fff" }}
      >
        {resumenBultosVendidos.totalBultosFormateado}
      </div>
    </div>
  </div>

  <div className="grid grid-cols-2 gap-2">
    {PRODUCTOS.map((p) => {
      const detalle = resumenBultosVendidos.detallePorProducto[p.key] || {
        unidades: 0,
        bultos: 0,
        textoPrincipal: "0",
        subtexto: null,
      };
      const tieneVenta = detalle.unidades > 0;

      return (
        <div
          key={p.key}
          className="rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
          style={{
            background: tieneVenta ? C.accentSoft : C.bg,
            border: `1px solid ${tieneVenta ? C.accent : C.border}`,
          }}
        >
          <div className="min-w-0">
            <div
              className="text-[10px] font-bold truncate"
              style={{
                color: tieneVenta ? C.primary : C.muted,
              }}
            >
              {p.label}
            </div>
            {detalle.subtexto && (
              <div
                className="text-[9px] truncate mt-0.5"
                style={{ color: C.muted }}
              >
                {detalle.subtexto}
              </div>
            )}
          </div>

          <div
            className="font-mono font-extrabold text-lg flex-shrink-0"
            style={{
              color: tieneVenta ? C.primary : C.mutedLight,
            }}
          >
            {detalle.textoPrincipal}
          </div>
        </div>
      );
    })}
  </div>

  {totalBultosVendidos === 0 && (
    <div
      className="text-[10px] text-center mt-3"
      style={{ color: C.mutedLight }}
    >
      No hay productos vendidos en este período.
    </div>
  )}
</Card>

      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-bold uppercase tracking-wide" style={{ color: C.muted }}>
            Movimiento de envases · {etiquetaRango}
          </div>
          <Boxes size={16} color={C.primary} />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: C.muted }}>
                <th className="text-left py-1.5">Producto</th>
                <th className="text-center py-1.5">Prestados</th>
                <th className="text-center py-1.5">Retirados</th>
                <th className="text-center py-1.5">Balance</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTOS_RETORNABLES.map((p) => {
                const balanceEnvases = movimientosExtras.balance[p.key] || 0;
                return (
                  <tr key={p.key} style={{ borderTop: `1px solid ${C.border}` }}>
                    <td className="py-2 font-semibold">{p.corto}</td>
                    <td className="text-center font-bold" style={{ color: C.warning }}>
                      {movimientosExtras.prestados[p.key] || 0}
                    </td>
                    <td className="text-center font-bold" style={{ color: C.success }}>
                      {movimientosExtras.retirados[p.key] || 0}
                    </td>
                    <td
                      className="text-center font-bold"
                      style={{
                        color:
                          balanceEnvases > 0
                            ? C.warning
                            : balanceEnvases < 0
                            ? C.success
                            : C.muted,
                      }}
                    >
                      {balanceEnvases > 0 ? `+${balanceEnvases}` : balanceEnvases}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
        Por repartidor · {etiquetaRango}
      </div>

      {db.config.repartidores.length === 0 ? (
        <div className="text-xs mb-4" style={{ color: C.mutedLight }}>
          Agregá repartidores en Ajustes para ver el desglose.
        </div>
      ) : (
        <div className="flex flex-col gap-2 mb-4">
          {db.config.repartidores.map((r) => {
            const vr = visitasFiltradas.filter((v) => v.repartidorId === r.id);
            const fact = vr.reduce((s, v) => s + (Number(v.total) || 0), 0);
            const ef = vr.reduce((s, v) => s + (Number(v.pagos?.efectivo) || 0), 0);
            const mpr = vr.reduce((s, v) => s + (Number(v.pagos?.mercadopago) || 0), 0);
            const fiadoRep = vr.reduce((s, v) => s + (Number(v.deudaGenerada) || 0), 0);
            const actividad = ef + mpr + fiadoRep;
            const bultosRep = calcularResumenBultosVendidos(vr, PRODUCTOS);

            return (
              <Card key={r.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    <Truck size={14} color={C.primary} />
                    {r.nombre}
                  </div>
                  <div className="font-mono font-extrabold text-sm">
                    {formatMoney(actividad)}
                  </div>
                </div>
                <div className="text-[10px] mb-1.5" style={{ color: C.mutedLight }}>
                  Facturado {formatMoney(fact)} · {vr.length} visita{vr.length !== 1 ? "s" : ""} · {bultosRep.totalBultosFormateado} bultos
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  <Badge tone="success">Efectivo {formatMoney(ef)}</Badge>
                  <Badge tone="accent">MP {formatMoney(mpr)}</Badge>
                  <Badge tone={fiadoRep > 0 ? "danger" : "muted"}>
                    Fiado generado {formatMoney(fiadoRep)}
                  </Badge>
                  <Badge tone="accent">
                    Bultos: {bultosRep.totalBultosFormateado}
                  </Badge>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* =====================================================
          VISITAS - DESPLEGABLE
          ===================================================== */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setMostrarVisitas(!mostrarVisitas)}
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
              <ClipboardList size={16} color={C.primary} />
            </div>

            <div className="text-left">
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: C.muted }}
              >
                Visitas · {etiquetaRango}
              </div>
              <div className="text-[10px]" style={{ color: C.mutedLight }}>
                {visitasFiltradas.length} visita
                {visitasFiltradas.length !== 1 ? "s" : ""} registrada
                {visitasFiltradas.length !== 1 ? "s" : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="rounded-lg px-2.5 py-1 font-mono font-extrabold text-sm"
              style={{
                background: C.primaryDark,
                color: "#fff",
                minWidth: 38,
                textAlign: "center",
              }}
            >
              {visitasFiltradas.length}
            </div>

            <ChevronRight
              size={18}
              color={C.muted}
              style={{
                transform: mostrarVisitas ? "rotate(90deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </div>
        </button>

        {mostrarVisitas && (
          <div className="mt-2">
            {visitasFiltradas.length === 0 ? (
              <Card>
                <div
                  className="text-xs text-center"
                  style={{ color: C.mutedLight }}
                >
                  No hay visitas registradas para este período.
                </div>
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {visitasFiltradas.map((v) => {
                  const cliente = db.clientes.find((c) => c.id === v.clienteId);
                  const rep = db.config.repartidores.find(
                    (r) => r.id === v.repartidorId
                  );
                  const productos = (v.items || [])
                    .filter((it) => (Number(it.cantidad) || 0) > 0)
                    .map((it) => {
                      const prod = PRODUCTOS.find((p) => p.key === it.tipo);
                      return `${it.cantidad}× ${prod?.corto || it.tipo}`;
                    })
                    .join(", ");

                  return (
                    <Card
                      key={v.id}
                      onClick={() => setVisitaEditandoId(v.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm">
                            {cliente?.nombre ||
                              v.clienteNombre ||
                              "Cliente eliminado"}
                          </div>
                          <div className="text-xs" style={{ color: C.muted }}>
                            {rango === "dia" || rango === "hoy"
                              ? ""
                              : `${fechaLegible(v.fecha)} · `}
                            {rep?.nombre || "—"}
                          </div>
                        </div>

                        {v.vendio ? (
                          <Badge tone="success">{isComplimentaryVisit(v) ? "Sin cargo" : formatMoney(v.total)}</Badge>
                        ) : (
                          <Badge tone="muted">No vendió</Badge>
                        )}
                      </div>

                      {v.subscriptionAttribution && (
                        <div className="text-xs mt-2" style={{ color: C.primary }}>
                          Abono: {Number(v.subscriptionAttribution.cantidadX20) || 0}× {subscriptionProductFullLabel(v.subscriptionAttribution)}
                        </div>
                      )}

                      {v.vendio && productos && (
                        <div className="text-xs mt-1">{productos}</div>
                      )}

                      <div className="flex flex-wrap gap-1 mt-2">
                        {(Number(v.pagos?.efectivo) || 0) > 0 && (
                          <Badge tone="success">
                            Efectivo {formatMoney(v.pagos.efectivo)}
                          </Badge>
                        )}
                        {(Number(v.pagos?.mercadopago) || 0) > 0 && (
                          <Badge tone="accent">
                            MP {formatMoney(v.pagos.mercadopago)}
                          </Badge>
                        )}
                        {(Number(v.deudaGenerada) || 0) > 0 && (
                          <Badge tone="danger">
                            Fiado {formatMoney(v.deudaGenerada)}
                          </Badge>
                        )}
                      </div>

                      {(Number(v.deudaCobrada) || 0) > 0 && (
                        <div className="text-xs mt-1" style={{ color: C.success }}>
                          Cobró deuda anterior: {formatMoney(v.deudaCobrada)}
                        </div>
                      )}

                      {v.ajusteDeudaManual !== undefined &&
                        Number(v.ajusteDeudaManual) !== 0 && (
                          <div
                            className="text-xs mt-1"
                            style={{
                              color:
                                Number(v.ajusteDeudaManual) > 0
                                  ? C.danger
                                  : C.success,
                            }}
                          >
                            Ajuste manual de saldo: {
                              Number(v.ajusteDeudaManual) > 0 ? "+" : ""
                            }
                            {formatMoney(v.ajusteDeudaManual)}
                          </div>
                        )}

                      {textoExtrasPrestados(v) && (
                        <div className="text-xs mt-1" style={{ color: C.warning }}>
                          Prestó extra: {textoExtrasPrestados(v)}
                        </div>
                      )}
                      {textoExtrasRetirados(v) && (
                        <div className="text-xs mt-1" style={{ color: C.success }}>
                          Retiró extra: {textoExtrasRetirados(v)}
                        </div>
                      )}
                      {textoPermanentesRetirados(v) && (
                        <div className="text-xs mt-1" style={{ color: C.success }}>
                          Devolvió permanente: {textoPermanentesRetirados(v)}
                        </div>
                      )}
                      {(textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) ||
                        Number(v.montoEnvasesRotos) > 0) && (
                        <div
                          className="text-xs mt-1 font-semibold"
                          style={{ color: C.danger }}
                        >
                          Envase roto cobrado:{" "}
                          {textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) || "Envase"}
                          {Number(v.montoEnvasesRotos) > 0
                            ? ` (${formatMoney(v.montoEnvasesRotos)})`
                            : ""}
                        </div>
                      )}
                      {v.volverSabadoFecha && (
                        <div className="text-xs mt-1" style={{ color: C.warning }}>
                          Volver el sábado: {fechaLegible(v.volverSabadoFecha)}
                        </div>
                      )}
                      {v.notas && (
                        <div
                          className="text-xs mt-1 italic"
                          style={{ color: C.mutedLight }}
                        >
                          {v.notas}
                        </div>
                      )}

                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
        Gastos · {etiquetaRango} ({gastosFiltrados.length})
      </div>

      {gastosFiltrados.length === 0 ? (
        <Card className="mb-4">
          <div className="text-xs text-center" style={{ color: C.mutedLight }}>
            No hay gastos registrados para este período.
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-2 mb-4">
          {gastosFiltrados.map((g) => {
            const medio = metodoPagoDeGasto(g.metodoPago);
            return (
              <Card key={g.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="font-bold text-sm">{g.concepto}</div>
                    <Badge tone={medio.tone}>{medio.corto}</Badge>
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: C.mutedLight }}>
                    {fechaLegible(g.fecha)}
                  </div>
                </div>
                <div className="font-mono font-extrabold" style={{ color: C.danger }}>
                  -{formatMoney(g.monto)}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
        Estado actual
      </div>
      <Card className="mb-4">
        <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.muted }}>
          Envases en clientes
        </div>
        <div className="font-mono font-extrabold text-xl">{envasesEnCalle}</div>
        <div className="text-[10px] mt-1" style={{ color: C.mutedLight }}>
          Permanentes + extras actuales.
        </div>
      </Card>

      {visitaEditando && clienteDeVisitaEditando && (
        <VisitaSheet
          cliente={clienteAntesDeCorreccion(clienteDeVisitaEditando, visitaEditando)}
          visitaInicial={visitaEditando}
          precios={db.config.precios}
          preciosEnvasesRotos={db.config.preciosEnvasesRotos}
          stockActivo={db.config.stockActivo}
          stockRepartidor={stockAntesDeCorreccion(visitaEditando)}
          historialVisitas={
            visitasPorCliente.get(clienteDeVisitaEditando.id) || []
          }
          subscriptions={db.subscriptions || []}
          modoCorreccionAdministrativa
          onPasarExtrasAPermanentes={(clienteId) =>
            pasarExtrasAPermanentesEnDb(db, mutate, clienteId)
          }
          onClose={() => setVisitaEditandoId(null)}
          onGuardar={guardarCorreccion}
        />
      )}
    </div>
  );
}

/* ---------- Estadísticas mensuales (admin) ---------- */
function DeltaBadge({ delta, inverseColor = false }) {
  const pct = Number(delta?.porcentaje) || 0;
  const isNeutral = pct === 0;
  const isPositiveOutcome = inverseColor ? pct <= 0 : pct >= 0;
  const color = isNeutral ? C.muted : isPositiveOutcome ? C.success : C.danger;
  const arrow = pct > 0 ? "▲ " : pct < 0 ? "▼ " : "";
  const sign = pct > 0 ? "+" : "";

  return (
    <span className="text-[10px] font-extrabold" style={{ color }}>
      {arrow}
      {sign}
      {pct}%
    </span>
  );
}

function AdminEstadisticas({ db }) {
  const mesActual = hoyISO().slice(0, 7);
  const [period, setPeriod] = useState(mesActual);
  const [diaActivo, setDiaActivo] = useState(null);

  const stats = useMemo(
    () =>
      computeMonthlyStatistics({
        period,
        visitas: db.visitas,
        gastos: db.gastos,
        clientes: db.clientes,
        subscriptions: db.subscriptions || [],
        repartidores: db.config.repartidores,
        productos: PRODUCTOS,
        calcularBultosFn: calcularResumenBultosVendidos,
      }),
    [period, db.visitas, db.gastos, db.clientes, db.subscriptions, db.config.repartidores]
  );

  useEffect(() => {
    setDiaActivo(null);
  }, [period]);

  function moverMes(delta) {
    if (delta === -1) {
      setPeriod(getPreviousMonthPeriod(period));
      return;
    }
    const [y, m] = period.split("-").map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setPeriod(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`
    );
  }

  function descargarPdfUnaPagina() {
    const html = buildMonthlyStatsPrintableHtml(stats, {
      businessName: APP_BRAND_NAME,
    });
    const win = window.open("", "_blank");
    if (win && win.document) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      return;
    }
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `estadisticas_${stats.period}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const maxFacturadoDia = Math.max(
    1,
    ...stats.serieDiaria.map((d) => d.facturado)
  );
  const mejorDia = stats.serieDiaria.reduce(
    (best, d) => (d.facturado > (best?.facturado || 0) ? d : best),
    null
  );
  const diaDetalle =
    (diaActivo && stats.serieDiaria.find((d) => d.dia === diaActivo)) ||
    (mejorDia && mejorDia.facturado > 0 ? mejorDia : null);

  const compMetricas = [
    { label: "Facturado", act: stats.facturado, ant: stats.anterior.facturado },
    { label: "Efectivo", act: stats.efectivo, ant: stats.anterior.efectivo },
    { label: "MP", act: stats.mercadopago, ant: stats.anterior.mercadopago },
    { label: "Fiado", act: stats.fiadoGenerado, ant: stats.anterior.fiadoGenerado },
    { label: "Gastos", act: stats.gastosTotal, ant: stats.anterior.gastosTotal },
  ];
  const maxComp = Math.max(1, ...compMetricas.flatMap((m) => [m.act, m.ant]));

  const totalMix = Math.max(
    1,
    stats.efectivo + stats.mercadopago + stats.fiadoGenerado
  );
  const pctEf = Math.round((stats.efectivo / totalMix) * 100);
  const pctMp = Math.round((stats.mercadopago / totalMix) * 100);
  const pctFiado = Math.max(0, 100 - pctEf - pctMp);

  const maxProductoBulto = Math.max(
    1,
    ...PRODUCTOS.map((p) => stats.bultosPorProducto[p.key] || 0)
  );

  const kpiCards = [
    { label: "Facturado", value: formatMoney(stats.facturado), delta: stats.comparacion.facturado },
    { label: "Efectivo", value: formatMoney(stats.efectivo), delta: stats.comparacion.efectivo },
    { label: "Mercado Pago", value: formatMoney(stats.mercadopago), delta: stats.comparacion.mercadopago },
    { label: "Fiado generado", value: formatMoney(stats.fiadoGenerado), delta: stats.comparacion.fiadoGenerado, inverseColor: true },
    { label: "Gastos", value: formatMoney(stats.gastosTotal), delta: stats.comparacion.gastosTotal, inverseColor: true },
    { label: "Balance neto", sub: "Efectivo + MP - Gastos", value: formatMoney(stats.balanceNeto), delta: stats.comparacion.balanceNeto },
    { label: "Bultos vendidos", value: formatearNumeroBultos(stats.totalBultos), delta: stats.comparacion.totalBultos },
    { label: "Clientes nuevos", value: String(stats.clientesNuevosMes), delta: stats.comparacion.clientesNuevosMes },
  ];

  return (
    <div>
      {/* CABECERA Y SELECTOR DE MES */}
      <Card className="mb-4">
        <div className="flex items-start justify-between gap-2 flex-wrap mb-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
              Estadísticas mensuales
            </div>
            <div className="text-base font-extrabold" style={{ color: C.ink }}>
              {stats.label}
            </div>
            <div className="text-[10px]" style={{ color: C.muted }}>
              Comparado contra {stats.prevLabel}
            </div>
          </div>

          <Btn icon={Printer} size="sm" onClick={descargarPdfUnaPagina}>
            Descargar PDF (1 página)
          </Btn>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => moverMes(-1)}
            aria-label="Mes anterior"
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <ChevronLeft size={18} />
          </button>

          <input
            type="month"
            value={period}
            onChange={(e) => e.target.value && setPeriod(e.target.value)}
            className="flex-1 min-w-[140px] rounded-xl px-3 py-2 text-xs font-bold outline-none"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          />

          <button
            type="button"
            onClick={() => moverMes(1)}
            aria-label="Mes siguiente"
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <ChevronRight size={18} />
          </button>

          <button
            type="button"
            onClick={() => setPeriod(mesActual)}
            className="px-3 py-2 rounded-xl text-xs font-bold"
            style={{
              background: period === mesActual ? C.primary : C.accentSoft,
              color: period === mesActual ? "#fff" : C.primary,
            }}
          >
            Este mes
          </button>
        </div>
      </Card>

      {/* KPIS CON VARIACIÓN VS MES ANTERIOR */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        {kpiCards.map((k) => (
          <Card key={k.label} className="!p-3">
            <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>
              {k.label}
            </div>
            <div className="font-mono font-extrabold text-base mt-0.5" style={{ color: C.ink }}>
              {k.value}
            </div>
            {k.sub && (
              <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                {k.sub}
              </div>
            )}
            <div className="flex items-center gap-1 mt-1">
              <DeltaBadge delta={k.delta} inverseColor={k.inverseColor} />
              <span className="text-[10px]" style={{ color: C.mutedLight }}>
                vs. mes ant.
              </span>
            </div>
          </Card>
        ))}
      </div>

      {/* GRÁFICO 1: EVOLUCIÓN DIARIA DEL MES */}
      <Card className="mb-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
              Facturación diaria del mes
            </div>
            <div className="text-[10px]" style={{ color: C.mutedLight }}>
              Tocá un día para ver el detalle
            </div>
          </div>
          {mejorDia && mejorDia.facturado > 0 && (
            <Badge tone="accent">
              Pico: Día {mejorDia.dia} ({formatMoney(mejorDia.facturado)})
            </Badge>
          )}
        </div>

        <svg
          viewBox={`0 0 ${stats.serieDiaria.length * 14} 110`}
          className="w-full h-28 overflow-visible"
          role="img"
          aria-label="Facturación diaria"
        >
          {stats.serieDiaria.map((d, idx) => {
            const h = d.facturado > 0 ? Math.max(6, Math.round((d.facturado / maxFacturadoDia) * 82)) : 3;
            const x = idx * 14 + 2;
            const y = 88 - h;
            const esPico = mejorDia && mejorDia.facturado > 0 && d.dia === mejorDia.dia;
            const seleccionado = diaDetalle?.dia === d.dia;
            const fill = seleccionado
              ? C.accent
              : esPico
              ? C.primaryDark
              : d.facturado > 0
              ? C.primary
              : C.border;

            return (
              <g
                key={d.fechaISO}
                onClick={() => setDiaActivo(d.dia)}
                style={{ cursor: "pointer" }}
              >
                <rect x={x} y={y} width={10} height={h} rx={2.5} fill={fill} />
                {(d.dia === 1 || d.dia % 5 === 0 || d.dia === stats.serieDiaria.length) && (
                  <text
                    x={x + 5}
                    y={104}
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight="700"
                    fill={C.muted}
                  >
                    {d.dia}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {diaDetalle && (
          <div
            className="mt-2 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
            style={{ background: C.bg, border: `1px solid ${C.border}` }}
          >
            <div>
              <span className="font-bold">Día {diaDetalle.dia}</span>
              <span className="text-[10px] ml-1.5" style={{ color: C.muted }}>
                ({diaDetalle.visitasVenta} venta{diaDetalle.visitasVenta !== 1 ? "s" : ""})
              </span>
            </div>
            <div className="font-mono font-extrabold" style={{ color: C.primary }}>
              {formatMoney(diaDetalle.facturado)}
            </div>
          </div>
        )}
      </Card>

      {/* GRÁFICO 2: COMPARATIVA MES ACTUAL VS MES ANTERIOR */}
      <Card className="mb-4">
        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Mes actual vs. mes anterior
          </div>
          <div className="flex items-center gap-3 text-[10px] font-semibold" style={{ color: C.muted }}>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: "#B8CBD1" }} />
              {stats.prevLabel}
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: C.primary }} />
              {stats.label}
            </span>
          </div>
        </div>

        <svg viewBox="0 0 360 125" className="w-full h-32" role="img" aria-label="Comparativa mensual">
          {compMetricas.map((m, idx) => {
            const groupW = 72;
            const xBase = idx * groupW + 14;
            const hAnt = m.ant > 0 ? Math.max(4, Math.round((m.ant / maxComp) * 86)) : 2;
            const hAct = m.act > 0 ? Math.max(4, Math.round((m.act / maxComp) * 86)) : 2;
            return (
              <g key={m.label}>
                <rect x={xBase} y={96 - hAnt} width={18} height={hAnt} rx={3} fill="#B8CBD1" />
                <rect x={xBase + 22} y={96 - hAct} width={18} height={hAct} rx={3} fill={C.primary} />
                <text
                  x={idx * groupW + groupW / 2 - 2}
                  y={114}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill={C.muted}
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </Card>

      {/* GRÁFICO 3: DISTRIBUCIÓN DE COBROS Y FIADO */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Distribución de cobros y fiado
          </div>
          <PieChart size={16} color={C.primary} />
        </div>

        <div className="h-3.5 rounded-full overflow-hidden flex mb-2.5" style={{ background: C.border }}>
          <div style={{ width: `${pctEf}%`, background: C.success }} />
          <div style={{ width: `${pctMp}%`, background: C.accent }} />
          <div style={{ width: `${pctFiado}%`, background: C.danger }} />
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl p-2" style={{ background: C.successBg }}>
            <div className="text-[10px] font-bold" style={{ color: C.success }}>Efectivo ({pctEf}%)</div>
            <div className="font-mono font-extrabold text-xs">{formatMoney(stats.efectivo)}</div>
          </div>
          <div className="rounded-xl p-2" style={{ background: C.accentSoft }}>
            <div className="text-[10px] font-bold" style={{ color: C.primary }}>MP ({pctMp}%)</div>
            <div className="font-mono font-extrabold text-xs">{formatMoney(stats.mercadopago)}</div>
          </div>
          <div className="rounded-xl p-2" style={{ background: C.dangerBg }}>
            <div className="text-[10px] font-bold" style={{ color: C.danger }}>Fiado ({pctFiado}%)</div>
            <div className="font-mono font-extrabold text-xs">{formatMoney(stats.fiadoGenerado)}</div>
          </div>
        </div>
      </Card>

      {/* GRÁFICO 4: BULTOS VENDIDOS POR PRODUCTO */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Bultos vendidos por producto
          </div>
          <Badge tone="accent">Total {formatearNumeroBultos(stats.totalBultos)}</Badge>
        </div>

        <div className="flex flex-col gap-2.5">
          {PRODUCTOS.map((p) => {
            const delta = stats.comparacionBultos[p.key] || { actual: 0, anterior: 0, porcentaje: 0 };
            const widthPct = Math.round(((delta.actual || 0) / maxProductoBulto) * 100);
            return (
              <div key={p.key}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold">{p.label}</span>
                  <div className="flex items-center gap-2">
                    <DeltaBadge delta={delta} />
                    <span className="font-mono font-extrabold" style={{ color: C.primary }}>
                      {formatearNumeroBultos(delta.actual)}
                    </span>
                  </div>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: C.bg }}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${widthPct}%`, background: delta.actual > 0 ? C.primary : "transparent" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* RENDIMIENTO POR REPARTIDOR */}
      <Card className="mb-4">
        <div className="text-xs font-extrabold uppercase tracking-wide mb-2.5" style={{ color: C.muted }}>
          Por repartidor
        </div>
        {stats.porRepartidor.length === 0 ? (
          <div className="text-xs" style={{ color: C.mutedLight }}>
            Sin repartidores configurados.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {stats.porRepartidor.map((r) => (
              <div
                key={r.id}
                className="rounded-xl px-3 py-2.5"
                style={{ background: C.bg, border: `1px solid ${C.border}` }}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Truck size={14} color={C.primary} />
                    {r.nombre}
                  </div>
                  <div className="font-mono font-extrabold text-sm" style={{ color: C.primary }}>
                    {formatMoney(r.facturado)}
                  </div>
                </div>
                <div className="text-[10px] mb-1.5" style={{ color: C.muted }}>
                  {r.visitasVenta} venta{r.visitasVenta !== 1 ? "s" : ""} · {formatearNumeroBultos(r.bultos)} bultos
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  <Badge tone="success">Efec. {formatMoney(r.efectivo)}</Badge>
                  <Badge tone="accent">MP {formatMoney(r.mercadopago)}</Badge>
                  <Badge tone={r.fiado > 0 ? "danger" : "muted"}>Fiado {formatMoney(r.fiado)}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ABONOS, CLIENTES Y EFECTIVIDAD */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        <Card className="!p-3">
          <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
            Abonos del mes
          </div>
          <div className="font-mono font-extrabold text-base mt-0.5" style={{ color: C.primary }}>
            {formatMoney(stats.abonosCobrados)}
          </div>
          <div className="text-[10px] mt-1" style={{ color: C.muted }}>
            {stats.abonosCantidadPagos} pagos · {stats.abonosBidonesEntregados} bidones 20L
          </div>
        </Card>

        <Card className="!p-3">
          <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
            Plata en la calle actual
          </div>
          <div
            className="font-mono font-extrabold text-base mt-0.5"
            style={{ color: stats.deudaCalleActual > 0 ? C.danger : C.success }}
          >
            {formatMoney(stats.deudaCalleActual)}
          </div>
          <div className="text-[10px] mt-1" style={{ color: C.muted }}>
            Cobro deuda ant.: {formatMoney(stats.deudaCobrada)}
          </div>
        </Card>

        <Card className="!p-3">
          <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
            Efectividad de visitas
          </div>
          <div className="font-mono font-extrabold text-base mt-0.5">
            {stats.tasaConversion}%
          </div>
          <div className="text-[10px] mt-1" style={{ color: C.muted }}>
            {stats.visitasConVenta} con venta / {stats.visitasTotales} totales
          </div>
        </Card>

        <Card className="!p-3">
          <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
            Ticket promedio
          </div>
          <div className="font-mono font-extrabold text-base mt-0.5">
            {formatMoney(stats.ticketPromedio)}
          </div>
          <div className="text-[10px] mt-1" style={{ color: C.muted }}>
            Clientes totales: {stats.clientesTotales}
          </div>
        </Card>
      </div>

      {/* GASTOS POR CATEGORÍA */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>
            Gastos por categoría
          </div>
          <div className="font-mono font-extrabold text-xs" style={{ color: C.danger }}>
            {formatMoney(stats.gastosTotal)}
          </div>
        </div>
        {stats.gastosPorCategoria.length === 0 ? (
          <div className="text-xs" style={{ color: C.mutedLight }}>
            No hay gastos registrados en este mes.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {stats.gastosPorCategoria.map((g) => {
              const cat = categoriaDeGasto(g.categoria);
              return (
                <div key={g.categoria} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge tone={cat?.tone || "muted"}>{cat?.label || g.categoria}</Badge>
                    <span className="text-[10px]" style={{ color: C.muted }}>
                      ({g.porcentaje}%)
                    </span>
                  </div>
                  <div className="font-mono font-bold">{formatMoney(g.monto)}</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

function AdminClientes({
  db,
  mutate,
  clienteInicialId = null,
  onConsumirClienteInicial = null,
}) {
  const [busca, setBusca] = useState("");
  const [sheet, setSheet] = useState(null); // null | 'nuevo' | cliente
  const [confirmDel, setConfirmDel] = useState(null);
  const [detalleId, setDetalleId] = useState(null);
  const [ordenLista, setOrdenLista] = useState("nombre");
  const [diaOrdenando, setDiaOrdenando] = useState(null);
  const [mostrarDeudores, setMostrarDeudores] = useState(false);
  const [filtroDeudaRepartidor, setFiltroDeudaRepartidor] = useState("todos");
  const [filtroDeudaDia, setFiltroDeudaDia] = useState("todos");
  const [mostrarEspeciales, setMostrarEspeciales] = useState(false);
  const [mostrarDormidos, setMostrarDormidos] = useState(false);
  const [diasDormidos, setDiasDormidos] = useState(15);
  const [filtroDormidosRepartidor, setFiltroDormidosRepartidor] =
    useState("todos");
  const [diasAbiertos, setDiasAbiertos] = useState(
    () => new Set([diaSemanaHoy()])
  );
  const fechaHoy = hoyISO();

  const visitasPorCliente = useMemo(
    () => indexarVisitasPorCliente(db.visitas),
    [db.visitas]
  );

  function moverEnDiaAdmin(clientId, dia, direccion) {
    const res = moverClienteEnDia({
      clientes: db.clientes,
      clientId,
      dia,
      direccion,
    });
    if (res.changed) {
      mutate({ ...db, clientes: res.clientes });
    }
  }

  useEffect(() => {
    if (!clienteInicialId) return;
    setDetalleId(clienteInicialId);
    onConsumirClienteInicial?.();
  }, [clienteInicialId, onConsumirClienteInicial]);

  function toggleDia(dia) {
    setDiasAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(dia)) siguiente.delete(dia);
      else siguiente.add(dia);
      return siguiente;
    });
  }

  const lista = db.clientes
    .filter(
      (c) =>
        (c.nombre || "").toLowerCase().includes(busca.toLowerCase()) ||
        (c.direccion || "").toLowerCase().includes(busca.toLowerCase())
    )
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  const clientesPorDia = DIAS.map((dia) => {
    const clientesDelDia = lista.filter((c) =>
      (c.diasVisita || []).includes(dia)
    );

    return {
      dia,
      clientes:
        ordenLista === "recorrido"
          ? ordenarClientesPorDia(clientesDelDia, dia)
          : clientesDelDia,
    };
  });

  const clientesSinDia = lista.filter(
    (c) => !c.diasVisita || c.diasVisita.length === 0
  );

  const clienteDetalle = detalleId
    ? db.clientes.find((c) => c.id === detalleId)
    : null;

  const alertasClientes = useMemo(
    () => getPendingClientAdminAlerts(db.clientes, db.config.repartidores),
    [db.clientes, db.config.repartidores]
  );

  const { clients: clientesConDeuda, total: totalDeudas } = summarizeClientsWithDebt(db.clientes);
  const fiadoPorReparto = useMemo(
    () =>
      groupClientsWithDebtByRoute({
        clientes: db.clientes,
        repartidores: db.config.repartidores,
        repartidorId: filtroDeudaRepartidor,
        dia: filtroDeudaDia,
      }),
    [
      db.clientes,
      db.config.repartidores,
      filtroDeudaRepartidor,
      filtroDeudaDia,
    ]
  );
  const clientesEspeciales = db.clientes
    .filter((cliente) => clientSpecialPriceEntries(cliente).length > 0)
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  const clientesDormidos = useMemo(
    () =>
      getInactiveClients({
        clientes: db.clientes,
        visitas: db.visitas,
        repartidores: db.config.repartidores,
        todayISO: fechaHoy,
        minDaysInactive: diasDormidos,
      }),
    [db.clientes, db.visitas, db.config.repartidores, fechaHoy, diasDormidos]
  );

  const dormidosFiltrados = useMemo(
    () =>
      filtroDormidosRepartidor === "todos"
        ? clientesDormidos.items
        : clientesDormidos.items.filter(
            (it) => it.cliente.repartidorId === filtroDormidosRepartidor
          ),
    [clientesDormidos.items, filtroDormidosRepartidor]
  );

function guardarCliente(f) {
  const next = clone(db);

  const extrasEditadosManualmente =
    !!f._extrasEditadosManualmente;
  const ubicacionesPorDia = f._ubicacionesPorDia || [];

  // Sacamos este dato auxiliar para que
  // NO se guarde dentro de Firebase.
  const {
    _extrasEditadosManualmente,
    _ubicacionesPorDia,
    ...datosCliente
  } = f;

  if (f.id) {
    const i = next.clientes.findIndex(
      (c) => c.id === f.id
    );

    if (i < 0) return;

    const actual = next.clientes[i];

    const permanentesAntes =
      envasesPermanentesDe(actual);

    const extrasAntes =
      envasesExtraDe(actual);

    const permanentesNuevos = {
      ...envasesVacio(),
      ...(f.envasesPermanentes || {}),
    };

    let extrasNuevos;

    // ==========================================
    // SI EL ADMINISTRADOR EDITÓ LOS EXTRAS
    // MANUALMENTE, RESPETAMOS EXACTAMENTE
    // LOS VALORES QUE INGRESÓ.
    // ==========================================
    if (extrasEditadosManualmente) {
      extrasNuevos = {
        ...envasesVacio(),
        ...(f.envasesExtra || {}),
      };
    } else {
      // ==========================================
      // SI NO TOCÓ LOS EXTRAS, mantenemos
      // la lógica automática que ya teníamos
      // al modificar permanentes.
      // ==========================================
      extrasNuevos = {
        ...extrasAntes,
      };

      PRODUCTOS_RETORNABLES.forEach((p) => {
        const antes =
          Number(permanentesAntes[p.key]) || 0;

        const despues =
          Number(permanentesNuevos[p.key]) || 0;

        const diferencia =
          despues - antes;

        if (diferencia > 0) {
          // Si aumentamos permanentes y había
          // extras, primero convertimos extras
          // existentes en permanentes.
          const convertir = Math.min(
            diferencia,
            Number(extrasNuevos[p.key]) || 0
          );

          extrasNuevos[p.key] = Math.max(
            0,
            (Number(extrasNuevos[p.key]) || 0) -
              convertir
          );
        } else if (diferencia < 0) {
          // Si reducimos permanentes,
          // esos envases pasan a ser extras.
          extrasNuevos[p.key] =
            (Number(extrasNuevos[p.key]) || 0) +
            Math.abs(diferencia);
        }
      });
    }

    const actualizado = {
  ...actual,
  ...datosCliente,

  deudaAcumulada:
    Math.max(0, Number(f.deudaAcumulada) || 0),

  envasesPermanentes:
    permanentesNuevos,

  envasesExtra:
    extrasNuevos,
};

    delete actualizado.envasesPrestados;

    next.clientes[i] = actualizado;
  } else {
    // ==========================================
    // CLIENTE NUEVO
    // ==========================================
    const nuevo = {
  ...datosCliente,

  id: uid(),

  deudaAcumulada:
    Math.max(0, Number(f.deudaAcumulada) || 0),

  envasesPermanentes: {
    ...envasesVacio(),
    ...(f.envasesPermanentes || {}),
  },

  envasesExtra: {
    ...envasesVacio(),
    ...(f.envasesExtra || {}),
  },

  creadoEl: hoyISO(),
};

    delete nuevo.envasesPrestados;

    next.clientes.push(nuevo);
  }

  ubicacionesPorDia
    .filter(
      ({ dia, ubicacion }) => dia && ubicacion && ubicacion !== "mantener"
    )
    .forEach(({ dia, ubicacion }) => {
      const clienteReordenado = next.clientes.find((c) => c.id === f.id) ||
        next.clientes[next.clientes.length - 1];
      const despuesDeId = ubicacion.startsWith("despues:")
        ? ubicacion.slice("despues:".length)
        : null;

      next.clientes = ubicarClienteEnDia({
        clientes: next.clientes,
        cliente: clienteReordenado,
        dia,
        despuesDeId,
      });
    });

  mutate(next);
  setSheet(null);
}

  function eliminarCliente(c) {
    const result = deleteClientMutation({ state: db, clientId: c.id, mutate });
    if (!result.ok) return;
    setConfirmDel(null);
    if (detalleId === c.id) setDetalleId(null);
  }

  const confirmDelSheet = confirmDel && (() => {
    const guardCliente = deleteClientGuard(confirmDel);
    return (
      <Sheet title="Eliminar cliente" onClose={() => setConfirmDel(null)}>
        {!guardCliente.canDelete ? (
          <>
            <Card
              style={{ background: C.warningBg, border: "none" }}
              className="mb-3"
            >
              <div className="text-sm font-bold" style={{ color: C.warning }}>
                No se puede eliminar este cliente.
              </div>
              <div className="text-xs mt-1" style={{ color: C.muted }}>
                {guardCliente.hasDebt && guardCliente.hasContainers
                  ? "Este cliente todavía registra saldo deudor y envases de la empresa en su poder."
                  : guardCliente.hasDebt
                  ? "Este cliente todavía registra un saldo deudor pendiente."
                  : "La empresa todavía tiene envases en poder de este cliente."}
              </div>
              <div
                className="font-bold text-sm mt-2 space-y-1"
                style={{ color: C.danger }}
              >
                {guardCliente.hasDebt && (
                  <div>
                    Deuda pendiente: {formatMoney(guardCliente.debt)}
                  </div>
                )}
                {totalEnvasesPrestados(
                  envasesPermanentesDe(confirmDel)
                ) > 0 && (
                  <div>
                    Permanentes: {textoEnvasesPrestados(
                      envasesPermanentesDe(confirmDel)
                    )}
                  </div>
                )}
                {totalEnvasesPrestados(envasesExtraDe(confirmDel)) > 0 && (
                  <div>
                    Extras: {textoEnvasesPrestados(envasesExtraDe(confirmDel))}
                  </div>
                )}
              </div>
              <div className="text-xs mt-2" style={{ color: C.muted }}>
                Primero regularizá {guardCliente.hasDebt && guardCliente.hasContainers ? "la deuda y la devolución de los envases" : guardCliente.hasDebt ? "el cobro o ajuste de la deuda" : "la devolución de los envases"} y después vas a poder eliminarlo.
              </div>
            </Card>
            <Btn variant="ghost" full onClick={() => setConfirmDel(null)}>
              Volver
            </Btn>
          </>
        ) : (
          <>
            <div className="text-sm mb-4">
              ¿Seguro que querés eliminar a <b>{confirmDel.nombre}</b>? Esta
              acción no se puede deshacer.
            </div>
            <div className="flex gap-2">
              <Btn variant="ghost" full onClick={() => setConfirmDel(null)}>
                Cancelar
              </Btn>
              <Btn variant="danger" full onClick={() => eliminarCliente(confirmDel)}>
                Eliminar
              </Btn>
            </div>
          </>
        )}
      </Sheet>
    );
  })();

  if (clienteDetalle) {
    return (
      <div>
        <ClienteHistorial
          cliente={clienteDetalle}
          db={db}
          isAdmin
          onBack={() => setDetalleId(null)}
          onEditar={() => setSheet(clienteDetalle)}
          onEliminar={() => setConfirmDel(clienteDetalle)}
          onResolverAlerta={() =>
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
              clientes={db.clientes}
              precios={db.config.precios}
              isAdmin
              onSave={guardarCliente}
              onCancel={() => setSheet(null)}
            />
          </Sheet>
        )}
        {confirmDelSheet}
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

      <AvisosRepartidoresCard
        alertas={alertasClientes}
        onVerCliente={(id) => setDetalleId(id)}
        onResolver={(id) => resolverAlertaAdminClienteEnDb(db, mutate, id)}
        className="mb-3"
      />

      {clientesConDeuda.length > 0 && (
        <Card className="mb-3" style={{ background: C.dangerBg, border: `1px solid ${C.danger}` }}>
          <button
            type="button"
            onClick={() => setMostrarDeudores((abierto) => !abierto)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.danger }}>
                Clientes con deudas (fiado por reparto)
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                {clientesConDeuda.length} cliente{clientesConDeuda.length !== 1 ? "s" : ""} · Total {formatMoney(totalDeudas)}
              </div>
            </div>
            <ChevronRight size={18} color={C.danger} style={{ transform: mostrarDeudores ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 0.2s" }} />
          </button>

          {mostrarDeudores && (
            <div className="mt-3 pt-2 flex flex-col gap-2.5" style={{ borderTop: `1px solid ${C.danger}` }}>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase mb-1" style={{ color: C.muted }}>
                    Repartidor
                  </div>
                  <select
                    value={filtroDeudaRepartidor}
                    onChange={(e) => setFiltroDeudaRepartidor(e.target.value)}
                    className="w-full rounded-xl px-2.5 py-2 text-xs font-bold outline-none"
                    style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                  >
                    <option value="todos">Todos los repartos</option>
                    {db.config.repartidores.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase mb-1" style={{ color: C.muted }}>
                    Día de reparto
                  </div>
                  <select
                    value={filtroDeudaDia}
                    onChange={(e) => setFiltroDeudaDia(e.target.value)}
                    className="w-full rounded-xl px-2.5 py-2 text-xs font-bold outline-none"
                    style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                  >
                    <option value="todos">Todos los días</option>
                    {DIAS_REPARTO_DEUDA.map((dia) => (
                      <option key={dia} value={dia}>
                        {dia}
                      </option>
                    ))}
                    <option value={SIN_DIA_ASIGNADO_LABEL}>
                      {SIN_DIA_ASIGNADO_LABEL}
                    </option>
                  </select>
                </div>
              </div>

              {(filtroDeudaRepartidor !== "todos" || filtroDeudaDia !== "todos") && (
                <div className="flex items-center justify-between text-xs px-1">
                  <span style={{ color: C.muted }}>
                    Total filtrado ({fiadoPorReparto.totalClientesFiltrados} cliente{fiadoPorReparto.totalClientesFiltrados !== 1 ? "s" : ""})
                  </span>
                  <span className="font-mono font-extrabold" style={{ color: C.danger }}>
                    {formatMoney(fiadoPorReparto.totalDeudaFiltrada)}
                  </span>
                </div>
              )}

              {fiadoPorReparto.grupos.length === 0 ? (
                <div className="text-xs text-center py-2" style={{ color: C.muted }}>
                  No hay clientes con fiado para el reparto/día seleccionado.
                </div>
              ) : (
                fiadoPorReparto.grupos.map((grupo) => (
                  <div key={grupo.dia} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between px-1 pt-1">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: C.danger }}>
                        {grupo.dia} ({grupo.clientes.length})
                      </span>
                      <span className="font-mono text-xs font-bold" style={{ color: C.danger }}>
                        Subtotal {formatMoney(grupo.subtotalDeuda)}
                      </span>
                    </div>

                    {grupo.clientes.map((cliente) => {
                      const ant = getClientDebtAging(
                        cliente,
                        visitasPorCliente.get(cliente.id) || [],
                        fechaHoy
                      );
                      return (
                        <button
                          key={`${grupo.dia}-${cliente.id}`}
                          type="button"
                          onClick={() => setDetalleId(cliente.id)}
                          className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-3 text-left"
                          style={{ background: C.surface, border: `1px solid ${C.border}` }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {cliente.ordenEnDia !== null && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-extrabold flex-shrink-0"
                                  style={{ background: C.primaryDark, color: "#fff" }}
                                >
                                  Orden {cliente.ordenEnDia}
                                </span>
                              )}
                              <span className="text-sm font-bold truncate">{cliente.nombre}</span>
                              {cliente.repartidorNombre && (
                                <Badge tone="muted">{cliente.repartidorNombre}</Badge>
                              )}
                            </div>
                            <div className="text-[10px] truncate mt-0.5" style={{ color: C.muted }}>
                              {formatClientAddress(cliente.direccion, cliente.departamento) || "Sin dirección"}
                            </div>
                            {ant && (
                              <div className="text-[10px] font-semibold mt-0.5" style={{ color: C.danger }}>
                                {ant.label}
                              </div>
                            )}
                          </div>
                          <div className="font-mono font-extrabold text-sm flex-shrink-0" style={{ color: C.danger }}>
                            {formatMoney(cliente.deudaAcumulada)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}
        </Card>
      )}

      <Card className="mb-3" style={{ background: C.accentSoft }}>
          <button
            type="button"
            onClick={() => setMostrarEspeciales((abierto) => !abierto)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.primary }}>
                Clientes con precios especiales
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                {clientesEspeciales.length} cliente{clientesEspeciales.length !== 1 ? "s" : ""} · Tocá para ver o configurar
              </div>
            </div>
            <ChevronRight size={18} color={C.primary} style={{ transform: mostrarEspeciales ? "rotate(90deg)" : "none" }} />
          </button>
          {mostrarEspeciales && (
            <div className="mt-3 pt-2 flex flex-col gap-2" style={{ borderTop: `1px solid ${C.border}` }}>
              {clientesEspeciales.length === 0 && (
                <div className="text-xs" style={{ color: C.muted }}>
                  Todavía no hay precios especiales. Abrí un cliente, tocá Editar y configurá los productos que correspondan.
                </div>
              )}
              {clientesEspeciales.map((cliente) => (
                <button
                  key={cliente.id}
                  type="button"
                  onClick={() => setDetalleId(cliente.id)}
                  className="w-full rounded-xl px-3 py-2 text-left"
                  style={{ background: C.surface, border: `1px solid ${C.border}` }}
                >
                  <div className="text-sm font-bold">{cliente.nombre}</div>
                  <div className="text-[10px]" style={{ color: C.muted }}>{resumenPreciosEspeciales(cliente)}</div>
                </button>
              ))}
            </div>
          )}
      </Card>

      <Card
        className="mb-3"
        style={{
          background: clientesDormidos.count > 0 ? C.warningBg : C.surface,
          border: `1px solid ${
            clientesDormidos.count > 0 ? C.warning : C.border
          }`,
        }}
      >
        <button
          type="button"
          onClick={() => setMostrarDormidos((abierto) => !abierto)}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <div>
            <div
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{
                color: clientesDormidos.count > 0 ? C.warning : C.muted,
              }}
            >
              Clientes dormidos / sin compras
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
              {clientesDormidos.count === 0
                ? `Todos compraron en los últimos ${diasDormidos} días`
                : `${clientesDormidos.count} cliente${
                    clientesDormidos.count !== 1 ? "s" : ""
                  } sin comprar hace +${diasDormidos} días o con 3+ sin venta`}
            </div>
          </div>
          <ChevronRight
            size={18}
            color={clientesDormidos.count > 0 ? C.warning : C.muted}
            style={{
              transform: mostrarDormidos ? "rotate(90deg)" : "none",
              transition: "transform 0.2s",
            }}
          />
        </button>

        {mostrarDormidos && (
          <div
            className="mt-3 pt-2.5 flex flex-col gap-2.5"
            style={{
              borderTop: `1px solid ${
                clientesDormidos.count > 0 ? C.warning : C.border
              }`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                {[15, 21, 30].map((dias) => (
                  <button
                    key={dias}
                    type="button"
                    onClick={() => setDiasDormidos(dias)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold"
                    style={{
                      background:
                        diasDormidos === dias ? C.warning : C.surface,
                      color: diasDormidos === dias ? "#fff" : C.ink,
                      border: `1px solid ${
                        diasDormidos === dias ? C.warning : C.border
                      }`,
                    }}
                  >
                    +{dias} días
                  </button>
                ))}
              </div>

              <select
                value={filtroDormidosRepartidor}
                onChange={(e) => setFiltroDormidosRepartidor(e.target.value)}
                className="rounded-xl px-2.5 py-1 text-xs font-bold outline-none"
                style={{
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  color: C.ink,
                }}
              >
                <option value="todos">Todos los repartos</option>
                {db.config.repartidores.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre}
                  </option>
                ))}
              </select>
            </div>

            {dormidosFiltrados.length === 0 ? (
              <div className="text-xs text-center py-2" style={{ color: C.muted }}>
                No hay clientes dormidos con estos filtros.
              </div>
            ) : (
              dormidosFiltrados.map(
                ({
                  cliente,
                  repartidorNombre,
                  lastSaleDate,
                  daysWithoutPurchase,
                  consecutiveNoSaleVisits,
                  lastNoSaleNote,
                }) => (
                  <div
                    key={`dormido-${cliente.id}`}
                    className="rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    style={{
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setDetalleId(cliente.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold truncate">
                          {cliente.nombre}
                        </span>
                        <Badge tone="muted">{repartidorNombre}</Badge>
                      </div>
                      <div
                        className="text-[10px] mt-0.5 font-semibold"
                        style={{ color: C.warning }}
                      >
                        {lastSaleDate
                          ? `Última compra: ${fechaLegible(lastSaleDate)} (${daysWithoutPurchase} días)`
                          : daysWithoutPurchase !== null
                          ? `Sin compras registradas (${daysWithoutPurchase} días desde alta)`
                          : "Sin compras registradas"}
                        {consecutiveNoSaleVisits >= 3 &&
                          ` · ${consecutiveNoSaleVisits} visitas seguidas sin venta`}
                      </div>
                      {lastNoSaleNote && (
                        <div
                          className="text-[10px] truncate"
                          style={{ color: C.muted }}
                        >
                          Última nota: {lastNoSaleNote}
                        </div>
                      )}
                    </button>

                    {cliente.telefono && (
                      <a
                        href={urlWhatsApp(cliente.telefono)}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg flex-shrink-0"
                        style={{ background: C.successBg }}
                        aria-label={`Escribir por WhatsApp a ${cliente.nombre}`}
                        title="Contactar por WhatsApp"
                      >
                        <MessageCircle size={14} color={C.success} />
                      </a>
                    )}
                  </div>
                )
              )
            )}
          </div>
        )}
      </Card>

      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold mr-1" style={{ color: C.muted }}>
          Ordenar por:
        </span>

        <button
          type="button"
          onClick={() => {
            setOrdenLista("nombre");
            setDiaOrdenando(null);
          }}
          className="px-3 py-1.5 rounded-lg text-xs font-bold"
          style={{
            background: ordenLista === "nombre" ? C.primary : C.surface,
            color: ordenLista === "nombre" ? "#fff" : C.muted,
            border: `1px solid ${
              ordenLista === "nombre" ? C.primary : C.border
            }`,
          }}
        >
          Nombre
        </button>

        <button
          type="button"
          onClick={() => setOrdenLista("recorrido")}
          className="px-3 py-1.5 rounded-lg text-xs font-bold"
          style={{
            background: ordenLista === "recorrido" ? C.primary : C.surface,
            color: ordenLista === "recorrido" ? "#fff" : C.muted,
            border: `1px solid ${
              ordenLista === "recorrido" ? C.primary : C.border
            }`,
          }}
        >
          Recorrido
        </button>
      </div>

      {lista.length === 0 ? (
        <EmptyState
          icon={Users}
          title={busca ? "Sin resultados" : "Sin clientes todavía"}
          text={
            busca
              ? "No encontramos clientes con esa búsqueda."
              : "Agregá el primer cliente para empezar a armar los recorridos."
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
          {clientesPorDia.map(({ dia, clientes }) => {
            if (clientes.length === 0) return null;

            const abierto = busca.trim() ? true : diasAbiertos.has(dia);
            const esHoy = dia === diaSemanaHoy();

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
                        <span className="font-bold text-sm">{dia}</span>
                        {esHoy && <Badge tone="accent">Hoy</Badge>}
                      </div>
                      <div className="text-[10px]" style={{ color: C.muted }}>
                        {clientes.length} cliente{clientes.length !== 1 ? "s" : ""}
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
                    {ordenLista === "recorrido" && !busca.trim() && clientes.length > 1 && (
                      <div className="flex items-center justify-between px-1">
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: C.muted }}
                        >
                          {diaOrdenando === dia
                            ? "Reordenando parada dentro de cada repartidor"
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
                            background: diaOrdenando === dia ? C.primary : C.surface,
                            color: diaOrdenando === dia ? "#fff" : C.primary,
                            border: `1px solid ${
                              diaOrdenando === dia ? C.primary : C.border
                            }`,
                          }}
                        >
                          <ArrowUpDown size={12} />
                          <span>
                            {diaOrdenando === dia ? "Listo" : "Ordenar ruta"}
                          </span>
                        </button>
                      </div>
                    )}

                    {clientes.map((c) => {
                      const rep = db.config.repartidores.find(
                        (r) => r.id === c.repartidorId
                      );
                      const ordenDelDia = ordenClienteEnDia(c, dia);
                      const modoOrdenDia =
                        ordenLista === "recorrido" &&
                        !busca.trim() &&
                        diaOrdenando === dia;
                      const rutaRepartidorDia = modoOrdenDia
                        ? clientes.filter((x) => x.repartidorId === c.repartidorId)
                        : [];
                      const idxEnRep = modoOrdenDia
                        ? rutaRepartidorDia.findIndex((x) => x.id === c.id)
                        : -1;
                      const antDeuda =
                        c.deudaAcumulada > 0
                          ? getClientDebtAging(
                              c,
                              visitasPorCliente.get(c.id) || [],
                              fechaHoy
                            )
                          : null;

                      return (
                        <Card key={`${dia}-${c.id}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className="min-w-0 flex-1"
                              onClick={
                                modoOrdenDia ? undefined : () => setDetalleId(c.id)
                              }
                            >
                              <div className="flex items-center gap-2">
                                <div className="font-bold text-sm truncate">
                                  {c.nombre}
                                </div>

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
                              </div>

                              <a
                                href={urlGoogleMaps(c.direccion, c.departamento)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs truncate flex items-center gap-1"
                                style={{ color: C.primary }}
                              >
                                <MapPin size={12} className="flex-shrink-0" />
                                <span className="truncate">
                                  {formatClientAddress(c.direccion, c.departamento)}
                                </span>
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

                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {rep && <Badge tone="muted">{rep.nombre}</Badge>}
                                {c.deudaAcumulada > 0 && (
                                  <Badge tone="danger">
                                    Debe {formatMoney(c.deudaAcumulada)}
                                    {antDeuda ? ` · ${antDeuda.label}` : ""}
                                  </Badge>
                                )}
                                {totalEnvasesPrestados(
                                  envasesPermanentesDe(c)
                                ) > 0 && (
                                  <Badge tone="accent">
                                    Permanentes: {textoEnvasesPrestados(
                                      envasesPermanentesDe(c)
                                    )}
                                  </Badge>
                                )}
                                {totalEnvasesPrestados(envasesExtraDe(c)) > 0 && (
                                  <Badge tone="warning">
                                    Extra: {textoEnvasesPrestados(envasesExtraDe(c))}
                                  </Badge>
                                )}
                                {c.maquinaFrioCalor && (
                                  <Badge tone="accent">Máquina F/C</Badge>
                                )}
                                {hasActiveClientAlert(c) && (
                                  <Badge tone="warning">
                                    Aviso:{" "}
                                    {clientAlertReasonLabel(
                                      c.alertaAdmin?.motivo,
                                      c.alertaAdmin?.motivoLabel
                                    )}
                                  </Badge>
                                )}
                              </div>
                            </div>

                            {modoOrdenDia ? (
                              <div className="flex flex-col gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  disabled={idxEnRep <= 0}
                                  onClick={() =>
                                    moverEnDiaAdmin(c.id, dia, "arriba")
                                  }
                                  className="p-2 rounded-lg disabled:opacity-30"
                                  style={{
                                    background: C.bg,
                                    border: `1px solid ${C.border}`,
                                    color: C.primary,
                                  }}
                                  aria-label={`Subir a ${c.nombre} en ${dia}`}
                                >
                                  <ArrowUp size={15} />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idxEnRep < 0 ||
                                    idxEnRep >= rutaRepartidorDia.length - 1
                                  }
                                  onClick={() =>
                                    moverEnDiaAdmin(c.id, dia, "abajo")
                                  }
                                  className="p-2 rounded-lg disabled:opacity-30"
                                  style={{
                                    background: C.bg,
                                    border: `1px solid ${C.border}`,
                                    color: C.primary,
                                  }}
                                  aria-label={`Bajar a ${c.nombre} en ${dia}`}
                                >
                                  <ArrowDown size={15} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-1">
                                <button
                                  onClick={() => setSheet(c)}
                                  className="p-1.5 rounded-lg active:bg-black/5"
                                >
                                  <Edit2 size={15} color={C.muted} />
                                </button>
                                <button
                                  onClick={() => setConfirmDel(c)}
                                  className="p-1.5 rounded-lg active:bg-black/5"
                                >
                                  <Trash2 size={15} color={C.danger} />
                                </button>
                              </div>
                            )}
                          </div>
                        </Card>
                      );
                    })}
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
                {clientesSinDia.map((c) => (
                  <Card
                    key={`sin-dia-${c.id}`}
                    onClick={() => setDetalleId(c.id)}
                  >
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
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge tone="danger">Falta asignar día</Badge>
                      {hasActiveClientAlert(c) && (
                        <Badge tone="warning">
                          Aviso:{" "}
                          {clientAlertReasonLabel(
                            c.alertaAdmin?.motivo,
                            c.alertaAdmin?.motivoLabel
                          )}
                        </Badge>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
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
            clientes={db.clientes}
            precios={db.config.precios}
            isAdmin
            onSave={guardarCliente}
            onCancel={() => setSheet(null)}
          />
        </Sheet>
      )}

      {confirmDelSheet}
    </div>
  );
}

function AdminHistorial({ db, mutate }) {
  const [filtroRep, setFiltroRep] = useState("todos");
  const [confirmDel, setConfirmDel] = useState(null);
  const [filtroEnvases, setFiltroEnvases] = useState({
    periodo: "hoy",
    tipo: "todos",
    movimiento: "todos",
    fechaEspecifica: hoyISO(),
  });
  const [limiteRecorridoHoy, setLimiteRecorridoHoy] = useState(
    CLIENTES_POR_BLOQUE
  );
  const [limiteHistorial, setLimiteHistorial] = useState(
    CLIENTES_POR_BLOQUE
  );
  const [limiteMovimientosEnvases, setLimiteMovimientosEnvases] = useState(
    CLIENTES_POR_BLOQUE
  );

  const hoy = diaSemanaHoy();
  const fechaHoy = hoyISO();

  // Todos los clientes programados para hoy, más las visitas especiales
  // marcadas como "Volver el sábado" para la fecha de hoy.
  const idsVolverSabadoHoy = new Set(
    db.visitas
      .filter((v) => v.volverSabadoFecha === fechaHoy)
      .map((v) => v.clienteId)
  );

  const clientesHoy = db.clientes
    .filter(
      (c) =>
        c.diasVisita?.includes(hoy) ||
        idsVolverSabadoHoy.has(c.id)
    )
    .filter((c) => filtroRep === "todos" || c.repartidorId === filtroRep)
    .map((c) => ({
      ...c,
      citaSabado: idsVolverSabadoHoy.has(c.id),
    }))
    .sort(
      (a, b) =>
        ordenClienteEnDia(a, hoy) - ordenClienteEnDia(b, hoy) ||
        a.nombre.localeCompare(b.nombre)
    );

  const idsVisitadosHoy = new Set(
    db.visitas.filter((v) => v.fecha === fechaHoy).map((v) => v.clienteId)
  );

  // En el historial no mostramos visitas de clientes que ya fueron eliminados.
  // Los registros siguen guardados en Firebase y siguen contando en los totales contables.
  const visitas = db.visitas
    .filter((v) => db.clientes.some((c) => c.id === v.clienteId))
    .filter((v) => filtroRep === "todos" || v.repartidorId === filtroRep)
    .slice()
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  const visitasHoyResumen = db.visitas.filter(
    (v) =>
      v.fecha === fechaHoy &&
      (filtroRep === "todos" || v.repartidorId === filtroRep)
  );

  const movimientosExtrasHoy = resumenExtrasVisitas(visitasHoyResumen);

  const movimientosEnvases = useMemo(
    () =>
      movimientosDeEnvases({
        visitas: db.visitas.filter(
          (v) => filtroRep === "todos" || v.repartidorId === filtroRep
        ),
        clientes: db.clientes,
        repartidores: db.config.repartidores,
        filtros: {
          ...filtroEnvases,
          fechaActual: fechaHoy,
          inicioSemana: db.config.inicioSemana,
        },
      }),
    [
      db.visitas,
      db.clientes,
      db.config.repartidores,
      db.config.inicioSemana,
      filtroRep,
      filtroEnvases,
      fechaHoy,
    ]
  );

  const resumenMovimientosEnvases = movimientosEnvases.reduce(
    (resumen, movimiento) => {
      resumen[movimiento.movimiento] += movimiento.cantidad;
      return resumen;
    },
    { prestado: 0, retirado: 0 }
  );

  const clientesHoyVisibles = clientesVisiblesEnRecorrido(
    clientesHoy,
    limiteRecorridoHoy
  );
  const visitasVisibles = clientesVisiblesEnRecorrido(
    visitas,
    limiteHistorial
  );
  const movimientosEnvasesVisibles = clientesVisiblesEnRecorrido(
    movimientosEnvases,
    limiteMovimientosEnvases
  );

  function cambiarFiltroRepartidor(nuevoFiltro) {
    setFiltroRep(nuevoFiltro);
    setLimiteRecorridoHoy(CLIENTES_POR_BLOQUE);
    setLimiteHistorial(CLIENTES_POR_BLOQUE);
    setLimiteMovimientosEnvases(CLIENTES_POR_BLOQUE);
  }

  function cambiarFiltroEnvases(cambios) {
    setFiltroEnvases((actual) => ({ ...actual, ...cambios }));
    setLimiteMovimientosEnvases(CLIENTES_POR_BLOQUE);
  }

  function borrarVisita(v) {
    deleteDeliveryVisitMutation({ state: db, visitId: v.id, mutate });
    setConfirmDel(null);
  }

  return (
    <div>
      <div className="flex gap-2 mb-3 overflow-x-auto">
        <button onClick={() => cambiarFiltroRepartidor("todos")} className="px-3 py-1.5 rounded-lg text-xs font-bold flex-shrink-0" style={{ background: filtroRep === "todos" ? C.primary : C.surface, color: filtroRep === "todos" ? "#fff" : C.muted, border: `1px solid ${filtroRep === "todos" ? C.primary : C.border}` }}>Todos</button>
        {db.config.repartidores.map((r) => (
          <button key={r.id} onClick={() => cambiarFiltroRepartidor(r.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold flex-shrink-0" style={{ background: filtroRep === r.id ? C.primary : C.surface, color: filtroRep === r.id ? "#fff" : C.muted, border: `1px solid ${filtroRep === r.id ? C.primary : C.border}` }}>{r.nombre}</button>
        ))}
      </div>

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
        Movimientos de envases
      </div>
      <Card className="mb-5">
        <div className="text-xs mb-3" style={{ color: C.muted }}>
          Encontrá préstamos y retiros sin buscar cliente por cliente.
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={filtroEnvases.periodo}
            onChange={(e) => cambiarFiltroEnvases({ periodo: e.target.value })}
            className="rounded-lg px-3 py-2 text-xs font-semibold"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            {PERIODOS_MOVIMIENTOS_ENVASES.map((periodo) => (
              <option key={periodo.key} value={periodo.key}>{periodo.label}</option>
            ))}
          </select>
          <select
            value={filtroEnvases.tipo}
            onChange={(e) => cambiarFiltroEnvases({ tipo: e.target.value })}
            className="rounded-lg px-3 py-2 text-xs font-semibold"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <option value="todos">Todos los envases</option>
            {ENVASES_FILTRABLES.map((envase) => (
              <option key={envase.key} value={envase.key}>{envase.label}</option>
            ))}
          </select>
          <select
            value={filtroEnvases.movimiento}
            onChange={(e) => cambiarFiltroEnvases({ movimiento: e.target.value })}
            className="rounded-lg px-3 py-2 text-xs font-semibold"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <option value="todos">Préstamos y retiros</option>
            <option value="prestado">Solo préstamos</option>
            <option value="retirado">Solo retiros</option>
          </select>
          {filtroEnvases.periodo === "fecha" ? (
            <Input
              type="date"
              value={filtroEnvases.fechaEspecifica}
              onChange={(e) => cambiarFiltroEnvases({ fechaEspecifica: e.target.value })}
              className="text-xs"
            />
          ) : (
            <div className="flex items-center justify-center rounded-lg text-xs font-semibold" style={{ background: C.accentSoft, color: C.primary }}>
              {movimientosEnvases.length} movimiento{movimientosEnvases.length === 1 ? "" : "s"}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-lg px-3 py-2" style={{ background: C.warningBg }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.warning }}>Prestados</div>
            <div className="font-mono font-bold" style={{ color: C.warning }}>{resumenMovimientosEnvases.prestado}</div>
          </div>
          <div className="rounded-lg px-3 py-2" style={{ background: C.successBg }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: C.success }}>Retirados</div>
            <div className="font-mono font-bold" style={{ color: C.success }}>{resumenMovimientosEnvases.retirado}</div>
          </div>
        </div>

        {movimientosEnvases.length === 0 ? (
          <div className="text-xs text-center py-5" style={{ color: C.mutedLight }}>
            No hay movimientos de envases con estos filtros.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 mt-3">
              {movimientosEnvasesVisibles.map((movimiento) => (
                <div key={movimiento.id} className="rounded-xl px-3 py-2.5" style={{ background: C.bg, border: `1px solid ${C.border}` }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold">{movimiento.clienteNombre}</div>
                      <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                        {fechaLegible(movimiento.fecha)} · {movimiento.repartidorNombre}
                      </div>
                      <div className="text-[10px] mt-1" style={{ color: C.mutedLight }}>{movimiento.origen}</div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <Badge tone={movimiento.movimiento === "retirado" ? "success" : "warning"}>
                        {movimiento.movimiento === "retirado" ? "Retiró" : "Prestó"}
                      </Badge>
                      <div className="font-mono text-sm font-bold mt-1" style={{ color: movimiento.movimiento === "retirado" ? C.success : C.warning }}>
                        {movimiento.cantidad}× {movimiento.producto}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <MostrarMasClientes
              mostrados={movimientosEnvasesVisibles.length}
              total={movimientosEnvases.length}
              onClick={() =>
                setLimiteMovimientosEnvases((limiteActual) =>
                  siguienteLimiteVisible(limiteActual, movimientosEnvases.length)
                )
              }
            />
          </>
        )}
      </Card>

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
        Movimiento de envases extra hoy
      </div>
      <Card className="mb-5">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: C.muted }}>
                <th className="text-left py-1.5">Producto</th>
                <th className="text-center py-1.5">Prestados</th>
                <th className="text-center py-1.5">Retirados</th>
                <th className="text-center py-1.5">Balance</th>
              </tr>
            </thead>
            <tbody>
              {PRODUCTOS_RETORNABLES.map((p) => {
                const balance = movimientosExtrasHoy.balance[p.key] || 0;
                return (
                  <tr key={p.key} style={{ borderTop: `1px solid ${C.border}` }}>
                    <td className="py-2 font-semibold">{p.label}</td>
                    <td className="text-center font-bold" style={{ color: C.warning }}>
                      {movimientosExtrasHoy.prestados[p.key] || 0}
                    </td>
                    <td className="text-center font-bold" style={{ color: C.success }}>
                      {movimientosExtrasHoy.retirados[p.key] || 0}
                    </td>
                    <td
                      className="text-center font-bold"
                      style={{
                        color:
                          balance > 0
                            ? C.warning
                            : balance < 0
                            ? C.success
                            : C.muted,
                      }}
                    >
                      {balance > 0 ? `+${balance}` : balance}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="text-[10px] mt-2" style={{ color: C.mutedLight }}>
          Balance positivo = quedaron más envases extra en clientes. Balance negativo = se recuperaron más extras de los que se prestaron.
        </div>
      </Card>

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Recorrido de hoy</div>
      {clientesHoy.length === 0 ? (
        <Card className="mb-5">
          <div className="text-xs text-center" style={{ color: C.mutedLight }}>No hay clientes programados para hoy.</div>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-2 mb-4">
            {clientesHoyVisibles.map((c) => {
              const rep = db.config.repartidores.find((r) => r.id === c.repartidorId);
              const visitado = idsVisitadosHoy.has(c.id);
              return (
                <Card key={c.id}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm">{c.nombre}</div>
                      <div className="text-xs" style={{ color: C.muted }}>{c.direccion}</div>
                      <div className="flex gap-1 mt-1.5 flex-wrap">
                        {rep && <Badge tone="muted">{rep.nombre}</Badge>}
                        {Number.isFinite(ordenClienteEnDia(c, hoy)) && (
                          <Badge tone="accent">
                            Orden {ordenClienteEnDia(c, hoy)}
                          </Badge>
                        )}
                        {c.citaSabado && <Badge tone="warning">Volver sábado</Badge>}
                      </div>
                    </div>
                    <Badge tone={visitado ? "success" : "warning"}>{visitado ? "Visitado" : "Pendiente"}</Badge>
                  </div>
                </Card>
              );
            })}
          </div>
          <MostrarMasClientes
            mostrados={clientesHoyVisibles.length}
            total={clientesHoy.length}
            onClick={() =>
              setLimiteRecorridoHoy((limiteActual) =>
                siguienteLimiteVisible(limiteActual, clientesHoy.length)
              )
            }
          />
        </>
      )}

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Historial</div>
      {visitas.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Sin visitas registradas" text="Cuando los repartidores registren visitas, van a aparecer acá." />
      ) : (
        <>
          <div className="flex flex-col gap-2 mb-4">
          {visitasVisibles.map((v) => {
            const cliente = db.clientes.find((c) => c.id === v.clienteId);
            const rep = db.config.repartidores.find((r) => r.id === v.repartidorId);
            return (
              <Card key={v.id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm">{cliente?.nombre || v.clienteNombre || "Cliente"}</div>
                    <div className="text-xs" style={{ color: C.muted }}>{fechaLegible(v.fecha)} · {rep?.nombre || "—"}</div>
                    {v.vendio ? (
                      <div className="text-xs mt-1">
                        {formatVisitProductsText(v, PRODUCTOS) ||
                          (textoEnvasesRotos(v, PRODUCTOS_RETORNABLES)
                            ? "Cobro envase roto / perdido"
                            : "")}
                        {" — "}
                        <span className="font-mono font-bold">
                          {isComplimentaryVisit(v)
                            ? "Sin cargo"
                            : Number(v.total) === 0 &&
                              Number(v.subscriptionAttribution?.cantidadX20) > 0
                            ? "Cubierto por abono"
                            : formatMoney(v.total)}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs mt-1" style={{ color: C.mutedLight }}>No vendió{v.notas ? " · " + v.notas : ""}</div>
                    )}
                    {v.deudaCobrada > 0 && <div className="text-xs mt-0.5" style={{ color: C.success }}>Cobró deuda: {formatMoney(v.deudaCobrada)}</div>}
                    {textoExtrasPrestados(v) && (
                      <div className="text-xs mt-0.5" style={{ color: C.warning }}>
                        Prestó extra: {textoExtrasPrestados(v)}
                      </div>
                    )}
                    {textoExtrasRetirados(v) && (
                      <div className="text-xs mt-0.5" style={{ color: C.success }}>
                        Retiró extra: {textoExtrasRetirados(v)}
                      </div>
                    )}
                    {textoPermanentesRetirados(v) && (
                      <div className="text-xs mt-0.5" style={{ color: C.success }}>
                        Devolvió permanente: {textoPermanentesRetirados(v)}
                      </div>
                    )}
                    {(textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) ||
                      Number(v.montoEnvasesRotos) > 0) && (
                      <div
                        className="text-xs mt-0.5 font-semibold"
                        style={{ color: C.danger }}
                      >
                        Envase roto cobrado:{" "}
                        {textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) || "Envase"}
                        {Number(v.montoEnvasesRotos) > 0
                          ? ` (${formatMoney(v.montoEnvasesRotos)})`
                          : ""}
                      </div>
                    )}
                    {v.volverSabadoFecha && (
                      <div className="text-xs mt-0.5" style={{ color: C.warning }}>
                        Volver el sábado: {fechaLegible(v.volverSabadoFecha)}
                      </div>
                    )}
                    {!v.extrasPrestados && !v.extrasRetirados && !v.permanentesRetirados && textoDevoluciones(v) && (
                      <div className="text-xs mt-0.5" style={{ color: C.success }}>
                        Devolvió (registro anterior): {textoDevoluciones(v)}
                      </div>
                    )}
                  </div>
                  <button onClick={() => setConfirmDel(v)} className="p-1.5 rounded-lg active:bg-black/5 flex-shrink-0"><Trash2 size={15} color={C.danger} /></button>
                </div>
              </Card>
            );
          })}
          </div>
          <MostrarMasClientes
            mostrados={visitasVisibles.length}
            total={visitas.length}
            onClick={() =>
              setLimiteHistorial((limiteActual) =>
                siguienteLimiteVisible(limiteActual, visitas.length)
              )
            }
          />
        </>
      )}

      {confirmDel && (
        <Sheet title="Eliminar visita" onClose={() => setConfirmDel(null)}>
          <div className="text-sm mb-4">Se va a revertir el efecto en la deuda, los envases del cliente, el cupo del abono y el stock de la camioneta.</div>
          <div className="flex gap-2">
            <Btn variant="ghost" full onClick={() => setConfirmDel(null)}>Cancelar</Btn>
            <Btn variant="danger" full onClick={() => borrarVisita(confirmDel)}>Eliminar</Btn>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------- Stock general (admin) ---------- */
function AdminStock({ db, mutate }) {
  const [total, setTotal] = useState(() => ({ ...stockInventarioVacio(), ...(db.config.stockTotal || {}) }));
  const [porRepartidor, setPorRepartidor] = useState(() => {
    const resultado = {};
    db.config.repartidores.forEach((r) => { resultado[r.id] = stockInventarioDeRepartidor((db.stock || []).find((s) => s.id === r.id)); });
    return resultado;
  });
  const [mensaje, setMensaje] = useState("");

  // Si cambian los repartidores o llega stock nuevo desde Firestore,
  // mantenemos la pantalla sincronizada.
  useEffect(() => {
    setTotal({ ...stockInventarioVacio(), ...(db.config.stockTotal || {}) });
    const resultado = {};
    db.config.repartidores.forEach((r) => { resultado[r.id] = stockInventarioDeRepartidor((db.stock || []).find((s) => s.id === r.id)); });
    setPorRepartidor(resultado);
  }, [db.config.stockTotal, db.config.repartidores, db.stock]);

  const permanentes = stockPermanenteClientes(db.clientes);
  const extras = stockExtraClientes(db.clientes);
  const enClientes = stockPrestadoClientes(db.clientes);
  const trabajando = calcularStockEnCamionetas(porRepartidor);
  const galpon = calcularStockEnGalpon({ total, porRepartidor, enClientes });

  function cambiarStockRep(repId, tipo, valor) {
    setMensaje("");
    setPorRepartidor((prev) => ({
      ...prev,
      [repId]: { ...stockInventarioVacio(), ...(prev[repId] || {}), [tipo]: Math.max(0, Number(valor) || 0) },
    }));
  }

  function guardarStock() {
    const productoConError = ARTICULOS_STOCK.find((p) => galpon[p.key] < 0);
    if (productoConError) {
      setMensaje(`Error: asignaste más ${productoConError.label} de los que posee la empresa.`);
      return;
    }

    const next = clone(db);
    next.config.stockActivo = true;
    delete next.config.stockRepartidores;
    next.config.stockTotal = Object.fromEntries(
      ARTICULOS_STOCK.map((p) => [p.key, Number(total[p.key]) || 0])
    );
    next.stock = db.config.repartidores.map((r) => {
      const actual = (db.stock || []).find((s) => s.id === r.id);
      return combinarStockAdminConSalidas({
        stockActual: actual,
        stockEditado: porRepartidor[r.id],
        repartidorId: r.id,
      });
    });

    mutate(next);
    setMensaje("Stock guardado ✓");
  }

  return (
    <div>
      {!db.config.stockActivo && (
        <Card style={{ background: C.warningBg, border: "none" }} className="mb-3">
          <div className="text-xs font-semibold" style={{ color: C.warning }}>
            Cargá el stock total y el stock de cada camioneta. Al guardar se activa el control automático de stock.
          </div>
        </Card>
      )}

      <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Stock general</div>
      <Card className="mb-4">
        <div className="text-xs mb-3" style={{ color: C.muted }}>
          Total propiedad = Galpón + Camionetas + envases en clientes. Los esqueletos solo se controlan entre galpón y camionetas.
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs" style={{ minWidth: Math.max(820, 510 + db.config.repartidores.length * 90) }}>
            <thead>
              <tr style={{ color: C.muted }}>
                <th className="text-left py-2 pr-2">Producto</th>
                <th className="text-center py-2">Total</th>
                <th className="text-center py-2">Galpón</th>
                {db.config.repartidores.map((r) => <th key={r.id} className="text-center py-2 px-1">{r.nombre}</th>)}
                <th className="text-center py-2">Permanentes</th>
                <th className="text-center py-2">Extras</th>
                <th className="text-center py-2">En clientes</th>
                <th className="text-center py-2">Trabajando</th>
              </tr>
            </thead>
            <tbody>
              {ARTICULOS_STOCK.map((p) => (
                <tr key={p.key} style={{ borderTop: `1px solid ${C.border}` }}>
                  <td className="py-2 pr-2 font-bold whitespace-nowrap">{p.label}</td>
                  <td className="p-1">
                    <Input type="number" inputMode="numeric" value={total[p.key]} onChange={(e) => setTotal({ ...total, [p.key]: Math.max(0, Number(e.target.value) || 0) })} style={{ width: 70, textAlign: "center" }} />
                  </td>
                  <td className="text-center font-bold" style={{ color: galpon[p.key] < 0 ? C.danger : C.ink }}>{galpon[p.key]}</td>
                  {db.config.repartidores.map((r) => (
                    <td key={r.id} className="p-1">
                      <Input type="number" inputMode="numeric" value={porRepartidor[r.id]?.[p.key] || 0} onChange={(e) => cambiarStockRep(r.id, p.key, e.target.value)} style={{ width: 65, textAlign: "center" }} />
                    </td>
                  ))}
                  <td className="text-center font-bold" style={{ color: C.primary }}>{p.seEntregaAClientes ? permanentes[p.key] : "—"}</td>
                  <td className="text-center font-bold" style={{ color: C.warning }}>{p.seEntregaAClientes ? extras[p.key] : "—"}</td>
                  <td className="text-center font-bold" style={{ color: C.danger }}>{p.seEntregaAClientes ? enClientes[p.key] : "—"}</td>
                  <td className="text-center font-bold" style={{ color: C.primary }}>{trabajando[p.key]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="text-[11px] mt-3" style={{ color: C.mutedLight }}>
          Galpón se calcula solo. Para pasar stock del galpón a una camioneta, aumentá la cantidad de ese repartidor y guardá.
        </div>

        {mensaje && <div className="text-xs font-bold mt-3" style={{ color: mensaje.includes("✓") ? C.success : C.danger }}>{mensaje}</div>}
        <div className="mt-3"><Btn full icon={Save} onClick={guardarStock}>Guardar stock</Btn></div>
      </Card>
    </div>
  );
}

/* ---------- Gastos (admin) ---------- */
function AdminGastos({ db, mutate }) {
  const [sheet, setSheet] = useState(false);
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState("otros");
  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [cantidadCuotas, setCantidadCuotas] = useState("2");
  const [periodoInicioCuotas, setPeriodoInicioCuotas] = useState(() => hoyISO().slice(0, 7));
  const [errorCuotas, setErrorCuotas] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);
  const [rango, setRango] = useState("hoy");

  function guardar() {
    if (!concepto.trim() || !monto) return;
    const next = clone(db);
    next.gastos.push({
      id: uid(),
      concepto: concepto.trim(),
      monto: Number(monto),
      categoria,
      metodoPago,
      fecha: hoyISO(),
      timestamp: Date.now(),
    });
    mutate(next);
    setConcepto("");
    setMonto("");
    setCategoria("otros");
    setMetodoPago("efectivo");
    setSheet(false);
  }

  function guardarCuotas() {
    try {
      const plan = createInstallmentPlan({
        id: uid(),
        concepto,
        categoria,
        metodoPago,
        montoCuota: monto,
        cuotasTotales: cantidadCuotas,
        periodoInicio: periodoInicioCuotas,
      });
      const next = clone(db);
      next.config.gastosEnCuotas = [...(next.config.gastosEnCuotas || []), plan];
      const scheduled = generateInstallmentExpenses({
        plans: next.config.gastosEnCuotas,
        expenses: next.gastos,
        currentPeriod: getPeriod(),
      });
      next.gastos = scheduled.expenses;
      mutate(next);
      setConcepto("");
      setMonto("");
      setCantidadCuotas("2");
      setPeriodoInicioCuotas(hoyISO().slice(0, 7));
      setCategoria("otros");
      setMetodoPago("efectivo");
      setErrorCuotas("");
      setSheet(false);
    } catch (error) {
      setErrorCuotas(error.message);
    }
  }

  function detenerCuotas(planId) {
    const next = clone(db);
    next.config.gastosEnCuotas = (next.config.gastosEnCuotas || []).map((plan) =>
      plan.id === planId ? { ...plan, activo: false } : plan
    );
    mutate(next);
  }

  function borrar(g) {
    const next = clone(db);
    next.gastos = next.gastos.filter((x) => x.id !== g.id);
    mutate(next);
    setConfirmDel(null);
  }

  const fechaActual = hoyISO();
  const gastosFiltrados = useMemo(
    () =>
      db.gastos.filter((gasto) => {
        if (rango === "todo") return true;
        if (!gasto.fecha) return false;
        if (rango === "hoy") return gasto.fecha === fechaActual;
        return isDashboardDateInRange({
          date: gasto.fecha,
          range: rango,
          currentDate: fechaActual,
          weekStartsOn: db.config.inicioSemana,
        });
      }),
    [db.gastos, db.config.inicioSemana, rango, fechaActual]
  );
  const etiquetaRango = {
    hoy: "Hoy",
    semana: "Esta semana",
    mes: "Este mes",
    todo: "Todo el historial",
  }[rango];
  const total = gastosFiltrados.reduce(
    (s, gasto) => s + (Number(gasto.monto) || 0),
    0
  );
  const planesEnCuotas = (db.config.gastosEnCuotas || []).slice().sort(
    (a, b) => String(a.periodoInicio).localeCompare(String(b.periodoInicio))
  );
  const resumenPorCategoria = useMemo(
    () =>
      CATEGORIAS_GASTO.map((categoriaActual) => ({
        ...categoriaActual,
        total: gastosFiltrados
          .filter(
            (gasto) =>
              categoriaDeGasto(gasto.categoria).key === categoriaActual.key
          )
          .reduce(
            (suma, gasto) => suma + (Number(gasto.monto) || 0),
            0
          ),
      })).filter((categoriaActual) => categoriaActual.total > 0),
    [gastosFiltrados]
  );

  const resumenPorMetodoPago = useMemo(
    () => resumenGastosPorMetodoPago(gastosFiltrados),
    [gastosFiltrados]
  );

  // Agrupamos por FECHA, no solamente por mes.
  // Así se ve rápido cuánto se gastó cada día y qué gastos formaron ese total.
  const gruposFecha = useMemo(() => {
    const grupos = {};

    gastosFiltrados.forEach((g) => {
      if (!g.fecha) return;
      if (!grupos[g.fecha]) grupos[g.fecha] = [];
      grupos[g.fecha].push(g);
    });

    return Object.entries(grupos)
      .sort(([fechaA], [fechaB]) => fechaB.localeCompare(fechaA))
      .map(([fecha, items]) => ({
        fecha,
        items: items
          .slice()
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
        subtotal: items.reduce((s, g) => s + (Number(g.monto) || 0), 0),
      }));
  }, [gastosFiltrados]);

  return (
    <div>
      <Card
        style={{ background: C.primaryDark, border: "none" }}
        className="mb-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div
              className="text-xs font-bold uppercase tracking-wide"
              style={{ color: C.accentSoft, opacity: 0.8 }}
            >
              Gastos · {etiquetaRango}
            </div>
            <div
              className="font-mono font-extrabold text-2xl mt-0.5"
              style={{ color: "#fff" }}
            >
              {formatMoney(total)}
            </div>
            <div className="text-[10px] mt-1" style={{ color: C.accentSoft, opacity: 0.7 }}>
              {gastosFiltrados.length} gasto{gastosFiltrados.length !== 1 ? "s" : ""} registrado{gastosFiltrados.length !== 1 ? "s" : ""}
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <Btn variant="accent" icon={Plus} onClick={() => setSheet("simple")}>
              Gasto
            </Btn>
            <button
              type="button"
              onClick={() => { setErrorCuotas(""); setSheet("cuotas"); }}
              className="text-[10px] font-bold"
              style={{ color: C.accentSoft }}
            >
              + En cuotas
            </button>
          </div>
        </div>
      </Card>

      <div className="flex gap-2 mb-4">
        {[
          ["hoy", "Hoy"],
          ["semana", "Semana"],
          ["mes", "Mes"],
          ["todo", "Todo"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRango(key)}
            className="flex-1 rounded-xl py-2 text-xs font-bold"
            style={{
              background: rango === key ? C.primary : C.surface,
              color: rango === key ? "#fff" : C.muted,
              border: `1px solid ${rango === key ? C.primary : C.border}`,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {planesEnCuotas.length > 0 && (
        <Card className="mb-4">
          <div className="text-xs font-extrabold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
            Gastos en cuotas
          </div>
          <div className="flex flex-col gap-2">
            {planesEnCuotas.map((plan) => {
              const progreso = installmentPlanProgress(plan, db.gastos);
              const medioPlan = metodoPagoDeGasto(plan.metodoPago || "efectivo");
              return (
                <div key={plan.id} className="rounded-xl px-3 py-2" style={{ background: C.soft }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="text-sm font-bold truncate">{plan.concepto}</div>
                        <Badge tone={medioPlan.tone}>{medioPlan.corto}</Badge>
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                        {formatMoney(plan.montoCuota)} por mes · {progreso.generated}/{progreso.total} cuotas registradas
                      </div>
                    </div>
                    {plan.activo !== false && !progreso.completed ? (
                      <button type="button" onClick={() => detenerCuotas(plan.id)} className="text-[10px] font-bold flex-shrink-0" style={{ color: C.danger }}>
                        Detener
                      </button>
                    ) : (
                      <Badge tone={progreso.completed ? "success" : "muted"}>
                        {progreso.completed ? "Completado" : "Detenido"}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {resumenPorMetodoPago.length > 0 && (
        <Card className="mb-4">
          <div
            className="text-xs font-extrabold uppercase tracking-wide mb-2"
            style={{ color: C.muted }}
          >
            Por medio de pago · {etiquetaRango}
          </div>
          <div className="flex flex-col gap-2">
            {resumenPorMetodoPago.map((metodoActual) => (
              <div
                key={metodoActual.key}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <Badge tone={metodoActual.tone}>
                    {metodoActual.label}
                  </Badge>
                  <span className="text-[10px]" style={{ color: C.mutedLight }}>
                    ({metodoActual.cantidad})
                  </span>
                </div>
                <div className="font-mono font-bold" style={{ color: C.danger }}>
                  -{formatMoney(metodoActual.total)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {resumenPorCategoria.length > 0 && (
        <Card className="mb-4">
          <div
            className="text-xs font-extrabold uppercase tracking-wide mb-2"
            style={{ color: C.muted }}
          >
            Por categoría · {etiquetaRango}
          </div>
          <div className="flex flex-col gap-2">
            {resumenPorCategoria.map((categoriaActual) => (
              <div
                key={categoriaActual.key}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <Badge tone={categoriaActual.tone}>
                  {categoriaActual.label}
                </Badge>
                <div className="font-mono font-bold" style={{ color: C.danger }}>
                  -{formatMoney(categoriaActual.total)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {gruposFecha.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Sin gastos para este período"
          text="Probá otro período o registrá combustible, mantenimiento y otros gastos del negocio."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {gruposFecha.map(({ fecha, items, subtotal }) => {
            const esHoy = fecha === hoyISO();
            const numeroDia = fecha.split("-")[2];
            const nombreDia = diaSemanaDeFecha(fecha);

            return (
              <div key={fecha}>
                <div className="flex items-center justify-between gap-3 mb-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0"
                      style={{
                        background: esHoy ? C.primary : C.accentSoft,
                        color: esHoy ? "#fff" : C.primary,
                      }}
                    >
                      <div className="text-[9px] font-extrabold uppercase leading-none">
                        {nombreDia.slice(0, 3)}
                      </div>
                      <div className="text-sm font-extrabold leading-tight">
                        {numeroDia}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="font-extrabold text-sm">{nombreDia}</div>
                        {esHoy && <Badge tone="accent">Hoy</Badge>}
                      </div>
                      <div className="text-[10px]" style={{ color: C.muted }}>
                        {fechaLegible(fecha)} · {items.length} gasto{items.length !== 1 ? "s" : ""}
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <div className="text-[9px] font-bold uppercase" style={{ color: C.mutedLight }}>
                      Total del día
                    </div>
                    <div className="font-mono font-extrabold text-sm" style={{ color: C.danger }}>
                      {formatMoney(subtotal)}
                    </div>
                  </div>
                </div>

                <Card className="p-0 overflow-hidden">
                  {items.map((g, idx) => (
                    <div
                      key={g.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                      style={{
                        borderTop: idx === 0 ? "none" : `1px solid ${C.border}`,
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div className="font-bold text-sm truncate">{g.concepto}</div>
                          <Badge tone={categoriaDeGasto(g.categoria).tone}>
                            {categoriaDeGasto(g.categoria).label}
                          </Badge>
                          <Badge tone={metodoPagoDeGasto(g.metodoPago).tone}>
                            {metodoPagoDeGasto(g.metodoPago).corto}
                          </Badge>
                          {g.cuotaPlanId && (
                            <Badge tone="muted">
                              Cuota {g.cuotaNumero}/{g.cuotasTotales}
                            </Badge>
                          )}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: C.mutedLight }}>
                          {g.cuotaPlanId ? "Generado por un gasto en cuotas" : `Gasto registrado el ${fechaLegible(g.fecha)}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div
                          className="font-mono font-extrabold text-sm"
                          style={{ color: C.danger }}
                        >
                          -{formatMoney(g.monto)}
                        </div>
                        {!g.cuotaPlanId && (
                          <button
                            type="button"
                            onClick={() => setConfirmDel(g)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center active:scale-95"
                            style={{ background: C.dangerBg }}
                            aria-label={`Eliminar gasto ${g.concepto}`}
                          >
                            <Trash2 size={14} color={C.danger} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {sheet && (
        <Sheet title={sheet === "cuotas" ? "Nuevo gasto en cuotas" : "Nuevo gasto"} onClose={() => setSheet(false)} closeOnBackdrop={false}>
          <Field label="Concepto">
            <Input
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej: Nafta, agua, repuesto..."
              autoFocus
            />
          </Field>
          <Field label="Categoría">
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
              }}
            >
              {CATEGORIAS_GASTO.map((categoriaActual) => (
                <option key={categoriaActual.key} value={categoriaActual.key}>
                  {categoriaActual.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Medio de pago">
            <div className="grid grid-cols-2 gap-2">
              {METODOS_PAGO_GASTO.map((metodo) => {
                const activo = metodoPago === metodo.key;
                return (
                  <button
                    key={metodo.key}
                    type="button"
                    onClick={() => setMetodoPago(metodo.key)}
                    className="rounded-xl px-3 py-2.5 text-xs font-bold text-left"
                    style={{
                      background: activo ? C.primary : C.bg,
                      color: activo ? "#fff" : C.ink,
                      border: `1px solid ${activo ? C.primary : C.border}`,
                    }}
                  >
                    {metodo.label}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label={sheet === "cuotas" ? "Monto de cada cuota" : "Monto"}>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0"
            />
          </Field>
          {sheet === "cuotas" ? <>
            <Field label="Cantidad de cuotas">
              <Input
                type="number"
                inputMode="numeric"
                min="1"
                value={cantidadCuotas}
                onChange={(e) => setCantidadCuotas(e.target.value)}
                placeholder="Ej: 6"
              />
            </Field>
            <Field label="Mes de la primera cuota">
              <Input
                type="month"
                value={periodoInicioCuotas}
                onChange={(e) => setPeriodoInicioCuotas(e.target.value)}
              />
            </Field>
            <Card style={{ background: C.bg, border: "none" }} className="mb-3">
              <div className="text-[10px]" style={{ color: C.muted }}>
                Se registra una cuota por mes desde el mes elegido. Las siguientes se generan automáticamente al abrir la app, sin duplicarse.
              </div>
            </Card>
          </> : <Card style={{ background: C.bg, border: "none" }} className="mb-3">
            <div className="text-[10px] font-bold uppercase" style={{ color: C.muted }}>
              Fecha
            </div>
            <div className="text-sm font-bold mt-0.5">
              {diaSemanaHoy()} {fechaLegible(hoyISO())}
            </div>
          </Card>}
          {errorCuotas && sheet === "cuotas" && (
            <div className="text-xs font-semibold mb-2" style={{ color: C.danger }}>{errorCuotas}</div>
          )}
          <div className="flex gap-2 mt-2">
            <Btn variant="ghost" full onClick={() => setSheet(false)}>Cancelar</Btn>
            <Btn full onClick={sheet === "cuotas" ? guardarCuotas : guardar}>Guardar</Btn>
          </div>
        </Sheet>
      )}

      {confirmDel && (
        <Sheet title="Eliminar gasto" onClose={() => setConfirmDel(null)}>
          <div className="text-sm mb-1">
            ¿Eliminar <b>{confirmDel.concepto}</b>?
          </div>
          <div className="font-mono font-extrabold text-lg mb-4" style={{ color: C.danger }}>
            {formatMoney(confirmDel.monto)}
          </div>
          <div className="flex gap-2">
            <Btn variant="ghost" full onClick={() => setConfirmDel(null)}>Cancelar</Btn>
            <Btn variant="danger" full onClick={() => borrar(confirmDel)}>Eliminar</Btn>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------- Ajustes (admin) ---------- */
function AdminAjustes({ db, mutate }) {
  const [precios, setPrecios] = useState(db.config.precios);
  const [preciosMsg, setPreciosMsg] = useState("");
  const [preciosRotos, setPreciosRotos] = useState(() =>
    normalizarPreciosEnvasesRotos(db.config.preciosEnvasesRotos)
  );
  const [preciosRotosMsg, setPreciosRotosMsg] = useState("");
  const [nuevoRep, setNuevoRep] = useState("");
  const [confirmDelRep, setConfirmDelRep] = useState(null);
  const [reasignarRepId, setReasignarRepId] = useState("");
  const [errorDelRep, setErrorDelRep] = useState("");
  const [pinActual, setPinActual] = useState("");
  const [pinNuevo, setPinNuevo] = useState("");
  const [pinMsg, setPinMsg] = useState("");

  useEffect(() => {
    setPrecios(db.config.precios);
  }, [db.config.precios]);

  useEffect(() => {
    setPreciosRotos(normalizarPreciosEnvasesRotos(db.config.preciosEnvasesRotos));
  }, [db.config.preciosEnvasesRotos]);

  function abrirConfirmarEliminarRepartidor(r) {
    const otro = (db.config.repartidores || []).find((item) => item.id !== r.id);
    setReasignarRepId(otro ? otro.id : "");
    setErrorDelRep("");
    setConfirmDelRep(r);
  }

  function guardarPrecios() {
    const next = clone(db);

    next.config.precios = {
      b20: Number(precios.b20) || 0,
      b12: Number(precios.b12) || 0,
      sifon: Number(precios.sifon) || 0,
      jugo: Number(precios.jugo) || 0,
      jugo5: Number(precios.jugo5) || 0,
      dispenserNatural:
        Number(precios.dispenserNatural) || 0,
    };

    mutate(next);
    setPreciosMsg("Precios guardados ✓");
  }

  function guardarPreciosEnvasesRotos() {
    const next = clone(db);
    next.config.preciosEnvasesRotos = normalizarPreciosEnvasesRotos(preciosRotos);
    mutate(next);
    setPreciosRotosMsg("Precios de envases rotos guardados ✓");
  }

  function agregarRepartidor() {
    if (!nuevoRep.trim()) return;
    const next = clone(db);
    next.config.repartidores.push({ id: uid(), nombre: nuevoRep.trim() });
    mutate(next);
    setNuevoRep("");
  }

  function eliminarRepartidor(r) {
    const result = deleteDriverMutation({
      state: db,
      driverId: r.id,
      reassignToDriverId: reasignarRepId,
      mutate,
    });
    if (!result.ok) {
      setErrorDelRep(result.error || "No se pudo eliminar el repartidor.");
      return;
    }
    setErrorDelRep("");
    setConfirmDelRep(null);
  }

  function cambiarPin() {
    if (pinActual !== db.config.adminPin) return setPinMsg("El PIN actual no coincide.");
    if (pinNuevo.length < 4) return setPinMsg("El nuevo PIN debe tener al menos 4 dígitos.");
    const next = clone(db);
    next.config.adminPin = pinNuevo;
    mutate(next);
    setPinActual(""); setPinNuevo("");
    setPinMsg("PIN actualizado ✓");
  }

  function cambiarInicioSemana(inicioSemana) {
    const next = clone(db);
    next.config.inicioSemana = inicioSemana;
    mutate(next);
  }

  function cambiarTamanoLetra(tamanoLetra) {
    const next = clone(db);
    next.config.tamanoLetra = normalizeFontSizePreference(
      tamanoLetra,
      APP_VARIANT
    );
    mutate(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Precios de productos</div>
        <Card>
          {PRODUCTOS.map((p) => (
            <div key={p.key} className="flex items-center justify-between mb-2 last:mb-0">
              <span className="text-sm font-semibold">{p.label}</span>
              <Input
                type="number" inputMode="decimal"
                value={precios[p.key]}
                onChange={(e) => {
                  setPrecios({ ...precios, [p.key]: e.target.value });
                  setPreciosMsg("");
                }}
                style={{ width: 110, textAlign: "right" }}
              />
            </div>
          ))}
          {preciosMsg && (
            <div className="text-xs font-semibold mb-2 mt-1" style={{ color: C.success }}>
              {preciosMsg}
            </div>
          )}
          <Btn full size="sm" onClick={guardarPrecios} icon={Save}>Guardar precios</Btn>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Precios por envase roto / perdido</div>
        <Card>
          <div className="text-xs mb-3" style={{ color: C.muted }}>
            El préstamo normal de envases sigue siendo gratis. Estos valores se usan solo cuando el repartidor cobra un envase roto o perdido.
          </div>
          {PRODUCTOS_RETORNABLES.map((p) => (
            <div key={p.key} className="flex items-center justify-between mb-2 last:mb-0">
              <span className="text-sm font-semibold">{p.label}</span>
              <Input
                type="number" inputMode="decimal"
                value={preciosRotos[p.key]}
                onChange={(e) => {
                  setPreciosRotos({ ...preciosRotos, [p.key]: e.target.value });
                  setPreciosRotosMsg("");
                }}
                style={{ width: 110, textAlign: "right" }}
              />
            </div>
          ))}
          {preciosRotosMsg && (
            <div className="text-xs font-semibold mb-2 mt-1" style={{ color: C.success }}>
              {preciosRotosMsg}
            </div>
          )}
          <Btn full size="sm" onClick={guardarPreciosEnvasesRotos} icon={Save}>Guardar precios de envases rotos</Btn>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Repartidores</div>
        <Card>
          {db.config.repartidores.length === 0 && <div className="text-xs mb-2" style={{ color: C.mutedLight }}>Agregá al menos uno para poder asignar clientes.</div>}
          {db.config.repartidores.map((r) => (
            <div key={r.id} className="flex items-center justify-between py-1.5">
              <span className="text-sm font-semibold">{r.nombre}</span>
              <button onClick={() => abrirConfirmarEliminarRepartidor(r)}><Trash2 size={15} color={C.danger} /></button>
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <Input value={nuevoRep} onChange={(e) => setNuevoRep(e.target.value)} placeholder="Nombre del repartidor" />
            <Btn onClick={agregarRepartidor} icon={Plus}>Agregar</Btn>
          </div>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Tamaño de letra</div>
        <Card>
          <div className="text-xs mb-3" style={{ color: C.muted }}>
            Ajusta el tamaño del texto en toda la aplicación (administrador y repartidores).
          </div>
          <div className="grid grid-cols-3 gap-2">
            {FONT_SIZE_OPTIONS.map((opt) => {
              const actual = normalizeFontSizePreference(
                db.config.tamanoLetra,
                APP_VARIANT
              );
              const activo = actual === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => cambiarTamanoLetra(opt.key)}
                  className="rounded-xl px-2.5 py-2.5 text-xs font-bold"
                  style={{
                    background: activo ? C.primary : C.soft,
                    color: activo ? "#fff" : C.ink,
                    border: `1px solid ${activo ? C.primary : C.border}`,
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Semana</div>
        <Card>
          <div className="text-xs mb-3" style={{ color: C.muted }}>
            Define qué días incluye el filtro Semana en resúmenes, gastos y abonos.
          </div>
          <div className="grid grid-cols-2 gap-2">
            {["domingo", "lunes"].map((inicioSemana) => {
              const activo = (db.config.inicioSemana || "domingo") === inicioSemana;
              return <button
                key={inicioSemana}
                type="button"
                onClick={() => cambiarInicioSemana(inicioSemana)}
                className="rounded-xl px-3 py-2.5 text-xs font-bold"
                style={{
                  background: activo ? C.primary : C.soft,
                  color: activo ? "#fff" : C.ink,
                  border: `1px solid ${activo ? C.primary : C.border}`,
                }}
              >
                {inicioSemana === "domingo" ? "Domingo a sábado" : "Lunes a domingo"}
              </button>;
            })}
          </div>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Seguridad</div>
        <Card>
          <Field label="PIN actual"><Input type="password" inputMode="numeric" value={pinActual} onChange={(e) => setPinActual(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="PIN nuevo"><Input type="password" inputMode="numeric" value={pinNuevo} onChange={(e) => setPinNuevo(e.target.value.replace(/\D/g, ""))} /></Field>
          {pinMsg && <div className="text-xs font-semibold mb-2" style={{ color: pinMsg.includes("✓") ? C.success : C.danger }}>{pinMsg}</div>}
          <Btn full size="sm" onClick={cambiarPin}>Cambiar PIN</Btn>
        </Card>
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>Exportar datos</div>
        <Card>
          <div className="text-xs mb-3" style={{ color: C.muted }}>
            Descarga archivos CSV (se abren con Excel, Google Sheets o Numbers) para respaldo propio o para pasarle a un contador.
          </div>
          <div className="flex flex-col gap-2">
            <Btn variant="ghost" size="sm" icon={Download} onClick={() => exportarClientesCSV(db)}>Exportar clientes ({db.clientes.length})</Btn>
            <Btn variant="ghost" size="sm" icon={Download} onClick={() => exportarVisitasCSV(db)}>Exportar ventas ({db.visitas.length})</Btn>
            <Btn variant="ghost" size="sm" icon={Download} onClick={() => exportarGastosCSV(db)}>Exportar gastos ({db.gastos.length})</Btn>
          </div>
        </Card>
      </div>

      {confirmDelRep && (() => {
        const guardRep = deleteDriverGuard({
          driverId: confirmDelRep.id,
          stock: db.stock || [],
          clients: db.clientes || [],
          drivers: db.config.repartidores || [],
        });
        const resumenCargaCamioneta = ARTICULOS_STOCK
          .filter((item) => (Number(guardRep.truckStock[item.key]) || 0) > 0)
          .map((item) => `${guardRep.truckStock[item.key]}× ${item.label}`)
          .join(" · ");

        return (
          <Sheet title="Eliminar repartidor" onClose={() => setConfirmDelRep(null)}>
            {guardRep.hasTruckStock ? (
              <>
                <Card
                  style={{ background: C.warningBg, border: "none" }}
                  className="mb-3"
                >
                  <div className="text-sm font-bold" style={{ color: C.warning }}>
                    No se puede eliminar a {confirmDelRep.nombre}.
                  </div>
                  <div className="text-xs mt-1" style={{ color: C.muted }}>
                    Todavía figura con stock arriba de su camioneta. Si lo eliminás ahora, esos bultos pasarían como disponibles al galpón.
                  </div>
                  <div className="font-bold text-sm mt-2" style={{ color: C.danger }}>
                    En camioneta: {resumenCargaCamioneta}
                  </div>
                  <div className="text-xs mt-2" style={{ color: C.muted }}>
                    Primero poné su camioneta en 0 desde la pestaña <b>Stock</b> y guardá los cambios.
                  </div>
                </Card>
                <Btn variant="ghost" full onClick={() => setConfirmDelRep(null)}>
                  Volver
                </Btn>
              </>
            ) : (
              <>
                <div className="text-sm mb-3">
                  ¿Eliminar a <b>{confirmDelRep.nombre}</b>?
                </div>
                {guardRep.assignedClientsCount > 0 && (
                  <Card style={{ background: C.bg, border: `1px solid ${C.border}` }} className="mb-3">
                    <div className="text-xs font-bold mb-1" style={{ color: C.ink }}>
                      Tiene {guardRep.assignedClientsCount} cliente{guardRep.assignedClientsCount !== 1 ? "s" : ""} asignado{guardRep.assignedClientsCount !== 1 ? "s" : ""}
                    </div>
                    {guardRep.requiresReassignment ? (
                      <Field label="Reasignar sus clientes a:">
                        <select
                          value={reasignarRepId}
                          onChange={(e) => {
                            setReasignarRepId(e.target.value);
                            setErrorDelRep("");
                          }}
                          className="w-full rounded-xl px-3 py-2.5 text-sm font-semibold"
                          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                        >
                          {guardRep.otherDrivers.map((otro) => (
                            <option key={otro.id} value={otro.id}>
                              {otro.nombre}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : (
                      <div className="text-xs" style={{ color: C.muted }}>
                        Como no hay otro repartidor cargado, sus clientes van a quedar sin repartidor asignado.
                      </div>
                    )}
                  </Card>
                )}
                {errorDelRep && (
                  <div className="text-xs font-semibold mb-3" style={{ color: C.danger }}>
                    {errorDelRep}
                  </div>
                )}
                <div className="flex gap-2">
                  <Btn variant="ghost" full onClick={() => setConfirmDelRep(null)}>Cancelar</Btn>
                  <Btn variant="danger" full onClick={() => eliminarRepartidor(confirmDelRep)}>Eliminar</Btn>
                </div>
              </>
            )}
          </Sheet>
        );
      })()}
    </div>
  );
}
