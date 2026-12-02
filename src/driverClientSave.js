import { ubicarClienteEnDia } from "./dayRouteOrdering";

/**
 * Resolves the initial `diasVisita` array for `ClienteForm`, applying
 * `defaultDiasVisita` only when creating a new client (`!initial`).
 */
export function resolveFormDefaultDays(initial, defaultDiasVisita = []) {
  if (initial) {
    return Array.isArray(initial.diasVisita) ? initial.diasVisita : [];
  }
  return Array.isArray(defaultDiasVisita) ? defaultDiasVisita : [];
}

/**
 * Builds the updated `clientes` list after a driver creates or edits a client,
 * preserving container balances on edits and applying per-day route ordering.
 */
export function buildDriverClientMutation({
  clientes = [],
  repartidorId,
  formData,
  newId,
  todayISO,
  emptyContainersFn,
  envasesPermanentesDeFn,
  envasesExtraDeFn,
}) {
  const nextClientes = [...(clientes || [])];
  const ubicacionesPorDia = formData?._ubicacionesPorDia || [];
  const { _ubicacionesPorDia, ...datosCliente } = formData || {};

  let clienteObjetivoId = formData?.id || null;

  if (formData?.id) {
    const idx = nextClientes.findIndex((c) => c.id === formData.id);
    if (idx < 0 || nextClientes[idx].repartidorId !== repartidorId) {
      return { ok: false, clientes: nextClientes, cliente: null };
    }

    const actualizado = {
      ...nextClientes[idx],
      ...datosCliente,
      repartidorId,
      envasesPermanentes: envasesPermanentesDeFn(nextClientes[idx]),
      envasesExtra: envasesExtraDeFn(nextClientes[idx]),
    };
    delete actualizado.envasesPrestados;
    nextClientes[idx] = actualizado;
  } else {
    const nuevo = {
      ...datosCliente,
      id: newId,
      repartidorId,
      deudaAcumulada: Math.max(0, Number(formData?.deudaAcumulada) || 0),
      envasesPermanentes: emptyContainersFn(),
      envasesExtra: emptyContainersFn(),
      creadoEl: todayISO,
    };
    delete nuevo.envasesPrestados;
    nextClientes.push(nuevo);
    clienteObjetivoId = nuevo.id;
  }

  let reordered = nextClientes;
  ubicacionesPorDia
    .filter(({ dia, ubicacion }) => dia && ubicacion && ubicacion !== "mantener")
    .forEach(({ dia, ubicacion }) => {
      const clienteReordenado = reordered.find((c) => c.id === clienteObjetivoId);
      if (!clienteReordenado) return;
      const despuesDeId = ubicacion.startsWith("despues:")
        ? ubicacion.slice("despues:".length)
        : null;

      reordered = ubicarClienteEnDia({
        clientes: reordered,
        cliente: clienteReordenado,
        dia,
        despuesDeId,
      });
    });

  return {
    ok: true,
    clientes: reordered,
    cliente: reordered.find((c) => c.id === clienteObjetivoId) || null,
  };
}
