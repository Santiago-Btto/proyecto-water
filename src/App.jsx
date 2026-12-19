import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Droplet, Truck, Users, Receipt, Plus, Check, X,
  ChevronRight, ChevronLeft, LogOut, CreditCard, Banknote,
  HandCoins, AlertCircle, Search, Edit2, Trash2,
  ArrowLeft, Lock, ClipboardList, CheckCircle2, Circle, BarChart3,
  UserCog, MessageCircle, MapPin, Save, Minus, Settings2,
  Home as HomeIcon, WifiOff, Download, Boxes, CalendarDays,
  TrendingUp, PieChart, Printer, UserPlus, Bell, Flag, CheckCheck
} from "lucide-react";
import {
  collection, doc, onSnapshot, setDoc, deleteDoc, getDoc, getDocs, increment
} from "firebase/firestore";
import {
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { firebaseAuth, firestore, COLLECTION } from "./firebaseConfig";
import {
  applyDeliveryVisitMutation,
  deleteClientGuard,
  deleteClientMutation,
  deleteDeliveryVisitMutation,
  deleteDriverGuard,
  deleteDriverMutation,
  submitVisit,
  totalStreetDebt,
} from "./operationalIntegrity";
import {
  SUBSCRIPTION_CONTAINER_TYPES,
  SUBSCRIPTION_QUOTAS,
  changeSubscriptionPromotion,
  canSelectSubscription,
  clientSubscriptionSummaryView,
  createSubscription,
  deletePromotion,
  deliveryQuotaFeedback,
  formatVisitProductsText,
  getPeriod,
  prepareSubscriptionVisitEdition,
  recordSubscriptionPayment,
  removeClientSubscription,
  renewMonthlySubscriptions,
  resetClientSubscription,
  resolveClientSubscriptionForPeriod,
  splitX20Delivery,
  subscriptionMetrics,
  subscriptionPeriodMetrics,
  subscriptionProductFullLabel,
  subscriptionProductKey,
  subscriptionProductShortLabel,
  subscriptionSummaryFrom,
  subscriptionUsageHistory,
  upsertPromotion,
  validatePromotion,
} from "./dispenserSubscriptions";
import { isDashboardDateInRange } from "./dashboardCalendarFilters";
import {
  MENDOZA_DEPARTMENTS,
  buildGoogleMapsUrl,
  formatClientAddress,
  isMendozaDepartment,
} from "./mendozaDepartments";
import {
  DIAS_REPARTO_DEUDA,
  SIN_DIA_ASIGNADO_LABEL,
  calcularLiquidacionVisitaConDeuda,
  groupClientsWithDebtByRoute,
  summarizeClientsWithDebt,
} from "./clientDebtSummary";
import { chargeableVisitTotal, clientSpecialPriceEntries, isComplimentaryVisit, resolveClientUnitPrice, savedSpecialPrices } from "./specialPricing";
import {
  createInstallmentPlan,
  generateInstallmentExpenses,
  installmentPlanProgress,
} from "./installmentExpenses";
import {
  METODOS_PAGO_GASTO,
  metodoPagoDeGasto,
  obtenerDetalleMedidorDashboard,
  resumenGastosPorMetodoPago,
} from "./dashboardPaymentBreakdowns";
import {
  CLIENTES_POR_BLOQUE,
  clientesVisiblesEnRecorrido,
  siguienteLimiteVisible,
} from "./routeListPagination";
import {
  ordenarClientesPorDia,
  ordenClienteEnDia,
  ubicarClienteEnDia,
} from "./dayRouteOrdering";
import {
  DEFAULT_PRECIOS_ENVASES_ROTOS,
  calcularTotalEnvasesRotos,
  normalizarEnvasesRotos,
  normalizarPreciosEnvasesRotos,
  separarEnvasesRotosDeCliente,
  textoEnvasesRotos,
} from "./brokenContainerCharges";
import {
  agruparClientesPorDiaDeReparto,
  buscarClientesParaRepartidor,
  filtrarYAgruparClientesOtrosDias,
} from "./routeSearch";
import {
  esSesionAutenticada,
  parsearPerfilActivo,
  perfilInicialParaSesion,
  serializarPerfilActivo,
} from "./authAccess";
import { PERSISTENCIA_SESION } from "./authSessionPersistence";
import { APP_VERSION } from "./appVersion";
import {
  ENVASES_FILTRABLES,
  PERIODOS_MOVIMIENTOS_ENVASES,
  movimientosDeEnvases,
} from "./containerMovementHistory";
import {
  ARTICULOS_STOCK,
  calcularStockEnCamionetas,
  calcularStockEnGalpon,
  combinarStockAdminConSalidas,
  stockInventarioDeRepartidor,
  stockInventarioVacio,
} from "./stockInventory";
import {
  calcularResumenBultosVendidos,
  formatearNumeroBultos,
} from "./sodaBulkCalculation";
import {
  buildFullExtraContainersReturn,
  convertExtraContainersToPermanent,
  getPendingExtraContainersAlert,
} from "./containerLoanAlerts";
import {
  buildRemitoPrintableHtml,
  buildRemitoWhatsAppMessage,
  createRemitoFrioCalor,
} from "./remitoFrioCalor";
import { buildClientCalendarReminderUrl } from "./googleCalendarLink";
import {
  buildDriverClientMutation,
  resolveFormDefaultDays,
} from "./driverClientSave";
import {
  buildMonthlyStatsPrintableHtml,
  computeMonthlyStatistics,
  getNewClientsForDate,
  getPreviousMonthPeriod,
} from "./monthlyStatistics";
import {
  CLIENT_ALERT_REASONS,
  applyClientAdminAlertMutation,
  clientAlertReasonLabel,
  getPendingClientAdminAlerts,
  hasActiveClientAlert,
  resolveClientAdminAlertMutation,
} from "./clientAdminAlerts";

/* ============================================================
   TOKENS DE DISEÑO
   ============================================================ */
const C = {
  bg: "#F2F8F9",
  soft: "#F2F8F9",
  surface: "#FFFFFF",
  ink: "#0B2B3C",
  muted: "#5E7A87",
  mutedLight: "#93A9B1",
  primary: "#0C6478",
  primaryDark: "#082C38",
  accent: "#0FA9B8",
  accentSoft: "#DFF4F6",
  success: "#1E9E5A",
  successBg: "#E7F7EE",
  warning: "#C97A17",
  warningBg: "#FBF0DF",
  danger: "#D14343",
  dangerBg: "#FBEAEA",
  border: "#DEE9EB",
};

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DIAS_JS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const PRODUCTOS = [
  {
    key: "b20",
    label: "Bidón 20L",
    corto: "20L",
    retornable: true,
  },
  {
    key: "b12",
    label: "Bidón 12L",
    corto: "12L",
    retornable: true,
  },
  {
    key: "sifon",
    label: "Sifón",
    corto: "Sifón",
    retornable: true,
  },
  {
    key: "jugo",
    label: "Jugo",
    corto: "Jugo",
    retornable: false,
  },
  {
    key: "jugo5",
    label: "Jugo 5L",
    corto: "Jugo 5L",
    retornable: false,
  },
  {
    key: "dispenserNatural",
    label: "Dispenser natural",
    corto: "Dispenser",
    retornable: false,
  },
];
const PRODUCTOS_RETORNABLES = PRODUCTOS.filter((p) => p.retornable);
const CATEGORIAS_GASTO = [
  { key: "combustible", label: "Combustible", tone: "warning" },
  { key: "mantenimiento", label: "Mantenimiento", tone: "danger" },
  { key: "compras", label: "Compras", tone: "accent" },
  { key: "carga", label: "Carga", tone: "accent" },
  { key: "sueldos", label: "Sueldos", tone: "success" },
  { key: "servicios", label: "Servicios", tone: "muted" },
  { key: "seguros", label: "Seguros", tone: "accent" },
  { key: "otros", label: "Otros", tone: "muted" },
];
const DEFAULT_CONFIG = {
  adminPin: "",
  repartidores: [],
  inicioSemana: "domingo",
  gastosEnCuotas: [],

  precios: {
    b20: 0,
    b12: 0,
    sifon: 0,
    jugo: 0,
    jugo5: 0,
    dispenserNatural: 0,
  },

  preciosEnvasesRotos: { ...DEFAULT_PRECIOS_ENVASES_ROTOS },

  stockActivo: false,

  stockTotal: {
    b20: 0,
    b12: 0,
    sifon: 0,
    esqueletos: 0,
  },
};

/* ============================================================
   UTILIDADES
   ============================================================ */
function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function categoriaDeGasto(categoria) {
  return CATEGORIAS_GASTO.find((item) => item.key === categoria) ||
    CATEGORIAS_GASTO.find((item) => item.key === "otros");
}
function hoyISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function diaSemanaHoy() {
  return DIAS_JS[new Date().getDay()];
}
function fechaLegible(iso) {
  try {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  } catch {
    return iso;
  }
}

// Convierte teléfonos argentinos al formato que espera WhatsApp.
//
// Admite, entre otros:
//   +54 9 261 5551234
//   54 9 261 5551234
//   0261 15 5551234
//   261 5551234
//
// WhatsApp necesita solamente números, con código de país,
// sin "+", espacios, guiones, 0 de característica ni "15".
function telefonoAWhatsApp(telefono) {
  if (!telefono) return "";

  let numero = String(telefono).replace(/\D/g, "");
  if (!numero) return "";

  // Prefijo internacional escrito como 0054...
  if (numero.startsWith("00")) {
    numero = numero.slice(2);
  }

  // Si ya viene con código de país Argentina.
  if (numero.startsWith("54")) {
    let resto = numero.slice(2);

    // Caso ya correcto: 549...
    if (resto.startsWith("9")) {
      resto = resto.slice(1).replace(/^0+/, "");
      return "549" + resto;
    }

    resto = resto.replace(/^0+/, "");

    // Formato viejo con 15: buscamos el "15" después
    // de una característica de 2, 3 o 4 dígitos.
    if (resto.length === 12) {
      for (const pos of [2, 3, 4]) {
        if (resto.slice(pos, pos + 2) === "15") {
          resto = resto.slice(0, pos) + resto.slice(pos + 2);
          break;
        }
      }
    }

    return "549" + resto;
  }

  // Número nacional/local.
  numero = numero.replace(/^0+/, "");

  // Formato argentino viejo: característica + 15 + número.
  // Ej.: 261155551234 -> 2615551234.
  if (numero.length === 12) {
    for (const pos of [2, 3, 4]) {
      if (numero.slice(pos, pos + 2) === "15") {
        numero = numero.slice(0, pos) + numero.slice(pos + 2);
        break;
      }
    }
  }

  return "549" + numero;
}

function urlWhatsApp(telefono) {
  const numero = telefonoAWhatsApp(telefono);
  return numero ? `https://wa.me/${numero}` : "";
}

function urlGoogleMaps(direccion, departamento = "") {
  return buildGoogleMapsUrl(direccion, departamento);
}
function diaSemanaDeFecha(iso) {
  try {
    const [y, m, d] = iso.split("-").map(Number);
    return DIAS_JS[new Date(y, m - 1, d).getDay()];
  } catch {
    return "";
  }
}
function proximoSabadoISO(desdeISO = hoyISO()) {
  try {
    const [y, m, d] = desdeISO.split("-").map(Number);
    const fecha = new Date(y, m - 1, d);
    let diasHastaSabado = (6 - fecha.getDay() + 7) % 7;

    // Si hoy ya es sábado, programamos para el sábado siguiente.
    if (diasHastaSabado === 0) diasHastaSabado = 7;

    fecha.setDate(fecha.getDate() + diasHastaSabado);

    return (
      fecha.getFullYear() +
      "-" +
      String(fecha.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(fecha.getDate()).padStart(2, "0")
    );
  } catch {
    return desdeISO;
  }
}
function formatMoney(n) {
  const val = Number(n) || 0;
  try {
    return val.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  } catch {
    return "$" + val.toFixed(0);
  }
}
function resumenPreciosEspeciales(cliente) {
  return clientSpecialPriceEntries(cliente)
    .map(([key, precio]) => {
      const producto = PRODUCTOS.find((item) => item.key === key);
      return `${producto?.label || key}: ${precio === 0 ? "sin cargo" : formatMoney(precio)}`;
    })
    .join(" · ");
}
function clone(o) {
  return JSON.parse(JSON.stringify(o));
}
function totalPedido(items) {
  return items.reduce((s, it) => s + it.cantidad * it.precioUnitario, 0);
}
function envasesVacio() {
  return { b20: 0, b12: 0, sifon: 0, jugo: 0 };
}
function stockVacio() {
  return { b20: 0, b12: 0, sifon: 0 };
}
function stockDeRepartidor(db, repartidorId) {
  const encontrado = (db.stock || []).find((s) => s.id === repartidorId);
  return { ...stockVacio(), ...(encontrado || {}) };
}
function envasesPermanentesDe(cliente) {
  return {
    ...envasesVacio(),
    ...(cliente?.envasesPermanentes || cliente?.envasesPrestados || {}),
  };
}
function envasesExtraDe(cliente) {
  return {
    ...envasesVacio(),
    ...(cliente?.envasesExtra || {}),
  };
}
function envasesTotalesDe(cliente) {
  const permanentes = envasesPermanentesDe(cliente);
  const extras = envasesExtraDe(cliente);
  const total = envasesVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    total[p.key] = (Number(permanentes[p.key]) || 0) + (Number(extras[p.key]) || 0);
  });
  return total;
}
function stockPermanenteClientes(clientes) {
  const resultado = stockVacio();
  clientes.forEach((c) => {
    const permanentes = envasesPermanentesDe(c);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(permanentes[p.key]) || 0;
    });
  });
  return resultado;
}
function stockExtraClientes(clientes) {
  const resultado = stockVacio();
  clientes.forEach((c) => {
    const extras = envasesExtraDe(c);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(extras[p.key]) || 0;
    });
  });
  return resultado;
}
function stockPrestadoClientes(clientes) {
  const permanentes = stockPermanenteClientes(clientes);
  const extras = stockExtraClientes(clientes);
  const resultado = stockVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    resultado[p.key] = permanentes[p.key] + extras[p.key];
  });
  return resultado;
}
function totalEnvasesCliente(cliente) {
  return totalEnvasesPrestados(envasesTotalesDe(cliente));
}
function stockTrabajando(stockRepartidores) {
  const resultado = stockVacio();
  Object.values(stockRepartidores || {}).forEach((stock) => {
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(stock?.[p.key]) || 0;
    });
  });
  return resultado;
}
function totalEnvasesPrestados(ep) {
  if (!ep) return 0;
  return PRODUCTOS.reduce((s, p) => s + (ep[p.key] || 0), 0);
}
function textoEnvasesPrestados(ep) {
  if (!ep) return "";
  return PRODUCTOS.filter((p) => (ep[p.key] || 0) > 0).map((p) => `${ep[p.key]}×${p.corto}`).join(", ");
}
/* delta = entregados - devueltos, solo para tipos retornables (no aplica a "jugo") */
function calcularDeltaEnvases(visita) {
  const delta = {};
  PRODUCTOS_RETORNABLES.forEach((p) => {
    const entregado = (visita.items || []).find((it) => it.tipo === p.key)?.cantidad || 0;
    const devuelto = (visita.retornos && visita.retornos[p.key]) || 0;
    const d = entregado - devuelto;
    if (d !== 0) delta[p.key] = d;
  });
  return delta;
}
function calcularDeltaExtras(visita) {
  // Visitas nuevas: usamos el sistema explícito de extras.
  if (visita.extrasPrestados || visita.extrasRetirados) {
    const delta = {};

    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestados =
        Number(visita.extrasPrestados?.[p.key]) || 0;

      const retirados =
        Number(visita.extrasRetirados?.[p.key]) || 0;

      const d = prestados - retirados;

      if (d !== 0) {
        delta[p.key] = d;
      }
    });

    return delta;
  }

  // Compatibilidad con visitas viejas.
  return calcularDeltaEnvases(visita);
}
function calcularDeltaExtrasCliente(visita) {
  const base = calcularDeltaExtras(visita);
  const delta = { ...base };
  PRODUCTOS_RETORNABLES.forEach((p) => {
    const rotos = Number(visita?.extrasRotos?.[p.key]) || 0;
    if (rotos !== 0) {
      delta[p.key] = (Number(delta[p.key]) || 0) - rotos;
    }
  });
  return delta;
}

function combinarDescuentosPermanentes(visita) {
  const res = envasesVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    res[p.key] =
      (Number(visita?.permanentesRetirados?.[p.key]) || 0) +
      (Number(visita?.permanentesRotos?.[p.key]) || 0);
  });
  return res;
}

function aplicarDeltaEnvases(envasesPrestados, delta, signo = 1) {
  const ep = { ...(envasesPrestados || envasesVacio()) };
  Object.keys(delta).forEach((tipo) => {
    ep[tipo] = Math.max(0, (ep[tipo] || 0) + signo * delta[tipo]);
  });
  return ep;
}
function aplicarRetiroPermanentes(permanentes, retirados, signo = 1) {
  const resultado = {
    ...envasesVacio(),
    ...(permanentes || {}),
  };

  PRODUCTOS_RETORNABLES.forEach((p) => {
    const cantidad = Number(retirados?.[p.key]) || 0;
    resultado[p.key] = Math.max(
      0,
      (Number(resultado[p.key]) || 0) - signo * cantidad
    );
  });

  return resultado;
}

// Movimiento físico de stock de la camioneta.
// Incluye extras prestados/retirados y también permanentes devueltos.
function calcularDeltaStockEnvases(visita) {
  // Formato nuevo.
  if (
    visita.extrasPrestados ||
    visita.extrasRetirados ||
    visita.permanentesRetirados
  ) {
    const delta = {};

    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestados = Number(visita.extrasPrestados?.[p.key]) || 0;
      const extrasRetirados = Number(visita.extrasRetirados?.[p.key]) || 0;
      const permanentesRetirados =
        Number(visita.permanentesRetirados?.[p.key]) || 0;

      const d = prestados - extrasRetirados - permanentesRetirados;
      if (d !== 0) delta[p.key] = d;
    });

    return delta;
  }

  // Compatibilidad con visitas antiguas.
  return calcularDeltaExtras(visita);
}
function textoDevoluciones(v) {
  if (!v.retornos) return "";
  return PRODUCTOS_RETORNABLES
    .filter((p) => (v.retornos[p.key] || 0) > 0)
    .map((p) => `${v.retornos[p.key]}×${p.corto}`)
    .join(", ");
}

function textoExtrasPrestados(v) {
  if (!v?.extrasPrestados) return "";
  return PRODUCTOS_RETORNABLES
    .filter((p) => (Number(v.extrasPrestados[p.key]) || 0) > 0)
    .map((p) => `${Number(v.extrasPrestados[p.key]) || 0}×${p.corto}`)
    .join(", ");
}

function textoExtrasRetirados(v) {
  if (!v?.extrasRetirados) return "";
  return PRODUCTOS_RETORNABLES
    .filter((p) => (Number(v.extrasRetirados[p.key]) || 0) > 0)
    .map((p) => `${Number(v.extrasRetirados[p.key]) || 0}×${p.corto}`)
    .join(", ");
}
function textoPermanentesRetirados(v) {
  if (!v?.permanentesRetirados) return "";
  return PRODUCTOS_RETORNABLES
    .filter((p) => (Number(v.permanentesRetirados[p.key]) || 0) > 0)
    .map(
      (p) =>
        `${Number(v.permanentesRetirados[p.key]) || 0}×${p.corto}`
    )
    .join(", ");
}

function resumenExtrasVisitas(visitas) {
  const prestados = stockVacio();
  const retirados = stockVacio();
  const balance = stockVacio();

  (visitas || []).forEach((v) => {
    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestado = Number(v.extrasPrestados?.[p.key]) || 0;
      const retirado = Number(v.extrasRetirados?.[p.key]) || 0;

      prestados[p.key] += prestado;
      retirados[p.key] += retirado;
      balance[p.key] += prestado - retirado;
    });
  });

  return { prestados, retirados, balance };
}

/* ============================================================
   EXPORTAR DATOS (CSV — se abre bien en Excel/Sheets/Numbers)
   ============================================================ */
