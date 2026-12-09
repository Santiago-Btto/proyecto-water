const RETURNABLE_KEYS = ["b20", "b12", "sifon"];

const DEFAULT_RETURNABLE_PRODUCTS = [
  { key: "b20", corto: "20L" },
  { key: "b12", corto: "12L" },
  { key: "sifon", corto: "Sifón" },
];

export const DEFAULT_PRECIOS_ENVASES_ROTOS = { b20: 0, b12: 0, sifon: 0 };

export function normalizarPreciosEnvasesRotos(precios = {}) {
  const result = {};
  RETURNABLE_KEYS.forEach((key) => {
    const val = Number(precios?.[key]);
    result[key] = Number.isFinite(val) && val > 0 ? val : 0;
  });
  return result;
}

export function normalizarEnvasesRotos(rotos = {}) {
  const result = {};
  RETURNABLE_KEYS.forEach((key) => {
    const val = Number(rotos?.[key]);
    result[key] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  });
  return result;
}

export function calcularTotalEnvasesRotos({
  rotos = {},
  preciosRotos = {},
  montoOverride = null,
} = {}) {
  const cantidades = normalizarEnvasesRotos(rotos);
  const precios = normalizarPreciosEnvasesRotos(preciosRotos);
  const detallePorTipo = {};
  let totalUnidades = 0;
  let montoCalculado = 0;

  RETURNABLE_KEYS.forEach((key) => {
    const qty = cantidades[key];
    const subtotal = qty * precios[key];
    detallePorTipo[key] = subtotal;
    totalUnidades += qty;
    montoCalculado += subtotal;
  });

  const hasOverride =
    montoOverride !== null && montoOverride !== undefined && montoOverride !== "";
  const montoTotal =
    totalUnidades > 0
      ? hasOverride
        ? Math.max(0, Number(montoOverride) || 0)
        : montoCalculado
      : 0;

  return {
    totalUnidades,
    montoTotal,
    detallePorTipo,
  };
}

export function separarEnvasesRotosDeCliente({
  rotos = {},
  extrasDisponibles = {},
  permanentesDisponibles = {},
} = {}) {
  const cantidades = normalizarEnvasesRotos(rotos);
  const extrasRotos = {};
  const permanentesRotos = {};

  RETURNABLE_KEYS.forEach((key) => {
    const qty = cantidades[key];
    const extrasDisp = Math.max(0, Math.floor(Number(extrasDisponibles?.[key]) || 0));
    const permDisp = Math.max(0, Math.floor(Number(permanentesDisponibles?.[key]) || 0));
    const deExtras = Math.min(qty, extrasDisp);
    const restante = qty - deExtras;
    const dePermanentes = Math.min(restante, permDisp);
    extrasRotos[key] = deExtras;
    permanentesRotos[key] = dePermanentes;
  });

  return { extrasRotos, permanentesRotos };
}

export function textoEnvasesRotos(visita, productosRetornables = DEFAULT_RETURNABLE_PRODUCTS) {
  if (!visita) return "";
  const lista =
    Array.isArray(productosRetornables) && productosRetornables.length > 0
      ? productosRetornables
      : DEFAULT_RETURNABLE_PRODUCTS;

  const partes = [];
  lista.forEach((p) => {
    const key = p.key;
    const qty = visita.envasesRotos
      ? Math.max(0, Math.floor(Number(visita.envasesRotos[key]) || 0))
      : Math.max(
          0,
          Math.floor(
            (Number(visita.extrasRotos?.[key]) || 0) +
              (Number(visita.permanentesRotos?.[key]) || 0)
          )
        );
    if (qty > 0) {
      partes.push(`${qty}× ${p.corto || p.label || key}`);
    }
  });

  return partes.join(", ");
}
