const MESES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function parsePeriod(period) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(period || "").trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

/**
 * Returns the YYYY-MM period immediately preceding `period`.
 */
export function getPreviousMonthPeriod(period) {
  const parsed = parsePeriod(period);
  if (!parsed) return "";
  if (parsed.month === 1) {
    return `${parsed.year - 1}-12`;
  }
  return `${parsed.year}-${String(parsed.month - 1).padStart(2, "0")}`;
}

/**
 * Formats a YYYY-MM period as a Spanish month and year label (e.g. "Noviembre 2026").
 */
export function formatMonthLabel(period) {
  const parsed = parsePeriod(period);
  if (!parsed) return String(period || "");
  return `${MESES_ES[parsed.month - 1]} ${parsed.year}`;
}

/**
 * Computes absolute and percentage delta between current and previous values.
 */
export function computeComparisonDelta(actual, anterior) {
  const act = Number(actual) || 0;
  const ant = Number(anterior) || 0;
  const diferencia = Math.round((act - ant) * 100) / 100;
  const porcentaje =
    ant > 0
      ? Math.round(((act - ant) / ant) * 1000) / 10
      : act > 0
      ? 100
      : 0;
  return {
    actual: act,
    anterior: ant,
    diferencia,
    porcentaje,
  };
}

/**
 * Returns the clients created on a given YYYY-MM-DD date with resolved driver names.
 */
export function getNewClientsForDate(clientes = [], fechaISO, repartidores = []) {
  const repMap = new Map((repartidores || []).map((r) => [r.id, r.nombre]));
  const items = (clientes || [])
    .filter((c) => c?.creadoEl === fechaISO)
    .map((c) => ({
      id: c.id,
      nombre: c.nombre || "",
      direccion: c.direccion || "",
      departamento: c.departamento || "",
      telefono: c.telefono || "",
      repartidorNombre: repMap.get(c.repartidorId) || "Sin repartidor",
      diasVisita: Array.isArray(c.diasVisita) ? c.diasVisita : [],
    }));

  return {
    fecha: fechaISO,
    count: items.length,
    items,
  };
}

function defaultComputeBulks(visitas = [], productos = []) {
  const bultosPorProducto = {};
  const hasCatalog = Array.isArray(productos) && productos.length > 0;
  if (hasCatalog) {
    productos.forEach((p) => {
      bultosPorProducto[p.key] = 0;
    });
  }

  (visitas || []).forEach((visita) => {
    if (!visita?.vendio) return;
    (visita.items || []).forEach((item) => {
      if (!item?.tipo) return;
      if (hasCatalog && !(item.tipo in bultosPorProducto)) return;
      bultosPorProducto[item.tipo] =
        (bultosPorProducto[item.tipo] || 0) + Math.max(0, Number(item.cantidad) || 0);
    });
  });

  const totalBultos = Object.values(bultosPorProducto).reduce((s, n) => s + n, 0);
  return {
    bultosPorProducto,
    totalBultos: Math.round(totalBultos * 100) / 100,
  };
}

function resolveBulks(visitas, productos, calcularBultosFn) {
  if (typeof calcularBultosFn === "function") {
    const custom = calcularBultosFn(visitas, productos) || {};
    return {
      bultosPorProducto: custom.bultosPorProducto || {},
      totalBultos: Number(custom.totalBultos) || 0,
    };
  }
  return defaultComputeBulks(visitas, productos);
}

function summarizeVisitsFinancials(visitas = []) {
  let facturado = 0;
  let efectivo = 0;
  let mercadopago = 0;
  let fiadoGenerado = 0;
  let deudaCobrada = 0;
  let visitasConVenta = 0;

  (visitas || []).forEach((v) => {
    facturado += Number(v?.total) || 0;
    efectivo += Number(v?.pagos?.efectivo) || 0;
    mercadopago += Number(v?.pagos?.mercadopago) || 0;
    fiadoGenerado += Number(v?.deudaGenerada) || 0;
    deudaCobrada += Number(v?.deudaCobrada) || 0;
    if (v?.vendio === true) visitasConVenta += 1;
  });

  return {
    facturado,
    efectivo,
    mercadopago,
    fiadoGenerado,
    deudaCobrada,
    visitasTotales: (visitas || []).length,
    visitasConVenta,
  };
}

