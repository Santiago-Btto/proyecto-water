import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Banknote,
  Boxes,
  Check,
  ChevronRight,
  Circle,
  ClipboardList,
  CreditCard,
  HandCoins,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
} from "lucide-react";
import { C, NOMBRES_MES, NOTAS_RAPIDAS, PRODUCTOS, PRODUCTOS_RETORNABLES } from "../constants";
import {
  calcularDeltaEnvases,
  diaSemanaDeFecha,
  diaSemanaHoy,
  envasesExtraDe,
  envasesPermanentesDe,
  fechaLegible,
  formatMoney,
  hoyISO,
  proximoSabadoISO,
  stockVacio,
  textoEnvasesPrestados,
  textoExtrasPrestados,
  textoExtrasRetirados,
  textoPermanentesRetirados,
  totalEnvasesPrestados,
  totalPedido,
  uid,
  urlGoogleMaps,
  urlWhatsApp,
} from "../utils/formatters";
import {
  submitVisit,
} from "../operationalIntegrity";
import {
  deliveryQuotaFeedback,
  prepareSubscriptionVisitEdition,
  resolveClientSubscriptionForPeriod,
  splitX20Delivery,
} from "../dispenserSubscriptions";
import {
  formatClientAddress,
} from "../mendozaDepartments";
import {
  calcularLiquidacionVisitaConDeuda,
} from "../clientDebtSummary";
import {
  chargeableVisitTotal,
  clientSpecialPriceEntries,
  isComplimentaryVisit,
  resolveClientUnitPrice,
} from "../specialPricing";
import {
  CLIENTES_POR_BLOQUE,
} from "../routeListPagination";
import {
  ordenClienteEnDia,
} from "../dayRouteOrdering";
import { Badge, Btn, Card, Field, Input, Sheet, Stepper, Textarea } from "./ui";
import { getClientDebtAging, getClientExtraContainersAging, getLastClientOrder } from "../clientDeliveryInsights";

