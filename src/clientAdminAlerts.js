/**
 * Motivos predefinidos para avisos internos de repartidores hacia administración.
 */
export const CLIENT_ALERT_REASONS = Object.freeze([
  { key: "eliminar", label: "Dar de baja / eliminar" },
  { key: "datos", label: "Corregir datos o días" },
  { key: "abono_precio", label: "Revisar abono o precio" },
  { key: "deuda_envases", label: "Revisar deuda o envases" },
  { key: "otro", label: "Otro aviso" },
]);

const REASON_LABEL_BY_KEY = new Map(
  CLIENT_ALERT_REASONS.map((reason) => [reason.key, reason.label])
);

/**
 * Devuelve true si el cliente tiene un aviso interno activo pendiente para administración.
 */
export function hasActiveClientAlert(client) {
  return Boolean(client?.alertaAdmin?.activa);
}

/**
 * Resuelve la etiqueta legible del motivo de una alerta.
 */
export function clientAlertReasonLabel(motivo, fallback = "Aviso al administrador") {
  return REASON_LABEL_BY_KEY.get(motivo) || fallback;
}

/**
 * Valida y normaliza los campos de un aviso interno antes de guardarlo.
 */
export function validateClientAlertInput({ motivo = "datos", nota = "" } = {}) {
  const motivoKey = REASON_LABEL_BY_KEY.has(motivo) ? motivo : "otro";
  const cleanNote = String(nota || "").trim();

  if (motivoKey === "otro" && !cleanNote) {
    return {
      ok: false,
      error: "Escribí una breve nota explicando qué hay que revisar o corregir.",
    };
  }

  return { ok: true, motivo: motivoKey, nota: cleanNote };
}

/**
 * Construye el objeto de alerta interna compatible con Firestore (sin valores undefined).
 */
export function buildClientAdminAlert({
  motivo = "datos",
  nota = "",
  repartidorId = "",
  repartidorNombre = "",
  fechaISO = "",
  timestamp = Date.now(),
} = {}) {
  const validation = validateClientAlertInput({ motivo, nota });
  if (!validation.ok) return { ok: false, error: validation.error, alerta: null };

  const cleanTimestamp = Number.isFinite(Number(timestamp))
    ? Number(timestamp)
    : Date.now();
  const cleanDriverName = String(repartidorNombre || "").trim() || "Repartidor";

  return {
    ok: true,
    alerta: {
      activa: true,
      motivo: validation.motivo,
      motivoLabel: clientAlertReasonLabel(validation.motivo),
      nota: validation.nota,
      creadaEl: String(fechaISO || ""),
      creadaTimestamp: cleanTimestamp,
      repartidorId: String(repartidorId || ""),
      repartidorNombre: cleanDriverName,
    },
  };
}

/**
 * Registra o actualiza una alerta interna sobre un cliente dentro del array de clientes.
 */
export function applyClientAdminAlertMutation({
  clientes = [],
  clientId,
  motivo = "datos",
  nota = "",
  repartidorId = "",
  repartidorNombre = "",
  fechaISO = "",
  timestamp = Date.now(),
} = {}) {
  const list = Array.isArray(clientes) ? clientes : [];
  const index = list.findIndex((c) => c.id === clientId);
  if (index < 0) {
    return {
      ok: false,
      error: "Cliente no encontrado.",
      clientes: list,
      cliente: null,
      alerta: null,
    };
  }

  const built = buildClientAdminAlert({
    motivo,
    nota,
    repartidorId,
    repartidorNombre,
    fechaISO,
    timestamp,
  });

  if (!built.ok) {
    return {
      ok: false,
      error: built.error,
      clientes: list,
      cliente: null,
      alerta: null,
    };
  }

  const updatedClient = {
    ...list[index],
    alertaAdmin: built.alerta,
  };
  const nextClientes = list.slice();
  nextClientes[index] = updatedClient;

  return {
    ok: true,
    clientes: nextClientes,
    cliente: updatedClient,
    alerta: built.alerta,
  };
}

/**
 * Marca una alerta interna como resuelta/cancelada limpiándola del cliente.
 */
export function resolveClientAdminAlertMutation({ clientes = [], clientId } = {}) {
  const list = Array.isArray(clientes) ? clientes : [];
  const index = list.findIndex((c) => c.id === clientId);
  if (index < 0) {
    return {
      ok: false,
      error: "Cliente no encontrado.",
      clientes: list,
      cliente: null,
    };
  }

  const { alertaAdmin: _removed, ...cleanClient } = list[index];
  const nextClientes = list.slice();
  nextClientes[index] = cleanClient;

  return {
    ok: true,
    clientes: nextClientes,
    cliente: cleanClient,
  };
}

/**
 * Devuelve las alertas activas ordenadas de más reciente a más antigua para Administración.
 */
export function getPendingClientAdminAlerts(clientes = [], repartidores = []) {
  const driverMap = new Map(
    (Array.isArray(repartidores) ? repartidores : []).map((r) => [r.id, r])
  );

  const items = (Array.isArray(clientes) ? clientes : [])
    .filter((cliente) => hasActiveClientAlert(cliente))
    .map((cliente) => {
      const alerta = cliente.alertaAdmin;
      const driverName =
        String(alerta?.repartidorNombre || "").trim() ||
        driverMap.get(alerta?.repartidorId)?.nombre ||
        driverMap.get(cliente.repartidorId)?.nombre ||
        "Repartidor";

      return {
        cliente,
        alerta,
        motivoLabel: clientAlertReasonLabel(
          alerta?.motivo,
          alerta?.motivoLabel || "Aviso al administrador"
        ),
        repartidorNombre: driverName,
      };
    })
    .sort((a, b) => {
      const tsDiff =
        (Number(b.alerta?.creadaTimestamp) || 0) -
        (Number(a.alerta?.creadaTimestamp) || 0);
      if (tsDiff !== 0) return tsDiff;
      const dateDiff = String(b.alerta?.creadaEl || "").localeCompare(
        String(a.alerta?.creadaEl || "")
      );
      if (dateDiff !== 0) return dateDiff;
      return String(a.cliente?.nombre || "").localeCompare(
        String(b.cliente?.nombre || "")
      );
    });

  return {
    count: items.length,
    items,
  };
}