function buildDailySeries(period, visitasMes, gastosMes) {
  const parsed = parsePeriod(period);
  if (!parsed) return [];
  const daysInMonth = new Date(parsed.year, parsed.month, 0).getDate();
  const byDay = Array.from({ length: daysInMonth }, (_, idx) => {
    const dia = idx + 1;
    const fechaISO = `${period}-${String(dia).padStart(2, "0")}`;
    return {
      dia,
      fechaISO,
      facturado: 0,
      efectivo: 0,
      mercadopago: 0,
      fiado: 0,
      gastos: 0,
      visitasVenta: 0,
    };
  });

  (visitasMes || []).forEach((v) => {
    const dayNum = Number(String(v?.fecha || "").slice(8, 10));
    const slot = byDay[dayNum - 1];
    if (!slot) return;
    slot.facturado += Number(v?.total) || 0;
    slot.efectivo += Number(v?.pagos?.efectivo) || 0;
    slot.mercadopago += Number(v?.pagos?.mercadopago) || 0;
    slot.fiado += Number(v?.deudaGenerada) || 0;
    if (v?.vendio === true) slot.visitasVenta += 1;
  });

  (gastosMes || []).forEach((g) => {
    const dayNum = Number(String(g?.fecha || "").slice(8, 10));
    const slot = byDay[dayNum - 1];
    if (!slot) return;
    slot.gastos += Number(g?.monto) || 0;
  });

  return byDay;
}

function buildExpensesByCategory(gastosMes, gastosTotal) {
  const grouped = new Map();
  (gastosMes || []).forEach((g) => {
    const categoria = g?.categoria || "otros";
    const actual = grouped.get(categoria) || { categoria, monto: 0, cantidad: 0 };
    actual.monto += Number(g?.monto) || 0;
    actual.cantidad += 1;
    grouped.set(categoria, actual);
  });

  return Array.from(grouped.values())
    .sort((a, b) => b.monto - a.monto)
    .map((entry) => ({
      ...entry,
      porcentaje:
        gastosTotal > 0 ? Math.round((entry.monto / gastosTotal) * 1000) / 10 : 0,
    }));
}

function computePeriodSnapshot({
  period,
  visitas = [],
  gastos = [],
  clientes = [],
  subscriptions = [],
  productos = [],
  calcularBultosFn = null,
}) {
  const visitasMes = (visitas || []).filter(
    (v) => typeof v?.fecha === "string" && v.fecha.startsWith(period)
  );
  const gastosMes = (gastos || []).filter(
    (g) => typeof g?.fecha === "string" && g.fecha.startsWith(period)
  );

  const fin = summarizeVisitsFinancials(visitasMes);
  const gastosTotal = gastosMes.reduce((s, g) => s + (Number(g?.monto) || 0), 0);
  const balanceNeto = fin.efectivo + fin.mercadopago - gastosTotal;
  const tasaConversion =
    fin.visitasTotales > 0
      ? Math.round((fin.visitasConVenta / fin.visitasTotales) * 1000) / 10
      : 0;
  const ticketPromedio =
    fin.visitasConVenta > 0 ? Math.round(fin.facturado / fin.visitasConVenta) : 0;

  const pagosAbonos = (subscriptions || []).filter(
    (s) =>
      typeof s?.reciboPago?.fecha === "string" &&
      s.reciboPago.fecha.slice(0, 7) === period
  );
  const abonosCobrados = pagosAbonos.reduce(
    (s, sub) => s + (Number(sub?.reciboPago?.monto) || 0),
    0
  );
  const abonosCantidadPagos = pagosAbonos.length;
  const abonosBidonesEntregados = visitasMes.reduce(
    (s, v) => s + (Number(v?.subscriptionAttribution?.cantidadX20) || 0),
    0
  );

  const clientesNuevosMes = (clientes || []).filter(
    (c) => typeof c?.creadoEl === "string" && c.creadoEl.startsWith(period)
  ).length;

  const bultos = resolveBulks(visitasMes, productos, calcularBultosFn);

  return {
    ...fin,
    gastosTotal,
    balanceNeto,
    tasaConversion,
    ticketPromedio,
    abonosCobrados,
    abonosCantidadPagos,
    abonosBidonesEntregados,
    clientesNuevosMes,
    bultosPorProducto: bultos.bultosPorProducto,
    totalBultos: bultos.totalBultos,
    visitasMes,
    gastosMes,
  };
}

