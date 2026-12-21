import React, { useMemo } from "react";
import {
  ArrowLeft,
  ClipboardList,
  Edit2,
  MapPin,
  MessageCircle,
} from "lucide-react";
import { C, NOMBRES_MES, PRODUCTOS, PRODUCTOS_RETORNABLES } from "../constants";
import {
  envasesExtraDe,
  envasesPermanentesDe,
  fechaLegible,
  formatMoney,
  hoyISO,
  resumenPreciosEspeciales,
  textoDevoluciones,
  textoEnvasesPrestados,
  textoExtrasPrestados,
  textoExtrasRetirados,
  textoPermanentesRetirados,
  totalEnvasesPrestados,
  urlGoogleMaps,
  urlWhatsApp,
} from "../utils/formatters";
import { formatClientAddress } from "../mendozaDepartments";
import { formatVisitProductsText } from "../dispenserSubscriptions";
import { clientSpecialPriceEntries, isComplimentaryVisit } from "../specialPricing";
import {
  getClientDebtAging,
  getClientExtraContainersAging,
} from "../clientDeliveryInsights";
import { Badge, Btn, Card, EmptyState } from "./ui";

export default function ClienteHistorial({ cliente, db, onBack, onEditar }) {
  const fechaHoy = hoyISO();
  const visitas = useMemo(
    () =>
      (db.visitas || [])
        .filter((v) => v.clienteId === cliente.id)
        .slice()
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
    [db.visitas, cliente.id]
  );

  const antiguedadDeuda = useMemo(
    () => getClientDebtAging(cliente, visitas, fechaHoy),
    [cliente, visitas, fechaHoy]
  );
  const antiguedadExtras = useMemo(
    () =>
      getClientExtraContainersAging(
        cliente,
        visitas,
        PRODUCTOS_RETORNABLES.map((p) => p.key),
        fechaHoy
      ),
    [cliente, visitas, fechaHoy]
  );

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
        <button
          onClick={onBack}
          className="text-xs font-bold flex items-center gap-1"
          style={{ color: C.primary }}
        >
          <ArrowLeft size={14} /> Volver a clientes
        </button>
        <Btn size="sm" variant="ghost" icon={Edit2} onClick={onEditar}>
          Editar
        </Btn>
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
              <span>
                {formatClientAddress(cliente.direccion, cliente.departamento)}
              </span>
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
                <div
                  className="text-[10px] font-bold"
                  style={{ color: C.danger }}
                >
                  {antiguedadDeuda.label} ({fechaLegible(antiguedadDeuda.sinceISO)})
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
        <div className="flex flex-wrap gap-1.5 mt-2">
          {(cliente.diasVisita || []).map((d) => (
            <Badge key={d} tone="accent">
              {d.slice(0, 3)}
            </Badge>
          ))}
          {totalEnvasesPrestados(envasesPermanentesDe(cliente)) > 0 && (
            <Badge tone="accent">
              Permanentes:{" "}
              {textoEnvasesPrestados(envasesPermanentesDe(cliente))}
            </Badge>
          )}
          {totalEnvasesPrestados(envasesExtraDe(cliente)) > 0 && (
            <Badge tone="warning">
              Extra: {textoEnvasesPrestados(envasesExtraDe(cliente))}
              {antiguedadExtras ? ` (${antiguedadExtras.label})` : ""}
            </Badge>
          )}
          {cliente.maquinaFrioCalor && <Badge tone="accent">Máquina F/C</Badge>}
          {clientSpecialPriceEntries(cliente).length > 0 && (
            <Badge tone="accent">
              Precios especiales: {resumenPreciosEspeciales(cliente)}
            </Badge>
          )}
        </div>
      </Card>

      {meses.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Sin compras registradas"
          text="Todavía no hay historial para este cliente."
        />
      ) : (
        meses.map((mes) => {
          const items = grupos[mes];
          const facturado = items.reduce((s, v) => s + (v.total || 0), 0);
          const efectivo = items.reduce(
            (s, v) => s + (v.pagos?.efectivo || 0),
            0
          );
          const mp = items.reduce(
            (s, v) => s + (v.pagos?.mercadopago || 0),
            0
          );
          const fiado = items.reduce((s, v) => s + (v.deudaGenerada || 0), 0);
          return (
            <div key={mes} className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div
                  className="text-xs font-extrabold uppercase tracking-wide"
                  style={{ color: C.muted }}
                >
                  {nombreMes(mes)}
                </div>
                <div className="font-mono text-xs font-bold">
                  {formatMoney(facturado)}
                </div>
              </div>
              {(efectivo > 0 || mp > 0 || fiado > 0) && (
                <div className="flex gap-1.5 mb-2 flex-wrap">
                  {efectivo > 0 && (
                    <Badge tone="success">Efectivo {formatMoney(efectivo)}</Badge>
                  )}
                  {mp > 0 && <Badge tone="accent">MP {formatMoney(mp)}</Badge>}
                  {fiado > 0 && (
                    <Badge tone="danger">Fiado {formatMoney(fiado)}</Badge>
                  )}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {items.map((v) => (
                  <Card key={v.id}>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold" style={{ color: C.muted }}>
                        {fechaLegible(v.fecha)}
                      </div>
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
                        {formatVisitProductsText(v, PRODUCTOS)}
                        {v.metodoPago && (
                          <>
                            {" "}
                            ·{" "}
                            {
                              {
                                efectivo: "Efectivo",
                                mercadopago: "Mercado Pago",
                                deuda: "Fiado",
                              }[v.metodoPago]
                            }
                          </>
                        )}
                      </div>
                    )}
                    {v.deudaCobrada > 0 && (
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: C.success }}
                      >
                        Cobró deuda vieja: {formatMoney(v.deudaCobrada)}
                      </div>
                    )}
                    {textoExtrasPrestados(v) && (
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: C.warning }}
                      >
                        Prestó extra: {textoExtrasPrestados(v)}
                      </div>
                    )}
                    {textoExtrasRetirados(v) && (
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: C.success }}
                      >
                        Retiró extra: {textoExtrasRetirados(v)}
                      </div>
                    )}
                    {textoPermanentesRetirados(v) && (
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: C.success }}
                      >
                        Devolvió permanente: {textoPermanentesRetirados(v)}
                      </div>
                    )}
                    {v.volverSabadoFecha && (
                      <div
                        className="text-xs mt-0.5"
                        style={{ color: C.warning }}
                      >
                        Volver el sábado: {fechaLegible(v.volverSabadoFecha)}
                      </div>
                    )}
                    {!v.extrasPrestados &&
                      !v.extrasRetirados &&
                      !v.permanentesRetirados &&
                      textoDevoluciones(v) && (
                        <div
                          className="text-xs mt-0.5"
                          style={{ color: C.success }}
                        >
                          Devolvió (registro anterior):{" "}
                          {textoDevoluciones(v)}
                        </div>
                      )}
                    {v.notas && (
                      <div
                        className="text-xs mt-0.5 italic"
                        style={{ color: C.mutedLight }}
                      >
                        {v.notas}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
