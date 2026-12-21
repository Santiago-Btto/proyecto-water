import {
  CATEGORIAS_GASTO,
  DIAS_JS,
  PRODUCTOS,
  PRODUCTOS_RETORNABLES,
} from "../constants";
import { clientSpecialPriceEntries } from "../specialPricing";
import { buildGoogleMapsUrl } from "../mendozaDepartments";
import { formatVisitProductsText } from "../dispenserSubscriptions";
import { metodoPagoDeGasto } from "../dashboardPaymentBreakdowns";
import { textoEnvasesRotos } from "../brokenContainerCharges";
import { convertExtraContainersToPermanent } from "../containerLoanAlerts";
import {
  applyClientAdminAlertMutation,
  resolveClientAdminAlertMutation,
} from "../clientAdminAlerts";

export function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function categoriaDeGasto(categoria) {
  return (
    CATEGORIAS_GASTO.find((item) => item.key === categoria) ||
    CATEGORIAS_GASTO.find((item) => item.key === "otros")
  );
}

export function hoyISO() {
  const d = new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

export function diaSemanaHoy() {
  return DIAS_JS[new Date().getDay()];
}

export function fechaLegible(iso) {
  try {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  } catch {
    return iso;
  }
}

export function telefonoAWhatsApp(telefono) {
  if (!telefono) return "";
  let numero = String(telefono).replace(/\D/g, "");
  if (!numero) return "";

  if (numero.startsWith("00")) numero = numero.slice(2);

  if (numero.startsWith("54")) {
    let resto = numero.slice(2);
    if (resto.startsWith("9")) {
      resto = resto.slice(1).replace(/^0+/, "");
      return "549" + resto;
    }
    resto = resto.replace(/^0+/, "");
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

  numero = numero.replace(/^0+/, "");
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

export function urlWhatsApp(telefono) {
  const numero = telefonoAWhatsApp(telefono);
  return numero ? `https://wa.me/${numero}` : "";
}

export function urlGoogleMaps(direccion, departamento = "") {
  return buildGoogleMapsUrl(direccion, departamento);
}

export function diaSemanaDeFecha(iso) {
  try {
    const [y, m, d] = iso.split("-").map(Number);
    return DIAS_JS[new Date(y, m - 1, d).getDay()];
  } catch {
    return "";
  }
}

export function proximoSabadoISO(desdeISO = hoyISO()) {
  try {
    const [y, m, d] = desdeISO.split("-").map(Number);
    const fecha = new Date(y, m - 1, d);
    let diasHastaSabado = (6 - fecha.getDay() + 7) % 7;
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

export function formatMoney(n) {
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

export function resumenPreciosEspeciales(cliente) {
  return clientSpecialPriceEntries(cliente)
    .map(([key, precio]) => {
      const producto = PRODUCTOS.find((item) => item.key === key);
      return `${producto?.label || key}: ${
        precio === 0 ? "sin cargo" : formatMoney(precio)
      }`;
    })
    .join(" · ");
}

export function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

export function totalPedido(items) {
  return items.reduce((s, it) => s + it.cantidad * it.precioUnitario, 0);
}

export function envasesVacio() {
  return { b20: 0, b12: 0, sifon: 0, jugo: 0 };
}

export function stockVacio() {
  return { b20: 0, b12: 0, sifon: 0 };
}

export function stockDeRepartidor(db, repartidorId) {
  const encontrado = (db.stock || []).find((s) => s.id === repartidorId);
  return { ...stockVacio(), ...(encontrado || {}) };
}

export function envasesPermanentesDe(cliente) {
  return {
    ...envasesVacio(),
    ...(cliente?.envasesPermanentes || cliente?.envasesPrestados || {}),
  };
}

export function envasesExtraDe(cliente) {
  return {
    ...envasesVacio(),
    ...(cliente?.envasesExtra || {}),
  };
}

export function envasesTotalesDe(cliente) {
  const permanentes = envasesPermanentesDe(cliente);
  const extras = envasesExtraDe(cliente);
  const total = envasesVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    total[p.key] = (Number(permanentes[p.key]) || 0) + (Number(extras[p.key]) || 0);
  });
  return total;
}

export function stockPermanenteClientes(clientes) {
  const resultado = stockVacio();
  clientes.forEach((c) => {
    const permanentes = envasesPermanentesDe(c);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(permanentes[p.key]) || 0;
    });
  });
  return resultado;
}

export function stockExtraClientes(clientes) {
  const resultado = stockVacio();
  clientes.forEach((c) => {
    const extras = envasesExtraDe(c);
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(extras[p.key]) || 0;
    });
  });
  return resultado;
}