export function MostrarMasClientes({ mostrados, total, onClick }) {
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

export function ClienteVisitaCard({
  cliente,
  diaOrden = diaSemanaHoy(),
  hecho,
  noVendido,
  volverMasTarde = false,
  pendienteAnterior = false,
  pendienteDesde = null,
  citaSabado = false,
  visita,
  visitasCliente = [],
  modoOrden = false,
  puedeSubir = false,
  puedeBajar = false,
  onMoverArriba = null,
  onMoverAbajo = null,
  onClick,
}) {
  const permanentes = envasesPermanentesDe(cliente);
  const extras = envasesExtraDe(cliente);
  const tieneAbonoActivo = !!cliente.subscriptionSummary?.subscriptionId;
  const fechaHoy = hoyISO();

  const ultimoPedido = useMemo(
    () =>
      getLastClientOrder(visitasCliente, PRODUCTOS, {
        excludeVisitId: visita?.id || null,
      }),
    [visitasCliente, visita?.id]
  );
  const antiguedadDeuda = useMemo(
    () => getClientDebtAging(cliente, visitasCliente, fechaHoy),
    [cliente, visitasCliente, fechaHoy]
  );
  const antiguedadExtras = useMemo(
    () =>
      getClientExtraContainersAging(
        cliente,
        visitasCliente,
        PRODUCTOS_RETORNABLES.map((p) => p.key),
        fechaHoy
      ),
    [cliente, visitasCliente, fechaHoy]
  );

  const ordenDelDia = ordenClienteEnDia(cliente, diaOrden);
  const tieneOrden = Number.isFinite(ordenDelDia);

  return (
    <Card
      onClick={modoOrden ? undefined : onClick}
      style={{
        opacity: hecho ? 0.8 : 1,
        cursor: modoOrden ? "default" : "pointer",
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

          {ultimoPedido && (
            <div
              className="text-[11px] mt-1 truncate"
              style={{ color: C.muted }}
              title={`Último pedido (${fechaLegible(ultimoPedido.fecha)}): ${ultimoPedido.summaryText}`}
            >
              Último pedido: {ultimoPedido.summaryText}
              {ultimoPedido.fecha ? ` (${fechaLegible(ultimoPedido.fecha)})` : ""}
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
              <div className="flex items-center justify-between gap-2">
                <div
                  className="text-[10px] font-extrabold uppercase tracking-wide"
                  style={{ color: C.danger }}
                >
                  Saldo pendiente
                </div>
                {antiguedadDeuda && (
                  <div className="text-[10px] font-bold" style={{ color: C.danger }}>
                    {antiguedadDeuda.label}
                  </div>
                )}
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
                {antiguedadExtras ? ` (${antiguedadExtras.label})` : ""}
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
          {modoOrden ? (
            <>
              <button
                type="button"
                disabled={!puedeSubir}
                onClick={onMoverArriba}
                className="p-2 rounded-lg disabled:opacity-30"
                style={{
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  color: C.primary,
                }}
                aria-label={`Subir a ${cliente.nombre}`}
                title="Subir en el recorrido"
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                disabled={!puedeBajar}
                onClick={onMoverAbajo}
                className="p-2 rounded-lg disabled:opacity-30"
                style={{
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  color: C.primary,
                }}
                aria-label={`Bajar a ${cliente.nombre}`}
                title="Bajar en el recorrido"
              >
                <ArrowDown size={15} />
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export function esVolverMasTarde(visita) {
  return (
    visita &&
    !visita.vendio &&
    (visita.notas || "").trim() === "Volver más tarde"
  );
}

/**
 * Valida existencias de envases, retiros y cobros de deuda y construye el
 * documento de visita listo para persistir desde VisitaSheet.
 */
export function construirVisitaParaGuardar({
  cliente,
  visitaInicial = null,
  items = [],
  extrasPrestados = {},
  extrasRetirados = {},
  permanentes = {},
  saldoActual = {},
  stockActivo = false,
  stockRepartidor = {},
  registraVenta = true,
  quotaPreview = { excess: 0, attribution: null },
  totalVentaNormal = 0,
  metodoPagoFinal = "efectivo",
  pagadoFinal = 0,
  deudaCobradaPrevista = 0,
  deudaGeneradaPrevista = 0,
  saldoBaseEditado = 0,
  deudaBase = 0,
  cobrarDeuda = false,
  montoDeuda = 0,
  metodoDeuda = "efectivo",
  notas = "",
  volverSabado = false,
  fechaVolverSabado = null,
  fechaHoy = hoyISO(),
  diaHoy = diaSemanaHoy(),
  now = Date.now(),
  nuevoId = uid(),
}) {
  // Los únicos movimientos que cambian el stock físico de envases
  // de la camioneta son los extras prestados o retirados.
  if (stockActivo) {
    for (const p of PRODUCTOS_RETORNABLES) {
      const prestados = Number(extrasPrestados[p.key]) || 0;
      const retirados = Number(extrasRetirados[p.key]) || 0;
      const disponible = Number(stockRepartidor?.[p.key]) || 0;

      // Lo retirado vuelve a la camioneta y puede compensar
      // un préstamo realizado en la misma visita.
      const disponibleFinal = disponible + retirados;

      if (prestados > disponibleFinal) {
        return {
          ok: false,
          error: `No hay suficientes ${p.label} para prestar. La camioneta tiene ${disponible}, retira ${retirados} y estás intentando prestar ${prestados}.`,
        };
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
      return {
        ok: false,
        error: `${cliente.nombre} tiene ${totalCliente} ${p.label} en total (${extraActual} extra + ${permanenteActual} permanentes). No podés retirar ${retirados}.`,
      };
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
    return {
      ok: false,
      error: `No podés cobrar ${formatMoney(
        montoDeudaSolicitado
      )}. El saldo pendiente actual es ${formatMoney(saldoManualFinal)}.`,
    };
  }

  // Puede ser positivo o negativo.
  // Ej:
  // tenía $0 y ponemos $15.000  => +15.000
  // tenía $20.000 y ponemos $15.000 => -5.000
  const ajusteDeudaManual = saldoManualFinal - deudaBase;

  const visita = {
    id: visitaInicial?.id || nuevoId,
    clienteId: cliente.id,
    clienteNombre: cliente.nombre,
    repartidorId: cliente.repartidorId || visitaInicial?.repartidorId || "",
    fecha: visitaInicial?.fecha || fechaHoy,
    diaSemana: visitaInicial?.diaSemana || diaHoy,
    vendio: registraVenta,
    items: registraVenta
      ? items.map((item) =>
          item.tipo === "b20" ? { ...item, cantidad: quotaPreview.excess } : item
        )
      : [],
    subscriptionAttribution: quotaPreview.attribution,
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
    total: registraVenta ? totalVentaNormal : 0,
    metodoPago: registraVenta && totalVentaNormal > 0 ? metodoPagoFinal : null,
    pagos:
      registraVenta &&
      totalVentaNormal > 0 &&
      metodoPagoFinal !== "deuda" &&
      pagadoFinal > 0
        ? { [metodoPagoFinal]: pagadoFinal }
        : {},
    // Deuda NUEVA generada por esta venta.
    // Ej.: 7 sifones × $1.200 fiados = $8.400.
    deudaGenerada: deudaGeneradaFinal,
    ajusteDeudaManual,
    deudaCobrada: deudaCobradaFinal,
    metodoDeuda: deudaCobradaFinal > 0 ? metodoDeuda : null,
    notas,
    volverSabadoFecha: volverSabado ? fechaVolverSabado : null,
    timestamp: visitaInicial?.timestamp || now,
    editadoEl: visitaInicial ? now : null,
  };

  // Las visitas nuevas ya no usan "retornos".
  // Si estamos editando una visita antigua, al guardarla queda
  // migrada automáticamente al nuevo modelo de extras.
  if (visita.deudaCobrada) {
    visita.pagos = {
      ...visita.pagos,
      [metodoDeuda]: (visita.pagos[metodoDeuda] || 0) + visita.deudaCobrada,
    };
  }

  return { ok: true, visita };
}

export default function VisitaSheet({
  cliente,
  visitaInicial = null,
  precios,
  stockActivo,
  stockRepartidor,
  historialVisitas = [],
  subscriptions = [],
  modoCorreccionAdministrativa = false,
  onClose,
  onGuardar,
}) {
  const permanentes = envasesPermanentesDe(cliente);
  const saldoActual = envasesExtraDe(cliente);
  const fechaHoy = hoyISO();
  const ultimoPedido = useMemo(
    () =>
      getLastClientOrder(historialVisitas, PRODUCTOS, {
        excludeVisitId: visitaInicial?.id || null,
      }),
    [historialVisitas, visitaInicial?.id]
  );
  const antiguedadDeuda = useMemo(
    () => getClientDebtAging(cliente, historialVisitas, fechaHoy),
    [cliente, historialVisitas, fechaHoy]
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
        // Al editar una visita (tanto repartidor como admin), el selector de 20L
        // inicia con el total entregado en esa visita (excedente + bidones del abono).
        cantidad:
          p.key === "b20"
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

  const [errorStock, setErrorStock] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Historial rápido dentro de la visita. Se mantiene cerrado por defecto
  // para no molestar durante el reparto y se consulta solo cuando hace falta.
  const [mostrarHistorialCompras, setMostrarHistorialCompras] =
    useState(false);
  const [mostrarProductosAdicionales, setMostrarProductosAdicionales] =
    useState(() =>
      (visitaInicial?.items || []).some(
        (item) => item.tipo !== "b20" && Number(item.cantidad) > 0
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
  // préstamos o retiros, abrir automáticamente.
  // En abonos se mantiene cerrado: el repartidor lo abre solo si necesita
  // registrar un movimiento de envases.
  if (!visitaInicial || tieneAbonoActivo) return false;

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

  if (hayMovimientoExtra && !tieneAbonoActivo) {
    setMostrarExtras(true);
  }
}, [extrasPrestados, extrasRetirados, tieneAbonoActivo]);

  const total = totalPedido(items);
  const modoAbono = tieneAbonoActivo;
  const b20Quantity = Number(items.find((item) => item.tipo === "b20")?.cantidad) || 0;
  const precioB20Visita = items.find((item) => item.tipo === "b20")?.precioUnitario || 0;
  const quotaPreview = splitX20Delivery({ quantity: b20Quantity, subscription: subscriptionParaCorreccion, unitPrice: precioB20Visita });
  const quotaFeedback = deliveryQuotaFeedback({ quantity: b20Quantity, subscription: subscriptionParaCorreccion, unitPrice: precioB20Visita, mutationError: errorStock });
  const subscriptionAttributionFinal = quotaPreview.attribution;
  const totalVentaNormal = chargeableVisitTotal(items, quotaPreview.covered);
  const tieneOtrosProductos = items.some(
    (item) => item.tipo !== "b20" && Number(item.cantidad) > 0
  );
  const tieneVentaNormalEnAbono = quotaPreview.excess > 0 || tieneOtrosProductos;
  const registraVenta = modoAbono
    ? b20Quantity > 0 || tieneOtrosProductos
    : vendio;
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
      ? totalVentaNormal
      : 0
    : total;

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

  function repetirUltimoPedido() {
    if (!ultimoPedido) return;
    setErrorStock("");
    setVendio(true);

    const nextItems = PRODUCTOS.map((p) => {
      const cantidadAnterior = Number(ultimoPedido.quantitiesByKey?.[p.key]) || 0;
      const existing = items.find((it) => it.tipo === p.key);
      return {
        tipo: p.key,
        cantidad: cantidadAnterior,
        precioUnitario:
          existing?.precioUnitario ??
          resolveClientUnitPrice(cliente, p.key, precios[p.key]),
      };
    });
    setItems(nextItems);

    if (
      modoAbono &&
      nextItems.some((it) => it.tipo !== "b20" && it.cantidad > 0)
    ) {
      setMostrarProductosAdicionales(true);
    }

    setExtrasPrestados((prev) => {
      const siguiente = { ...prev };
      PRODUCTOS_RETORNABLES.forEach((p) => {
        if (extrasTocados.has(p.key)) return;
        const cantidad = Number(ultimoPedido.quantitiesByKey?.[p.key]) || 0;
        const envasesQueYaTiene =
          (Number(permanentes[p.key]) || 0) + (Number(saldoActual[p.key]) || 0);
        siguiente[p.key] = Math.max(0, cantidad - envasesQueYaTiene);
      });
      return siguiente;
    });

    if (["efectivo", "mercadopago", "deuda"].includes(ultimoPedido.metodoPago)) {
      setMetodoPago(ultimoPedido.metodoPago);
    }
    setMontoPagado(null);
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

  async function guardar() {
    setErrorStock("");

    const construccion = construirVisitaParaGuardar({
      cliente,
      visitaInicial,
      items,
      extrasPrestados,
      extrasRetirados,
      permanentes,
      saldoActual,
      stockActivo,
      stockRepartidor,
      registraVenta,
      quotaPreview: {
        ...quotaPreview,
        attribution: subscriptionAttributionFinal,
      },
      totalVentaNormal,
      metodoPagoFinal,
      pagadoFinal,
      deudaCobradaPrevista,
      deudaGeneradaPrevista,
      saldoBaseEditado,
      deudaBase,
      cobrarDeuda,
      montoDeuda,
      metodoDeuda,
      notas,
      volverSabado,
      fechaVolverSabado,
    });
    if (!construccion.ok) {
      setErrorStock(
        construccion.error ||
          "No se pudo preparar la visita. Revisá los datos antes de guardar."
      );
      return;
    }

    const { visita } = construccion;
    const result = await submitVisit({
      sale: {
        vendio: registraVenta,
        items: visita.items,
        total: visita.total,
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
    if (!result.ok) {
      setErrorStock(
        result.inlineError ||
          "No se pudo guardar la visita. Intentá nuevamente."
      );
    }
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
      </div>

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
                                            {bidonesDeAbono}× 20L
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
          ? `${formatMoney(saldoPendienteManual)}${
              antiguedadDeuda ? ` · ${antiguedadDeuda.label}` : ""
            }`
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
            <div>
              <div
                className="text-xs font-bold"
                style={{ color: C.danger }}
              >
                Deuda anterior: {formatMoney(saldoPendienteManual)}
              </div>
              {antiguedadDeuda && (
                <div className="text-[10px]" style={{ color: C.danger }}>
                  Pendiente {antiguedadDeuda.label} (desde{" "}
                  {fechaLegible(antiguedadDeuda.sinceISO)})
                </div>
              )}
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
          {!visitaInicial && ultimoPedido && (
            <div
              className="rounded-xl px-3 py-2 mb-3 flex items-center justify-between gap-2"
              style={{
                background: C.accentSoft,
                border: `1px solid ${C.border}`,
              }}
            >
              <div className="min-w-0 flex-1">
                <div
                  className="text-[10px] font-extrabold uppercase tracking-wide"
                  style={{ color: C.primary }}
                >
                  Último pedido{" "}
                  {ultimoPedido.fecha
                    ? `(${fechaLegible(ultimoPedido.fecha)})`
                    : ""}
                </div>
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: C.ink }}
                >
                  {ultimoPedido.summaryText}
                </div>
              </div>
              <button
                type="button"
                onClick={repetirUltimoPedido}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 flex-shrink-0"
                style={{ background: C.primary, color: "#fff" }}
              >
                <RotateCcw size={12} />
                <span>Repetir</span>
              </button>
            </div>
          )}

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
              (p) => !modoAbono || p.key === "b20" || mostrarProductosAdicionales
            ).map((p) => {
              const idx = PRODUCTOS.findIndex((item) => item.key === p.key);
              const cant = items[idx].cantidad;

              return (
                <div key={p.key}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">
                        {modoAbono && p.key === "b20"
                          ? "Bidón 20 L · entrega de abono"
                          : p.label}
                      </div>

                      {(!modoAbono || p.key !== "b20") && <div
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
                      label={p.label}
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
                <div className="flex items-center justify-between text-xs mb-1">
                  <span style={{ color: C.muted }}>
                    Lo que se deja hoy
                  </span>
                  <span className="font-mono font-bold" style={{ color: C.ink }}>
                    {formatMoney(ventaHoy)}
                  </span>
                </div>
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
                className="flex items-center justify-between mb-3 pt-2"
                style={{
                  borderTop: `1px dashed ${C.border}`,
                }}
              >
                <span className="text-sm font-bold">
                  Total
                </span>
                <span className="font-mono font-extrabold text-lg">
                  {formatMoney(ventaHoy)}
                </span>
              </div>
            )
          )}

          {registraVenta && totalVentaNormal === 0 && (
            <div className="text-xs font-bold mb-3" style={{ color: C.success }}>
              {modoAbono && !tieneVentaNormalEnAbono
                ? "Entrega cubierta por abono"
                : "Entrega sin cargo · no hay importe para cobrar ni fiar"}
            </div>
          )}

          {registraVenta && totalVentaNormal > 0 && <Field label={modoAbono ? "Cobrar excedente y productos extra" : "Forma de pago"}>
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
        <div
          className="text-xs font-bold"
          style={{ color: C.warning }}
        >
          Movimiento de envases
        </div>

        <div
          className="text-[10px]"
          style={{ color: C.muted }}
        >
          Prestar extras o retirar envases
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
                      label={`Prestó ${p.label}`}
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
                      label={`Retiró ${p.label}`}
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
    </Card>
  )}
</div>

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
    </Sheet>
  );
}
