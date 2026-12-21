import React, { useState } from "react";
import { Bell, CheckCheck, ChevronRight, Edit2 } from "lucide-react";
import { C } from "../constants";
import { fechaLegible } from "../utils/formatters";
import { formatClientAddress } from "../mendozaDepartments";
import { Badge, Card } from "./ui";

export default function AvisosRepartidoresCard({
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