export function stockPrestadoClientes(clientes) {
  const permanentes = stockPermanenteClientes(clientes);
  const extras = stockExtraClientes(clientes);
  const resultado = stockVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    resultado[p.key] = permanentes[p.key] + extras[p.key];
  });
  return resultado;
}

export function totalEnvasesCliente(cliente) {
  return totalEnvasesPrestados(envasesTotalesDe(cliente));
}

export function stockTrabajando(stockRepartidores) {
  const resultado = stockVacio();
  Object.values(stockRepartidores || {}).forEach((stock) => {
    PRODUCTOS_RETORNABLES.forEach((p) => {
      resultado[p.key] += Number(stock?.[p.key]) || 0;
    });
  });
  return resultado;
}

export function totalEnvasesPrestados(ep) {
  if (!ep) return 0;
  return PRODUCTOS.reduce((s, p) => s + (ep[p.key] || 0), 0);
}

export function textoEnvasesPrestados(ep) {
  if (!ep) return "";
  return PRODUCTOS.filter((p) => (ep[p.key] || 0) > 0)
    .map((p) => `${ep[p.key]}×${p.corto}`)
    .join(", ");
}

export function calcularDeltaEnvases(visita) {
  const delta = {};
  PRODUCTOS_RETORNABLES.forEach((p) => {
    const entregado = (visita.items || []).find((it) => it.tipo === p.key)?.cantidad || 0;
    const devuelto = (visita.retornos && visita.retornos[p.key]) || 0;
    const d = entregado - devuelto;
    if (d !== 0) delta[p.key] = d;
  });
  return delta;
}

export function calcularDeltaExtras(visita) {
  if (visita.extrasPrestados || visita.extrasRetirados) {
    const delta = {};
    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestados = Number(visita.extrasPrestados?.[p.key]) || 0;
      const retirados = Number(visita.extrasRetirados?.[p.key]) || 0;
      const d = prestados - retirados;
      if (d !== 0) delta[p.key] = d;
    });
    return delta;
  }
  return calcularDeltaEnvases(visita);
}

