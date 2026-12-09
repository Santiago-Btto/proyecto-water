import {
  resolveClientSubscriptionForPeriod,
  subscriptionSummaryFrom,
} from "./dispenserSubscriptions";

const RETURNABLE_PRODUCTS = ["b20", "b12", "sifon"];

export function isValidSale({
  vendio,
  items = [],
  total,
  subscriptionAttribution,
  freeProductKeys = [],
  envasesRotos,
  montoEnvasesRotos,
}) {
  if (!vendio) return true;

  if (Number(subscriptionAttribution?.cantidadX20) > 0) return true;

  const brokenUnits = RETURNABLE_PRODUCTS.reduce(
    (sum, key) => sum + Math.max(0, Math.floor(Number(envasesRotos?.[key]) || 0)),
    0
  );
  if (brokenUnits > 0 && Number(montoEnvasesRotos) > 0) return true;

  const delivered = items.filter((item) => Number(item.cantidad) > 0);
  if (delivered.length === 0) return false;
  if (Number(total) > 0) return true;
  return Number(total) === 0 && delivered.every(
    (item) => freeProductKeys.includes(item.tipo) && Number(item.precioUnitario) === 0
  );
}

const INVALID_SALE_ERROR =
  "La entrega necesita al menos un producto con cantidad y un total válido. Para entregar sin cargo, configurá el precio especial del cliente en $0.";
const SAVE_ERROR = "No se pudo guardar la visita. Intentá nuevamente.";
const CONNECTION_ERROR =
  "No se pudo guardar la visita. Revisá la conexión antes de reintentar.";

function isConnectionFailure(error) {
  return /connection|conexi.n|offline|network|fetch|unavailable/i.test(
    String(error?.message || error || "")
  );
}

export async function submitVisit({ sale, save, setPending }) {
  if (!isValidSale(sale)) {
    return { ok: false, inlineError: INVALID_SALE_ERROR };
  }

  setPending?.(true);
  try {
    const result = await save();
    if (result?.ok) return result;

    return {
      ok: false,
      inlineError: isConnectionFailure(result?.error)
        ? CONNECTION_ERROR
        : result?.error || SAVE_ERROR,
    };
  } catch (error) {
    return {
      ok: false,
      inlineError: isConnectionFailure(error) ? CONNECTION_ERROR : SAVE_ERROR,
    };
  } finally {
    setPending?.(false);
  }
}

function emptyContainers() {
  return { b20: 0, b12: 0, sifon: 0, jugo: 0 };
}

function normalizedPermanentContainers(client) {
  return {
    ...emptyContainers(),
    ...(client?.envasesPermanentes || client?.envasesPrestados || {}),
  };
}

function normalizedExtraContainers(client) {
  return { ...emptyContainers(), ...(client?.envasesExtra || {}) };
}

function extraDelta(visit = {}) {
  const delta = {};
  RETURNABLE_PRODUCTS.forEach((type) => {
    const lent = visit.extrasPrestados
      ? Number(visit.extrasPrestados[type]) || 0
      : Number(visit.items?.find((item) => item.tipo === type)?.cantidad) || 0;
    const returned = visit.extrasRetirados
      ? Number(visit.extrasRetirados[type]) || 0
      : Number(visit.retornos?.[type]) || 0;
    delta[type] = lent - returned;
  });
  return delta;
}

function stockDelta(visit = {}) {
  const delta = {};
  RETURNABLE_PRODUCTS.forEach((type) => {
    const lent = Number(visit.extrasPrestados?.[type]) || 0;
    const extraReturned = Number(visit.extrasRetirados?.[type]) || 0;
    const permanentReturned = Number(visit.permanentesRetirados?.[type]) || 0;

    if (visit.extrasPrestados || visit.extrasRetirados || visit.permanentesRetirados) {
      delta[type] = lent - extraReturned - permanentReturned;
      return;
    }

    delta[type] = extraDelta(visit)[type];
  });
  return delta;
}

function applyExtraDelta(containers, delta, direction) {
  const result = { ...containers };
  RETURNABLE_PRODUCTS.forEach((type) => {
    result[type] = Math.max(0, (Number(result[type]) || 0) + direction * delta[type]);
  });
  return result;
}