function descargarCSV(filename, headers, rows) {
  const escape = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lineas = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))];
  const csv = "\uFEFF" + lineas.join("\r\n"); // BOM: para que Excel muestre bien tildes y "ñ"
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function exportarClientesCSV(db) {
  const headers = ["Nombre", "Dirección", "Departamento", "Teléfono", "Días de visita", "Repartidor", "Deuda acumulada", "Envases permanentes", "Envases extra", "Máquina frío/calor", "Notas"];
  const rows = db.clientes.map((c) => {
    const rep = db.config.repartidores.find((r) => r.id === c.repartidorId);
    return [
      c.nombre, c.direccion, c.departamento || "", c.telefono || "", (c.diasVisita || []).join(" - "),
      rep?.nombre || "", c.deudaAcumulada || 0,
      textoEnvasesPrestados(envasesPermanentesDe(c)) || "Ninguno",
      textoEnvasesPrestados(envasesExtraDe(c)) || "Ninguno",
      c.maquinaFrioCalor ? "Sí" : "No", c.notas || "",
    ];
  });
  descargarCSV(`clientes_${hoyISO()}.csv`, headers, rows);
}
function exportarVisitasCSV(db) {
  const headers = [
    "Fecha",
    "Cliente",
    "Repartidor",
    "Vendió",
    "Productos",
    "Total",
    "Método de pago",
    "Deuda generada",
    "Deuda cobrada",
    "Extras prestados",
    "Extras retirados",
    "Permanentes retirados",
    "Envases rotos",
    "Monto envases rotos",
    "Devoluciones (registro antiguo)",
    "Notas",
  ];

  const metodos = {
    efectivo: "Efectivo",
    mercadopago: "Mercado Pago",
    deuda: "Fiado",
  };

  const rows = db.visitas
    .slice()
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    .map((v) => {
      const cliente = db.clientes.find((c) => c.id === v.clienteId);
      const rep = db.config.repartidores.find((r) => r.id === v.repartidorId);
      const productos = formatVisitProductsText(v, PRODUCTOS, " + ");

      return [
        fechaLegible(v.fecha),
        cliente?.nombre || v.clienteNombre || "Cliente eliminado",
        rep?.nombre || "",
        v.vendio ? "Sí" : "No",
        productos,
        v.total || 0,
        v.vendio ? (metodos[v.metodoPago] || "") : "",
        v.deudaGenerada || 0,
        v.deudaCobrada || 0,
        textoExtrasPrestados(v) || "",
        textoExtrasRetirados(v) || "",
        textoPermanentesRetirados(v) || "",
        textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) || "",
        Number(v.montoEnvasesRotos) || 0,
        !v.extrasPrestados && !v.extrasRetirados && !v.permanentesRetirados
          ? (textoDevoluciones(v) || "")
          : "",
        v.notas || "",
      ];
    });

  descargarCSV(`ventas_${hoyISO()}.csv`, headers, rows);
}

function exportarGastosCSV(db) {
  const headers = ["Fecha", "Concepto", "Categoría", "Medio de pago", "Monto"];
  const rows = db.gastos
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.timestamp || 0) - (b.timestamp || 0))
    .map((g) => [
      fechaLegible(g.fecha),
      g.concepto,
      categoriaDeGasto(g.categoria).label,
      metodoPagoDeGasto(g.metodoPago).label,
      g.monto,
    ]);
  descargarCSV(`gastos_${hoyISO()}.csv`, headers, rows);
}

/* ============================================================
   ALMACENAMIENTO PERSISTENTE (Firebase Firestore)

   Cada cliente, cada visita y cada gasto es su PROPIO documento
   dentro de su colección (repartoAgua_clientes, repartoAgua_visitas,
   repartoAgua_gastos). Esto es clave: si dos repartidores guardan
   una venta al mismo tiempo, cada uno escribe SU documento propio y
   nunca pisa lo que guardó el otro (antes, los tres vivían juntos
   adentro de un array gigante en un solo documento, y el que guardaba
   último borraba lo que había cargado el otro sin que nadie lo notara).

   "config" (precios, repartidores, PIN) sigue siendo un único
   documento, porque solo lo edita el administrador.
   ============================================================ */
function colRef(name) {
  return collection(firestore, `${COLLECTION}_${name}`);
}

/* Movimiento atómico del stock de una camioneta.
   delta positivo = salió de camioneta y quedó con el cliente.
   delta negativo = volvió del cliente a la camioneta. */
async function moverStockRepartidor(repartidorId, delta, signo = 1) {
  const cambios = {};
  PRODUCTOS_RETORNABLES.forEach((p) => {
    const movimiento = Number(delta[p.key]) || 0;
    if (movimiento !== 0) cambios[p.key] = increment(-movimiento * signo);
  });
  if (Object.keys(cambios).length === 0) return true;
  try {
    await setDoc(doc(colRef("stock"), repartidorId), cambios, { merge: true });
    return true;
  } catch (e) {
    console.error("Error actualizando stock del repartidor", repartidorId, e);
    return false;
  }
}
function subscribeCollection(name, onData, onError) {
  return onSnapshot(
    colRef(name),
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => { console.error("Error escuchando", name, err); onError && onError(err); }
  );
}
async function upsertDoc(name, item) {
  try {
    await setDoc(doc(colRef(name), item.id), item);
    return true;
  } catch (e) {
    console.error("Error guardando", name, item.id, e);
    return false;
  }
}
async function removeDoc(name, id) {
  try {
    await deleteDoc(doc(colRef(name), id));
    return true;
  } catch (e) {
    console.error("Error borrando", name, id, e);
    return false;
  }
}
function subscribeConfigDoc(fallback, onData, onError) {
  const ref = doc(firestore, COLLECTION, "config");
  return onSnapshot(
    ref,
    (snap) => onData(snap.exists() ? snap.data().value : fallback),
    (err) => { console.error("Error escuchando config", err); onError && onError(err); }
  );
}
async function setConfigDoc(value) {
  try {
    await setDoc(doc(firestore, COLLECTION, "config"), { value });
    return true;
  } catch (e) {
    console.error("Error guardando config", e);
    return false;
  }
}

/* Compara el array anterior con el nuevo y devuelve solo lo que hay
   que escribir o borrar — así cada mutate() toca únicamente los
   documentos que realmente cambiaron. */
function diffArrayById(prevArr, nextArr) {
  const prevById = new Map(prevArr.map((x) => [x.id, x]));
  const nextById = new Map(nextArr.map((x) => [x.id, x]));
  const upserts = [];
  for (const [id, item] of nextById) {
    const anterior = prevById.get(id);
    if (!anterior || JSON.stringify(anterior) !== JSON.stringify(item)) upserts.push(item);
  }
  const deletes = [...prevById.keys()].filter((id) => !nextById.has(id));
  return { upserts, deletes };
}

/* Migración única desde el formato viejo (un array gigante por
   documento) al nuevo (un documento por registro). Si ya existen datos
   en el formato nuevo, no hace nada. Es segura de dejar en el código. */
async function migrarFormatoViejoSiHaceFalta() {
  try {
    for (const name of ["clientes", "visitas", "gastos"]) {
      const nuevaCol = await getDocs(colRef(name));
      if (!nuevaCol.empty) continue;
      const viejoDoc = await getDoc(doc(firestore, COLLECTION, name));
      if (!viejoDoc.exists()) continue;
      const arrViejo = viejoDoc.data().value || [];
      if (arrViejo.length === 0) continue;
      await Promise.all(arrViejo.map((item) => upsertDoc(name, item)));
    }
  } catch (e) {
    console.error("La migración de datos viejos falló (no crítico):", e);
  }
}

/* Migra una única vez stockRepartidores guardado dentro de config
   al nuevo formato: un documento por repartidor en repartoAgua_stock. */
async function migrarStockViejoSiHaceFalta() {
  try {
    const nuevaCol = await getDocs(colRef("stock"));
    if (!nuevaCol.empty) return;

    const configSnap = await getDoc(doc(firestore, COLLECTION, "config"));
    if (!configSnap.exists()) return;

    const config = configSnap.data().value || {};
    const viejo = config.stockRepartidores;
    if (!viejo || Object.keys(viejo).length === 0) return;

    await Promise.all(
      Object.entries(viejo).map(([repartidorId, stock]) =>
        upsertDoc("stock", {
          id: repartidorId,
          b20: Number(stock?.b20) || 0,
          b12: Number(stock?.b12) || 0,
          sifon: Number(stock?.sifon) || 0,
        })
      )
    );
  } catch (e) {
    console.error("La migración de stock viejo falló (no crítico):", e);
  }
}

/* Migra el antiguo campo envasesPrestados al nuevo modelo.
   Todo valor existente se toma como PERMANENTE, porque hasta ahora
   ese dato solo podía cargarse manualmente desde el administrador. */
async function migrarEnvasesClientesSiHaceFalta() {
  try {
    const snap = await getDocs(colRef("clientes"));
    const pendientes = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter(
      (c) => !c.envasesPermanentes || !c.envasesExtra || c.envasesPrestados
    );

    await Promise.all(
      pendientes.map((c) => {
        const actualizado = {
          ...c,
          envasesPermanentes: envasesPermanentesDe(c),
          envasesExtra: envasesExtraDe(c),
        };
        delete actualizado.envasesPrestados;
        return upsertDoc("clientes", actualizado);
      })
    );
  } catch (e) {
    console.error("La migración de envases de clientes falló (no crítico):", e);
  }
}

/* ============================================================
   PRIMITIVOS DE UI
   ============================================================ */
function Screen({ children }) {
  return (
    <div
      className="app-screen"
      style={{
        margin: "0 auto",
        background: C.bg,
        display: "flex",
        flexDirection: "column",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        color: C.ink,
        position: "relative",
      }}
    >
      {children}
    </div>
  );
}

function TopBar({ title, subtitle, onBack, right, tone = "light" }) {
  const dark = tone === "dark";
  return (
    <div
      style={{
        background: dark ? C.primaryDark : C.surface,
        borderBottom: `1px solid ${dark ? C.primaryDark : C.border}`,
        flexShrink: 0,
      }}
      className="px-4 py-3 flex items-center gap-3"
    >
      {onBack && (
        <button onClick={onBack} className="p-1 -ml-1 rounded-full active:bg-black/5">
          <ArrowLeft size={20} color={dark ? "#fff" : C.ink} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <div
          className="font-extrabold tracking-tight text-lg truncate"
          style={{ color: dark ? "#fff" : C.ink }}
        >
          {title}
        </div>
        {subtitle && (
          <div className="text-xs truncate" style={{ color: dark ? C.accentSoft : C.muted }}>
            {subtitle}
          </div>
        )}
      </div>
      {right}
    </div>
  );
}

function Card({ children, style, className = "", onClick }) {
  return (
    <div
      onClick={onClick}
      className={"rounded-2xl p-4 " + className}
      style={{ background: C.surface, border: `1px solid ${C.border}`, ...style }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant = "primary", size = "md", full, disabled, type = "button", icon: Icon }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl font-semibold active:scale-95 transition disabled:opacity-40 disabled:active:scale-100";
  const sizes = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2.5 text-sm", lg: "px-5 py-3.5 text-base" };
  const styles = {
    primary: { background: C.primary, color: "#fff" },
    accent: { background: C.accent, color: "#fff" },
    ghost: { background: "transparent", color: C.primary, border: `1px solid ${C.border}` },
    danger: { background: C.dangerBg, color: C.danger },
    dark: { background: C.primaryDark, color: "#fff" },
    subtle: { background: C.accentSoft, color: C.primary },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={base + " " + sizes[size] + (full ? " w-full" : "")}
      style={styles[variant]}
    >
      {Icon && <Icon size={size === "lg" ? 18 : 16} />}
      {children}
    </button>
  );
}

function Field({ label, children, hint }) {
  return (
    <div className="mb-3">
      {label && <div className="text-xs font-semibold mb-1" style={{ color: C.muted }}>{label}</div>}
      {children}
      {hint && <div className="text-xs mt-1" style={{ color: C.mutedLight }}>{hint}</div>}
    </div>
  );
}

function Input(props) {
  return (
    <input
      {...props}
      className={"w-full rounded-xl px-3 py-2.5 text-sm outline-none " + (props.className || "")}
      style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink, ...(props.style || {}) }}
    />
  );
}

function Textarea(props) {
  return (
    <textarea
      {...props}
      className="w-full rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
      style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
    />
  );
}

function DayPills({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {DIAS.map((d) => {
        const active = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            onClick={() => onChange(active ? value.filter((x) => x !== d) : [...value, d])}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background: active ? C.primary : C.bg,
              color: active ? "#fff" : C.muted,
              border: `1px solid ${active ? C.primary : C.border}`,
            }}
          >
            {d.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ value, onChange, min = 0 }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold"
        style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
      >
        <Minus size={14} />
      </button>
      <div className="w-8 text-center font-mono font-bold text-sm">{value}</div>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold"
        style={{ background: C.primary, color: "#fff" }}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function Sheet({ title, onClose, children, footer, closeOnBackdrop = true }) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end" style={{ background: "rgba(11,43,60,0.45)" }} onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-t-3xl flex flex-col"
        style={{ background: C.surface, maxHeight: "88%" }}
      >
        <div className="flex items-center justify-between px-4 py-3 flex-shrink-0" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="font-extrabold text-base">{title}</div>
          <button onClick={onClose} className="p-1 rounded-full active:bg-black/5">
            <X size={20} color={C.muted} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="px-4 py-3 flex-shrink-0" style={{ borderTop: `1px solid ${C.border}` }}>{footer}</div>}
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ background: C.accentSoft }}>
        <Icon size={26} color={C.primary} />
      </div>
      <div className="font-bold text-sm mb-1">{title}</div>
      <div className="text-xs mb-4" style={{ color: C.muted }}>{text}</div>
      {action}
    </div>
  );
}

function Badge({ children, tone = "muted" }) {
  const tones = {
    muted: { bg: C.bg, fg: C.muted },
    neutral: { bg: C.bg, fg: C.muted },
    success: { bg: C.successBg, fg: C.success },
    warning: { bg: C.warningBg, fg: C.warning },
    danger: { bg: C.dangerBg, fg: C.danger },
    accent: { bg: C.accentSoft, fg: C.primary },
  };
  const t = tones[tone] || tones.muted;
  return (
    <span className="px-2 py-0.5 rounded-md text-xs font-bold" style={{ background: t.bg, color: t.fg }}>
      {children}
    </span>
  );
}

/* Elemento "medidor de agua" — la firma visual de la app */
function Meter({ label, value, unit, onClick, active = false, hint = "Tocar para ver quiénes" }) {
  const clickable = typeof onClick === "function";
  return (
    <div
      onClick={onClick}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`rounded-2xl p-3 flex-1 ${clickable ? "active:scale-95 transition" : ""}`}
      style={{
        background: C.primaryDark,
        minWidth: 128,
        cursor: clickable ? "pointer" : "default",
        border: active ? `2px solid ${C.accent}` : "2px solid transparent",
        boxShadow: active ? `0 0 0 2px ${C.accentSoft}` : "none",
      }}
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: C.accentSoft, opacity: 0.75 }}>
          {label}
        </div>
        {clickable && (
          <ChevronRight
            size={13}
            color={C.accent}
            style={{
              transform: active ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
          />
        )}
      </div>
      <div className="font-mono font-bold text-lg tabular-nums" style={{ color: "#fff", letterSpacing: "0.02em" }}>
        {value}
        {unit && <span className="text-xs font-semibold ml-1" style={{ color: C.accent }}>{unit}</span>}
      </div>
      {clickable && (
        <div className="text-[10px] mt-1 font-semibold" style={{ color: C.accentSoft, opacity: active ? 1 : 0.65 }}>
          {active ? "Ocultar detalle" : hint}
        </div>
      )}
    </div>
  );
}

function BrandMark({ size = 22, color = C.accent }) {
  return <Droplet size={size} color={color} fill={color} fillOpacity={0.18} strokeWidth={2.2} />;
}

function VersionCornerBadge() {
  return (
    <div className="flex justify-end px-4 pt-3">
      <span
        className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap"
        style={{
          color: C.muted,
          background: C.surface,
          border: `1px solid ${C.border}`,
        }}
      >
        Versión {APP_VERSION}
      </span>
    </div>
  );
}

function pasarExtrasAPermanentesEnDb(db, mutate, clienteId) {
  if (!clienteId) return null;
  const next = clone(db);
  const idx = (next.clientes || []).findIndex((c) => c.id === clienteId);
  if (idx < 0) return null;
  next.clientes[idx] = convertExtraContainersToPermanent(next.clientes[idx]);
  mutate(next);
  return next.clientes[idx];
}

function enviarAlertaAdminClienteEnDb(
  db,
  mutate,
  { clientId, motivo, nota, repartidor }
) {
  const result = applyClientAdminAlertMutation({
    clientes: db.clientes,
    clientId,
    motivo,
    nota,
    repartidorId: repartidor?.id,
    repartidorNombre: repartidor?.nombre,
    fechaISO: hoyISO(),
    timestamp: Date.now(),
  });
  if (result.ok) {
    mutate({ ...db, clientes: result.clientes });
  }
  return result;
}

function resolverAlertaAdminClienteEnDb(db, mutate, clientId) {
  const result = resolveClientAdminAlertMutation({
    clientes: db.clientes,
    clientId,
  });
  if (result.ok) {
    mutate({ ...db, clientes: result.clientes });
  }
  return result;
}

function FirmaCanvas({ onChange }) {
  const canvasRef = useRef(null);
  const dibujandoRef = useRef(false);
  const [firmado, setFirmado] = useState(false);

  function obtenerCoordenadas(e) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    const punto = e.touches && e.touches[0] ? e.touches[0] : e;
    return {
      x: (punto.clientX - rect.left) * scaleX,
      y: (punto.clientY - rect.top) * scaleY,
    };
  }

  function iniciarTrazo(e) {
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { x, y } = obtenerCoordenadas(e);
    dibujandoRef.current = true;
    ctx.strokeStyle = "#082C38";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function moverTrazo(e) {
    if (!dibujandoRef.current) return;
    if (e.cancelable) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { x, y } = obtenerCoordenadas(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!firmado) setFirmado(true);
  }

  function terminarTrazo() {
    if (!dibujandoRef.current) return;
    dibujandoRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && onChange) {
      onChange(canvas.toDataURL("image/png"));
    }
  }

  function limpiarFirma() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setFirmado(false);
    if (onChange) onChange("");
  }

  return (
    <div>
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          border: `1.5px dashed ${C.primary}`,
          background: "#FFFFFF",
          touchAction: "none",
        }}
      >
        <canvas
          ref={canvasRef}
          width={560}
          height={180}
          style={{ width: "100%", height: 140, display: "block", touchAction: "none" }}
          onMouseDown={iniciarTrazo}
          onMouseMove={moverTrazo}
          onMouseUp={terminarTrazo}
          onMouseLeave={terminarTrazo}
          onTouchStart={iniciarTrazo}
          onTouchMove={moverTrazo}
          onTouchEnd={terminarTrazo}
        />
      </div>
      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[10px]" style={{ color: C.muted }}>
          {firmado
            ? "Firma capturada ✓"
            : "Firmá con el dedo o mouse dentro del recuadro"}
        </span>
        {firmado && (
          <button
            type="button"
            onClick={limpiarFirma}
            className="text-xs font-bold"
            style={{ color: C.danger }}
          >
            Borrar firma
          </button>
        )}
      </div>
    </div>
  );
}

function RemitoFrioCalorSheet({
  cliente,
  subscription = null,
  visita = null,
  repartidorNombre = "Agua Lukas",
  cantidadInicialBidones = 0,
  montoInicial = 0,
  onClose,
}) {
  const [detalleEquipo, setDetalleEquipo] = useState(
    "Dispenser Frío/Calor en comodato"
  );
  const [cantidadBidones20L, setCantidadBidones20L] = useState(
    Number(cantidadInicialBidones) ||
      Number(visita?.subscriptionAttribution?.cantidadX20) ||
      0
  );
  const [monto, setMonto] = useState(
    Number(montoInicial) || Number(subscription?.precioMensual) || 0
  );
  const [observaciones, setObservaciones] = useState(visita?.notas || "");
  const [firmaDataUrl, setFirmaDataUrl] = useState("");

  const remito = useMemo(
    () =>
      createRemitoFrioCalor({
        cliente,
        visita,
        subscription,
        repartidorNombre,
        detalleEquipo,
        cantidadBidones20L,
        monto,
        observaciones,
        firmaDataUrl,
        fecha: visita?.fecha || hoyISO(),
      }),
    [
      cliente,
      visita,
      subscription,
      repartidorNombre,
      detalleEquipo,
      cantidadBidones20L,
      monto,
      observaciones,
      firmaDataUrl,
    ]
  );

  function abrirOImprimirRemito() {
    const html = buildRemitoPrintableHtml(remito);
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
    a.download = `${remito.numeroRemito || "remito_frio_calor"}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function enviarPorWhatsApp() {
    const msg = buildRemitoWhatsAppMessage(remito);
    const baseWa = urlWhatsApp(cliente?.telefono);
    const targetUrl = baseWa
      ? `${baseWa}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <Sheet
      title={`Remito Frío/Calor · ${cliente?.nombre || ""}`}
      onClose={onClose}
      closeOnBackdrop={false}
    >
      <Card className="mb-3" style={{ background: C.accentSoft, border: "none" }}>
        <div className="flex items-center justify-between">
          <div className="text-xs font-extrabold" style={{ color: C.primary }}>
            {remito.numeroRemito}
          </div>
          <div className="text-xs font-semibold" style={{ color: C.muted }}>
            {remito.fechaLegible}
          </div>
        </div>
        <div className="text-xs mt-1 font-semibold">{remito.clienteNombre}</div>
        <div className="text-[11px]" style={{ color: C.muted }}>
          {remito.clienteDireccion} · {remito.planNombre}
        </div>
      </Card>

      <Field label="Detalle del equipo / entrega">
        <Input
          value={detalleEquipo}
          onChange={(e) => setDetalleEquipo(e.target.value)}
          placeholder="Dispenser Frío/Calor en comodato"
        />
      </Field>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Bidones 20L entregados">
          <Input
            type="number"
            inputMode="numeric"
            min="0"
            value={cantidadBidones20L}
            onChange={(e) => setCantidadBidones20L(e.target.value)}
          />
        </Field>
        <Field label="Importe ($)">
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
        </Field>
      </div>

      <Field label="Observaciones del remito">
        <Textarea
          rows={2}
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          placeholder="Ej: Equipo instalado en cocina, comodato mensual..."
        />
      </Field>

      <Field label="Firma de conformidad del cliente">
        <FirmaCanvas onChange={setFirmaDataUrl} />
      </Field>

      <div className="flex flex-col gap-2 mt-3">
        <Btn full icon={Download} onClick={abrirOImprimirRemito}>
          Generar / Imprimir Remito (PDF)
        </Btn>
        <Btn
          full
          variant="subtle"
          icon={MessageCircle}
          onClick={enviarPorWhatsApp}
        >
          Enviar remito por WhatsApp
        </Btn>
      </div>
    </Sheet>
  );
}