export function calcularDeltaExtrasCliente(visita) {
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

export function combinarDescuentosPermanentes(visita) {
  const res = envasesVacio();
  PRODUCTOS_RETORNABLES.forEach((p) => {
    res[p.key] =
      (Number(visita?.permanentesRetirados?.[p.key]) || 0) +
      (Number(visita?.permanentesRotos?.[p.key]) || 0);
  });
  return res;
}

export function aplicarDeltaEnvases(envasesPrestados, delta, signo = 1) {
  const ep = { ...(envasesPrestados || envasesVacio()) };
  Object.keys(delta).forEach((tipo) => {
    ep[tipo] = Math.max(0, (ep[tipo] || 0) + signo * delta[tipo]);
  });
  return ep;
}

export function aplicarRetiroPermanentes(permanentes, retirados, signo = 1) {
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

export function calcularDeltaStockEnvases(visita) {
  if (
    visita.extrasPrestados ||
    visita.extrasRetirados ||
    visita.permanentesRetirados
  ) {
    const delta = {};
    PRODUCTOS_RETORNABLES.forEach((p) => {
      const prestados = Number(visita.extrasPrestados?.[p.key]) || 0;
      const extrasRetirados = Number(visita.extrasRetirados?.[p.key]) || 0;
      const permanentesRetirados = Number(visita.permanentesRetirados?.[p.key]) || 0;
      const d = prestados - extrasRetirados - permanentesRetirados;
      if (d !== 0) delta[p.key] = d;
    });
    return delta;
  }
  return calcularDeltaExtras(visita);
}

export function textoDevoluciones(v) {
  if (!v.retornos) return "";
  return PRODUCTOS_RETORNABLES.filter((p) => (v.retornos[p.key] || 0) > 0)
    .map((p) => `${v.retornos[p.key]}×${p.corto}`)
    .join(", ");
}

export function textoExtrasPrestados(v) {
  if (!v?.extrasPrestados) return "";
  return PRODUCTOS_RETORNABLES.filter(
    (p) => (Number(v.extrasPrestados[p.key]) || 0) > 0
  )
    .map((p) => `${Number(v.extrasPrestados[p.key]) || 0}×${p.corto}`)
    .join(", ");
}

export function textoExtrasRetirados(v) {
  if (!v?.extrasRetirados) return "";
  return PRODUCTOS_RETORNABLES.filter(
    (p) => (Number(v.extrasRetirados[p.key]) || 0) > 0
  )
    .map((p) => `${Number(v.extrasRetirados[p.key]) || 0}×${p.corto}`)
    .join(", ");
}

export function textoPermanentesRetirados(v) {
  if (!v?.permanentesRetirados) return "";
  return PRODUCTOS_RETORNABLES.filter(
    (p) => (Number(v.permanentesRetirados[p.key]) || 0) > 0
  )
    .map((p) => `${Number(v.permanentesRetirados[p.key]) || 0}×${p.corto}`)
    .join(", ");
}

export function resumenExtrasVisitas(visitas) {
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

export function descargarCSV(filename, headers, rows) {
  const escape = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lineas = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ];
  const csv = "\uFEFF" + lineas.join("\r\n");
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

export function exportarClientesCSV(db) {
  const headers = [
    "Nombre",
    "Dirección",
    "Departamento",
    "Teléfono",
    "Días de visita",
    "Repartidor",
    "Deuda acumulada",
    "Envases permanentes",
    "Envases extra",
    "Máquina frío/calor",
    "Notas",
  ];
  const rows = db.clientes.map((c) => {
    const rep = db.config.repartidores.find((r) => r.id === c.repartidorId);
    return [
      c.nombre,
      c.direccion,
      c.departamento || "",
      c.telefono || "",
      (c.diasVisita || []).join(" - "),
      rep?.nombre || "",
      c.deudaAcumulada || 0,
      textoEnvasesPrestados(envasesPermanentesDe(c)) || "Ninguno",
      textoEnvasesPrestados(envasesExtraDe(c)) || "Ninguno",
      c.maquinaFrioCalor ? "Sí" : "No",
      c.notas || "",
    ];
  });
  descargarCSV(`clientes_${hoyISO()}.csv`, headers, rows);
}

export function exportarVisitasCSV(db) {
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
        v.vendio ? metodos[v.metodoPago] || "" : "",
        v.deudaGenerada || 0,
        v.deudaCobrada || 0,
        textoExtrasPrestados(v) || "",
        textoExtrasRetirados(v) || "",
        textoPermanentesRetirados(v) || "",
        textoEnvasesRotos(v, PRODUCTOS_RETORNABLES) || "",
        Number(v.montoEnvasesRotos) || 0,
        !v.extrasPrestados && !v.extrasRetirados && !v.permanentesRetirados
          ? textoDevoluciones(v) || ""
          : "",
        v.notas || "",
      ];
    });
  descargarCSV(`ventas_${hoyISO()}.csv`, headers, rows);
}

export function exportarGastosCSV(db) {
  const headers = ["Fecha", "Concepto", "Categoría", "Medio de pago", "Monto"];
  const rows = db.gastos
    .slice()
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) || (a.timestamp || 0) - (b.timestamp || 0)
    )
    .map((g) => [
      fechaLegible(g.fecha),
      g.concepto,
      categoriaDeGasto(g.categoria).label,
      metodoPagoDeGasto(g.metodoPago).label,
      g.monto,
    ]);
  descargarCSV(`gastos_${hoyISO()}.csv`, headers, rows);
}

export function pasarExtrasAPermanentesEnDb(db, mutate, clienteId) {
  if (!clienteId) return null;
  const next = clone(db);
  const idx = (next.clientes || []).findIndex((c) => c.id === clienteId);
  if (idx < 0) return null;
  next.clientes[idx] = convertExtraContainersToPermanent(next.clientes[idx]);
  mutate(next);
  return next.clientes[idx];
}

export function enviarAlertaAdminClienteEnDb(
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

export function resolverAlertaAdminClienteEnDb(db, mutate, clientId) {
  const result = resolveClientAdminAlertMutation({
    clientes: db.clientes,
    clientId,
  });
  if (result.ok) {
    mutate({ ...db, clientes: result.clientes });
  }
  return result;
}

export function indexarVisitasPorCliente(visitas = []) {
  const map = new Map();
  (visitas || []).forEach((v) => {
    if (!v?.clienteId) return;
    let list = map.get(v.clienteId);
    if (!list) {
      list = [];
      map.set(v.clienteId, list);
    }
    list.push(v);
  });
  return map;
}