function applyPermanentReturns(containers, returned, direction) {
  const result = { ...containers };
  RETURNABLE_PRODUCTS.forEach((type) => {
    result[type] = Math.max(
      0,
      (Number(result[type]) || 0) - direction * (Number(returned?.[type]) || 0)
    );
  });
  return result;
}

function extraClientDelta(visit = {}) {
  const base = extraDelta(visit);
  const delta = {};
  RETURNABLE_PRODUCTS.forEach((type) => {
    delta[type] = base[type] - (Number(visit?.extrasRotos?.[type]) || 0);
  });
  return delta;
}

function permanentDeductions(visit = {}) {
  const result = {};
  RETURNABLE_PRODUCTS.forEach((type) => {
    result[type] =
      (Number(visit?.permanentesRetirados?.[type]) || 0) +
      (Number(visit?.permanentesRotos?.[type]) || 0);
  });
  return result;
}

function brokenCountByType(visit = {}, type) {
  const reported = Math.max(0, Math.floor(Number(visit?.envasesRotos?.[type]) || 0));
  const deducted =
    Math.max(0, Math.floor(Number(visit?.extrasRotos?.[type]) || 0)) +
    Math.max(0, Math.floor(Number(visit?.permanentesRotos?.[type]) || 0));
  return Math.max(reported, deducted);
}

function applyBrokenStockTotalDelta(config, previousVisit = null, visit = {}) {
  if (!config?.stockActivo || !config?.stockTotal) return config;
  let changed = false;
  const nextStockTotal = { ...config.stockTotal };
  RETURNABLE_PRODUCTS.forEach((type) => {
    const oldBroken = brokenCountByType(previousVisit, type);
    const newBroken = brokenCountByType(visit, type);
    const diff = newBroken - oldBroken;
    if (diff !== 0) {
      changed = true;
      nextStockTotal[type] = Math.max(0, (Number(nextStockTotal[type]) || 0) - diff);
    }
  });
  return changed ? { ...config, stockTotal: nextStockTotal } : config;
}

function visitDebtEffect(visit = {}) {
  return (
    (Number(visit.ajusteDeudaManual) || 0) -
    (Number(visit.deudaCobrada) || 0) +
    (Number(visit.deudaGenerada) || 0)
  );
}

export function deriveVisitEffects({ client, previousVisit = null, visit }) {
  let debt = Number(client.deudaAcumulada) || 0;
  let permanent = normalizedPermanentContainers(client);
  let extra = normalizedExtraContainers(client);

  if (previousVisit) {
    debt = Math.max(0, debt - visitDebtEffect(previousVisit));
    extra = applyExtraDelta(extra, extraClientDelta(previousVisit), -1);
    permanent = applyPermanentReturns(permanent, permanentDeductions(previousVisit), -1);
  }

  debt = Math.max(0, debt + visitDebtEffect(visit));
  extra = applyExtraDelta(extra, extraClientDelta(visit), 1);
  permanent = applyPermanentReturns(permanent, permanentDeductions(visit), 1);

  const nextClient = {
    ...client,
    deudaAcumulada: debt,
    envasesPermanentes: permanent,
    envasesExtra: extra,
  };
  delete nextClient.envasesPrestados;

  const oldStock = stockDelta(previousVisit || {});
  const newStock = stockDelta(visit);
  const netStock = {};
  RETURNABLE_PRODUCTS.forEach((type) => {
    netStock[type] = newStock[type] - oldStock[type];
  });

  return { client: nextClient, stockDelta: netStock };
}

export function totalStreetDebt(clients = []) {
  return clients.reduce((total, client) => total + (Number(client.deudaAcumulada) || 0), 0);
}

function applySubscriptionAttribution(subscriptions = [], attribution, direction) {
  if (!attribution?.subscriptionId) return subscriptions;
  const index = subscriptions.findIndex((subscription) => subscription.id === attribution.subscriptionId);
  if (index < 0) throw new Error("Suscripción no encontrada");
  const next = subscriptions.slice();
  const current = next[index];
  const cantidadConsumida = Math.max(0, (Number(current.cantidadConsumida) || 0) + direction * (Number(attribution.cantidadX20) || 0));
  next[index] = { ...current, cantidadConsumida, cantidadRestante: Math.max(0, (Number(current.cantidadX20) || 0) - cantidadConsumida) };
  return next;
}

