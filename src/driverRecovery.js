import { clientSpecialPriceEntries } from "./specialPricing";

function compareNewestVisit(a, b) {
  const byDate = String(b?.fecha || "").localeCompare(String(a?.fecha || ""));
  if (byDate !== 0) return byDate;
  return (Number(b?.timestamp) || 0) - (Number(a?.timestamp) || 0);
}

/**
 * Detecta IDs de repartidores presentes en clientes, visitas o stock que no
 * figuran actualmente en `config.repartidores`, para recuperarlos sin perder sus vínculos.
 */
export function findOrphanedDriverProfiles({
  clientes = [],
  visitas = [],
  stock = [],
  repartidores = [],
} = {}) {
  const knownIds = new Set(
    (repartidores || []).map((r) => String(r?.id || "").trim()).filter(Boolean)
  );
  const byId = new Map();

  function ensureEntry(rawId) {
    const id = String(rawId || "").trim();
    if (!id || knownIds.has(id)) return null;
    if (!byId.has(id)) {
      byId.set(id, {
        id,
        clientesCount: 0,
        visitasCount: 0,
        hasStock: false,
        stock: null,
      });
    }
    return byId.get(id);
  }

  (clientes || []).forEach((c) => {
    const entry = ensureEntry(c?.repartidorId);
    if (entry) entry.clientesCount += 1;
  });

  (visitas || []).forEach((v) => {
    const entry = ensureEntry(v?.repartidorId);
    if (entry) entry.visitasCount += 1;
  });

  (stock || []).forEach((s) => {
    const entry = ensureEntry(s?.id);
    if (!entry) return;
    const total =
      (Number(s?.b20) || 0) +
      (Number(s?.b12) || 0) +
      (Number(s?.sifon) || 0) +
      (Number(s?.esqueletos) || 0);
    entry.stock = {
      b20: Number(s?.b20) || 0,
      b12: Number(s?.b12) || 0,
      sifon: Number(s?.sifon) || 0,
      esqueletos: Number(s?.esqueletos) || 0,
    };
    if (total > 0) entry.hasStock = true;
  });

  return Array.from(byId.values()).sort(
    (a, b) =>
      b.clientesCount - a.clientesCount || b.visitasCount - a.visitasCount
  );
}

/**
 * Restaura un perfil en `config.repartidores` conservando exactamente su `id` original.
 */
export function restoreDriverProfile({ config = {}, id, nombre } = {}) {
  const cleanId = String(id || "").trim();
  const cleanName = String(nombre || "").trim();
  if (!cleanId) return { ok: false, error: "ID de repartidor inválido." };
  if (!cleanName) return { ok: false, error: "Ingresá un nombre para el repartidor." };

  const current = Array.isArray(config?.repartidores) ? config.repartidores : [];
  if (current.some((r) => r?.id === cleanId)) {
    return { ok: false, error: "Ese repartidor ya está cargado." };
  }

  return {
    ok: true,
    config: {
      ...config,
      repartidores: [...current, { id: cleanId, nombre: cleanName }],
    },
  };
}

/**
 * Estima los últimos precios estándar por producto tomando las ventas más recientes
 * de clientes que no tenían precio especial configurado.
 */
export function inferPricesFromVisits({
  visitas = [],
  clientes = [],
  productKeys = [],
} = {}) {
  const clientById = new Map((clientes || []).map((c) => [c?.id, c]));
  const sortedVisits = (Array.isArray(visitas) ? visitas : [])
    .filter((v) => v && v.vendio)
    .slice()
    .sort(compareNewestVisit);

  const result = {};

  productKeys.forEach((key) => {
    const samples = [];
    for (const v of sortedVisits) {
      if (samples.length >= 15) break;
      const item = (v.items || []).find((it) => it?.tipo === key);
      const qty = Number(item?.cantidad) || 0;
      const price = Number(item?.precioUnitario) || 0;
      if (qty <= 0 || price <= 0) continue;

      const client = clientById.get(v.clienteId);
      const hasSpecial = clientSpecialPriceEntries(client).some(
        ([specialKey]) => specialKey === key
      );
      if (hasSpecial) continue;

      samples.push(price);
    }

    if (!samples.length) {
      result[key] = 0;
      return;
    }

    const counts = new Map();
    samples.forEach((price) => {
      counts.set(price, (counts.get(price) || 0) + 1);
    });

    let bestPrice = samples[0];
    let bestCount = 0;
    for (const [price, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestPrice = price;
      }
    }
    result[key] = bestPrice;
  });

  return result;
}

export function hasAnyConfiguredPrice(precios = {}) {
  return Object.values(precios || {}).some((value) => Number(value) > 0);
}

export function hasNonEmptyStock(stock = []) {
  return (stock || []).some(
    (item) =>
      (Number(item?.b20) || 0) > 0 ||
      (Number(item?.b12) || 0) > 0 ||
      (Number(item?.sifon) || 0) > 0 ||
      (Number(item?.esqueletos) || 0) > 0
  );
}

export function getRecoverySignature({
  orphanIds = [],
  needsPrices = false,
  needsStock = false,
} = {}) {
  const parts = [];
  const cleanIds = [...new Set((orphanIds || []).map((id) => String(id || "").trim()).filter(Boolean))].sort();
  if (cleanIds.length) parts.push(`drivers:${cleanIds.join(",")}`);
  if (needsPrices) parts.push("prices");
  if (needsStock) parts.push("stock");
  return parts.join("|");
}

export function isRecoveryDismissed({ config = {}, signature = "" } = {}) {
  if (!signature) return true;
  return config?.recoveryDismissedSignature === signature;
}

export function dismissRecoveryNotice({ config = {}, signature = "" } = {}) {
  return {
    ...config,
    recoveryDismissedSignature: signature,
  };
}