function AvisoAdminSheet({
  cliente,
  onClose,
  onGuardar,
  onCancelarAviso = null,
}) {
  const alertaExistente = hasActiveClientAlert(cliente) ? cliente.alertaAdmin : null;
  const [motivo, setMotivo] = useState(
    alertaExistente?.motivo || CLIENT_ALERT_REASONS[0].key
  );
  const [nota, setNota] = useState(alertaExistente?.nota || "");
  const [error, setError] = useState("");

  function enviar() {
    const result = onGuardar({ motivo, nota });
    if (result && !result.ok) {
      setError(result.error || "No se pudo guardar el aviso.");
      return;
    }
    onClose();
  }

  function cancelar() {
    if (!onCancelarAviso) return;
    onCancelarAviso();
    onClose();
  }

  return (
    <Sheet
      title={`Aviso al administrador · ${cliente.nombre}`}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Btn full icon={Bell} onClick={enviar}>
            {alertaExistente ? "Actualizar aviso" : "Enviar aviso al administrador"}
          </Btn>
          {alertaExistente && onCancelarAviso && (
            <Btn full variant="ghost" onClick={cancelar}>
              Quitar aviso enviado
            </Btn>
          )}
        </div>
      }
    >
      <div className="text-xs mb-3 leading-relaxed" style={{ color: C.muted }}>
        Usá este aviso interno si notaste algo mal en la ficha del cliente que no
        podés cambiar desde el reparto (por ejemplo, darlo de baja, corregir días,
        abono, precios o envases).
      </div>

      <Field label="¿Qué pasa con este cliente?">
        <div className="flex flex-wrap gap-1.5">
          {CLIENT_ALERT_REASONS.map((r) => {
            const activo = motivo === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  setMotivo(r.key);
                  setError("");
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold"
                style={{
                  background: activo ? C.primary : C.bg,
                  color: activo ? "#fff" : C.ink,
                  border: `1px solid ${activo ? C.primary : C.border}`,
                }}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </Field>

      <Field
        label={
          motivo === "otro"
            ? "Detalle para el administrador"
            : "Nota breve (opcional)"
        }
        hint="El administrador verá este mensaje junto con el nombre del cliente."
      >
        <Textarea
          rows={3}
          value={nota}
          onChange={(e) => {
            setNota(e.target.value);
            setError("");
          }}
          placeholder="Ej.: Se mudó / cliente duplicado / tiene mal el precio del abono…"
        />
      </Field>

      {error && (
        <div className="text-xs font-semibold mt-1" style={{ color: C.danger }}>
          {error}
        </div>
      )}
    </Sheet>
  );
}

/* ============================================================
   PANTALLA: SELECCIÓN DE PERFIL
   ============================================================ */
function ProfileSelect({
  config,
  alertasAdminCount = 0,
  onPickAdmin,
  onPickRepartidor,
  onSignOut,
}) {
  return (
    <Screen>
      <VersionCornerBadge />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-3xl flex items-center justify-center mb-3" style={{ background: C.primaryDark }}>
            <BrandMark size={30} />
          </div>
          <div className="font-extrabold text-2xl tracking-tight">Reparto de Agua</div>
          <div className="text-xs" style={{ color: C.muted }}>Elegí tu perfil para continuar</div>
        </div>

        <button
          onClick={onPickAdmin}
          className="w-full rounded-2xl p-4 flex items-center gap-3 mb-3 active:scale-95 transition"
          style={{ background: C.primaryDark }}
        >
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "rgba(255,255,255,0.12)" }}>
            <UserCog size={20} color="#fff" />
          </div>
          <div className="text-left flex-1">
            <div className="font-bold text-sm" style={{ color: "#fff" }}>Administrador</div>
            <div className="text-xs" style={{ color: C.accentSoft }}>Clientes, precios, gastos y caja</div>
          </div>
          {alertasAdminCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1"
              style={{ background: C.warningBg, color: C.warning }}
            >
              <Bell size={11} />
              {alertasAdminCount}
            </span>
          )}
          <ChevronRight size={18} color={C.accentSoft} />
        </button>

        {config.repartidores.length === 0 ? (
          <Card>
            <div className="text-xs text-center" style={{ color: C.muted }}>
              Todavía no hay repartidores creados. Entrá como Administrador → Ajustes para agregar el primero.
            </div>
          </Card>
        ) : (
          config.repartidores.map((r) => (
            <button
              key={r.id}
              onClick={() => onPickRepartidor(r)}
              className="w-full rounded-2xl p-4 flex items-center gap-3 mb-2 active:scale-95 transition"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: C.accentSoft }}>
                <Truck size={18} color={C.primary} />
              </div>
              <div className="text-left flex-1">
                <div className="font-bold text-sm">{r.nombre}</div>
                <div className="text-xs" style={{ color: C.muted }}>Repartidor</div>
              </div>
              <ChevronRight size={18} color={C.mutedLight} />
            </button>
          ))
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full mt-4 py-2 text-xs font-bold"
          style={{ color: C.muted }}
        >
          Cerrar sesión
        </button>
      </div>
    </Screen>
  );
}

function mensajeDeErrorDeAcceso(error) {
  switch (error?.code) {
    case "auth/invalid-email":
      return "Revisá el correo electrónico.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Correo o contraseña incorrectos.";
    case "auth/too-many-requests":
      return "Hubo muchos intentos. Esperá un momento antes de volver a probar.";
    case "auth/network-request-failed":
      return "Necesitás conexión para iniciar sesión.";
    case "auth/operation-not-allowed":
      return "El acceso por correo todavía no está habilitado en Firebase.";
    default:
      return "No se pudo iniciar sesión. Probá nuevamente.";
  }
}

/* ============================================================
   PANTALLA: ACCESO GENERAL
   ============================================================ */
function LoginGate({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Ingresá el correo y la contraseña.");
      return;
    }

    setCargando(true);
    setError("");
    const resultado = await onLogin(email.trim(), password);
    if (!resultado.ok) setError(resultado.error);
    setCargando(false);
  }

  return (
    <Screen>
      <VersionCornerBadge />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-3xl flex items-center justify-center mb-3" style={{ background: C.primaryDark }}>
            <BrandMark size={30} />
          </div>
          <div className="font-extrabold text-2xl tracking-tight">Reparto de Agua</div>
          <div className="text-xs text-center mt-1" style={{ color: C.muted }}>
            Ingresá con la cuenta del negocio para elegir un perfil.
          </div>
        </div>

        <Card>
          <form onSubmit={submit}>
            <Field label="Correo electrónico">
              <Input
                type="email"
                value={email}
                onChange={(event) => { setEmail(event.target.value); setError(""); }}
                autoComplete="username"
                placeholder="correo@ejemplo.com"
                autoFocus
              />
            </Field>
            <Field label="Contraseña">
              <Input
                type="password"
                value={password}
                onChange={(event) => { setPassword(event.target.value); setError(""); }}
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </Field>
            {error && <div className="text-xs font-semibold mb-3" style={{ color: C.danger }}>{error}</div>}
            <Btn full size="lg" type="submit" disabled={cargando} icon={Lock}>
              {cargando ? "Ingresando…" : "Ingresar"}
            </Btn>
          </form>
        </Card>
      </div>
    </Screen>
  );
}

/* ============================================================
   PANTALLA: PIN ADMINISTRADOR
   ============================================================ */
function AdminGate({ config, onUnlock, onBack, onSetPin }) {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");
  const creating = !config.adminPin;

  function submit() {
    if (creating) {
      if (pin.length < 4) return setError("Usá al menos 4 dígitos.");
      if (pin !== pin2) return setError("Los PIN no coinciden.");
      onSetPin(pin);
    } else {
      if (pin === config.adminPin) onUnlock();
      else setError("PIN incorrecto.");
    }
  }

  return (
    <Screen>
      <TopBar
        title="Administrador"
        onBack={onBack}
        tone="dark"
        right={
          <span
            className="text-[10px] font-semibold mr-1 whitespace-nowrap"
            style={{ color: "#B8CBD1" }}
          >
            Versión {APP_VERSION}
          </span>
        }
      />
      <div className="flex-1 flex flex-col justify-center px-6">
        <div className="flex flex-col items-center mb-6">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ background: C.accentSoft }}>
            <Lock size={24} color={C.primary} />
          </div>
          <div className="font-bold text-sm">{creating ? "Creá un PIN de acceso" : "Ingresá tu PIN"}</div>
          <div className="text-xs text-center mt-1" style={{ color: C.muted }}>
            {creating ? "Vas a usarlo cada vez que entres como administrador." : "Protege la información de tu negocio."}
          </div>
        </div>

        <Field label={creating ? "Nuevo PIN (4 a 6 dígitos)" : "PIN"}>
          <Input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(""); }}
            placeholder="••••"
            autoFocus
          />
        </Field>
        {creating && (
          <Field label="Repetí el PIN">
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin2}
              onChange={(e) => { setPin2(e.target.value.replace(/\D/g, "")); setError(""); }}
              placeholder="••••"
            />
          </Field>
        )}
        {error && <div className="text-xs font-semibold mb-3" style={{ color: C.danger }}>{error}</div>}
        <Btn full size="lg" onClick={submit}>{creating ? "Crear y entrar" : "Entrar"}</Btn>
      </div>
    </Screen>
  );
}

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
              onClick={() => setRemitoTarget({ client, subscription: current, repartidorNombre: rep?.nombre || "Agua Lukas" })}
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

