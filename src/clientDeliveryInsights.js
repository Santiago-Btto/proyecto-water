import { formatVisitProductsText } from "./dispenserSubscriptions";

const MS_PER_DAY = 86400000;

const PAYMENT_LABELS = Object.freeze({
  efectivo: "Efectivo",
  mercadopago: "Mercado Pago",
  deuda: "Fiado",
});

export function parseISODateUTC(iso) {
  if (typeof iso !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export function diffDaysISO(fromISO, toISO) {
  const fromMs = parseISODateUTC(fromISO);
  const toMs = parseISODateUTC(toISO);
  if (fromMs === null || toMs === null) return null;
  return Math.max(0, Math.round((toMs - fromMs) / MS_PER_DAY));
}

export function formatAgingDaysText(days) {
  if (days === null || days === undefined || !Number.isFinite(days)) return "";
  if (days <= 0) return "desde hoy";
  if (days === 1) return "hace 1 día";
  return `hace ${days} días`;
}

function compareVisitsNewestFirst(a, b) {
  const byDate = String(b?.fecha || "").localeCompare(String(a?.fecha || ""));
  if (byDate !== 0) return byDate;
  return (Number(b?.timestamp) || 0) - (Number(a?.timestamp) || 0);
}

function hasDeliveredProducts(visit) {
  const hasItems = (visit?.items || []).some((it) => Number(it?.cantidad) > 0);
  const hasAbono = Number(visit?.subscriptionAttribution?.cantidadX20) > 0;
  return hasItems || hasAbono;
}

/**
 * Obtiene el último pedido con entrega efectiva para mostrar un resumen compacto
 * y permitir repetir las cantidades y medio de pago con un toque.
 */
export function getLastClientOrder(
  visitas = [],
  productosCatalogo = [],
  { excludeVisitId = null } = {}
) {
  const lastSale = (Array.isArray(visitas) ? visitas : [])
    .filter(
      (v) =>
        v &&
        v.id !== excludeVisitId &&
        v.vendio === true &&
        hasDeliveredProducts(v)
    )
    .slice()
    .sort(compareVisitsNewestFirst)[0];

  if (!lastSale) return null;

  const quantitiesByKey = {};
  (lastSale.items || []).forEach((it) => {
    const qty = Math.max(0, Number(it?.cantidad) || 0);
    if (qty > 0 && it?.tipo) {
      quantitiesByKey[it.tipo] = (quantitiesByKey[it.tipo] || 0) + qty;
    }
  });

  const abonoQty = Math.max(
    0,
    Number(lastSale.subscriptionAttribution?.cantidadX20) || 0
  );
  if (abonoQty > 0) {
    const subKey =
      lastSale.subscriptionAttribution?.productoKey === "b12" ? "b12" : "b20";
    quantitiesByKey[subKey] = (quantitiesByKey[subKey] || 0) + abonoQty;
  }

  const productsText = formatVisitProductsText(lastSale, productosCatalogo);
  if (!productsText) return null;

  const metodoPago = lastSale.metodoPago || null;
  const paymentLabel = PAYMENT_LABELS[metodoPago] || null;
  const summaryText = paymentLabel
    ? `${productsText} · ${paymentLabel}`
    : productsText;

  return {
    visitId: lastSale.id,
    fecha: lastSale.fecha || "",
    quantitiesByKey,
    metodoPago,
    paymentLabel,
    productsText,
    summaryText,
  };
}

/**
 * Calcula la antigüedad del saldo pendiente actual recorriendo las visitas
 * que generaron fiado de la más reciente a la más antigua hasta cubrir la deuda.
 */
export function getClientDebtAging(cliente, visitas = [], todayISO = "") {
  const currentDebt = Number(cliente?.deudaAcumulada) || 0;
  if (!(currentDebt > 0)) return null;

  const clientVisits = (Array.isArray(visitas) ? visitas : [])
    .filter((v) => v && v.clienteId === cliente.id && (Number(v.deudaGenerada) || 0) > 0)
    .slice()
    .sort(compareVisitsNewestFirst);

  if (clientVisits.length === 0) return null;

  let remaining = currentDebt;
  let oldestDate = null;

  for (const v of clientVisits) {
    const generated = Number(v.deudaGenerada) || 0;
    if (generated <= 0 || !v.fecha) continue;
    oldestDate = v.fecha;
    remaining -= generated;
    if (remaining <= 0) break;
  }

  if (!oldestDate) return null;
  const days = diffDaysISO(oldestDate, todayISO);
  if (days === null) return null;

  return {
    sinceISO: oldestDate,
    days,
    label: formatAgingDaysText(days),
  };
}

/**
 * Calcula la antigüedad del préstamo de envases extra pendientes según el historial.
 */
export function getClientExtraContainersAging(
  cliente,
  visitas = [],
  productKeys = ["b20", "b12", "sifon"],
  todayISO = ""
) {
  const extras = cliente?.envasesExtra || {};
  const activeKeys = productKeys.filter((key) => (Number(extras[key]) || 0) > 0);
  if (activeKeys.length === 0) return null;

  const clientVisits = (Array.isArray(visitas) ? visitas : [])
    .filter((v) => v && v.clienteId === cliente.id)
    .slice()
    .sort(compareVisitsNewestFirst);

  if (clientVisits.length === 0) return null;

  let earliestISO = null;
  let earliestMs = Infinity;

  for (const key of activeKeys) {
    let remaining = Number(extras[key]) || 0;
    let keyOldestISO = null;

    for (const v of clientVisits) {
      if (!v.fecha) continue;
      const lent = v.extrasPrestados
        ? Math.max(0, Number(v.extrasPrestados[key]) || 0)
        : Math.max(
            0,
            (Number(v.items?.find((it) => it.tipo === key)?.cantidad) || 0) -
              (Number(v.retornos?.[key]) || 0)
          );
      if (lent <= 0) continue;
      keyOldestISO = v.fecha;
      remaining -= lent;
      if (remaining <= 0) break;
    }

    const ms = parseISODateUTC(keyOldestISO);
    if (ms !== null && ms < earliestMs) {
      earliestMs = ms;
      earliestISO = keyOldestISO;
    }
  }

  if (!earliestISO) return null;
  const days = diffDaysISO(earliestISO, todayISO);
  if (days === null) return null;

  return {
    sinceISO: earliestISO,
    days,
    label: formatAgingDaysText(days),
  };
}

/**
 * Detecta clientes "dormidos" (habituales que dejaron de comprar hace >= minDaysInactive
 * o acumulan al menos 3 visitas recientes consecutivas sin venta).
 */
export function getInactiveClients({
  clientes = [],
  visitas = [],
  repartidores = [],
  todayISO = "",
  minDaysInactive = 15,
} = {}) {
  const driverMap = new Map(
    (Array.isArray(repartidores) ? repartidores : []).map((r) => [r.id, r.nombre])
  );

  const visitsByClient = new Map();
  (Array.isArray(visitas) ? visitas : []).forEach((v) => {
    if (!v?.clienteId) return;
    let list = visitsByClient.get(v.clienteId);
    if (!list) {
      list = [];
      visitsByClient.set(v.clienteId, list);
    }
    list.push(v);
  });

  const items = [];

  (Array.isArray(clientes) ? clientes : []).forEach((cliente) => {
    if (!cliente) return;
    const diasVisita = Array.isArray(cliente.diasVisita) ? cliente.diasVisita : [];
    const clientVisits = (visitsByClient.get(cliente.id) || [])
      .slice()
      .sort(compareVisitsNewestFirst);

    const lastSaleIndex = clientVisits.findIndex((v) => v.vendio === true);
    const lastSaleVisit = lastSaleIndex >= 0 ? clientVisits[lastSaleIndex] : null;
    const visitsSinceLastSale =
      lastSaleIndex >= 0 ? clientVisits.slice(0, lastSaleIndex) : clientVisits;
    const consecutiveNoSaleVisits = visitsSinceLastSale.filter(
      (v) => v.vendio === false
    ).length;
    const lastNoSaleVisit =
      visitsSinceLastSale.find((v) => v.vendio === false) || null;

    const daysSinceLastSale = lastSaleVisit?.fecha
      ? diffDaysISO(lastSaleVisit.fecha, todayISO)
      : null;
    const daysSinceCreated = cliente.creadoEl
      ? diffDaysISO(cliente.creadoEl, todayISO)
      : null;

    // Si nunca compró y fue creado recientemente (< minDaysInactive), no lo marcamos
    // salvo que ya acumule 3+ intentos fallidos consecutivos.
    const daysWithoutPurchase =
      daysSinceLastSale !== null ? daysSinceLastSale : daysSinceCreated;

    const qualifiesByTime =
      diasVisita.length > 0 &&
      daysWithoutPurchase !== null &&
      daysWithoutPurchase >= minDaysInactive;
    const qualifiesByConsecutiveMisses = consecutiveNoSaleVisits >= 3;

    if (!qualifiesByTime && !qualifiesByConsecutiveMisses) return;

    items.push({
      cliente,
      repartidorNombre: driverMap.get(cliente.repartidorId) || "Sin repartidor",
      lastSaleDate: lastSaleVisit?.fecha || null,
      daysWithoutPurchase,
      consecutiveNoSaleVisits,
      lastNoSaleNote: lastNoSaleVisit?.notas || "",
    });
  });

  items.sort((a, b) => {
    const scoreA = a.daysWithoutPurchase ?? a.consecutiveNoSaleVisits * 7;
    const scoreB = b.daysWithoutPurchase ?? b.consecutiveNoSaleVisits * 7;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.consecutiveNoSaleVisits !== a.consecutiveNoSaleVisits) {
      return b.consecutiveNoSaleVisits - a.consecutiveNoSaleVisits;
    }
    return String(a.cliente?.nombre || "").localeCompare(
      String(b.cliente?.nombre || "")
    );
  });

  return {
    count: items.length,
    items,
  };
}