function subscriptionSummary(subscriptions, clientId) {
  // Un cliente puede tener abonos de distintos meses. Al corregir una visita
  // anterior, su tarjeta debe seguir apuntando al período más reciente.
  const subscription = subscriptions
    .filter((item) => item.clienteId === clientId)
    .sort((a, b) => String(b.periodo || "").localeCompare(String(a.periodo || "")))[0];
  if (!subscription) return null;
  return subscriptionSummaryFrom(subscription);
}

export function applyDeliveryVisitMutation({ state, visit, mutate }) {
  try {
    const clientIndex = state.clientes.findIndex((client) => client.id === visit.clienteId);
    if (clientIndex < 0) throw new Error("Cliente no encontrado");

    const visitIndex = state.visitas.findIndex((current) => current.id === visit.id);
    const previousVisit = visitIndex >= 0 ? state.visitas[visitIndex] : null;
    const { client, stockDelta } = deriveVisitEffects({
      client: state.clientes[clientIndex],
      previousVisit,
      visit,
    });
    const clientes = state.clientes.slice();
    const visitas = state.visitas.slice();
    const hasSubscriptionEffect = !!(previousVisit?.subscriptionAttribution || visit.subscriptionAttribution);
    let subscriptions = state.subscriptions || [];
    if (hasSubscriptionEffect) {
      if (
        visit.subscriptionAttribution?.subscriptionId &&
        !subscriptions.some((item) => item.id === visit.subscriptionAttribution.subscriptionId)
      ) {
        const targetPeriod =
          visit.subscriptionAttribution.periodo ||
          String(visit.fecha || "").slice(0, 7);
        const synthesized = resolveClientSubscriptionForPeriod({
          client: state.clientes[clientIndex],
          subscriptions,
          period: targetPeriod,
        });
        if (synthesized && synthesized.id === visit.subscriptionAttribution.subscriptionId) {
          subscriptions = [...subscriptions, synthesized];
        }
      }
      subscriptions = applySubscriptionAttribution(subscriptions, previousVisit?.subscriptionAttribution, -1);
      subscriptions = applySubscriptionAttribution(subscriptions, visit.subscriptionAttribution, 1);
    }
    clientes[clientIndex] = hasSubscriptionEffect
      ? { ...client, subscriptionSummary: subscriptionSummary(subscriptions, client.id) }
      : client;
    if (visitIndex >= 0) visitas[visitIndex] = visit;
    else visitas.push(visit);

    let stock = state.stock;
    if (state.config.stockActivo) {
      const stockIndex = stock.findIndex((current) => current.id === visit.repartidorId);
      const currentStock = stockIndex >= 0 ? stock[stockIndex] : { id: visit.repartidorId };
      const nextStock = { ...currentStock };
      RETURNABLE_PRODUCTS.forEach((type) => {
        nextStock[type] = (Number(currentStock[type]) || 0) - stockDelta[type];
      });
      stock = stock.slice();
      if (stockIndex >= 0) stock[stockIndex] = nextStock;
      else stock.push(nextStock);
    }

    const nextConfig = applyBrokenStockTotalDelta(state.config, previousVisit, visit);
    mutate(
      hasSubscriptionEffect
        ? { ...state, clientes, visitas, stock, subscriptions, config: nextConfig }
        : { ...state, clientes, visitas, stock, config: nextConfig },
      { history: false }
    );
    return { ok: true };
  } catch (error) {
    console.error("No se pudo guardar la visita", error);
    return {
      ok: false,
      error: "No se pudo guardar la visita. Revisá la conexión e intentá nuevamente.",
    };
  }
}

