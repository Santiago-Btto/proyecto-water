export function ordenClienteEnDia(cliente, dia) {
  const ordenDelDia = cliente?.ordenPorDia?.[dia];
  const ordenGuardado =
    ordenDelDia === undefined || ordenDelDia === null || ordenDelDia === ""
      ? cliente?.orden
      : ordenDelDia;
  const orden = Number(ordenGuardado);

  return Number.isFinite(orden) && orden > 0 ? orden : Infinity;
}

export function ordenarClientesPorDia(clientes = [], dia) {
  return clientes
    .map((cliente, indice) => ({ cliente, indice }))
    .sort((a, b) => {
      const ordenA = ordenClienteEnDia(a.cliente, dia);
      const ordenB = ordenClienteEnDia(b.cliente, dia);

      if (ordenA !== ordenB) return ordenA - ordenB;

      const porNombre = (a.cliente.nombre || "").localeCompare(
        b.cliente.nombre || ""
      );

      return porNombre || a.indice - b.indice;
    })
    .map(({ cliente }) => cliente);
}

export function ubicarClienteEnDia({
  clientes = [],
  cliente,
  dia,
  despuesDeId = null,
}) {
  if (!cliente?.id || !cliente.repartidorId || !dia) return clientes;

  const clienteActualizado = {
    ...clientes.find((item) => item.id === cliente.id),
    ...cliente,
  };

  if (!(clienteActualizado.diasVisita || []).includes(dia)) return clientes;

  const clientesSinObjetivo = clientes.filter(
    (item) => item.id !== cliente.id
  );
  const rutaDelDia = ordenarClientesPorDia(
    clientesSinObjetivo.filter(
      (item) =>
        item.repartidorId === clienteActualizado.repartidorId &&
        (item.diasVisita || []).includes(dia)
    ),
    dia
  );
  const indiceReferencia = despuesDeId
    ? rutaDelDia.findIndex((item) => item.id === despuesDeId)
    : -1;
  const posicionInsercion =
    indiceReferencia >= 0 ? indiceReferencia + 1 : rutaDelDia.length;

  rutaDelDia.splice(posicionInsercion, 0, clienteActualizado);

  const ordenPorCliente = new Map(
    rutaDelDia.map((item, indice) => [item.id, indice + 1])
  );

  return [...clientesSinObjetivo, clienteActualizado].map((item) => {
    const orden = ordenPorCliente.get(item.id);

    if (!orden) return item;

    return {
      ...item,
      ordenPorDia: {
        ...(item.ordenPorDia || {}),
        [dia]: orden,
      },
    };
  });
}

/**
 * Intercambia la posición de un cliente con su vecino inmediato ("arriba" o "abajo")
 * dentro del recorrido del día para su repartidor y normaliza 1..N solo en ese día.
 */
export function moverClienteEnDia({
  clientes = [],
  clientId,
  repartidorId,
  dia,
  direccion = "arriba",
}) {
  if (!clientId || !dia) {
    return { changed: false, clientes, updatedIds: [] };
  }

  const targetClient = (clientes || []).find((c) => c.id === clientId);
  const effectiveDriverId = repartidorId ?? targetClient?.repartidorId;
  if (!targetClient || !effectiveDriverId || !(targetClient.diasVisita || []).includes(dia)) {
    return { changed: false, clientes, updatedIds: [] };
  }

  const rutaOrdenada = ordenarClientesPorDia(
    clientes.filter(
      (item) =>
        item.repartidorId === effectiveDriverId &&
        (item.diasVisita || []).includes(dia)
    ),
    dia
  );

  const currentIndex = rutaOrdenada.findIndex((item) => item.id === clientId);
  const swapIndex =
    direccion === "arriba" ? currentIndex - 1 : direccion === "abajo" ? currentIndex + 1 : -1;

  if (currentIndex < 0 || swapIndex < 0 || swapIndex >= rutaOrdenada.length) {
    return { changed: false, clientes, updatedIds: [] };
  }

  const nextRoute = rutaOrdenada.slice();
  const [moved] = nextRoute.splice(currentIndex, 1);
  nextRoute.splice(swapIndex, 0, moved);

  const orderById = new Map(
    nextRoute.map((item, idx) => [item.id, idx + 1])
  );
  const updatedIds = [];

  const nextClientes = clientes.map((item) => {
    const newOrder = orderById.get(item.id);
    if (!newOrder) return item;
    if (Number(item?.ordenPorDia?.[dia]) === newOrder) return item;
    updatedIds.push(item.id);
    return {
      ...item,
      ordenPorDia: {
        ...(item.ordenPorDia || {}),
        [dia]: newOrder,
      },
    };
  });

  return {
    changed: updatedIds.length > 0,
    clientes: nextClientes,
    updatedIds,
  };
}