/**
 * Computes complete monthly business statistics for `period` (YYYY-MM),
 * including previous month comparison, daily series, product bulks, and per-driver stats.
 */
export function computeMonthlyStatistics({
  period,
  visitas = [],
  gastos = [],
  clientes = [],
  subscriptions = [],
  repartidores = [],
  productos = [],
  calcularBultosFn = null,
}) {
  const prevPeriod = getPreviousMonthPeriod(period);
  const actual = computePeriodSnapshot({
    period,
    visitas,
    gastos,
    clientes,
    subscriptions,
    productos,
    calcularBultosFn,
  });
  const anterior = computePeriodSnapshot({
    period: prevPeriod,
    visitas,
    gastos,
    clientes,
    subscriptions,
    productos,
    calcularBultosFn,
  });

  const deudaCalleActual = (clientes || []).reduce(
    (s, c) => s + Math.max(0, Number(c?.deudaAcumulada) || 0),
    0
  );

  const porRepartidor = (repartidores || []).map((r) => {
    const vr = actual.visitasMes.filter((v) => v?.repartidorId === r.id);
    const fin = summarizeVisitsFinancials(vr);
    const bultosRep = resolveBulks(vr, productos, calcularBultosFn);
    return {
      id: r.id,
      nombre: r.nombre,
      facturado: fin.facturado,
      efectivo: fin.efectivo,
      mercadopago: fin.mercadopago,
      fiado: fin.fiadoGenerado,
      deudaCobrada: fin.deudaCobrada,
      visitasVenta: fin.visitasConVenta,
      bultos: bultosRep.totalBultos,
    };
  });

  const productKeys = new Set([
    ...Object.keys(actual.bultosPorProducto),
    ...Object.keys(anterior.bultosPorProducto),
  ]);
  const comparacionBultos = {};
  productKeys.forEach((key) => {
    comparacionBultos[key] = computeComparisonDelta(
      actual.bultosPorProducto[key] || 0,
      anterior.bultosPorProducto[key] || 0
    );
  });

  const comparacion = {
    facturado: computeComparisonDelta(actual.facturado, anterior.facturado),
    efectivo: computeComparisonDelta(actual.efectivo, anterior.efectivo),
    mercadopago: computeComparisonDelta(actual.mercadopago, anterior.mercadopago),
    fiadoGenerado: computeComparisonDelta(actual.fiadoGenerado, anterior.fiadoGenerado),
    gastosTotal: computeComparisonDelta(actual.gastosTotal, anterior.gastosTotal),
    balanceNeto: computeComparisonDelta(actual.balanceNeto, anterior.balanceNeto),
    totalBultos: computeComparisonDelta(actual.totalBultos, anterior.totalBultos),
    clientesNuevosMes: computeComparisonDelta(
      actual.clientesNuevosMes,
      anterior.clientesNuevosMes
    ),
    visitasConVenta: computeComparisonDelta(
      actual.visitasConVenta,
      anterior.visitasConVenta
    ),
  };

  return {
    period,
    prevPeriod,
    label: formatMonthLabel(period),
    prevLabel: formatMonthLabel(prevPeriod),
    facturado: actual.facturado,
    efectivo: actual.efectivo,
    mercadopago: actual.mercadopago,
    fiadoGenerado: actual.fiadoGenerado,
    deudaCobrada: actual.deudaCobrada,
    gastosTotal: actual.gastosTotal,
    balanceNeto: actual.balanceNeto,
    visitasTotales: actual.visitasTotales,
    visitasConVenta: actual.visitasConVenta,
    tasaConversion: actual.tasaConversion,
    ticketPromedio: actual.ticketPromedio,
    abonosCobrados: actual.abonosCobrados,
    abonosCantidadPagos: actual.abonosCantidadPagos,
    abonosBidonesEntregados: actual.abonosBidonesEntregados,
    clientesNuevosMes: actual.clientesNuevosMes,
    clientesTotales: (clientes || []).length,
    deudaCalleActual,
    bultosPorProducto: actual.bultosPorProducto,
    totalBultos: actual.totalBultos,
    gastosPorCategoria: buildExpensesByCategory(actual.gastosMes, actual.gastosTotal),
    serieDiaria: buildDailySeries(period, actual.visitasMes, actual.gastosMes),
    porRepartidor,
    productos: Array.isArray(productos) ? productos : [],
    anterior: {
      facturado: anterior.facturado,
      efectivo: anterior.efectivo,
      mercadopago: anterior.mercadopago,
      fiadoGenerado: anterior.fiadoGenerado,
      deudaCobrada: anterior.deudaCobrada,
      gastosTotal: anterior.gastosTotal,
      balanceNeto: anterior.balanceNeto,
      totalBultos: anterior.totalBultos,
      clientesNuevosMes: anterior.clientesNuevosMes,
      visitasConVenta: anterior.visitasConVenta,
    },
    comparacion,
    comparacionBultos,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoneyAr(n) {
  const val = Number(n) || 0;
  try {
    return val.toLocaleString("es-AR", {
      style: "currency",
      currency: "ARS",
      maximumFractionDigits: 0,
    });
  } catch {
    return "$" + val.toFixed(0);
  }
}

function formatDeltaBadge(delta, { inverseColor = false } = {}) {
  const pct = Number(delta?.porcentaje) || 0;
  const sign = pct > 0 ? "+" : "";
  const isGood = inverseColor ? pct <= 0 : pct >= 0;
  const color = pct === 0 ? "#5E7A87" : isGood ? "#1E9E5A" : "#D14343";
  return `<span style="color:${color};font-weight:700;">${sign}${pct}%</span>`;
}

function formatBulksCount(val) {
  const num = Math.round((Number(val) || 0) * 100) / 100;
  return Number.isInteger(num) ? String(num) : String(num).replace(".", ",");
}

function buildComparisonSvgChart(stats) {
  const metrics = [
    { label: "Facturado", act: stats.facturado, ant: stats.anterior?.facturado || 0 },
    { label: "Efectivo", act: stats.efectivo, ant: stats.anterior?.efectivo || 0 },
    { label: "Mercado Pago", act: stats.mercadopago, ant: stats.anterior?.mercadopago || 0 },
    { label: "Fiado", act: stats.fiadoGenerado, ant: stats.anterior?.fiadoGenerado || 0 },
    { label: "Gastos", act: stats.gastosTotal, ant: stats.anterior?.gastosTotal || 0 },
  ];

  const maxVal = Math.max(1, ...metrics.flatMap((m) => [m.act, m.ant]));
  const width = 480;
  const height = 108;
  const padTop = 10;
  const chartH = 74;
  const groupW = width / metrics.length;

  const bars = metrics
    .map((m, i) => {
      const xBase = i * groupW + 20;
      const hAnt = Math.max(2, Math.round((m.ant / maxVal) * chartH));
      const hAct = Math.max(2, Math.round((m.act / maxVal) * chartH));
      const yAnt = padTop + chartH - hAnt;
      const yAct = padTop + chartH - hAct;
      const labelX = i * groupW + groupW / 2;

      return `
        <rect x="${xBase}" y="${yAnt}" width="18" height="${hAnt}" rx="3" fill="#B8CBD1" />
        <rect x="${xBase + 22}" y="${yAct}" width="18" height="${hAct}" rx="3" fill="#0C6478" />
        <text x="${labelX}" y="${padTop + chartH + 15}" text-anchor="middle" font-size="9" font-weight="700" fill="#5E7A87">${escapeHtml(m.label)}</text>
      `;
    })
    .join("");

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="96" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Comparativa mensual">${bars}</svg>`;
}

/**
 * Builds a single-page A4 printable HTML statistics report with embedded SVG charts.
 */
export function buildMonthlyStatsPrintableHtml(stats, options = {}) {
  const businessName = options.businessName || "Reparto de Agua";
  const generatedAt =
    options.generatedAt ||
    new Date().toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const kpis = [
    { label: "Facturado", val: formatMoneyAr(stats.facturado), delta: stats.comparacion?.facturado },
    { label: "Efectivo", val: formatMoneyAr(stats.efectivo), delta: stats.comparacion?.efectivo },
    { label: "Mercado Pago", val: formatMoneyAr(stats.mercadopago), delta: stats.comparacion?.mercadopago },
    { label: "Fiado generado", val: formatMoneyAr(stats.fiadoGenerado), delta: stats.comparacion?.fiadoGenerado, inverseColor: true },
    { label: "Gastos", val: formatMoneyAr(stats.gastosTotal), delta: stats.comparacion?.gastosTotal, inverseColor: true },
    { label: "Balance neto", sub: "Efectivo + Mercado Pago - Gastos", val: formatMoneyAr(stats.balanceNeto), delta: stats.comparacion?.balanceNeto },
    { label: "Bultos vendidos", val: formatBulksCount(stats.totalBultos), delta: stats.comparacion?.totalBultos },
    { label: "Clientes nuevos", val: String(stats.clientesNuevosMes || 0), delta: stats.comparacion?.clientesNuevosMes },
  ];

  const totalCobrosMix = Math.max(
    1,
    (stats.efectivo || 0) + (stats.mercadopago || 0) + (stats.fiadoGenerado || 0)
  );
  const pctEf = Math.round(((stats.efectivo || 0) / totalCobrosMix) * 100);
  const pctMp = Math.round(((stats.mercadopago || 0) / totalCobrosMix) * 100);
  const pctFiado = Math.max(0, 100 - pctEf - pctMp);

  const productCatalog =
    Array.isArray(stats.productos) && stats.productos.length > 0
      ? stats.productos
      : Object.keys(stats.bultosPorProducto || {}).map((key) => ({ key, label: key }));

  const productRows = productCatalog
    .map((p) => {
      const d = stats.comparacionBultos?.[p.key] || {
        actual: stats.bultosPorProducto?.[p.key] || 0,
        anterior: 0,
        porcentaje: 0,
      };
      return `<tr>
        <td>${escapeHtml(p.label || p.key)}</td>
        <td class="num"><strong>${escapeHtml(formatBulksCount(d.actual))}</strong></td>
        <td class="num">${escapeHtml(formatBulksCount(d.anterior))}</td>
        <td class="num">${formatDeltaBadge(d)}</td>
      </tr>`;
    })
    .join("");

  const driverRows = (stats.porRepartidor || []).length
    ? stats.porRepartidor
        .map(
          (r) => `<tr>
          <td>${escapeHtml(r.nombre)}</td>
          <td class="num">${r.visitasVenta}</td>
          <td class="num">${escapeHtml(formatBulksCount(r.bultos))}</td>
          <td class="num">${escapeHtml(formatMoneyAr((r.efectivo || 0) + (r.mercadopago || 0)))}</td>
          <td class="num">${escapeHtml(formatMoneyAr(r.fiado || 0))}</td>
          <td class="num"><strong>${escapeHtml(formatMoneyAr(r.facturado || 0))}</strong></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" style="text-align:center;color:#5E7A87;">Sin repartidores configurados</td></tr>`;

  const expensesSummary = (stats.gastosPorCategoria || []).length
    ? stats.gastosPorCategoria
        .slice(0, 5)
        .map(
          (g) =>
            `<span class="chip">${escapeHtml(g.categoria)}: <strong>${escapeHtml(formatMoneyAr(g.monto))}</strong> (${g.porcentaje}%)</span>`
        )
        .join(" ")
    : `<span style="color:#5E7A87;">Sin gastos registrados en el mes</span>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Estadísticas ${escapeHtml(stats.label)} - ${escapeHtml(businessName)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.3;
      color: #0B2B3C;
      background: #F2F8F9;
      margin: 0;
      padding: 12px;
    }
    .no-print {
      text-align: center;
      margin-bottom: 10px;
    }
    .btn-print {
      background: #0C6478;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .page {
      max-width: 780px;
      margin: 0 auto;
      background: #fff;
      border: 1px solid #DEE9EB;
      border-radius: 12px;
      padding: 14px 16px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #0C6478;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .brand { font-size: 17px; font-weight: 800; color: #0C6478; }
    .period { font-size: 12px; font-weight: 700; color: #082C38; }
    .meta { text-align: right; font-size: 10px; color: #5E7A87; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }
    .kpi {
      background: #F2F8F9;
      border: 1px solid #DEE9EB;
      border-radius: 8px;
      padding: 6px 8px;
    }
    .kpi-label { font-size: 9px; text-transform: uppercase; font-weight: 700; color: #5E7A87; }
    .kpi-val { font-size: 13px; font-weight: 800; color: #082C38; margin-top: 2px; }
    .kpi-delta { font-size: 9px; margin-top: 1px; color: #5E7A87; }
    .chart-box {
      border: 1px solid #DEE9EB;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .section-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      color: #0C6478;
      margin-bottom: 4px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .legend { font-size: 9px; color: #5E7A87; font-weight: 600; text-transform: none; }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 3px; vertical-align: middle; }
    .mix-bar {
      display: flex;
      height: 10px;
      border-radius: 99px;
      overflow: hidden;
      background: #DEE9EB;
      margin: 5px 0 4px;
    }
    .mix-labels { display: flex; justify-content: space-between; font-size: 9px; color: #5E7A87; }
    .two-cols {
      display: grid;
      grid-template-columns: 1fr 1.25fr;
      gap: 10px;
      margin-bottom: 10px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th, td { border: 1px solid #DEE9EB; padding: 4px 6px; text-align: left; }
    th { background: #DFF4F6; color: #0C6478; font-size: 9px; text-transform: uppercase; }
    td.num, th.num { text-align: right; }
    .footer-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 8px;
    }
    .mini-card {
      background: #FAFEFF;
      border: 1px solid #DEE9EB;
      border-radius: 8px;
      padding: 6px 8px;
    }
    .expenses-box {
      background: #F2F8F9;
      border: 1px solid #DEE9EB;
      border-radius: 8px;
      padding: 6px 8px;
      font-size: 10px;
    }
    .chip {
      display: inline-block;
      background: #fff;
      border: 1px solid #DEE9EB;
      border-radius: 6px;
      padding: 2px 6px;
      margin: 2px 4px 2px 0;
      font-size: 9px;
    }
    @media print {
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
        background: #fff;
        padding: 0;
      }
      .no-print { display: none !important; }
      .page { border: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">Guardar PDF / Imprimir (1 página)</button>
  </div>
  <div class="page">
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(businessName)} · Estadísticas Mensuales</div>
        <div class="period">${escapeHtml(stats.label)} vs. ${escapeHtml(stats.prevLabel)}</div>
      </div>
      <div class="meta">
        <div>Emitido: ${escapeHtml(generatedAt)}</div>
        <div>Total clientes: ${stats.clientesTotales || 0}</div>
      </div>
    </div>

    <div class="kpi-grid">
      ${kpis
        .map(
          (k) => `<div class="kpi">
            <div class="kpi-label">${escapeHtml(k.label)}</div>
            <div class="kpi-val">${escapeHtml(k.val)}</div>
            ${k.sub ? `<div class="kpi-delta">${escapeHtml(k.sub)}</div>` : ""}
            <div class="kpi-delta">vs. mes ant.: ${formatDeltaBadge(k.delta, { inverseColor: k.inverseColor })}</div>
          </div>`
        )
        .join("")}
    </div>

    <div class="chart-box">
      <div class="section-title">
        <span>Comparativa ${escapeHtml(stats.label)} vs. ${escapeHtml(stats.prevLabel)}</span>
        <span class="legend">
          <span class="dot" style="background:#B8CBD1"></span>${escapeHtml(stats.prevLabel)}
          &nbsp;&nbsp;
          <span class="dot" style="background:#0C6478"></span>${escapeHtml(stats.label)}
        </span>
      </div>
      ${buildComparisonSvgChart(stats)}
      <div class="mix-bar">
        <div style="width:${pctEf}%;background:#1E9E5A"></div>
        <div style="width:${pctMp}%;background:#0FA9B8"></div>
        <div style="width:${pctFiado}%;background:#D14343"></div>
      </div>
      <div class="mix-labels">
        <span><span class="dot" style="background:#1E9E5A"></span>Efectivo ${pctEf}%</span>
        <span><span class="dot" style="background:#0FA9B8"></span>Mercado Pago ${pctMp}%</span>
        <span><span class="dot" style="background:#D14343"></span>Fiado ${pctFiado}%</span>
      </div>
    </div>

    <div class="two-cols">
      <div>
        <div class="section-title"><span>Productos vendidos (bultos)</span></div>
        <table>
          <thead>
            <tr><th>Producto</th><th class="num">Actual</th><th class="num">Ant.</th><th class="num">Var.</th></tr>
          </thead>
          <tbody>${productRows}</tbody>
        </table>
      </div>
      <div>
        <div class="section-title"><span>Rendimiento por repartidor</span></div>
        <table>
          <thead>
            <tr><th>Repartidor</th><th class="num">Vtas</th><th class="num">Bultos</th><th class="num">Cobrado</th><th class="num">Fiado</th><th class="num">Fact.</th></tr>
          </thead>
          <tbody>${driverRows}</tbody>
        </table>
      </div>
    </div>

    <div class="footer-grid">
      <div class="mini-card">
        <div class="kpi-label">Plata en la calle actual</div>
        <div class="kpi-val" style="color:${(stats.deudaCalleActual || 0) > 0 ? "#D14343" : "#1E9E5A"}">${escapeHtml(formatMoneyAr(stats.deudaCalleActual || 0))}</div>
        <div class="kpi-delta">Cobro deuda ant.: ${escapeHtml(formatMoneyAr(stats.deudaCobrada || 0))}</div>
      </div>
      <div class="mini-card">
        <div class="kpi-label">Abonos del mes</div>
        <div class="kpi-val" style="color:#0C6478">${escapeHtml(formatMoneyAr(stats.abonosCobrados || 0))}</div>
        <div class="kpi-delta">${stats.abonosCantidadPagos || 0} pagos · ${stats.abonosBidonesEntregados || 0} bidones</div>
      </div>
      <div class="mini-card">
        <div class="kpi-label">Efectividad y ticket</div>
        <div class="kpi-val">${stats.visitasConVenta || 0} / ${stats.visitasTotales || 0} (${stats.tasaConversion || 0}%)</div>
        <div class="kpi-delta">Ticket promedio: ${escapeHtml(formatMoneyAr(stats.ticketPromedio || 0))}</div>
      </div>
    </div>

    <div class="expenses-box">
      <div class="section-title" style="margin-bottom:2px;"><span>Gastos por categoría</span><span>Total: ${escapeHtml(formatMoneyAr(stats.gastosTotal || 0))}</span></div>
      ${expensesSummary}
    </div>
  </div>
</body>
</html>`;
}