export function deleteDeliveryVisitMutation({ state, visitId, mutate }) {
  try {
    const visitIndex = state.visitas.findIndex((visit) => visit.id === visitId);
    if (visitIndex < 0) throw new Error("Visita no encontrada");
    const previousVisit = state.visitas[visitIndex];
    const clientIndex = state.clientes.findIndex((client) => client.id === previousVisit.clienteId);
    if (clientIndex < 0) throw new Error("Cliente no encontrado");
    const { client, stockDelta } = deriveVisitEffects({ client: state.clientes[clientIndex], previousVisit, visit: {} });
    let subscriptions = state.subscriptions || [];
    if (
      previousVisit.subscriptionAttribution?.subscriptionId &&
      !subscriptions.some((item) => item.id === previousVisit.subscriptionAttribution.subscriptionId)
    ) {
      const targetPeriod =
        previousVisit.subscriptionAttribution.periodo ||
        String(previousVisit.fecha || "").slice(0, 7);
      const synthesized = resolveClientSubscriptionForPeriod({
        client: state.clientes[clientIndex],
        subscriptions,
        period: targetPeriod,
      });
      if (synthesized && synthesized.id === previousVisit.subscriptionAttribution.subscriptionId) {
        const consumed = Number(previousVisit.subscriptionAttribution.cantidadX20) || 0;
        subscriptions = [
          ...subscriptions,
          {
            ...synthesized,
            cantidadConsumida: consumed,
            cantidadRestante: Math.max(0, (Number(synthesized.cantidadX20) || 0) - consumed),
          },
        ];
      }
    }
    subscriptions = applySubscriptionAttribution(subscriptions, previousVisit.subscriptionAttribution, -1);
    const clientes = state.clientes.slice();
    clientes[clientIndex] = previousVisit.subscriptionAttribution
      ? { ...client, subscriptionSummary: subscriptionSummary(subscriptions, client.id) }
      : client;
    let stock = state.stock;
    if (state.config.stockActivo) {
      const index = stock.findIndex((item) => item.id === previousVisit.repartidorId);
      if (index >= 0) {
        stock = stock.slice();
        const next = { ...stock[index] };
        RETURNABLE_PRODUCTS.forEach((type) => { next[type] = (Number(next[type]) || 0) - stockDelta[type]; });
        stock[index] = next;
      }
    }
    const nextConfig = applyBrokenStockTotalDelta(state.config, previousVisit, {});
    mutate(
      {
        ...state,
        clientes,
        visitas: state.visitas.filter((visit) => visit.id !== visitId),
        stock,
        subscriptions,
        config: nextConfig,
      },
      { history: false }
    );
    return { ok: true };
  } catch (error) {
    console.error("No se pudo borrar la visita", error);
    return { ok: false, error: "No se pudo borrar la visita. Revisá la conexión e intentá nuevamente." };
  }
}

export function deleteClientGuard(client = {}) {
  const permanent = normalizedPermanentContainers(client);
  const extra = normalizedExtraContainers(client);
  const totalPermanent = RETURNABLE_PRODUCTS.reduce(
    (sum, key) => sum + (Number(permanent[key]) || 0),
    0
  );
  const totalExtra = RETURNABLE_PRODUCTS.reduce(
    (sum, key) => sum + (Number(extra[key]) || 0),
    0
  );
  const totalContainers = totalPermanent + totalExtra;
  const debt = Math.max(0, Number(client?.deudaAcumulada ?? client?.deuda) || 0);
  const hasContainers = totalContainers > 0;
  const hasDebt = debt > 0;

  return {
    canDelete: !hasContainers && !hasDebt,
    hasContainers,
    hasDebt,
    debt,
    totalContainers,
    permanentContainers: permanent,
    extraContainers: extra,
  };
}

export function deleteClientMutation({ state, clientId, mutate }) {
  const client = (state?.clientes || []).find((item) => item.id === clientId);
  if (!client) {
    return { ok: false, error: "Cliente no encontrado" };
  }
  const guard = deleteClientGuard(client);
  if (!guard.canDelete) {
    return {
      ok: false,
      guard,
      error: guard.hasDebt && guard.hasContainers
        ? "No se puede eliminar un cliente con deuda pendiente y envases en su poder."
        : guard.hasDebt
        ? "No se puede eliminar un cliente con saldo deudor pendiente."
        : "No se puede eliminar un cliente con envases en su poder.",
    };
  }

  mutate({
    ...state,
    clientes: state.clientes.filter((item) => item.id !== clientId),
  });
  return { ok: true };
}