function AvisosRepartidoresCard({
  alertas,
  onVerCliente,
  onResolver,
  defaultOpen = true,
  className = "mb-4",
}) {
  const [abierto, setAbierto] = useState(defaultOpen);
  if (!alertas || alertas.count === 0) return null;

  return (
    <Card
      className={className}
      onClick={() => setAbierto((v) => !v)}
      style={{
        background: C.warningBg,
        border: `1.5px solid ${C.warning}`,
        cursor: "pointer",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: C.warning }}
          >
            <Bell size={17} color="#fff" />
          </div>
          <div className="min-w-0">
            <div
              className="text-[10px] font-extrabold uppercase tracking-wide"
              style={{ color: C.warning }}
            >
              Avisos de repartidores
            </div>
            <div className="text-xs font-bold mt-0.5" style={{ color: C.ink }}>
              {alertas.count === 1
                ? "1 cliente marcado para revisar"
                : `${alertas.count} clientes marcados para revisar`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <Badge tone="warning">
            {alertas.count} {alertas.count === 1 ? "pendiente" : "pendientes"}
          </Badge>
          <ChevronRight
            size={18}
            color={C.warning}
            style={{
              transform: abierto ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
          />
        </div>
      </div>

      {abierto && (
        <div
          className="mt-3 pt-2.5 flex flex-col gap-2"
          onClick={(e) => e.stopPropagation()}
          style={{ borderTop: `1px solid ${C.warning}` }}
        >
          {alertas.items.map(({ cliente, alerta, motivoLabel, repartidorNombre }) => (
            <div
              key={`alerta-admin-${cliente.id}`}
              className="rounded-xl px-3 py-2.5"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs truncate" style={{ color: C.ink }}>
                    {cliente.nombre}
                  </div>
                  {cliente.direccion && (
                    <div className="text-[11px] truncate" style={{ color: C.muted }}>
                      {formatClientAddress(cliente.direccion, cliente.departamento)}
                    </div>
                  )}
                  <div className="text-[10px] mt-0.5" style={{ color: C.muted }}>
                    Avisó {repartidorNombre}
                    {alerta?.creadaEl ? ` · ${fechaLegible(alerta.creadaEl)}` : ""}
                  </div>
                </div>
                <Badge tone="warning">{motivoLabel}</Badge>
              </div>

              {alerta?.nota && (
                <div
                  className="text-xs mt-2 px-2.5 py-1.5 rounded-lg"
                  style={{ background: C.bg, color: C.ink }}
                >
                  {alerta.nota}
                </div>
              )}

              <div className="flex flex-wrap gap-2 mt-2.5">
                {onVerCliente && (
                  <button
                    type="button"
                    onClick={() => onVerCliente(cliente.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    style={{ background: C.primary, color: "#fff" }}
                  >
                    <Edit2 size={12} />
                    <span>Ver / editar cliente</span>
                  </button>
                )}
                {onResolver && (
                  <button
                    type="button"
                    onClick={() => onResolver(cliente.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    style={{
                      background: C.successBg,
                      color: C.success,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <CheckCheck size={13} />
                    <span>Marcar resuelto</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ============================================================
   APP ADMINISTRADOR
   ============================================================ */
function AdminApp({ db, mutate, onLogout, offline }) {
  const [tab, setTab] = useState("inicio");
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
              detalleMedidorActivo.items.map((item) => (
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
              ))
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
          historialVisitas={db.visitas.filter(
            (visit) => visit.clienteId === clienteDeVisitaEditando.id
          )}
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
      businessName: "Agua Lukas",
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

/* ---------- Clientes (admin) ---------- */
function ClienteForm({
  initial,
  defaultDiasVisita = [],
  repartidores,
  clientes = [],
  precios = {},
  onSave,
  onCancel,
  isAdmin,
}) {
  const [f, setF] = useState(() => {
    if (initial) {
      return {
        ...initial,
        envasesPermanentes: envasesPermanentesDe(initial),
        envasesExtra: envasesExtraDe(initial),
        maquinaFrioCalor: initial.maquinaFrioCalor ?? false,
        departamento: isMendozaDepartment(initial.departamento) ? initial.departamento : "",
      };
    }
    return {
      nombre: "", direccion: "", departamento: "", telefono: "", notas: "",
      diasVisita: resolveFormDefaultDays(null, defaultDiasVisita),
      repartidorId: repartidores[0]?.id || "",
      envasesPermanentes: envasesVacio(), envasesExtra: envasesVacio(),
      maquinaFrioCalor: false, deudaAcumulada: 0, orden: "", activo: true,
    };
  });
  const [error, setError] = useState("");
  const [ubicacionesPorDia, setUbicacionesPorDia] = useState({});
  const [mostrarSaldoPendiente, setMostrarSaldoPendiente] =
  useState(() => Number(initial?.deudaAcumulada || 0) > 0);
  const [preciosEspecialesActivos, setPreciosEspecialesActivos] =
    useState(() => clientSpecialPriceEntries(initial).length > 0);
    const [extrasEditadosManualmente, setExtrasEditadosManualmente] =
    useState(false);

  function submit() {
    if (!f.nombre.trim()) return setError("Ingresá el nombre del cliente.");
    if (!f.direccion.trim()) return setError("Ingresá la dirección.");
    if (f.diasVisita.length === 0) return setError("Elegí al menos un día de visita.");
    if (isAdmin && !f.repartidorId) return setError("Asigná un repartidor.");
    if (isAdmin && preciosEspecialesActivos && Object.values(f.preciosEspeciales || {}).some(
      (valor) => valor !== "" && (!Number.isFinite(Number(valor)) || Number(valor) < 0)
    )) return setError("Los precios especiales deben ser $0 o importes positivos.");
    onSave({
      ...f,
      ...(isAdmin && { preciosEspeciales: savedSpecialPrices(f, preciosEspecialesActivos) }),
      _ubicacionesPorDia: f.diasVisita.map((dia) => ({
        dia,
        ubicacion:
          ubicacionesPorDia[dia] || (initial ? "mantener" : "final"),
      })),
      ...(isAdmin && {
        _extrasEditadosManualmente: extrasEditadosManualmente,
      }),
    });
  }

  function clientesParaUbicarEnDia(dia) {
    return ordenarClientesPorDia(
      clientes.filter(
        (cliente) =>
          cliente.repartidorId === f.repartidorId &&
          cliente.id !== initial?.id &&
          (cliente.diasVisita || []).includes(dia)
      ),
      dia
    );
  }

  return (
    <div>
      <Field label="Nombre *"><Input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej: Familia Gómez" /></Field>
      <Field label="Dirección *"><Input value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} placeholder="Calle 123" /></Field>
      <Field label="Departamento (Mendoza)">
        <select
          value={f.departamento}
          onChange={(e) => setF({ ...f, departamento: e.target.value })}
          className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
        >
          <option value="">Sin asignar</option>
          {MENDOZA_DEPARTMENTS.map((departamento) => (
            <option key={departamento} value={departamento}>{departamento}</option>
          ))}
        </select>
      </Field>
      <Field label="Teléfono"><Input value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} placeholder="Ej: 261 555 5555" inputMode="tel" /></Field>
      <Field label="Día(s) de visita *">
        <DayPills
          value={f.diasVisita}
          onChange={(v) => setF({ ...f, diasVisita: v })}
        />
      </Field>
      {f.diasVisita.map((dia) => {
        const clientesDelDia = clientesParaUbicarEnDia(dia);
        const ubicacion =
          ubicacionesPorDia[dia] || (initial ? "mantener" : "final");

        return (
          <Field
            key={dia}
            label={`Ubicación del ${dia}`}
            hint={`Solo aparecen clientes que se visitan los ${dia.toLowerCase()}.`}
          >
            <select
              value={ubicacion}
              onChange={(e) =>
                setUbicacionesPorDia((actuales) => ({
                  ...actuales,
                  [dia]: e.target.value,
                }))
              }
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                color: C.ink,
              }}
            >
              {initial && (
                <option value="mantener">Mantener ubicación actual</option>
              )}
              <option value="final">Al final del recorrido</option>
              {clientesDelDia.map((cliente, indice) => (
                <option key={cliente.id} value={`despues:${cliente.id}`}>
                  Después de {indice + 1} · {cliente.nombre}
                </option>
              ))}
            </select>
          </Field>
        );
      })}
      {isAdmin && (
        <Field label="Repartidor asignado *">
          <select
            value={f.repartidorId}
            onChange={(e) => {
              const repartidorId = e.target.value;
              setF({ ...f, repartidorId });

            }}
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <option value="">Elegir…</option>
            {repartidores.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </Field>
      )}
      {isAdmin && (
        <div className="mb-3">
          <div className="text-xs font-semibold mb-1" style={{ color: C.muted }}>
            ¿Precios especiales?
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={preciosEspecialesActivos}
              onClick={() => setPreciosEspecialesActivos(true)}
              className="flex-1 py-2 rounded-xl font-bold text-sm"
              style={{ background: preciosEspecialesActivos ? C.primary : C.bg, color: preciosEspecialesActivos ? "#fff" : C.muted }}
            >
              Sí
            </button>
            <button
              type="button"
              aria-pressed={!preciosEspecialesActivos}
              onClick={() => setPreciosEspecialesActivos(false)}
              className="flex-1 py-2 rounded-xl font-bold text-sm"
              style={{ background: !preciosEspecialesActivos ? C.primary : C.bg, color: !preciosEspecialesActivos ? "#fff" : C.muted }}
            >
              No
            </button>
            </div>
          {preciosEspecialesActivos && (
            <Card className="mt-2" style={{ background: C.accentSoft }}>
              <div className="text-xs mb-3" style={{ color: C.muted }}>
                Dejá vacío para cobrar el precio normal. Escribí 0 si se entrega gratis. Solo cambia las próximas visitas.
              </div>
              <div className="flex flex-col gap-3">
                {PRODUCTOS.map((producto) => (
                  <div key={producto.key} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{producto.label}</div>
                      <div className="text-[10px]" style={{ color: C.muted }}>
                        Normal: {formatMoney(precios[producto.key])}
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      aria-label={`Precio especial de ${producto.label}`}
                      value={f.preciosEspeciales?.[producto.key] ?? ""}
                      onChange={(e) => {
                        const valor = e.target.value;
                        setF((actual) => {
                          const preciosEspeciales = { ...(actual.preciosEspeciales || {}) };
                          if (valor === "") delete preciosEspeciales[producto.key];
                          else preciosEspeciales[producto.key] = valor;
                          return { ...actual, preciosEspeciales };
                        });
                      }}
                      placeholder="Normal"
                      className="w-24 rounded-xl px-2 py-2 text-sm text-right outline-none"
                      style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
      <Field label="¿Tiene máquina de frío/calor?">
        <div className="flex gap-2">
          <button type="button" onClick={() => setF({ ...f, maquinaFrioCalor: true })} className="flex-1 py-2 rounded-xl font-bold text-sm" style={{ background: f.maquinaFrioCalor ? C.primary : C.bg, color: f.maquinaFrioCalor ? "#fff" : C.muted }}>Sí</button>
          <button type="button" onClick={() => setF({ ...f, maquinaFrioCalor: false })} className="flex-1 py-2 rounded-xl font-bold text-sm" style={{ background: !f.maquinaFrioCalor ? C.primary : C.bg, color: !f.maquinaFrioCalor ? "#fff" : C.muted }}>No</button>
        </div>
      </Field>

{isAdmin && (
  <div className="mb-3">
    <button
      type="button"
      onClick={() =>
        setMostrarSaldoPendiente(!mostrarSaldoPendiente)
      }
      className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
      style={{
        background:
          Number(f.deudaAcumulada || 0) > 0
            ? C.dangerBg
            : C.surface,
        border: `1px solid ${
          Number(f.deudaAcumulada || 0) > 0
            ? C.danger
            : C.border
        }`,
      }}
    >
      <div className="text-left">
        <div
          className="text-xs font-bold"
          style={{
            color:
              Number(f.deudaAcumulada || 0) > 0
                ? C.danger
                : C.ink,
          }}
        >
          Saldo antes de esta visita
        </div>

        <div
          className="text-[10px]"
          style={{ color: C.muted }}
        >
          {Number(f.deudaAcumulada || 0) > 0
            ? formatMoney(f.deudaAcumulada)
            : "Sin deuda registrada"}
        </div>
      </div>

      <ChevronRight
        size={17}
        color={
          Number(f.deudaAcumulada || 0) > 0
            ? C.danger
            : C.muted
        }
        style={{
          transform: mostrarSaldoPendiente
            ? "rotate(90deg)"
            : "rotate(0deg)",
          transition: "transform 0.2s",
        }}
      />
    </button>

    {mostrarSaldoPendiente && (
      <Card
        className="mt-1"
        style={{
          background: C.dangerBg,
          border: "none",
          borderTopLeftRadius: 0,
          borderTopRightRadius: 0,
        }}
      >
        <Field
          label="Saldo pendiente actual"
          hint="Usá este campo para cargar una deuda anterior o corregir manualmente el saldo del cliente."
        >
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            value={f.deudaAcumulada || ""}
            onChange={(e) =>
              setF({
                ...f,
                deudaAcumulada: Math.max(
                  0,
                  Number(e.target.value) || 0
                ),
              })
            }
            placeholder="0"
          />
        </Field>

        {Number(f.deudaAcumulada || 0) > 0 && (
          <div
            className="rounded-xl px-3 py-2"
            style={{ background: "#fff" }}
          >
            <div
              className="text-[10px] font-bold uppercase"
              style={{ color: C.danger }}
            >
              Saldo que verá el repartidor
            </div>

            <div
              className="font-mono font-extrabold text-lg"
              style={{ color: C.danger }}
            >
              {formatMoney(f.deudaAcumulada)}
            </div>
          </div>
        )}
      </Card>
    )}
  </div>
)}

      {isAdmin && (
        <>
          <Field label="Envases permanentes" hint="Stock fijo asignado al cliente. Solo el administrador puede modificarlo.">
            <div className="flex flex-col gap-2">
              {PRODUCTOS_RETORNABLES.map((p) => (
                <div key={p.key} className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{p.label}</span>
                  <Stepper value={f.envasesPermanentes[p.key] || 0} onChange={(v) => setF({ ...f, envasesPermanentes: { ...f.envasesPermanentes, [p.key]: v } })} />
                </div>
              ))}
            </div>
          </Field>
          <Field
  label="Envases extra"
  hint="Envases adicionales que actualmente tiene el cliente. El administrador puede corregirlos manualmente."
>
  <Card
    style={{
      background: C.warningBg,
      border: "none",
    }}
  >
    <div className="flex flex-col gap-2">
      {PRODUCTOS_RETORNABLES.map((p) => (
        <div
          key={p.key}
          className="flex items-center justify-between"
        >
          <div>
            <div className="text-xs font-semibold">
              {p.label}
            </div>

            <div
              className="text-[10px]"
              style={{ color: C.muted }}
            >
              Extra actual
            </div>
          </div>

          <Stepper
            value={
              Number(f.envasesExtra?.[p.key]) || 0
            }
            onChange={(v) => {
              setExtrasEditadosManualmente(true);

              setF((prev) => ({
                ...prev,
                envasesExtra: {
                  ...envasesExtraDe(prev),
                  [p.key]: v,
                },
              }));
            }}
          />
        </div>
      ))}
    </div>
  </Card>
</Field>
        </>
      )}
      {!isAdmin && totalEnvasesPrestados(f.envasesPermanentes) > 0 && (
        <Card style={{ background: C.accentSoft, border: "none" }} className="mb-3">
          <div className="text-xs font-bold" style={{ color: C.primary }}>Envases permanentes</div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>{textoEnvasesPrestados(f.envasesPermanentes)}</div>
        </Card>
      )}
      {!isAdmin && totalEnvasesPrestados(f.envasesExtra) > 0 && (
        <Card style={{ background: C.warningBg, border: "none" }} className="mb-3">
          <div className="text-xs font-bold" style={{ color: C.warning }}>Envases extra</div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>{textoEnvasesPrestados(f.envasesExtra)}</div>
        </Card>
      )}
      <Field label="Dato extra / notas"><Textarea rows={2} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Ej: dejar en portón, perro suelto, etc." /></Field>
      {error && <div className="text-xs font-semibold mb-2" style={{ color: C.danger }}>{error}</div>}
      <div className="flex gap-2 mt-2">
        <Btn variant="ghost" onClick={onCancel} full>Cancelar</Btn>
        <Btn onClick={submit} full icon={Save}>Guardar</Btn>
      </div>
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
  const [mostrarDeudores, setMostrarDeudores] = useState(false);
  const [filtroDeudaRepartidor, setFiltroDeudaRepartidor] = useState("todos");
  const [filtroDeudaDia, setFiltroDeudaDia] = useState("todos");
  const [mostrarEspeciales, setMostrarEspeciales] = useState(false);
  const [diasAbiertos, setDiasAbiertos] = useState(
    () => new Set([diaSemanaHoy()])
  );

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

                    {grupo.clientes.map((cliente) => (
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
                        </div>
                        <div className="font-mono font-extrabold text-sm flex-shrink-0" style={{ color: C.danger }}>
                          {formatMoney(cliente.deudaAcumulada)}
                        </div>
                      </button>
                    ))}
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

      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-semibold mr-1" style={{ color: C.muted }}>
          Ordenar por:
        </span>

        <button
          type="button"
          onClick={() => setOrdenLista("nombre")}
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
                    {clientes.map((c) => {
                      const rep = db.config.repartidores.find(
                        (r) => r.id === c.repartidorId
                      );
                      const ordenDelDia = ordenClienteEnDia(c, dia);

                      return (
                        <Card key={`${dia}-${c.id}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div
                              className="min-w-0 flex-1"
                              onClick={() => setDetalleId(c.id)}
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

/* ---------- Historial de compras de un cliente (admin) ---------- */
const NOMBRES_MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

function ClienteHistorial({
  cliente,
  db,
  onBack,
  onEditar,
  isAdmin = false,
  onEliminar = null,
  onResolverAlerta = null,
  onEnviarAlertaAdmin = null,
  onCancelarAlertaAdmin = null,
}) {
  const [mostrarRemitoFC, setMostrarRemitoFC] = useState(false);
  const [mostrarAvisoAdmin, setMostrarAvisoAdmin] = useState(false);
  const alertaActiva = hasActiveClientAlert(cliente) ? cliente.alertaAdmin : null;
  const alertaExtras = getPendingExtraContainersAlert(
    cliente,
    PRODUCTOS_RETORNABLES
  );
  const rep = (db.config?.repartidores || []).find(
    (r) => r.id === cliente.repartidorId
  );
  const currentSubscription = resolveClientSubscriptionForPeriod({
    client: cliente,
    subscriptions: db.subscriptions || [],
    period: getPeriod(),
  });

  const visitas = db.visitas
    .filter((v) => v.clienteId === cliente.id)
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  const grupos = {};
  visitas.forEach((v) => {
    const mes = v.fecha.slice(0, 7);
    if (!grupos[mes]) grupos[mes] = [];
    grupos[mes].push(v);
  });
  const meses = Object.keys(grupos).sort().reverse();

  function nombreMes(mesKey) {
    const [y, m] = mesKey.split("-");
    return `${NOMBRES_MES[Number(m) - 1]} ${y}`;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="text-xs font-bold flex items-center gap-1" style={{ color: C.primary }}><ArrowLeft size={14} /> Volver a clientes</button>
        <Btn size="sm" variant="ghost" icon={Edit2} onClick={onEditar}>Editar</Btn>
      </div>

      <Card className="mb-4">
        <div className="font-extrabold text-base">{cliente.nombre}</div>

        <div className="flex flex-wrap gap-2 mt-1.5">
          {cliente.direccion && (
            <a
              href={urlGoogleMaps(cliente.direccion, cliente.departamento)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: C.accentSoft, color: C.primary }}
            >
              <MapPin size={13} />
              <span>{formatClientAddress(cliente.direccion, cliente.departamento)}</span>
            </a>
          )}

          {cliente.telefono && (
            <a
              href={urlWhatsApp(cliente.telefono)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
              style={{ background: C.successBg, color: C.success }}
            >
              <MessageCircle size={13} />
              <span>WhatsApp · {cliente.telefono}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setMostrarRemitoFC(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: C.accentSoft, color: C.primary }}
          >
            <ClipboardList size={13} />
            <span>Remito y Firma F/C</span>
          </button>

          <a
            href={buildClientCalendarReminderUrl({
              cliente,
              fechaISO: hoyISO(),
              motivo: "Reparto de agua",
            })}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: C.bg, color: C.primary, border: `1px solid ${C.border}` }}
          >
            <CalendarDays size={13} />
            <span>Agendar en Google Calendar</span>
          </a>

          {!isAdmin && onEnviarAlertaAdmin && (
            <button
              type="button"
              onClick={() => setMostrarAvisoAdmin(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"
              style={
                alertaActiva
                  ? {
                      background: C.warningBg,
                      color: C.warning,
                      border: `1px solid ${C.border}`,
                    }
                  : {
                      background: C.bg,
                      color: C.muted,
                      border: `1px solid ${C.border}`,
                    }
              }
              title="Dejar un aviso interno para el administrador"
            >
              <Flag size={12} />
              <span>{alertaActiva ? "Aviso enviado" : "Avisar a admin"}</span>
            </button>
          )}
        </div>

        {alertaActiva && (
          <div
            className="rounded-xl px-3 py-2.5 mt-2.5"
            style={{
              background: C.warningBg,
              border: `1px solid ${C.warning}`,
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                style={{ color: C.warning }}
              >
                <Flag size={12} />
                <span>
                  Aviso interno:{" "}
                  {clientAlertReasonLabel(
                    alertaActiva.motivo,
                    alertaActiva.motivoLabel
                  )}
                </span>
              </div>
              <span className="text-[10px]" style={{ color: C.muted }}>
                {alertaActiva.repartidorNombre || "Repartidor"}
                {alertaActiva.creadaEl ? ` · ${fechaLegible(alertaActiva.creadaEl)}` : ""}
              </span>
            </div>

            {alertaActiva.nota && (
              <div className="text-xs mt-1.5" style={{ color: C.ink }}>
                {alertaActiva.nota}
              </div>
            )}

            {isAdmin ? (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {onEditar && (
                  <button
                    type="button"
                    onClick={onEditar}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    style={{ background: C.primary, color: "#fff" }}
                  >
                    <Edit2 size={12} />
                    <span>Editar cliente</span>
                  </button>
                )}
                {onEliminar && (
                  <button
                    type="button"
                    onClick={onEliminar}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    style={{ background: C.dangerBg, color: C.danger, border: `1px solid ${C.danger}` }}
                  >
                    <Trash2 size={12} />
                    <span>Eliminar</span>
                  </button>
                )}
                {onResolverAlerta && (
                  <button
                    type="button"
                    onClick={onResolverAlerta}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    style={{ background: C.successBg, color: C.success, border: `1px solid ${C.border}` }}
                  >
                    <CheckCheck size={13} />
                    <span>Marcar resuelto</span>
                  </button>
                )}
              </div>
            ) : (
              onEnviarAlertaAdmin && (
                <div className="flex flex-wrap gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => setMostrarAvisoAdmin(true)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                    style={{ background: C.surface, color: C.ink, border: `1px solid ${C.border}` }}
                  >
                    Editar aviso
                  </button>
                  {onCancelarAlertaAdmin && (
                    <button
                      type="button"
                      onClick={onCancelarAlertaAdmin}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                      style={{ background: C.surface, color: C.muted, border: `1px solid ${C.border}` }}
                    >
                      Quitar aviso
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {alertaExtras.hasPendingExtras && (
          <div
            className="rounded-xl px-3 py-2 mt-2 text-xs font-bold"
            style={{
              background: C.warningBg,
              border: `1px solid ${C.warning}`,
              color: C.warning,
            }}
          >
            ⚠️ Envase prestado pendiente: {alertaExtras.summaryText} · Seguirá
            alertando en próximas visitas hasta ser devuelto o pasar a
            permanente.
          </div>
        )}

        {cliente.deudaAcumulada > 0 && (
          <div
            className="rounded-xl px-3 py-2 mt-2"
            style={{
              background: C.dangerBg,
              border: `1px solid ${C.danger}`,
            }}
          >
            <div
              className="text-[10px] font-extrabold uppercase tracking-wide"
              style={{ color: C.danger }}
            >
              Saldo pendiente
            </div>

            <div
              className="font-mono font-extrabold text-base"
              style={{ color: C.danger }}
            >
              {formatMoney(cliente.deudaAcumulada)}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {cliente.diasVisita.map((d) => <Badge key={d} tone="accent">{d.slice(0, 3)}</Badge>)}
          {totalEnvasesPrestados(envasesPermanentesDe(cliente)) > 0 && <Badge tone="accent">Permanentes: {textoEnvasesPrestados(envasesPermanentesDe(cliente))}</Badge>}
          {totalEnvasesPrestados(envasesExtraDe(cliente)) > 0 && <Badge tone="warning">Extra: {textoEnvasesPrestados(envasesExtraDe(cliente))}</Badge>}
          {cliente.maquinaFrioCalor && <Badge tone="accent">Máquina F/C</Badge>}
          {clientSpecialPriceEntries(cliente).length > 0 && (
            <Badge tone="accent">Precios especiales: {resumenPreciosEspeciales(cliente)}</Badge>
          )}
        </div>
      </Card>

      {meses.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Sin compras registradas" text="Todavía no hay historial para este cliente." />
      ) : (
        meses.map((mes) => {
          const items = grupos[mes];
          const facturado = items.reduce((s, v) => s + (v.total || 0), 0);
          const efectivo = items.reduce((s, v) => s + (v.pagos?.efectivo || 0), 0);
          const mp = items.reduce((s, v) => s + (v.pagos?.mercadopago || 0), 0);
          const fiado = items.reduce((s, v) => s + (v.deudaGenerada || 0), 0);
          return (
            <div key={mes} className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: C.muted }}>{nombreMes(mes)}</div>
                <div className="font-mono text-xs font-bold">{formatMoney(facturado)}</div>
              </div>
              {(efectivo > 0 || mp > 0 || fiado > 0) && (
                <div className="flex gap-1.5 mb-2 flex-wrap">
                  {efectivo > 0 && <Badge tone="success">Efectivo {formatMoney(efectivo)}</Badge>}
                  {mp > 0 && <Badge tone="accent">MP {formatMoney(mp)}</Badge>}
                  {fiado > 0 && <Badge tone="danger">Fiado {formatMoney(fiado)}</Badge>}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {items.map((v) => (
                  <Card key={v.id}>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold" style={{ color: C.muted }}>{fechaLegible(v.fecha)}</div>
                      {v.vendio ? (
                        <Badge tone="success">
                          {isComplimentaryVisit(v)
                            ? "Sin cargo"
                            : Number(v.total) === 0 &&
                              Number(v.subscriptionAttribution?.cantidadX20) > 0
                            ? "Abono"
                            : formatMoney(v.total)}
                        </Badge>
                      ) : (
                        <Badge tone="muted">No vendió</Badge>
                      )}
                    </div>
                    {v.vendio && (
                      <div className="text-xs mt-1">
                        {formatVisitProductsText(v, PRODUCTOS) ||
                          (textoEnvasesRotos(v, PRODUCTOS_RETORNABLES)
                            ? "Cobro envase roto / perdido"
                            : "")}
                        {v.metodoPago && <> · {({ efectivo: "Efectivo", mercadopago: "Mercado Pago", deuda: "Fiado" })[v.metodoPago]}</>}
                      </div>
                    )}
                    {v.deudaCobrada > 0 && <div className="text-xs mt-0.5" style={{ color: C.success }}>Cobró deuda vieja: {formatMoney(v.deudaCobrada)}</div>}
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
                    {v.notas && <div className="text-xs mt-0.5 italic" style={{ color: C.mutedLight }}>{v.notas}</div>}
                  </Card>
                ))}
              </div>
            </div>
          );
        })
      )}
      {mostrarRemitoFC && (
        <RemitoFrioCalorSheet
          cliente={cliente}
          subscription={currentSubscription}
          repartidorNombre={rep?.nombre || "Agua Lukas"}
          onClose={() => setMostrarRemitoFC(false)}
        />
      )}

      {mostrarAvisoAdmin && onEnviarAlertaAdmin && (
        <AvisoAdminSheet
          cliente={cliente}
          onClose={() => setMostrarAvisoAdmin(false)}
          onGuardar={({ motivo, nota }) => onEnviarAlertaAdmin({ motivo, nota })}
          onCancelarAviso={onCancelarAlertaAdmin}
        />
      )}
    </div>
  );
}

/* ---------- Recorridos + historial (admin) ---------- */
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

/* ============================================================
   APP REPARTIDOR
   ============================================================ */
function guardarClienteDeRepartidor({ db, mutate, repartidorId, formData }) {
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

function RepartidorApp({ db, mutate, repartidor, onLogout, offline }) {
  const [vista, setVista] = useState("inicio"); // inicio | clientes | recorrido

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
  const [mostrarDeudores, setMostrarDeudores] = useState(false);
  const [filtroDeudaDia, setFiltroDeudaDia] = useState("todos");
  const [diasAbiertos, setDiasAbiertos] = useState(
    () => new Set([diaSemanaHoy()])
  );
  const [clientePedidoHoy, setClientePedidoHoy] = useState(null);
  const [visitaEditandoHoy, setVisitaEditandoHoy] = useState(null);

  const hoy = diaSemanaHoy();
  const fechaHoy = hoyISO();

  function toggleDia(dia) {
    setDiasAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(dia)) siguiente.delete(dia);
      else siguiente.add(dia);
      return siguiente;
    });
  }

  // Base completa de clientes de este repartidor.
  const clientesDelRepartidor = useMemo(
    () => db.clientes.filter((c) => c.repartidorId === repartidor.id),
    [db.clientes, repartidor.id]
  );

  // Visitas de hoy para saber si ya tiene pedido cargado hoy.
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
        (acc, c) => acc + (Math.max(0, Number(c.deudaAcumulada) || 0)),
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

  function renderTarjetaClienteRepartidor(c, diaGrupo = null) {
    const visitaHoy = visitaHoyPorCliente.get(c.id);
    const yaVisitadoHoy = !!visitaHoy;
    const ordenDelDia = diaGrupo ? ordenClienteEnDia(c, diaGrupo) : Infinity;
    const alertaExtras = getPendingExtraContainersAlert(
      c,
      PRODUCTOS_RETORNABLES
    );

    return (
      <Card
        key={`${diaGrupo || "sin-dia"}-${c.id}`}
        onClick={() => setDetalleId(c.id)}
        style={{ cursor: "pointer" }}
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

            {alertaExtras.hasPendingExtras && (
              <div
                className="rounded-xl px-2.5 py-1.5 mt-2 text-[11px] font-bold"
                style={{
                  background: C.warningBg,
                  border: `1px solid ${C.warning}`,
                  color: C.warning,
                }}
              >
                ⚠️ Envase prestado pendiente: {alertaExtras.summaryText} ·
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
                <div
                  className="text-[10px] font-extrabold uppercase tracking-wide"
                  style={{ color: C.danger }}
                >
                  Saldo pendiente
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
          </div>

          <ChevronRight size={18} color={C.mutedLight} />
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

                  {grupo.clientes.map((c) => (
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
                              style={{ background: C.primaryDark, color: "#fff" }}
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
                  ))}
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
                    {clientesDia.map((c) =>
                      renderTarjetaClienteRepartidor(c, dia)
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
          historialVisitas={db.visitas.filter(
            (v) => v.clienteId === clienteParaVisitaSheet.id
          )}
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
  const [limitesVisibles, setLimitesVisibles] = useState({
    pendientes: CLIENTES_POR_BLOQUE,
    pendientesAnteriores: CLIENTES_POR_BLOQUE,
    citasSabado: CLIENTES_POR_BLOQUE,
    volverMasTarde: CLIENTES_POR_BLOQUE,
    diasAnteriores: CLIENTES_POR_BLOQUE,
    visitados: CLIENTES_POR_BLOQUE,
  });
  // Clientes asignados a otros días de la semana (ej. Viernes cuando hoy es Lunes).
  // Si no hay clientes del día de hoy, empieza abierto automáticamente.
  const [mostrarDiasAnteriores, setMostrarDiasAnteriores] = useState(
    () => (clientes || []).length === 0
  );
  const [diaFiltroOtrosDias, setDiaFiltroOtrosDias] = useState("todos");
  const [buscaOtrosDias, setBuscaOtrosDias] = useState("");
  const [sheetNuevoCliente, setSheetNuevoCliente] = useState(false);
  const [avisoClienteAgregado, setAvisoClienteAgregado] = useState("");
  const diaActual = diaSemanaHoy();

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
                            No corresponde al recorrido de hoy. Podés agregarle
                            un pedido extraordinario acá mismo.
                          </div>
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
                            </Badge>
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
          <div
            className="text-xs font-bold uppercase tracking-wide mb-2"
            style={{ color: C.muted }}
          >
            Pendientes ({pendientes.length})
          </div>
          <div className="flex flex-col gap-2 mb-4">
            {pendientesVisibles.map((c) => (
              <ClienteVisitaCard
                key={c.id}
                cliente={c}
                onClick={() => abrirNuevaVisita(c)}
              />
            ))}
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

                                    {Number(c.deudaAcumulada) > 0 && (
                                      <div className="mt-1">
                                        <Badge tone="danger">
                                          Debe{" "}
                                          {formatMoney(c.deudaAcumulada)}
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
          historialVisitas={db.visitas.filter(
            (v) => v.clienteId === clienteParaSheet.id
          )}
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

function MostrarMasClientes({ mostrados, total, onClick }) {
  const restantes = Math.max(0, total - mostrados);

  if (restantes === 0) return null;

  const cantidadAMostrar = Math.min(CLIENTES_POR_BLOQUE, restantes);

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full mb-4 rounded-xl px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-2"
      style={{
        color: C.primary,
        background: C.accentSoft,
        border: `1px solid ${C.border}`,
      }}
    >
      <Plus size={15} />
      Mostrar {cantidadAMostrar} cliente
      {cantidadAMostrar !== 1 ? "s" : ""} más
      <span style={{ color: C.muted }}>
        ({restantes} restante{restantes !== 1 ? "s" : ""})
      </span>
    </button>
  );
}

function ClienteVisitaCard({
  cliente,
  diaOrden = diaSemanaHoy(),
  hecho,
  noVendido,
  volverMasTarde = false,
  pendienteAnterior = false,
  pendienteDesde = null,
  citaSabado = false,
  visita,
  onClick,
}) {
  const permanentes = envasesPermanentesDe(cliente);
  const extras = envasesExtraDe(cliente);
  const tieneAbonoActivo = !!cliente.subscriptionSummary?.subscriptionId;
  const alertaExtras = getPendingExtraContainersAlert(
    cliente,
    PRODUCTOS_RETORNABLES
  );

  const ordenDelDia = ordenClienteEnDia(cliente, diaOrden);
  const tieneOrden = Number.isFinite(ordenDelDia);

  return (
    <Card
      onClick={onClick}
      style={{
        opacity: hecho ? 0.8 : 1,
        cursor: "pointer",
      }}
    >
      <div className="flex items-start gap-2">
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 font-extrabold text-xs"
          style={{
            background: hecho
              ? C.successBg
              : noVendido || pendienteAnterior
              ? C.warningBg
              : C.accentSoft,
            color: hecho
              ? C.success
              : noVendido || pendienteAnterior
              ? C.warning
              : C.primary,
          }}
        >
          {tieneOrden ? (
            ordenDelDia
          ) : hecho ? (
            <Check size={15} />
          ) : (
            <Circle size={15} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="font-bold text-sm">{cliente.nombre}</div>

            {pendienteAnterior && (
              <Badge tone="warning">Pendiente anterior</Badge>
            )}

            {citaSabado && (
              <Badge tone="warning">Volver sábado</Badge>
            )}

            {hecho && <Badge tone="success">Vendido</Badge>}

            {noVendido && (
              <Badge tone="warning">
                {volverMasTarde ? "Volver más tarde" : "No se vendió"}
              </Badge>
            )}
          </div>

          <a
            href={urlGoogleMaps(cliente.direccion, cliente.departamento)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-xs flex items-center gap-1 w-fit"
            style={{ color: C.primary }}
          >
            <MapPin size={12} />
            <span>{formatClientAddress(cliente.direccion, cliente.departamento)}</span>
          </a>

          {alertaExtras.hasPendingExtras && (
            <div
              className="rounded-xl px-2.5 py-1.5 mt-2 text-[11px] font-bold"
              style={{
                background: C.warningBg,
                border: `1px solid ${C.warning}`,
                color: C.warning,
              }}
            >
              ⚠️ Envase prestado pendiente: {alertaExtras.summaryText} ·
              Reclamar devolución o pasar a permanente
            </div>
          )}

          {cliente.deudaAcumulada > 0 && (
            <div
              className="rounded-xl px-3 py-2 mt-2"
              style={{
                background: C.dangerBg,
                border: `1px solid ${C.danger}`,
              }}
            >
              <div
                className="text-[10px] font-extrabold uppercase tracking-wide"
                style={{ color: C.danger }}
              >
                Saldo pendiente
              </div>

              <div
                className="font-mono font-extrabold text-base"
                style={{ color: C.danger }}
              >
                {formatMoney(cliente.deudaAcumulada)}
              </div>
            </div>
          )}

          {pendienteAnterior && pendienteDesde && (
            <div
              className="text-xs font-semibold mt-1"
              style={{ color: C.warning }}
            >
              Pendiente desde: {diaSemanaDeFecha(pendienteDesde)}{" "}
              {fechaLegible(pendienteDesde)}
            </div>
          )}

          {noVendido && visita?.notas && !volverMasTarde && (
            <div
              className="text-xs font-semibold mt-1"
              style={{ color: C.warning }}
            >
              {visita.notas}
            </div>
          )}

          <div className="flex flex-wrap gap-1 mt-1">
            {totalEnvasesPrestados(permanentes) > 0 && (
              <Badge tone="accent">
                Permanentes: {textoEnvasesPrestados(permanentes)}
              </Badge>
            )}

            {totalEnvasesPrestados(extras) > 0 && (
              <Badge tone="warning">
                Extra: {textoEnvasesPrestados(extras)}
              </Badge>
            )}

            {cliente.maquinaFrioCalor && (
              <Badge tone="accent">Máquina F/C</Badge>
            )}

            {tieneAbonoActivo && (
              <Badge tone="accent">Abono activo</Badge>
            )}

            {clientSpecialPriceEntries(cliente).length > 0 && (
              <Badge tone="accent">Precio especial</Badge>
            )}

            {cliente.notas && <Badge tone="muted">Nota</Badge>}
            {hasActiveClientAlert(cliente) && (
              <Badge tone="muted">Aviso a admin</Badge>
            )}
          </div>

          {citaSabado && !pendienteAnterior && (
            <div className="text-[10px] mt-1.5" style={{ color: C.mutedLight }}>
              Visita especial programada para hoy
            </div>
          )}

          {pendienteAnterior && (
            <div className="text-[10px] mt-1.5" style={{ color: C.mutedLight }}>
              Tocar para atender este pendiente
            </div>
          )}

          {(hecho || noVendido) && (
            <div className="text-[10px] mt-1.5" style={{ color: C.mutedLight }}>
              {volverMasTarde
                ? "Tocar para registrar el segundo intento"
                : "Tocar para editar la visita de hoy"}
            </div>
          )}
        </div>

        <div
          className="flex gap-1 flex-shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {cliente.telefono && (
            <a
              href={urlWhatsApp(cliente.telefono)}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg"
              style={{ background: C.successBg }}
              aria-label={`Abrir WhatsApp de ${cliente.nombre}`}
              title="Abrir WhatsApp"
            >
              <MessageCircle size={13} color={C.success} />
            </a>
          )}

          <a
            href={urlGoogleMaps(cliente.direccion, cliente.departamento)}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded-lg"
            style={{ background: C.bg }}
            aria-label={`Abrir ubicación de ${cliente.nombre}`}
            title="Abrir en Google Maps"
          >
            <MapPin size={13} color={C.primary} />
          </a>
        </div>
      </div>
    </Card>
  );
}

function esVolverMasTarde(visita) {
  return (
    visita &&
    !visita.vendio &&
    (visita.notas || "").trim() === "Volver más tarde"
  );
}

const NOTAS_RAPIDAS = ["No estaba", "No quiso hoy", "Volver más tarde"];

function VisitaSheet({
  cliente,
  visitaInicial = null,
  precios,
  preciosEnvasesRotos = DEFAULT_PRECIOS_ENVASES_ROTOS,
  stockActivo,
  stockRepartidor,
  historialVisitas = [],
  subscriptions = [],
  modoCorreccionAdministrativa = false,
  onPasarExtrasAPermanentes = null,
  onEnviarAlertaAdmin = null,
  onCancelarAlertaAdmin = null,
  onClose,
  onGuardar,
}) {
  const [extrasConvertidosLocal, setExtrasConvertidosLocal] = useState(false);
  const [mostrarRemitoFC, setMostrarRemitoFC] = useState(false);
  const [mostrarAvisoAdmin, setMostrarAvisoAdmin] = useState(false);
  const [feedbackAvisoAdmin, setFeedbackAvisoAdmin] = useState("");
  const clienteEfectivo = useMemo(
    () =>
      extrasConvertidosLocal
        ? convertExtraContainersToPermanent(cliente)
        : cliente,
    [cliente, extrasConvertidosLocal]
  );
  const permanentes = envasesPermanentesDe(clienteEfectivo);
  const saldoActual = envasesExtraDe(clienteEfectivo);
  const alertaExtrasPendientes = useMemo(
    () =>
      getPendingExtraContainersAlert(clienteEfectivo, PRODUCTOS_RETORNABLES),
    [clienteEfectivo]
  );
  const periodoVisita = (visitaInicial?.fecha || hoyISO()).slice(0, 7);
  const subscriptionPorAtribucion = visitaInicial?.subscriptionAttribution?.subscriptionId
    ? subscriptions.find(
        (subscription) =>
          subscription.id === visitaInicial.subscriptionAttribution.subscriptionId
      ) || null
    : null;
  const subscriptionDelPeriodo = resolveClientSubscriptionForPeriod({
    client: cliente,
    subscriptions,
    period: visitaInicial?.subscriptionAttribution?.periodo || periodoVisita,
  });
  const currentSubscription = subscriptionPorAtribucion || subscriptionDelPeriodo;
  const tieneAbonoActivo = !!currentSubscription;
  const productoAbonoKey = subscriptionProductKey(
    currentSubscription || visitaInicial?.subscriptionAttribution
  );
  const {
    esEdicion,
    initialB20Quantity,
    subscriptionForCalculation: subscriptionParaCorreccion,
  } = prepareSubscriptionVisitEdition({
    visitaInicial,
    currentSubscription,
  });
  // Deuda que tenía el cliente ANTES de esta visita.
const deudaBase = Number(cliente.deudaAcumulada) || 0;

  const esVisitaVieja =
    visitaInicial &&
    !visitaInicial.extrasPrestados &&
    !visitaInicial.extrasRetirados;

  const deltaViejo = esVisitaVieja
    ? calcularDeltaEnvases(visitaInicial)
    : {};

  const [vendio, setVendio] = useState(
    visitaInicial ? visitaInicial.vendio : true
  );

  const [items, setItems] = useState(() =>
    PRODUCTOS.map((p) => {
      const anterior = visitaInicial?.items?.find(
        (it) => it.tipo === p.key
      );

      return {
        tipo: p.key,
        // Al editar una visita (tanto repartidor como admin), el selector del producto del abono
        // inicia con el total entregado en esa visita (excedente + bidones del abono).
        cantidad:
          p.key === productoAbonoKey
            ? initialB20Quantity
            : Number(anterior?.cantidad) || 0,
        // Al editar conservamos el precio que tenía la visita original.
        precioUnitario:
          anterior?.precioUnitario ??
          resolveClientUnitPrice(cliente, p.key, precios[p.key]),
      };
    })
  );

  const [extrasPrestados, setExtrasPrestados] = useState(() => {
    const inicial = stockVacio();

    PRODUCTOS_RETORNABLES.forEach((p) => {
      if (visitaInicial?.extrasPrestados) {
        inicial[p.key] =
          Number(visitaInicial.extrasPrestados[p.key]) || 0;
      } else {
        inicial[p.key] = Math.max(
          0,
          Number(deltaViejo[p.key]) || 0
        );
      }
    });

    return inicial;
  });

  // Este estado representa el TOTAL retirado por producto.
  // Al guardar se reparte: primero extras, y si no alcanzan, permanentes.
  const [extrasRetirados, setExtrasRetirados] = useState(() => {
    const inicial = stockVacio();

    PRODUCTOS_RETORNABLES.forEach((p) => {
      if (
        visitaInicial?.extrasRetirados ||
        visitaInicial?.permanentesRetirados
      ) {
        inicial[p.key] =
          (Number(visitaInicial?.extrasRetirados?.[p.key]) || 0) +
          (Number(visitaInicial?.permanentesRetirados?.[p.key]) || 0);
      } else {
        inicial[p.key] = Math.max(
          0,
          -(Number(deltaViejo[p.key]) || 0)
        );
      }
    });

    return inicial;
  });

  const [extrasTocados, setExtrasTocados] = useState(() => {
    const tocados = new Set();

    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestados = visitaInicial?.extrasPrestados
        ? Number(visitaInicial.extrasPrestados[p.key]) || 0
        : Math.max(0, Number(deltaViejo[p.key]) || 0);

      const retirados =
        visitaInicial?.extrasRetirados || visitaInicial?.permanentesRetirados
          ? (Number(visitaInicial?.extrasRetirados?.[p.key]) || 0) +
            (Number(visitaInicial?.permanentesRetirados?.[p.key]) || 0)
          : Math.max(0, -(Number(deltaViejo[p.key]) || 0));

      if (prestados > 0 || retirados > 0) {
        tocados.add(p.key);
      }
    });

    return tocados;
  });

  const preciosRotosNorm = useMemo(
    () => normalizarPreciosEnvasesRotos(preciosEnvasesRotos),
    [preciosEnvasesRotos]
  );

  const [envasesRotos, setEnvasesRotos] = useState(() => {
    if (visitaInicial?.envasesRotos) {
      return normalizarEnvasesRotos(visitaInicial.envasesRotos);
    }
    if (visitaInicial?.extrasRotos || visitaInicial?.permanentesRotos) {
      return normalizarEnvasesRotos({
        b20:
          (Number(visitaInicial?.extrasRotos?.b20) || 0) +
          (Number(visitaInicial?.permanentesRotos?.b20) || 0),
        b12:
          (Number(visitaInicial?.extrasRotos?.b12) || 0) +
          (Number(visitaInicial?.permanentesRotos?.b12) || 0),
        sifon:
          (Number(visitaInicial?.extrasRotos?.sifon) || 0) +
          (Number(visitaInicial?.permanentesRotos?.sifon) || 0),
      });
    }
    return normalizarEnvasesRotos();
  });

  const [montoEnvasesRotosManual, setMontoEnvasesRotosManual] = useState(() => {
    const rotosInit = normalizarEnvasesRotos(visitaInicial?.envasesRotos);
    const totalInitUnits = rotosInit.b20 + rotosInit.b12 + rotosInit.sifon;
    if (
      visitaInicial &&
      totalInitUnits > 0 &&
      visitaInicial.montoEnvasesRotos !== undefined &&
      visitaInicial.montoEnvasesRotos !== null
    ) {
      return String(visitaInicial.montoEnvasesRotos);
    }
    return null;
  });

  const resumenRotos = useMemo(
    () =>
      calcularTotalEnvasesRotos({
        rotos: envasesRotos,
        preciosRotos: preciosRotosNorm,
        montoOverride: montoEnvasesRotosManual,
      }),
    [envasesRotos, preciosRotosNorm, montoEnvasesRotosManual]
  );
  const cantidadEnvasesRotos = resumenRotos.totalUnidades;
  const montoEnvasesRotos = resumenRotos.montoTotal;
  const tieneEnvasesRotos = cantidadEnvasesRotos > 0;

  const [metodoPago, setMetodoPago] = useState(
    visitaInicial?.metodoPago || "efectivo"
  );

  const [montoPagado, setMontoPagado] = useState(() => {
    if (
      !visitaInicial ||
      !visitaInicial.vendio ||
      visitaInicial.metodoPago === "deuda"
    ) {
      return null;
    }

    // Si estaba totalmente pago usamos null para que siga
    // automáticamente el nuevo total si cambia la cantidad.
    if ((visitaInicial.deudaGenerada || 0) === 0) {
      return null;
    }

    return Math.max(
      0,
      (visitaInicial.total || 0) -
        (visitaInicial.deudaGenerada || 0) +
        (visitaInicial.deudaCobrada || 0)
    );
  });

  const [mostrarAjusteSaldo, setMostrarAjusteSaldo] =
  useState(false);

const [saldoPendienteManual, setSaldoPendienteManual] =
  useState(() =>
    Math.max(
      0,
      deudaBase +
        (Number(visitaInicial?.ajusteDeudaManual) || 0)
    )
  );

  const [cobrarDeuda, setCobrarDeuda] = useState(
    (visitaInicial?.deudaCobrada || 0) > 0
  );

const [montoDeuda, setMontoDeuda] = useState(
  visitaInicial?.deudaCobrada > 0
    ? visitaInicial.deudaCobrada
    : Math.max(
        0,
        deudaBase +
          (Number(visitaInicial?.ajusteDeudaManual) || 0)
      )
);

  const [metodoDeuda, setMetodoDeuda] = useState(
    visitaInicial?.metodoDeuda || "efectivo"
  );

  const [notas, setNotas] = useState(
    visitaInicial?.notas || ""
  );

  const [volverSabado, setVolverSabado] = useState(
    !!visitaInicial?.volverSabadoFecha
  );

  const fechaVolverSabado =
    visitaInicial?.volverSabadoFecha ||
    proximoSabadoISO(visitaInicial?.fecha || hoyISO());
  const [fechaCalendar, setFechaCalendar] = useState(fechaVolverSabado);

  const [errorStock, setErrorStock] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Historial rápido dentro de la visita. Se mantiene cerrado por defecto
  // para no molestar durante el reparto y se consulta solo cuando hace falta.
  const [mostrarHistorialCompras, setMostrarHistorialCompras] =
    useState(false);
  const [mostrarProductosAdicionales, setMostrarProductosAdicionales] =
    useState(() =>
      (visitaInicial?.items || []).some(
        (item) => item.tipo !== productoAbonoKey && Number(item.cantidad) > 0
      )
    );

  // Al editar una visita, excluimos esa misma visita del historial porque
  // ya está abierta en el formulario actual. El resto queda ordenado de
  // más reciente a más antiguo.
  const visitasHistorialCliente = useMemo(() => {
    return (historialVisitas || [])
      .filter((v) => v.id !== visitaInicial?.id)
      .slice()
      .sort((a, b) => {
        const porFecha = (b.fecha || "").localeCompare(a.fecha || "");
        if (porFecha !== 0) return porFecha;
        return (b.timestamp || 0) - (a.timestamp || 0);
      });
  }, [historialVisitas, visitaInicial?.id]);

  const gruposHistorialCliente = useMemo(() => {
    const grupos = {};

    visitasHistorialCliente.forEach((v) => {
      const mes = (v.fecha || "").slice(0, 7) || "sin-fecha";
      if (!grupos[mes]) grupos[mes] = [];
      grupos[mes].push(v);
    });

    return Object.entries(grupos);
  }, [visitasHistorialCliente]);

  const [mostrarExtras, setMostrarExtras] = useState(() => {
  // Si estamos editando una visita que ya tuvo
  // préstamos, retiros o envases rotos, abrir automáticamente.
  if (!visitaInicial) return false;

  const tieneRotosInicial = PRODUCTOS_RETORNABLES.some(
    (p) =>
      (Number(visitaInicial.envasesRotos?.[p.key]) || 0) > 0 ||
      (Number(visitaInicial.extrasRotos?.[p.key]) || 0) > 0 ||
      (Number(visitaInicial.permanentesRotos?.[p.key]) || 0) > 0
  );
  if (tieneRotosInicial) return true;

  if (tieneAbonoActivo) return false;

  return PRODUCTOS_RETORNABLES.some((p) => {
    const prestados =
      Number(visitaInicial.extrasPrestados?.[p.key]) || 0;

    const retirados =
      (Number(visitaInicial.extrasRetirados?.[p.key]) || 0) +
      (Number(visitaInicial.permanentesRetirados?.[p.key]) || 0);

    return prestados > 0 || retirados > 0;
  });
});

useEffect(() => {
  const hayMovimientoExtra =
    PRODUCTOS_RETORNABLES.some((p) => {
      const prestados =
        Number(extrasPrestados[p.key]) || 0;

      const retirados =
        Number(extrasRetirados[p.key]) || 0;

      return prestados > 0 || retirados > 0;
    });

  if (tieneEnvasesRotos || (hayMovimientoExtra && !tieneAbonoActivo)) {
    setMostrarExtras(true);
  }
}, [extrasPrestados, extrasRetirados, tieneEnvasesRotos, tieneAbonoActivo]);

  const total = totalPedido(items);
  const modoAbono = tieneAbonoActivo;
  const b20Quantity = Number(items.find((item) => item.tipo === productoAbonoKey)?.cantidad) || 0;
  const precioB20Visita = items.find((item) => item.tipo === productoAbonoKey)?.precioUnitario || 0;
  const quotaPreview = splitX20Delivery({ quantity: b20Quantity, subscription: subscriptionParaCorreccion, unitPrice: precioB20Visita });
  const quotaFeedback = deliveryQuotaFeedback({ quantity: b20Quantity, subscription: subscriptionParaCorreccion, unitPrice: precioB20Visita, mutationError: errorStock });
  const subscriptionAttributionFinal = quotaPreview.attribution;
  const totalVentaNormal = chargeableVisitTotal(items, quotaPreview.covered, productoAbonoKey);
  const tieneOtrosProductos = items.some(
    (item) => item.tipo !== productoAbonoKey && Number(item.cantidad) > 0
  );
  const tieneCobroEnvasesRotos = tieneEnvasesRotos && montoEnvasesRotos > 0;
  const productosHoy = modoAbono ? totalVentaNormal : vendio ? total : 0;
  const totalConRotos = productosHoy + (tieneEnvasesRotos ? montoEnvasesRotos : 0);
  const tieneVentaNormalEnAbono =
    quotaPreview.excess > 0 || tieneOtrosProductos || tieneCobroEnvasesRotos;
  const registraVenta = modoAbono
    ? b20Quantity > 0 || tieneOtrosProductos || tieneCobroEnvasesRotos
    : vendio || tieneCobroEnvasesRotos;
  const metodoPagoFinal = modoAbono
    ? ["mercadopago", "deuda"].includes(metodoPago)
      ? metodoPago
      : "efectivo"
    : metodoPago;

  // ==========================================================
  // DEUDA / FIADO DE ESTA VISITA
  //
  // IMPORTANTE:
  // - saldoBaseEditado = deuda que el cliente tenía antes de
  //   considerar el cobro y la venta actual.
  // - deudaCobradaPrevista = lo que paga de deuda anterior.
  // - deudaGeneradaPrevista = lo nuevo que queda fiado HOY.
  // - saldoFinalPrevisto = lo que realmente quedará debiendo.
  //
  // Esta MISMA cuenta se usa luego al guardar, para evitar que
  // la pantalla muestre una cosa y Firebase guarde otra.
  // ==========================================================
  const saldoBaseEditado = modoAbono
    ? deudaBase
    : Math.max(
        0,
        Number(saldoPendienteManual) || 0
      );

  const importeVentaHoy = modoAbono
    ? tieneVentaNormalEnAbono
      ? totalConRotos
      : 0
    : registraVenta
    ? totalConRotos
    : 0;

  const {
    ventaHoy,
    fiadoMarcadoParaCobrar,
    totalFiadoMasPedido,
    totalACobrarAhora,
    deudaCobradaFinal: deudaCobradaPrevista,
    pagadoVentaHoy: pagadoFinal,
    deudaGeneradaFinal: deudaGeneradaPrevista,
    restanteSinPagarHoy,
    saldoFinalPrevisto,
  } = calcularLiquidacionVisitaConDeuda({
    importeVentaHoy,
    registraVenta,
    cobrarDeuda,
    montoDeuda,
    saldoAnterior: saldoBaseEditado,
    metodoPago: metodoPagoFinal,
    montoPagadoInput: montoPagado,
  });

  const restante = deudaGeneradaPrevista;

  const ajusteManualPrevisto =
    saldoBaseEditado - deudaBase;

  function actualizarCantidad(idx, valor) {
    const p = PRODUCTOS[idx];

    setErrorStock("");

    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, cantidad: valor } : it
      )
    );

    // Sugerimos el préstamo extra necesario según los envases
    // que el cliente ya tiene (permanentes + extras actuales).
    if (p.retornable && !extrasTocados.has(p.key)) {
      const permanentesActuales =
        Number(permanentes[p.key]) || 0;
      const extrasActuales =
        Number(saldoActual[p.key]) || 0;
      const envasesQueYaTiene =
        permanentesActuales + extrasActuales;

      const sugerido = Math.max(
        0,
        Number(valor) - envasesQueYaTiene
      );

      setExtrasPrestados((prev) => ({
        ...prev,
        [p.key]: sugerido,
      }));
    }
  }

  function cambiarExtraPrestado(tipo, valor) {
    setErrorStock("");

    setExtrasTocados((prev) => {
      const siguiente = new Set(prev);
      siguiente.add(tipo);
      return siguiente;
    });

    setExtrasPrestados((prev) => ({
      ...prev,
      [tipo]: Math.max(0, Number(valor) || 0),
    }));
  }

  function cambiarExtraRetirado(tipo, valor) {
    setErrorStock("");

    setExtrasTocados((prev) => {
      const siguiente = new Set(prev);
      siguiente.add(tipo);
      return siguiente;
    });

    setExtrasRetirados((prev) => ({
      ...prev,
      [tipo]: Math.max(0, Number(valor) || 0),
    }));
  }

  function cambiarEnvaseRoto(tipo, valor) {
    setErrorStock("");
    setEnvasesRotos((prev) => ({
      ...prev,
      [tipo]: Math.max(0, Math.floor(Number(valor) || 0)),
    }));
    setMontoEnvasesRotosManual(null);
  }

  async function guardar() {
    setErrorStock("");

    // Los únicos movimientos que cambian el stock físico de envases
    // de la camioneta son los extras prestados o retirados.
    if (stockActivo) {
      for (const p of PRODUCTOS_RETORNABLES) {
        const prestados =
          Number(extrasPrestados[p.key]) || 0;
        const retirados =
          Number(extrasRetirados[p.key]) || 0;
        const disponible =
          Number(stockRepartidor?.[p.key]) || 0;

        // Lo retirado vuelve a la camioneta y puede compensar
        // un préstamo realizado en la misma visita.
        const disponibleFinal =
          disponible + retirados;

        if (prestados > disponibleFinal) {
          setErrorStock(
            `No hay suficientes ${p.label} para prestar. La camioneta tiene ${disponible}, retira ${retirados} y estás intentando prestar ${prestados}.`
          );
          return;
        }
      }
    }

    // Se pueden retirar envases EXTRA y, si no alcanzan,
    // también PERMANENTES. Nunca más de los que el cliente tiene en total.
    for (const p of PRODUCTOS_RETORNABLES) {
      const extraActual = Number(saldoActual[p.key]) || 0;
      const permanenteActual = Number(permanentes[p.key]) || 0;
      const totalCliente = extraActual + permanenteActual;
      const retirados = Number(extrasRetirados[p.key]) || 0;

      if (retirados > totalCliente) {
        setErrorStock(
          `${cliente.nombre} tiene ${totalCliente} ${p.label} en total (${extraActual} extra + ${permanenteActual} permanentes). No podés retirar ${retirados}.`
        );
        return;
      }
    }

    // Repartimos lo retirado: primero salen extras y después permanentes.
    const extrasRetiradosSeparados = stockVacio();
    const permanentesRetiradosSeparados = stockVacio();

    PRODUCTOS_RETORNABLES.forEach((p) => {
      const totalRetirado = Number(extrasRetirados[p.key]) || 0;
      const extraActual = Number(saldoActual[p.key]) || 0;

      const deExtras = Math.min(totalRetirado, extraActual);
      const dePermanentes = Math.max(0, totalRetirado - deExtras);

      extrasRetiradosSeparados[p.key] = deExtras;
      permanentesRetiradosSeparados[p.key] = dePermanentes;
    });

    // Repartimos los envases rotos sobre lo que le queda al cliente (primero extras, luego permanentes),
    // sin quedar negativo ni bloquear cobros si el cliente no los tenía cargados.
    const extrasDisponiblesParaRotos = stockVacio();
    const permanentesDisponiblesParaRotos = stockVacio();
    PRODUCTOS_RETORNABLES.forEach((p) => {
      extrasDisponiblesParaRotos[p.key] = Math.max(
        0,
        (Number(saldoActual[p.key]) || 0) -
          (Number(extrasRetiradosSeparados[p.key]) || 0)
      );
      permanentesDisponiblesParaRotos[p.key] = Math.max(
        0,
        (Number(permanentes[p.key]) || 0) -
          (Number(permanentesRetiradosSeparados[p.key]) || 0)
      );
    });
    const envasesRotosNorm = normalizarEnvasesRotos(envasesRotos);
    const {
      extrasRotos: extrasRotosSeparados,
      permanentesRotos: permanentesRotosSeparados,
    } = separarEnvasesRotosDeCliente({
      rotos: envasesRotosNorm,
      extrasDisponibles: extrasDisponiblesParaRotos,
      permanentesDisponibles: permanentesDisponiblesParaRotos,
    });
    const montoEnvasesRotosFinal = tieneEnvasesRotos ? montoEnvasesRotos : 0;

    // Usamos exactamente los mismos valores que se muestran
    // en la previsualización de "Saldo final".
    const saldoManualFinal = saldoBaseEditado;
    const deudaCobradaFinal = deudaCobradaPrevista;
    const deudaGeneradaFinal = deudaGeneradaPrevista;
    const montoDeudaSolicitado = cobrarDeuda
      ? Math.max(0, Number(montoDeuda) || 0)
      : 0;

// No permitimos cobrar más deuda de la que
// el cliente tiene registrada en este momento.
if (montoDeudaSolicitado > saldoManualFinal) {
  setErrorStock(
    `No podés cobrar ${formatMoney(
      montoDeudaSolicitado
    )}. El saldo pendiente actual es ${formatMoney(
      saldoManualFinal
    )}.`
  );
  return;
}

// Puede ser positivo o negativo.
// Ej:
// tenía $0 y ponemos $15.000  => +15.000
// tenía $20.000 y ponemos $15.000 => -5.000
const ajusteDeudaManual =
  saldoManualFinal - deudaBase;

    const itemsVisita =
      modoAbono
        ? registraVenta
          ? items.map((item) =>
              item.tipo === productoAbonoKey
                ? { ...item, cantidad: quotaPreview.excess }
                : item
            )
          : []
        : vendio
        ? items.map((item) =>
            item.tipo === productoAbonoKey
              ? { ...item, cantidad: quotaPreview.excess }
              : item
          )
        : [];

    const visita = {
      id: visitaInicial?.id || uid(),
      clienteId: cliente.id,
      clienteNombre: cliente.nombre,
      repartidorId: cliente.repartidorId,
      fecha: visitaInicial?.fecha || hoyISO(),
      diaSemana: visitaInicial?.diaSemana || diaSemanaHoy(),
      vendio: registraVenta,
      items: itemsVisita,
      subscriptionAttribution: subscriptionAttributionFinal,
      extrasPrestados: {
        b20: Number(extrasPrestados.b20) || 0,
        b12: Number(extrasPrestados.b12) || 0,
        sifon: Number(extrasPrestados.sifon) || 0,
      },
      extrasRetirados: {
        b20: Number(extrasRetiradosSeparados.b20) || 0,
        b12: Number(extrasRetiradosSeparados.b12) || 0,
        sifon: Number(extrasRetiradosSeparados.sifon) || 0,
      },
      permanentesRetirados: {
        b20: Number(permanentesRetiradosSeparados.b20) || 0,
        b12: Number(permanentesRetiradosSeparados.b12) || 0,
        sifon: Number(permanentesRetiradosSeparados.sifon) || 0,
      },
      envasesRotos: envasesRotosNorm,
      extrasRotos: extrasRotosSeparados,
      permanentesRotos: permanentesRotosSeparados,
      montoEnvasesRotos: montoEnvasesRotosFinal,
      total: registraVenta ? importeVentaHoy : 0,
      metodoPago: registraVenta && importeVentaHoy > 0 ? metodoPagoFinal : null,
      pagos:
        registraVenta && importeVentaHoy > 0 && metodoPagoFinal !== "deuda" && pagadoFinal > 0
          ? { [metodoPagoFinal]: pagadoFinal }
          : {},
      // Deuda NUEVA generada por esta venta.
      // Ej.: 7 sifones × $1.200 fiados = $8.400.
      deudaGenerada: deudaGeneradaFinal,
      ajusteDeudaManual,

deudaCobrada: deudaCobradaFinal,

      metodoDeuda: deudaCobradaFinal > 0
        ? metodoDeuda
        : null,
      notas,
      volverSabadoFecha: volverSabado ? fechaVolverSabado : null,
      timestamp:
        visitaInicial?.timestamp || Date.now(),
      editadoEl: visitaInicial ? Date.now() : null,
    };

    // Las visitas nuevas ya no usan "retornos".
    // Si estamos editando una visita antigua, al guardarla queda
    // migrada automáticamente al nuevo modelo de extras.
    if (visita.deudaCobrada) {
      visita.pagos = {
        ...visita.pagos,
        [metodoDeuda]:
          (visita.pagos[metodoDeuda] || 0) +
          visita.deudaCobrada,
      };
    }

    const result = await submitVisit({
      sale: {
        vendio: registraVenta,
        items: visita.items,
        total: visita.total,
        envasesRotos: visita.envasesRotos,
        montoEnvasesRotos: visita.montoEnvasesRotos,
        subscriptionAttribution: visita.subscriptionAttribution,
        freeProductKeys: [
          ...new Set([
            ...clientSpecialPriceEntries(cliente)
              .filter(([, precio]) => precio === 0)
              .map(([key]) => key),
            ...(visitaInicial?.items || [])
              .filter((item) => Number(item.cantidad) > 0 && Number(item.precioUnitario) === 0)
              .map((item) => item.tipo),
          ]),
        ],
      },
      save: () => onGuardar(visita),
      setPending: setGuardando,
    });
    if (!result.ok) setErrorStock(result.inlineError);
  }

  return (
    <Sheet
      title={
        visitaInicial
          ? `${cliente.nombre} · Editar visita`
          : cliente.nombre
      }
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          {errorStock && (
            <div className="text-xs font-semibold mb-2" style={{ color: C.danger }}>
              {errorStock}
            </div>
          )}
          <Btn
            full
            size="lg"
            onClick={guardar}
            icon={Check}
            disabled={guardando}
          >
            {guardando
              ? "Guardando..."
              : visitaInicial
              ? "Guardar cambios"
              : "Guardar visita"}
          </Btn>
        </>
      }
    >
      {currentSubscription && (
        <Card className="mb-3" style={{ background: C.accentSoft, border: "none" }}>
          <div className="text-xs font-bold" style={{ color: C.primary }}>
            Plan {currentSubscription.periodo}: {esEdicion
              ? subscriptionParaCorreccion.cantidadConsumida || 0
              : currentSubscription.cantidadConsumida || 0}/{currentSubscription.cantidadX20} entregados
          </div>
          <div className="text-xs mt-1">
            {esEdicion ? "Esta visita entrega" : "Esta visita agrega"}: {quotaFeedback.covered} · Quedan {quotaFeedback.remaining} · Excedente a venta normal: {quotaFeedback.excess}
          </div>
        </Card>
      )}

      {alertaExtrasPendientes.hasPendingExtras && (
        <Card
          className="mb-3"
          style={{
            background: C.warningBg,
            border: `1.5px solid ${C.warning}`,
          }}
        >
          <div
            className="text-xs font-extrabold uppercase tracking-wide"
            style={{ color: C.warning }}
          >
            ⚠️ Alerta: Envases prestados pendientes (
            {alertaExtrasPendientes.summaryText})
          </div>
          <div className="text-[11px] mt-1" style={{ color: C.ink }}>
            Este cliente tiene envases prestados de una visita anterior. Seguirá
            alertando en próximas visitas hasta que los devuelva o pasen a
            permanentes.
          </div>
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button
              type="button"
              onClick={() => {
                const devolucionCompleta =
                  buildFullExtraContainersReturn(clienteEfectivo);
                setExtrasRetirados(devolucionCompleta);
                setExtrasTocados(
                  new Set(PRODUCTOS_RETORNABLES.map((p) => p.key))
                );
                setMostrarExtras(true);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold"
              style={{ background: C.success, color: "#fff" }}
            >
              Marcar devueltos hoy
            </button>
            {onPasarExtrasAPermanentes && (
              <button
                type="button"
                onClick={() => {
                  onPasarExtrasAPermanentes(cliente.id);
                  setExtrasConvertidosLocal(true);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold"
                style={{
                  background: C.primary,
                  color: "#fff",
                }}
              >
                Pasar a permanentes
              </button>
            )}
          </div>
        </Card>
      )}

      {extrasConvertidosLocal && (
        <Card
          className="mb-3"
          style={{ background: C.successBg, border: `1px solid ${C.success}` }}
        >
          <div className="text-xs font-bold" style={{ color: C.success }}>
            ✓ Los envases prestados pasaron a permanentes.
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2 mb-3">
        {cliente.direccion && (
          <a
            href={urlGoogleMaps(cliente.direccion, cliente.departamento)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: C.accentSoft, color: C.primary }}
          >
            <MapPin size={13} />
            <span>{formatClientAddress(cliente.direccion, cliente.departamento)}</span>
          </a>
        )}

        {cliente.telefono && (
          <a
            href={urlWhatsApp(cliente.telefono)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{ background: C.successBg, color: C.success }}
          >
            <MessageCircle size={13} />
            <span>WhatsApp · {cliente.telefono}</span>
          </a>
        )}

        <button
          type="button"
          onClick={() => setMostrarRemitoFC(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold"
          style={{ background: C.accentSoft, color: C.primary }}
        >
          <ClipboardList size={13} />
          <span>Remito y Firma F/C</span>
        </button>

        {!modoCorreccionAdministrativa && onEnviarAlertaAdmin && (
          <button
            type="button"
            onClick={() => {
              setFeedbackAvisoAdmin("");
              setMostrarAvisoAdmin(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"
            style={
              hasActiveClientAlert(cliente)
                ? {
                    background: C.warningBg,
                    color: C.warning,
                    border: `1px solid ${C.border}`,
                  }
                : {
                    background: C.bg,
                    color: C.muted,
                    border: `1px solid ${C.border}`,
                  }
            }
            title="Dejar un aviso interno para el administrador"
          >
            <Flag size={12} />
            <span>
              {hasActiveClientAlert(cliente) ? "Aviso enviado" : "Avisar a admin"}
            </span>
          </button>
        )}
      </div>

      {feedbackAvisoAdmin && (
        <div
          className="text-[11px] font-semibold mb-3 flex items-center gap-1"
          style={{ color: C.success }}
        >
          <Check size={12} />
          <span>{feedbackAvisoAdmin}</span>
        </div>
      )}

      {(totalEnvasesPrestados(permanentes) > 0 ||
        totalEnvasesPrestados(saldoActual) > 0) && (
        <Card className="mb-3">
          <div
            className="text-[11px] font-bold uppercase tracking-wide mb-1"
            style={{ color: C.muted }}
          >
            Envases del cliente
          </div>

          <div className="flex gap-1.5 flex-wrap">
            {totalEnvasesPrestados(permanentes) > 0 && (
              <Badge tone="accent">
                Permanentes:{" "}
                {textoEnvasesPrestados(permanentes)}
              </Badge>
            )}

            {totalEnvasesPrestados(saldoActual) > 0 && (
              <Badge tone="warning">
                Extra:{" "}
                {textoEnvasesPrestados(saldoActual)}
              </Badge>
            )}
          </div>
        </Card>
      )}

      {!modoAbono && stockActivo && (
        <Card
          style={{
            background: C.accentSoft,
            border: "none",
          }}
          className="mb-3"
        >
          <div
            className="text-[11px] font-bold uppercase tracking-wide mb-1"
            style={{ color: C.primary }}
          >
            Stock de envases en camioneta
          </div>

          <div className="flex gap-2 flex-wrap">
            {PRODUCTOS_RETORNABLES.map((p) => (
              <Badge key={p.key} tone="accent">
                {p.corto}:{" "}
                {Number(stockRepartidor?.[p.key]) || 0}
              </Badge>
            ))}
          </div>
        </Card>
      )}


      {/* =====================================================
          HISTORIAL RÁPIDO DEL CLIENTE DURANTE EL REPARTO
          Cerrado por defecto. No permite editar visitas viejas.
          ===================================================== */}
      <div className="mb-3">
        <button
          type="button"
          onClick={() =>
            setMostrarHistorialCompras(!mostrarHistorialCompras)
          }
          className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: C.accentSoft }}
            >
              <ClipboardList size={17} color={C.primary} />
            </div>

            <div className="text-left min-w-0">
              <div className="text-xs font-extrabold" style={{ color: C.ink }}>
                {modoAbono
                  ? "Historial de entregas y compras"
                  : "Historial de compras"}
              </div>
              <div className="text-[10px] truncate" style={{ color: C.muted }}>
                {visitasHistorialCliente.length === 0
                  ? "Sin visitas anteriores"
                  : `${visitasHistorialCliente.length} visita${
                      visitasHistorialCliente.length !== 1 ? "s" : ""
                    } anterior${
                      visitasHistorialCliente.length !== 1 ? "es" : ""
                    }`}
              </div>
            </div>
          </div>

          <ChevronRight
            size={18}
            color={C.muted}
            style={{
              transform: mostrarHistorialCompras
                ? "rotate(90deg)"
                : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
          />
        </button>

        {mostrarHistorialCompras && (
          <div
            className="mt-1 rounded-2xl p-3"
            style={{
              background: C.bg,
              border: `1px solid ${C.border}`,
              borderTopLeftRadius: 0,
              borderTopRightRadius: 0,
            }}
          >
            {visitasHistorialCliente.length === 0 ? (
              <div
                className="text-xs text-center py-4"
                style={{ color: C.mutedLight }}
              >
                Este cliente todavía no tiene visitas anteriores registradas.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {gruposHistorialCliente.map(([mes, visitasMes]) => {
                  let tituloMes = mes;

                  if (mes !== "sin-fecha") {
                    const [anio, numeroMes] = mes.split("-");
                    const nombreMes = NOMBRES_MES[Number(numeroMes) - 1];
                    tituloMes = nombreMes
                      ? `${nombreMes} ${anio}`
                      : mes;
                  }

                  return (
                    <div key={mes}>
                      <div
                        className="text-[10px] font-extrabold uppercase tracking-wide mb-2 px-1"
                        style={{ color: C.primary }}
                      >
                        {tituloMes}
                      </div>

                      <div className="flex flex-col gap-2">
                        {visitasMes.map((v) => {
                          const productos = (v.items || [])
                            .filter((it) => (Number(it.cantidad) || 0) > 0)
                            .map((it) => {
                              const producto = PRODUCTOS.find(
                                (p) => p.key === it.tipo
                              );
                              return `${it.cantidad}× ${
                                producto?.corto || it.tipo
                              }`;
                            })
                            .join(", ");
                          const bidonesDeAbono =
                            Number(v.subscriptionAttribution?.cantidadX20) || 0;

                          const metodo = {
                            efectivo: "Efectivo",
                            mercadopago: "Mercado Pago",
                            deuda: "Fiado",
                          }[v.metodoPago];

                          return (
                            <div
                              key={v.id}
                              className="rounded-xl px-3 py-2.5"
                              style={{
                                background: C.surface,
                                border: `1px solid ${C.border}`,
                              }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div
                                    className="text-[10px] font-bold"
                                    style={{ color: C.muted }}
                                  >
                                    {v.fecha ? fechaLegible(v.fecha) : "Sin fecha"}
                                  </div>

                                  {(productos || bidonesDeAbono > 0) && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                      {v.vendio && productos && (
                                        <span className="text-xs font-semibold">
                                          {productos}
                                        </span>
                                      )}

                                      {bidonesDeAbono > 0 && (
                                        <>
                                          {productos && (
                                            <span className="text-xs" style={{ color: C.mutedLight }}>·</span>
                                          )}
                                          <span className="text-xs font-semibold">
                                            {bidonesDeAbono}× {subscriptionProductShortLabel(v.subscriptionAttribution)}
                                          </span>
                                          <Badge tone="accent">Abono</Badge>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {v.vendio ? (
                                  <Badge tone="success">
                                    {isComplimentaryVisit(v)
                                      ? "Sin cargo"
                                      : Number(v.total) === 0 &&
                                        Number(v.subscriptionAttribution?.cantidadX20) > 0
                                      ? "Abono"
                                      : formatMoney(v.total || 0)}
                                  </Badge>
                                ) : (
                                  <Badge tone="muted">No vendió</Badge>
                                )}
                              </div>

                              {v.vendio && metodo && (
                                <div
                                  className="text-[10px] mt-1"
                                  style={{ color: C.muted }}
                                >
                                  {metodo}
                                  {(Number(v.deudaGenerada) || 0) > 0 &&
                                    ` · Fiado ${formatMoney(
                                      v.deudaGenerada
                                    )}`}
                                </div>
                              )}

                              {(Number(v.deudaCobrada) || 0) > 0 && (
                                <div
                                  className="text-[10px] mt-1 font-semibold"
                                  style={{ color: C.success }}
                                >
                                  Cobró deuda anterior: {formatMoney(v.deudaCobrada)}
                                </div>
                              )}

                              {textoExtrasPrestados(v) && (
                                <div
                                  className="text-[10px] mt-1"
                                  style={{ color: C.warning }}
                                >
                                  Prestó extra: {textoExtrasPrestados(v)}
                                </div>
                              )}

                              {textoExtrasRetirados(v) && (
                                <div
                                  className="text-[10px] mt-1"
                                  style={{ color: C.success }}
                                >
                                  Retiró extra: {textoExtrasRetirados(v)}
                                </div>
                              )}

                              {textoPermanentesRetirados(v) && (
                                <div
                                  className="text-[10px] mt-1"
                                  style={{ color: C.success }}
                                >
                                  Devolvió permanente: {textoPermanentesRetirados(v)}
                                </div>
                              )}

                              {(textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) ||
                                Number(v.montoEnvasesRotos) > 0) && (
                                <div
                                  className="text-[10px] mt-1 font-semibold"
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
                                <div
                                  className="text-[10px] mt-1"
                                  style={{ color: C.warning }}
                                >
                                  Volver sábado: {fechaLegible(v.volverSabadoFecha)}
                                </div>
                              )}

                              {v.notas && (
                                <div
                                  className="text-[10px] mt-1 italic"
                                  style={{ color: C.mutedLight }}
                                >
                                  {v.notas}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {!modoAbono && <div className="mb-3">
  <button
    type="button"
    onClick={() =>
      setMostrarAjusteSaldo(!mostrarAjusteSaldo)
    }
    className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
    style={{
      background:
        Number(saldoPendienteManual) > 0
          ? C.dangerBg
          : C.surface,
      border: `1px solid ${
        Number(saldoPendienteManual) > 0
          ? C.danger
          : C.border
      }`,
    }}
  >
    <div className="text-left">
      <div
        className="text-xs font-bold"
        style={{
          color:
            Number(saldoPendienteManual) > 0
              ? C.danger
              : C.ink,
        }}
      >
        Saldo pendiente
      </div>

      <div
        className="text-[10px]"
        style={{ color: C.muted }}
      >
        {Number(saldoPendienteManual) > 0
          ? formatMoney(saldoPendienteManual)
          : "Sin deuda anterior"}
      </div>
    </div>

    <ChevronRight
      size={17}
      color={
        Number(saldoPendienteManual) > 0
          ? C.danger
          : C.muted
      }
      style={{
        transform: mostrarAjusteSaldo
          ? "rotate(90deg)"
          : "rotate(0deg)",
        transition: "transform 0.2s",
      }}
    />
  </button>

  {mostrarAjusteSaldo && (
    <Card
      className="mt-1"
      style={{
        background: C.dangerBg,
        border: "none",
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
      }}
    >
      <Field
        label="Saldo anterior / pendiente"
        hint="Es la deuda que tenía el cliente antes de aplicar el cobro y el fiado de esta visita. También podés corregirla manualmente."
      >
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          value={saldoPendienteManual || ""}
          onChange={(e) => {
            const nuevoSaldo = Math.max(
              0,
              Number(e.target.value) || 0
            );

            setSaldoPendienteManual(nuevoSaldo);

            // Si todavía no está cobrando,
            // dejamos preparado el total como
            // monto sugerido para cobrar.
            if (!cobrarDeuda) {
              setMontoDeuda(nuevoSaldo);
            } else {
              // Si ya estaba cobrando y reduce
              // la deuda, evitamos cobrar más
              // que el nuevo saldo.
              setMontoDeuda((anterior) =>
                Math.min(
                  Number(anterior) || 0,
                  nuevoSaldo
                )
              );
            }

            if (nuevoSaldo === 0) {
              setCobrarDeuda(false);
              setMontoDeuda(0);
            }
            setMontoPagado(null);
          }}
          placeholder="0"
        />
      </Field>

      {Number(saldoPendienteManual) !== deudaBase && (
        <div
          className="text-[10px] font-semibold"
          style={{ color: C.danger }}
        >
          Saldo anterior: {formatMoney(deudaBase)}
          {" → "}
          Nuevo saldo:{" "}
          {formatMoney(saldoPendienteManual)}
        </div>
      )}
    </Card>
  )}
</div>}

      {Number(saldoPendienteManual) > 0 && (
        <Card
          style={{
            background: C.dangerBg,
            border: "none",
          }}
          className="mb-3"
        >
          <div className="flex items-center justify-between mb-2">
            <div
              className="text-xs font-bold"
              style={{ color: C.danger }}
            >
              Deuda anterior: {formatMoney(saldoPendienteManual)}
            </div>

            <button
              type="button"
              onClick={() => {
                const siguiente = !cobrarDeuda;
                setCobrarDeuda(siguiente);
                if (siguiente && !(Number(montoDeuda) > 0)) {
                  setMontoDeuda(saldoBaseEditado);
                }
                setMontoPagado(null);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-bold"
              style={{
                background: cobrarDeuda
                  ? C.danger
                  : "#fff",
                color: cobrarDeuda
                  ? "#fff"
                  : C.danger,
                border: `1px solid ${C.danger}`,
              }}
            >
              {cobrarDeuda
                ? "Cobrando"
                : "Cobrar deuda"}
            </button>
          </div>

          {cobrarDeuda && (
            <div className="flex gap-2 items-center">
              <Input
                type="number"
                inputMode="decimal"
                value={montoDeuda}
                onChange={(e) => {
                  setMontoDeuda(e.target.value);
                  setMontoPagado(null);
                }}
                style={{ flex: 1 }}
              />

              <select
                value={metodoDeuda}
                onChange={(e) =>
                  setMetodoDeuda(e.target.value)
                }
                className="rounded-xl px-2 py-2.5 text-xs"
                style={{
                  background: "#fff",
                  border: `1px solid ${C.border}`,
                }}
              >
                <option value="efectivo">
                  Efectivo
                </option>
                <option value="mercadopago">
                  Mercado Pago
                </option>
              </select>
            </div>
          )}
        </Card>
      )}

      {!modoAbono && <div className="flex gap-2 mb-4">
        <button
          onClick={() => setVendio(true)}
          className="flex-1 py-3 rounded-xl font-bold text-sm"
          style={{
            background: vendio
              ? C.success
              : C.bg,
            color: vendio
              ? "#fff"
              : C.muted,
          }}
        >
          Sí vendió
        </button>

        <button
          onClick={() => setVendio(false)}
          className="flex-1 py-3 rounded-xl font-bold text-sm"
          style={{
            background: !vendio
              ? C.danger
              : C.bg,
            color: !vendio
              ? "#fff"
              : C.muted,
          }}
        >
          No vendió
        </button>
      </div>}

      {(modoAbono || vendio) ? (
        <>
          {modoAbono && !mostrarProductosAdicionales && (
            <button
              type="button"
              onClick={() => setMostrarProductosAdicionales(true)}
              className="text-xs font-bold mb-3"
              style={{ color: C.primary }}
            >
              + Agregar jugo, sifón u otro producto
            </button>
          )}
          <div className="flex flex-col gap-2 mb-3">
            {PRODUCTOS.filter(
              (p) => !modoAbono || p.key === productoAbonoKey || mostrarProductosAdicionales
            ).map((p) => {
              const idx = PRODUCTOS.findIndex((item) => item.key === p.key);
              const cant = items[idx].cantidad;

              return (
                <div key={p.key}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">
                        {modoAbono && p.key === productoAbonoKey
                          ? `${p.label} · entrega de abono`
                          : p.label}
                      </div>

                      {(!modoAbono || p.key !== productoAbonoKey) && <div
                        className="text-xs font-mono"
                        style={{
                          color: C.mutedLight,
                        }}
                      >
                        {Number(items[idx].precioUnitario) === 0
                          ? "Sin cargo"
                          : `${formatMoney(items[idx].precioUnitario)} c/u`}
                        {clientSpecialPriceEntries(cliente).some(([key]) => key === p.key) && (
                          <span style={{ color: C.primary }}> · precio especial</span>
                        )}
                      </div>}
                    </div>

                    <Stepper
                      value={cant}
                      onChange={(v) =>
                        actualizarCantidad(idx, v)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {(!modoAbono || tieneVentaNormalEnAbono || (cobrarDeuda && fiadoMarcadoParaCobrar > 0)) && (
            cobrarDeuda && fiadoMarcadoParaCobrar > 0 ? (
              <div
                className="rounded-xl p-3 mb-3"
                style={{
                  background: C.accentSoft,
                  border: `1.5px solid ${C.primary}`,
                }}
              >
                {tieneCobroEnvasesRotos ? (
                  <>
                    {productosHoy > 0 && (
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span style={{ color: C.muted }}>
                          Productos hoy
                        </span>
                        <span className="font-mono font-bold" style={{ color: C.ink }}>
                          {formatMoney(productosHoy)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span style={{ color: C.danger }}>
                        + Envase roto / perdido
                      </span>
                      <span className="font-mono font-bold" style={{ color: C.danger }}>
                        {formatMoney(montoEnvasesRotos)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span style={{ color: C.muted }}>
                      Lo que se deja hoy
                    </span>
                    <span className="font-mono font-bold" style={{ color: C.ink }}>
                      {formatMoney(ventaHoy)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs mb-2">
                  <span style={{ color: C.danger }}>
                    + Fiado a cobrar
                  </span>
                  <span className="font-mono font-bold" style={{ color: C.danger }}>
                    {formatMoney(fiadoMarcadoParaCobrar)}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between pt-2"
                  style={{ borderTop: `1px dashed ${C.border}` }}
                >
                  <span className="text-sm font-extrabold" style={{ color: C.primary }}>
                    Total a pagar (fiado + pedido)
                  </span>
                  <span className="font-mono font-extrabold text-lg" style={{ color: C.primary }}>
                    {formatMoney(totalFiadoMasPedido)}
                  </span>
                </div>
              </div>
            ) : (
              <div
                className="mb-3 pt-2"
                style={{
                  borderTop: `1px dashed ${C.border}`,
                }}
              >
                {tieneCobroEnvasesRotos && (
                  <div className="flex flex-col gap-1 mb-1.5">
                    {productosHoy > 0 && (
                      <div className="flex items-center justify-between text-xs">
                        <span style={{ color: C.muted }}>Productos hoy</span>
                        <span className="font-mono font-bold" style={{ color: C.ink }}>
                          {formatMoney(productosHoy)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold" style={{ color: C.danger }}>
                        + Envase roto / perdido
                      </span>
                      <span className="font-mono font-bold" style={{ color: C.danger }}>
                        {formatMoney(montoEnvasesRotos)}
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">
                    Total
                  </span>
                  <span className="font-mono font-extrabold text-lg">
                    {formatMoney(ventaHoy)}
                  </span>
                </div>
              </div>
            )
          )}

          {registraVenta && importeVentaHoy === 0 && (
            <div className="text-xs font-bold mb-3" style={{ color: C.success }}>
              {modoAbono && !tieneVentaNormalEnAbono
                ? "Entrega cubierta por abono"
                : "Entrega sin cargo · no hay importe para cobrar ni fiar"}
            </div>
          )}

          {registraVenta && importeVentaHoy > 0 && <Field label={modoAbono ? "Cobrar excedente, productos extra o envases rotos" : "Forma de pago"}>
            <div className="flex gap-2">
              {[
                [
                  "efectivo",
                  "Efectivo",
                  Banknote,
                ],
                [
                  "mercadopago",
                  "Mercado Pago",
                  CreditCard,
                ],
                [
                  "deuda",
                  "Fía (deuda)",
                  HandCoins,
                ],
              ].map(([k, l, Icon]) => (
                <button
                  key={k}
                  onClick={() =>
                    setMetodoPago(k)
                  }
                  className="flex-1 flex flex-col items-center gap-1 py-2 rounded-xl"
                  style={{
                    background:
                      (modoAbono ? metodoPagoFinal : metodoPago) === k
                        ? C.primary
                        : C.bg,
                    color:
                      (modoAbono ? metodoPagoFinal : metodoPago) === k
                        ? "#fff"
                        : C.muted,
                  }}
                >
                  <Icon size={16} />
                  <span className="text-xs font-bold text-center">
                    {l}
                  </span>
                </button>
              ))}
            </div>
          </Field>}

          {metodoPagoFinal !== "deuda" && (ventaHoy > 0 || fiadoMarcadoParaCobrar > 0) && (
            <Field
              label="Monto pagado ahora"
              hint={
                cobrarDeuda && fiadoMarcadoParaCobrar > 0
                  ? restanteSinPagarHoy === 0
                    ? `Incluye ${formatMoney(ventaHoy)} de hoy + ${formatMoney(
                        fiadoMarcadoParaCobrar
                      )} de fiado anterior.`
                    : `Queda pendiente ${formatMoney(
                        restanteSinPagarHoy
                      )} de saldo final.`
                  : restante > 0
                  ? `Queda pendiente ${formatMoney(
                      restante
                    )}, se suma a la deuda.`
                  : null
              }
            >
              <Input
                type="number"
                inputMode="decimal"
                value={
                  montoPagado === null
                    ? totalACobrarAhora
                    : montoPagado
                }
                onChange={(e) =>
                  setMontoPagado(
                    e.target.value
                  )
                }
              />
            </Field>
          )}

          {modoAbono && !registraVenta && (
            <Field label="Motivo (opcional)">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {NOTAS_RAPIDAS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNotas(n)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                    style={{
                      background:
                        notas === n
                          ? C.primary
                          : C.bg,
                      color:
                        notas === n
                          ? "#fff"
                          : C.muted,
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Field>
          )}

          <Field label="Notas de la visita">
            <Textarea
              rows={2}
              value={notas}
              onChange={(e) =>
                setNotas(e.target.value)
              }
            />
          </Field>
          <Field label="Próxima visita especial">
            <button
              type="button"
              onClick={() => setVolverSabado(!volverSabado)}
              className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
              style={{
                background: volverSabado ? C.warningBg : C.bg,
                border: `1px solid ${volverSabado ? C.warning : C.border}`,
              }}
            >
              <div className="text-left">
                <div
                  className="text-xs font-bold"
                  style={{ color: volverSabado ? C.warning : C.ink }}
                >
                  Volver el sábado
                </div>
                <div className="text-[10px]" style={{ color: C.muted }}>
                  {fechaLegible(fechaVolverSabado)} · aparece solo ese sábado
                </div>
              </div>

              <div
                className="w-5 h-5 rounded-md flex items-center justify-center"
                style={{
                  background: volverSabado ? C.warning : C.surface,
                  border: `1px solid ${volverSabado ? C.warning : C.border}`,
                }}
              >
                {volverSabado && <Check size={13} color="#fff" />}
              </div>
            </button>
          </Field>
        </>
      ) : (
        <>
          <Field label="Motivo (opcional)">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {NOTAS_RAPIDAS.map((n) => (
                <button
                  key={n}
                  onClick={() => setNotas(n)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold"
                  style={{
                    background:
                      notas === n
                        ? C.primary
                        : C.bg,
                    color:
                      notas === n
                        ? "#fff"
                        : C.muted,
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Próxima visita especial">
            <button
              type="button"
              onClick={() => setVolverSabado(!volverSabado)}
              className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
              style={{
                background: volverSabado ? C.warningBg : C.bg,
                border: `1px solid ${volverSabado ? C.warning : C.border}`,
              }}
            >
              <div className="text-left">
                <div
                  className="text-xs font-bold"
                  style={{ color: volverSabado ? C.warning : C.ink }}
                >
                  Volver el sábado
                </div>
                <div className="text-[10px]" style={{ color: C.muted }}>
                  {fechaLegible(fechaVolverSabado)} · aparece solo ese sábado
                </div>
              </div>

              <div
                className="w-5 h-5 rounded-md flex items-center justify-center"
                style={{
                  background: volverSabado ? C.warning : C.surface,
                  border: `1px solid ${volverSabado ? C.warning : C.border}`,
                }}
              >
                {volverSabado && <Check size={13} color="#fff" />}
              </div>
            </button>
          </Field>
        </>
      )}

      {/* =====================================================
          GOOGLE CALENDAR · RECORDATORIO DE VISITA / RECLAMO
          ===================================================== */}
      <Card className="mb-3" style={{ background: C.bg }}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays size={15} color={C.primary} />
            <span className="text-xs font-bold" style={{ color: C.primary }}>
              Agendar recordatorio en Google Calendar
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={fechaCalendar}
            onChange={(e) => setFechaCalendar(e.target.value)}
            className="text-xs"
            style={{ background: C.surface }}
          />
          <a
            href={buildClientCalendarReminderUrl({
              cliente: clienteEfectivo,
              fechaISO: fechaCalendar,
              motivo: volverSabado
                ? "Volver el sábado · Reparto"
                : "Reparto de agua",
              notas,
            })}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
            style={{ background: C.primary, color: "#fff" }}
          >
            <CalendarDays size={14} />
            Agendar
          </a>
        </div>
      </Card>

      {/* =====================================================
          SALDO FINAL DE LA CUENTA
          Se actualiza en tiempo real antes de guardar.
          ===================================================== */}
      <Card
        className="mb-3"
        style={{
          background:
            saldoFinalPrevisto > 0
              ? C.dangerBg
              : C.successBg,
          border: `1px solid ${
            saldoFinalPrevisto > 0
              ? C.danger
              : C.success
          }`,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="text-[10px] font-extrabold uppercase tracking-wide"
              style={{
                color:
                  saldoFinalPrevisto > 0
                    ? C.danger
                    : C.success,
              }}
            >
              Saldo final después de esta visita
            </div>

            <div className="text-[10px] mt-1" style={{ color: C.muted }}>
              Lo que quedará debiendo el cliente al guardar.
            </div>
          </div>

          <div
            className="font-mono font-extrabold text-xl"
            style={{
              color:
                saldoFinalPrevisto > 0
                  ? C.danger
                  : C.success,
            }}
          >
            {formatMoney(saldoFinalPrevisto)}
          </div>
        </div>

        <div
          className="mt-3 pt-2 flex flex-col gap-1"
          style={{ borderTop: `1px solid ${C.border}` }}
        >
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: C.muted }}>
              Saldo anterior
            </span>
            <span className="font-mono font-bold">
              {formatMoney(deudaBase)}
            </span>
          </div>

          {ajusteManualPrevisto !== 0 && (
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: C.muted }}>
                Ajuste manual
              </span>
              <span
                className="font-mono font-bold"
                style={{
                  color:
                    ajusteManualPrevisto > 0
                      ? C.danger
                      : C.success,
                }}
              >
                {ajusteManualPrevisto > 0 ? "+" : ""}
                {formatMoney(ajusteManualPrevisto)}
              </span>
            </div>
          )}

          {deudaCobradaPrevista > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: C.muted }}>
                Cobro de deuda anterior
              </span>
              <span
                className="font-mono font-bold"
                style={{ color: C.success }}
              >
                -{formatMoney(deudaCobradaPrevista)}
              </span>
            </div>
          )}

          {deudaGeneradaPrevista > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: C.muted }}>
                Nuevo fiado de esta visita
              </span>
              <span
                className="font-mono font-bold"
                style={{ color: C.danger }}
              >
                +{formatMoney(deudaGeneradaPrevista)}
              </span>
            </div>
          )}

          {cobrarDeuda && (Number(montoDeuda) || 0) > saldoBaseEditado && (
            <div
              className="text-[10px] font-semibold mt-1"
              style={{ color: C.danger }}
            >
              El cobro supera la deuda anterior. Corregí el monto antes de guardar.
            </div>
          )}
        </div>
      </Card>

      {/* Esta sección aparece SIEMPRE, venda o no venda. */}
{/* ENVASES EXTRA PLEGABLE */}
<div className="mb-3">
  <button
    type="button"
    onClick={() => setMostrarExtras(!mostrarExtras)}
    className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
    style={{
      background: C.warningBg,
      border: `1px solid ${C.border}`,
    }}
  >
    <div className="flex items-center gap-2">
      <Boxes
        size={16}
        color={C.warning}
      />

      <div className="text-left">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className="text-xs font-bold"
            style={{ color: C.warning }}
          >
            Movimiento de envases
          </span>
          {tieneEnvasesRotos && (
            <Badge tone="danger">
              {cantidadEnvasesRotos} roto{cantidadEnvasesRotos > 1 ? "s" : ""}
              {montoEnvasesRotos > 0 ? ` · ${formatMoney(montoEnvasesRotos)}` : ""}
            </Badge>
          )}
        </div>

        <div
          className="text-[10px]"
          style={{ color: C.muted }}
        >
          Prestar extras, retirar o cobrar envase roto
        </div>
      </div>
    </div>

    <ChevronRight
      size={17}
      color={C.warning}
      style={{
        transform: mostrarExtras
          ? "rotate(90deg)"
          : "rotate(0deg)",
        transition: "transform 0.2s",
      }}
    />
  </button>

  {mostrarExtras && (
    <Card
      style={{
        background: C.warningBg,
        border: "none",
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
      }}
      className="mt-1"
    >
      <div
        className="text-[11px] mb-3"
        style={{ color: C.muted }}
      >
        Si retirás envases, primero se descuentan de los extras.
        Si no alcanzan, el resto se descuenta de los permanentes.
      </div>

      <div className="flex flex-col gap-3">
        {PRODUCTOS_RETORNABLES.map((p) => {
          const actuales =
            Number(saldoActual[p.key]) || 0;

          const permanentesActuales =
            Number(permanentes[p.key]) || 0;

          const prestados =
            Number(extrasPrestados[p.key]) || 0;

          const retirados =
            Number(extrasRetirados[p.key]) || 0;

          const balance =
            prestados - retirados;

          return (
            <div
              key={p.key}
              className="pb-3 last:pb-0"
              style={{
                borderBottom:
                  p.key !== "sifon"
                    ? `1px solid ${C.border}`
                    : "none",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-xs font-bold">
                    {p.label}
                  </div>

                  <div
                    className="text-[10px]"
                    style={{ color: C.muted }}
                  >
                    Extras: {actuales} · Permanentes: {permanentesActuales}
                  </div>
                </div>

                {(prestados > 0 ||
                  retirados > 0) && (
                  <Badge
                    tone={
                      balance > 0
                        ? "warning"
                        : balance < 0
                        ? "success"
                        : "muted"
                    }
                  >
                    {balance > 0
                      ? `+${balance}`
                      : balance}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div
                    className="text-[10px] font-bold mb-1 text-center"
                    style={{ color: C.warning }}
                  >
                    Prestó
                  </div>

                  <div className="flex justify-center">
                    <Stepper
                      value={prestados}
                      onChange={(v) =>
                        cambiarExtraPrestado(
                          p.key,
                          v
                        )
                      }
                    />
                  </div>
                </div>

                <div>
                  <div
                    className="text-[10px] font-bold mb-1 text-center"
                    style={{ color: C.success }}
                  >
                    Retiró
                  </div>

                  <div className="flex justify-center">
                    <Stepper
                      value={retirados}
                      onChange={(v) =>
                        cambiarExtraRetirado(
                          p.key,
                          v
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* COBRAR ENVASE ROTO / PERDIDO */}
      <div
        className="mt-4 pt-3 rounded-xl p-3"
        style={{
          background: C.dangerBg,
          border: `1px solid ${C.danger}`,
        }}
      >
        <div
          className="text-xs font-extrabold uppercase tracking-wide mb-1"
          style={{ color: C.danger }}
        >
          Cobrar envase roto / perdido
        </div>
        <div className="text-[11px] mb-3" style={{ color: C.muted }}>
          El préstamo normal sigue siendo gratis. Cargá acá solo si cobrás envases rotos o perdidos (se descuentan del cliente y no vuelven a la camioneta).
        </div>

        <div className="flex flex-col gap-2.5">
          {PRODUCTOS_RETORNABLES.map((p) => {
            const cantRota = Number(envasesRotos[p.key]) || 0;
            const precioUnit = Number(preciosRotosNorm[p.key]) || 0;
            return (
              <div
                key={`roto-${p.key}`}
                className="flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-bold" style={{ color: C.ink }}>
                    {p.label}
                  </div>
                  <div className="text-[10px]" style={{ color: C.muted }}>
                    {precioUnit > 0
                      ? `${formatMoney(precioUnit)} c/u`
                      : "Precio sin configurar (editable)"}
                  </div>
                </div>
                <Stepper
                  value={cantRota}
                  onChange={(v) => cambiarEnvaseRoto(p.key, v)}
                />
              </div>
            );
          })}
        </div>

        {tieneEnvasesRotos && (
          <div className="mt-3 pt-2" style={{ borderTop: `1px dashed ${C.danger}` }}>
            <Field
              label="Monto a cobrar por envases rotos ($)"
              hint="Se suma automáticamente al total de la visita. Podés editar este importe."
            >
              <Input
                type="number"
                inputMode="decimal"
                value={
                  montoEnvasesRotosManual === null
                    ? montoEnvasesRotos
                    : montoEnvasesRotosManual
                }
                onChange={(e) => setMontoEnvasesRotosManual(e.target.value)}
                style={{ background: C.surface }}
              />
            </Field>
          </div>
        )}
      </div>
    </Card>
  )}
</div>

      {!modoAbono && !vendio && tieneCobroEnvasesRotos && (
        <Card
          className="mb-3"
          style={{
            background: C.surface,
            border: `1.5px solid ${C.danger}`,
          }}
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold" style={{ color: C.danger }}>
              + Envase roto / perdido
            </span>
            <span className="font-mono font-bold" style={{ color: C.danger }}>
              {formatMoney(montoEnvasesRotos)}
            </span>
          </div>
          {cobrarDeuda && fiadoMarcadoParaCobrar > 0 && (
            <div className="flex items-center justify-between text-xs mb-1">
              <span style={{ color: C.danger }}>+ Fiado a cobrar</span>
              <span className="font-mono font-bold" style={{ color: C.danger }}>
                {formatMoney(fiadoMarcadoParaCobrar)}
              </span>
            </div>
          )}
          <div
            className="flex items-center justify-between pt-2 mb-3"
            style={{ borderTop: `1px dashed ${C.border}` }}
          >
            <span className="text-sm font-extrabold" style={{ color: C.ink }}>
              Total a pagar
            </span>
            <span className="font-mono font-extrabold text-lg" style={{ color: C.ink }}>
              {formatMoney(
                cobrarDeuda && fiadoMarcadoParaCobrar > 0
                  ? totalFiadoMasPedido
                  : ventaHoy
              )}
            </span>
          </div>

          <Field label="Forma de pago (envase roto / perdido)">
            <div className="flex gap-2">
              {[
                ["efectivo", "Efectivo", Banknote],
                ["mercadopago", "Mercado Pago", CreditCard],
                ["deuda", "Fía (deuda)", HandCoins],
              ].map(([k, l, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMetodoPago(k)}
                  className="flex-1 flex flex-col items-center gap-1 py-2 rounded-xl"
                  style={{
                    background: metodoPago === k ? C.primary : C.bg,
                    color: metodoPago === k ? "#fff" : C.muted,
                  }}
                >
                  <Icon size={16} />
                  <span className="text-xs font-bold text-center">{l}</span>
                </button>
              ))}
            </div>
          </Field>

          {metodoPagoFinal !== "deuda" && (ventaHoy > 0 || fiadoMarcadoParaCobrar > 0) && (
            <Field
              label="Monto pagado ahora"
              hint={
                restante > 0
                  ? `Queda pendiente ${formatMoney(restante)}, se suma a la deuda.`
                  : null
              }
            >
              <Input
                type="number"
                inputMode="decimal"
                value={
                  montoPagado === null
                    ? totalACobrarAhora
                    : montoPagado
                }
                onChange={(e) => setMontoPagado(e.target.value)}
              />
            </Field>
          )}
        </Card>
      )}

      {errorStock && (
        <Card
          style={{
            background: C.dangerBg,
            border: "none",
          }}
          className="mt-3"
        >
          <div
            className="text-xs font-bold flex items-start gap-1.5"
            style={{ color: C.danger }}
          >
            <AlertCircle
              size={14}
              className="flex-shrink-0 mt-0.5"
            />
            <span>{errorStock}</span>
          </div>
        </Card>
      )}

      {mostrarRemitoFC && (
        <RemitoFrioCalorSheet
          cliente={clienteEfectivo}
          subscription={currentSubscription}
          visita={visitaInicial}
          cantidadInicialBidones={b20Quantity}
          montoInicial={modoAbono ? totalVentaNormal : total}
          onClose={() => setMostrarRemitoFC(false)}
        />
      )}

      {mostrarAvisoAdmin && onEnviarAlertaAdmin && (
        <AvisoAdminSheet
          cliente={cliente}
          onClose={() => setMostrarAvisoAdmin(false)}
          onGuardar={({ motivo, nota }) => {
            const result = onEnviarAlertaAdmin({ motivo, nota });
            if (result?.ok) {
              setFeedbackAvisoAdmin("Aviso enviado al administrador.");
            }
            return result;
          }}
          onCancelarAviso={
            onCancelarAlertaAdmin
              ? () => {
                  const result = onCancelarAlertaAdmin();
                  if (result?.ok) {
                    setFeedbackAvisoAdmin("Aviso quitado.");
                  }
                  return result;
                }
              : null
          }
        />
      )}
    </Sheet>
  );
}

/* ============================================================
   RAÍZ DE LA APLICACIÓN
   ============================================================ */
export default function App() {
  const [loading, setLoading] = useState(true);
  const [db, setDb] = useState({ clientes: [], visitas: [], gastos: [], stock: [], promotions: [], subscriptions: [], config: clone(DEFAULT_CONFIG) });
  const [profile, setProfile] = useState(null); // null(cargando) | 'picker' | {type:'admin'} | {type:'repartidor', id}
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [adminUnlocked, setAdminUnlocked] = useState(() => {
  return sessionStorage.getItem("adminUnlocked") === "true";
});
  const [connError, setConnError] = useState(null);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const [periodoRevision, setPeriodoRevision] = useState(() => getPeriod());

  useEffect(() => {
    function verificarCambioDeMes() {
      const actual = getPeriod();
      setPeriodoRevision((previo) => (previo === actual ? previo : actual));
    }
    const interval = setInterval(verificarCambioDeMes, 60_000);
    window.addEventListener("focus", verificarCambioDeMes);
    document.addEventListener("visibilitychange", verificarCambioDeMes);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", verificarCambioDeMes);
      document.removeEventListener("visibilitychange", verificarCambioDeMes);
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    let activo = true;
    let unsubscribe = () => {};

    async function observarSesion() {
      try {
        await setPersistence(firebaseAuth, PERSISTENCIA_SESION);
      } catch (error) {
        console.error("No se pudo configurar la sesión del navegador", error);
      }

      if (!activo) return;
      unsubscribe = onAuthStateChanged(firebaseAuth, (usuario) => {
        if (!activo) return;
        setAuthUser(usuario);
        if (esSesionAutenticada(usuario)) {
          const perfilGuardado = parsearPerfilActivo(
            localStorage.getItem("repartoAgua_perfilActivo")
          );
          setProfile(perfilInicialParaSesion(usuario, perfilGuardado));
          setAdminUnlocked(sessionStorage.getItem("adminUnlocked") === "true");
        } else {
          setProfile(null);
          setAdminUnlocked(false);
          localStorage.removeItem("repartoAgua_perfilActivo");
          sessionStorage.removeItem("adminUnlocked");
        }
        setConnError(null);
        setAuthReady(true);
      });
    }

    observarSesion();
    return () => {
      activo = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!esSesionAutenticada(authUser)) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    const loaded = new Set();
    function markLoaded(key) {
      loaded.add(key);
       if (loaded.size === 7) {
        setLoading(false);
      }
    }
    migrarFormatoViejoSiHaceFalta();
    migrarStockViejoSiHaceFalta();
    migrarEnvasesClientesSiHaceFalta();
    const unsubs = [
      subscribeCollection("clientes", (v) => { setDb((p) => ({ ...p, clientes: v })); markLoaded("clientes"); setConnError(null); }, setConnError),
      subscribeCollection("visitas", (v) => { setDb((p) => ({ ...p, visitas: v })); markLoaded("visitas"); setConnError(null); }, setConnError),
      subscribeCollection("gastos", (v) => { setDb((p) => ({ ...p, gastos: v })); markLoaded("gastos"); setConnError(null); }, setConnError),
       subscribeCollection("stock", (v) => { setDb((p) => ({ ...p, stock: v })); markLoaded("stock"); setConnError(null); }, setConnError),
       subscribeCollection("promotions", (v) => { setDb((p) => ({ ...p, promotions: v })); markLoaded("promotions"); setConnError(null); }, setConnError),
       subscribeCollection("subscriptions", (v) => { setDb((p) => ({ ...p, subscriptions: v })); markLoaded("subscriptions"); setConnError(null); }, setConnError),
      subscribeConfigDoc(clone(DEFAULT_CONFIG), (v) => {
        const normalizada = {
          ...clone(DEFAULT_CONFIG),
          ...v,
          precios: { ...DEFAULT_CONFIG.precios, ...(v?.precios || {}) },
          preciosEnvasesRotos: normalizarPreciosEnvasesRotos(v?.preciosEnvasesRotos),
          stockTotal: { ...DEFAULT_CONFIG.stockTotal, ...(v?.stockTotal || {}) },
        };
        setDb((p) => ({ ...p, config: normalizada }));
        markLoaded("config");
        setConnError(null);
      }, setConnError),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authUser?.uid]);

  function persistChanged(prevDb, nextDb) {
    if (nextDb.clientes !== prevDb.clientes) {
      const { upserts, deletes } = diffArrayById(prevDb.clientes, nextDb.clientes);
      upserts.forEach((c) => upsertDoc("clientes", c));
      deletes.forEach((id) => removeDoc("clientes", id));
    }
    if (nextDb.visitas !== prevDb.visitas) {
      const { upserts, deletes } = diffArrayById(prevDb.visitas, nextDb.visitas);
      upserts.forEach((v) => upsertDoc("visitas", v));
      deletes.forEach((id) => removeDoc("visitas", id));
    }
    if (nextDb.gastos !== prevDb.gastos) {
      const { upserts, deletes } = diffArrayById(prevDb.gastos, nextDb.gastos);
      upserts.forEach((g) => upsertDoc("gastos", g));
      deletes.forEach((id) => removeDoc("gastos", id));
    }
    if (nextDb.stock !== prevDb.stock) {
      const { upserts, deletes } = diffArrayById(prevDb.stock || [], nextDb.stock || []);
      upserts.forEach((st) => upsertDoc("stock", st));
      deletes.forEach((id) => removeDoc("stock", id));
    }
    if (nextDb.subscriptions !== prevDb.subscriptions) {
      const { upserts, deletes } = diffArrayById(prevDb.subscriptions || [], nextDb.subscriptions || []);
      upserts.forEach((subscription) => upsertDoc("subscriptions", subscription));
      deletes.forEach((id) => removeDoc("subscriptions", id));
    }
    if (nextDb.promotions !== prevDb.promotions) {
      const { upserts, deletes } = diffArrayById(prevDb.promotions || [], nextDb.promotions || []);
      upserts.forEach((promotion) => upsertDoc("promotions", promotion));
      deletes.forEach((id) => removeDoc("promotions", id));
    }
    if (nextDb.config !== prevDb.config) setConfigDoc(nextDb.config);
  }

  const mutate = useCallback((nextDb) => {
    setDb((prevDb) => {
      persistChanged(prevDb, nextDb);
      return nextDb;
    });
  }, []);

  useEffect(() => {
    if (!esSesionAutenticada(authUser) || loading) return;
    const renewal = renewMonthlySubscriptions({
      clients: db.clientes,
      subscriptions: db.subscriptions,
      visits: db.visitas,
    });
    const huboCambios =
      renewal.renewed.length > 0 ||
      (renewal.synced && renewal.synced.length > 0) ||
      (renewal.reconciledVisits && renewal.reconciledVisits.length > 0);
    if (!huboCambios) return;

    mutate({
      ...db,
      clientes: renewal.clients,
      subscriptions: renewal.subscriptions,
      visitas: renewal.visits,
    });
  }, [authUser?.uid, loading, db, mutate, periodoRevision]);

  useEffect(() => {
    if (!esSesionAutenticada(authUser) || loading) return;
    const scheduled = generateInstallmentExpenses({
      plans: db.config.gastosEnCuotas || [],
      expenses: db.gastos,
      currentPeriod: getPeriod(),
    });
    if (!scheduled.generated.length) return;
    mutate({ ...db, gastos: scheduled.expenses });
  }, [authUser?.uid, loading, db, mutate]);

  async function iniciarSesion(email, password) {
    try {
      await signInWithEmailAndPassword(firebaseAuth, email, password);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mensajeDeErrorDeAcceso(error) };
    }
  }

  async function cerrarSesion() {
    try {
      localStorage.removeItem("repartoAgua_perfilActivo");
      sessionStorage.removeItem("adminUnlocked");
      await signOut(firebaseAuth);
    } catch (error) {
      console.error("No se pudo cerrar la sesión", error);
    }
  }

  function elegirAdmin() {
    const nextProfile = { type: "admin" };
    setProfile(nextProfile);
    setAdminUnlocked(false);
    sessionStorage.removeItem("adminUnlocked");
    const serialized = serializarPerfilActivo(nextProfile);
    if (serialized) localStorage.setItem("repartoAgua_perfilActivo", serialized);
  }
  function elegirRepartidor(r) {
    const nextProfile = { type: "repartidor", id: r.id };
    setProfile(nextProfile);
    const serialized = serializarPerfilActivo(nextProfile);
    if (serialized) localStorage.setItem("repartoAgua_perfilActivo", serialized);
  }
  function salirDelPerfil() {
    setProfile("picker");
    setAdminUnlocked(false);
    localStorage.removeItem("repartoAgua_perfilActivo");
    sessionStorage.removeItem("adminUnlocked");
  }
  function volverAlPicker() {
    setProfile("picker");
    setAdminUnlocked(false);
    localStorage.removeItem("repartoAgua_perfilActivo");
    sessionStorage.removeItem("adminUnlocked");
  }

  if (!authReady) {
    return (
      <Screen>
        <div className="flex-1 flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 animate-pulse" style={{ background: C.primaryDark }}>
            <BrandMark size={26} />
          </div>
          <div className="text-xs" style={{ color: C.muted }}>Cargando…</div>
        </div>
      </Screen>
    );
  }

  if (!esSesionAutenticada(authUser)) {
    return <LoginGate onLogin={iniciarSesion} />;
  }

  if (loading || profile === null) {
    return (
      <Screen>
        <div className="flex-1 flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 animate-pulse" style={{ background: C.primaryDark }}>
            <BrandMark size={26} />
          </div>
          <div className="text-xs" style={{ color: C.muted }}>Cargando…</div>
        </div>
      </Screen>
    );
  }

  if (connError) {
    return (
      <Screen>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <WifiOff size={28} color={C.danger} />
          <div className="text-sm font-bold mt-2">No se pudo conectar a la base de datos</div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            Revisá que hayas pegado tus credenciales reales de Firebase en <code>src/firebaseConfig.js</code> y que Firestore esté creado y en modo de prueba.
          </div>
          <div className="text-[11px] mt-3 font-mono" style={{ color: C.mutedLight }}>{String(connError.message || connError)}</div>
        </div>
      </Screen>
    );
  }

  if (profile === "picker") {
    const alertasAdminCount = getPendingClientAdminAlerts(
      db.clientes,
      db.config.repartidores
    ).count;
    return (
      <ProfileSelect
        config={db.config}
        alertasAdminCount={alertasAdminCount}
        onPickAdmin={elegirAdmin}
        onPickRepartidor={elegirRepartidor}
        onSignOut={cerrarSesion}
      />
    );
  }

  if (profile.type === "admin") {
    if (!adminUnlocked) {
      return (
        <AdminGate
          config={db.config}
          onBack={volverAlPicker}
          onUnlock={() => {
  setAdminUnlocked(true);
  sessionStorage.setItem("adminUnlocked", "true");
}}
          onSetPin={(pin) => {
  mutate({ ...db, config: { ...db.config, adminPin: pin } });
  setAdminUnlocked(true);
  sessionStorage.setItem("adminUnlocked", "true");
}}
        />
      );
    }
    return (
      <AdminApp
        db={db}
        mutate={mutate}
        onLogout={salirDelPerfil}
        offline={offline}
      />
    );
  }

  if (profile.type === "repartidor") {
    const rep = db.config.repartidores.find((r) => r.id === profile.id);
    if (!rep) {
      return (
        <Screen>
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <AlertCircle size={28} color={C.danger} />
            <div className="text-sm font-bold mt-2">Tu perfil ya no existe</div>
            <div className="text-xs mb-4" style={{ color: C.muted }}>Puede que el administrador lo haya eliminado.</div>
            <Btn onClick={salirDelPerfil}>Volver a elegir perfil</Btn>
          </div>
        </Screen>
      );
    }
    return <RepartidorApp db={db} mutate={mutate} repartidor={rep} onLogout={salirDelPerfil} offline={offline} />;
  }

  return null;
}