const TRUCK_STOCK_KEYS = ["b20", "b12", "sifon", "esqueletos"];

export function deleteDriverGuard({
  driverId,
  stock = [],
  clients = [],
  drivers = [],
}) {
  const stockRecord = (stock || []).find((item) => item.id === driverId) || {};
  const truckStock = Object.fromEntries(
    TRUCK_STOCK_KEYS.map((key) => [key, Math.max(0, Number(stockRecord[key]) || 0)])
  );
  const totalTruckStock = TRUCK_STOCK_KEYS.reduce(
    (sum, key) => sum + truckStock[key],
    0
  );
  const hasTruckStock = totalTruckStock > 0;
  const assignedClients = (clients || []).filter(
    (client) => client.repartidorId === driverId
  );
  const otherDrivers = (drivers || []).filter((driver) => driver.id !== driverId);

  return {
    canDelete: !hasTruckStock,
    hasTruckStock,
    totalTruckStock,
    truckStock,
    assignedClientsCount: assignedClients.length,
    otherDrivers,
    requiresReassignment: assignedClients.length > 0 && otherDrivers.length > 0,
  };
}

export function deleteDriverMutation({
  state,
  driverId,
  reassignToDriverId = null,
  mutate,
}) {
  const drivers = state?.config?.repartidores || [];
  const guard = deleteDriverGuard({
    driverId,
    stock: state?.stock || [],
    clients: state?.clientes || [],
    drivers,
  });

  if (guard.hasTruckStock) {
    return {
      ok: false,
      guard,
      error:
        "No se puede eliminar el repartidor mientras tenga bultos o esqueletos cargados en la camioneta.",
    };
  }

  if (guard.requiresReassignment) {
    const validTarget = guard.otherDrivers.some(
      (driver) => driver.id === reassignToDriverId
    );
    if (!validTarget) {
      return {
        ok: false,
        guard,
        error: "Elegí a qué repartidor reasignar los clientes antes de eliminarlo.",
      };
    }
  }

  const nextDriverId = guard.requiresReassignment ? reassignToDriverId : "";
  const nextClients = (state.clientes || []).map((client) =>
    client.repartidorId === driverId
      ? { ...client, repartidorId: nextDriverId }
      : client
  );

  mutate({
    ...state,
    config: {
      ...state.config,
      repartidores: drivers.filter((driver) => driver.id !== driverId),
    },
    stock: (state.stock || []).filter((item) => item.id !== driverId),
    clientes: nextClients,
  });

  return { ok: true };
}

export async function saveVisitAtomically({
  runTransaction,
  db,
  refs,
  stockActive,
  visit,
}) {
  try {
    await runTransaction(db, async (transaction) => {
      const clientSnapshot = await transaction.get(refs.client);
      if (!clientSnapshot.exists()) throw new Error("Cliente no encontrado");

      const visitSnapshot = await transaction.get(refs.visit);
      const stockSnapshot = stockActive
        ? await transaction.get(refs.stock)
        : null;
      const previousVisit = visitSnapshot.exists() ? visitSnapshot.data() : null;
      const { client, stockDelta } = deriveVisitEffects({
        client: clientSnapshot.data(),
        previousVisit,
        visit,
      });

      transaction.set(refs.visit, visit);
      transaction.set(refs.client, client);

      if (stockActive) {
        const currentStock = stockSnapshot.exists() ? stockSnapshot.data() : {};
        const nextStock = { ...currentStock };
        RETURNABLE_PRODUCTS.forEach((type) => {
          nextStock[type] = (Number(currentStock[type]) || 0) - stockDelta[type];
        });
        transaction.set(refs.stock, nextStock);
      }
    });
    return { ok: true };
  } catch (error) {
    console.error("No se pudo guardar la visita", error);
    return {
      ok: false,
      error: "No se pudo guardar la visita. Revisá la conexión e intentá nuevamente.",
    };
  }
}

export function saveDeliveryVisit({ saveAtomically = saveVisitAtomically, ...options }) {
  return saveAtomically(options);
}
