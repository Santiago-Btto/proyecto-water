import React, { useMemo, useState } from "react";
import { AlertCircle, ChevronRight, Save } from "lucide-react";
import { C, PRODUCTOS, PRODUCTOS_RETORNABLES } from "../constants";
import {
  envasesExtraDe,
  envasesPermanentesDe,
  envasesVacio,
  formatMoney,
  textoEnvasesPrestados,
  totalEnvasesPrestados,
} from "../utils/formatters";
import { MENDOZA_DEPARTMENTS, formatClientAddress, isMendozaDepartment } from "../mendozaDepartments";
import { ordenarClientesPorDia } from "../dayRouteOrdering";
import { resolveFormDefaultDays } from "../driverClientSave";
import { clientSpecialPriceEntries, savedSpecialPrices } from "../specialPricing";
import { findPotentialDuplicateClients } from "../clientDuplicateCheck";
import { Badge, Btn, Card, DayPills, Field, Input, Stepper, Textarea } from "./ui";

export default function ClienteForm({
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
        nombre: initial.nombre || "",
        direccion: initial.direccion || "",
        telefono: initial.telefono || "",
        diasVisita: Array.isArray(initial.diasVisita)
          ? initial.diasVisita
          : resolveFormDefaultDays(null, defaultDiasVisita),
        repartidorId: initial.repartidorId ?? (repartidores[0]?.id || ""),
        envasesPermanentes: envasesPermanentesDe(initial),
        envasesExtra: envasesExtraDe(initial),
        maquinaFrioCalor: initial.maquinaFrioCalor ?? false,
        departamento: isMendozaDepartment(initial.departamento) ? initial.departamento : "",
      };
    }
    return {
      nombre: "",
      direccion: "",
      departamento: "",
      telefono: "",
      notas: "",
      diasVisita: resolveFormDefaultDays(null, defaultDiasVisita),
      repartidorId: repartidores[0]?.id || "",
      envasesPermanentes: envasesVacio(),
      envasesExtra: envasesVacio(),
      maquinaFrioCalor: false,
      deudaAcumulada: 0,
      orden: "",
      activo: true,
    };
  });
  const [error, setError] = useState("");
  const [ubicacionesPorDia, setUbicacionesPorDia] = useState({});
  const [mostrarSaldoPendiente, setMostrarSaldoPendiente] = useState(
    () => Number(initial?.deudaAcumulada || 0) > 0
  );
  const [preciosEspecialesActivos, setPreciosEspecialesActivos] = useState(
    () => clientSpecialPriceEntries(initial).length > 0
  );
  const [extrasEditadosManualmente, setExtrasEditadosManualmente] = useState(false);

  const posiblesDuplicados = useMemo(
    () =>
      findPotentialDuplicateClients({
        clientes,
        nombre: f.nombre,
        direccion: f.direccion,
        telefono: f.telefono,
        excludeClientId: initial?.id || null,
      }),
    [clientes, f.nombre, f.direccion, f.telefono, initial?.id]
  );

  function submit() {
    if (!f.nombre.trim()) return setError("Ingresá el nombre del cliente.");
    if (!f.direccion.trim()) return setError("Ingresá la dirección.");
    if (f.diasVisita.length === 0) return setError("Elegí al menos un día de visita.");
    if (isAdmin && !f.repartidorId) return setError("Asigná un repartidor.");
    if (
      isAdmin &&
      preciosEspecialesActivos &&
      Object.values(f.preciosEspeciales || {}).some(
        (valor) => valor !== "" && (!Number.isFinite(Number(valor)) || Number(valor) < 0)
      )
    ) {
      return setError("Los precios especiales deben ser $0 o importes positivos.");
    }
    onSave({
      ...f,
      ...(isAdmin && { preciosEspeciales: savedSpecialPrices(f, preciosEspecialesActivos) }),
      _ubicacionesPorDia: f.diasVisita.map((dia) => ({
        dia,
        ubicacion: ubicacionesPorDia[dia] || (initial ? "mantener" : "final"),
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
      <Field label="Nombre *">
        <Input
          value={f.nombre}
          onChange={(e) => setF({ ...f, nombre: e.target.value })}
          placeholder="Ej: Familia Gómez"
        />
      </Field>
      <Field label="Dirección *">
        <Input
          value={f.direccion}
          onChange={(e) => setF({ ...f, direccion: e.target.value })}
          placeholder="Calle 123"
        />
      </Field>
      <Field label="Departamento (Mendoza)">
        <select
          value={f.departamento}
          onChange={(e) => setF({ ...f, departamento: e.target.value })}
          className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
        >
          <option value="">Sin asignar</option>
          {MENDOZA_DEPARTMENTS.map((departamento) => (
            <option key={departamento} value={departamento}>
              {departamento}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Teléfono">
        <Input
          value={f.telefono}
          onChange={(e) => setF({ ...f, telefono: e.target.value })}
          placeholder="Ej: 261 555 5555"
          inputMode="tel"
        />
      </Field>

      {posiblesDuplicados.length > 0 && (
        <Card
          className="mb-3 !p-3"
          style={{ background: C.warningBg, border: `1px solid ${C.warning}` }}
        >
          <div
            className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 mb-1.5"
            style={{ color: C.warning }}
          >
            <AlertCircle size={14} />
            <span>Posible cliente duplicado</span>
          </div>
          <div className="text-[11px] mb-2" style={{ color: C.muted }}>
            Ya existe un registro parecido. Revisalo antes de guardar para evitar cuentas duplicadas:
          </div>
          <div className="flex flex-col gap-1.5">
            {posiblesDuplicados.map(({ cliente: dup, reasons }) => {
              const repDup = (repartidores || []).find((r) => r.id === dup.repartidorId);
              return (
                <div
                  key={`dup-${dup.id}`}
                  className="rounded-xl px-2.5 py-2"
                  style={{ background: C.surface, border: `1px solid ${C.border}` }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold">{dup.nombre}</span>
                    <div className="flex gap-1 flex-wrap">
                      {reasons.map((reason) => (
                        <Badge key={`${dup.id}-${reason}`} tone="warning">
                          {reason}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: C.muted }}>
                    {formatClientAddress(dup.direccion, dup.departamento)}
                    {dup.telefono ? ` · ${dup.telefono}` : ""}
                    {repDup ? ` · ${repDup.nombre}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Field label="Día(s) de visita *">
        <DayPills
          value={f.diasVisita}
          onChange={(v) => setF({ ...f, diasVisita: v })}
        />
      </Field>
      {f.diasVisita.map((dia) => {
        const clientesDelDia = clientesParaUbicarEnDia(dia);
        const ubicacion = ubicacionesPorDia[dia] || (initial ? "mantener" : "final");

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
              {initial && <option value="mantener">Mantener ubicación actual</option>}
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
            onChange={(e) => setF({ ...f, repartidorId: e.target.value })}
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <option value="">Elegir…</option>
            {repartidores.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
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
              style={{
                background: preciosEspecialesActivos ? C.primary : C.bg,
                color: preciosEspecialesActivos ? "#fff" : C.muted,
              }}
            >
              Sí
            </button>
            <button
              type="button"
              aria-pressed={!preciosEspecialesActivos}
              onClick={() => setPreciosEspecialesActivos(false)}
              className="flex-1 py-2 rounded-xl font-bold text-sm"
              style={{
                background: !preciosEspecialesActivos ? C.primary : C.bg,
                color: !preciosEspecialesActivos ? "#fff" : C.muted,
              }}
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
                  <div
                    key={producto.key}
                    className="flex items-center justify-between gap-3"
                  >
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
                      style={{
                        background: C.bg,
                        border: `1px solid ${C.border}`,
                        color: C.ink,
                      }}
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
          <button
            type="button"
            onClick={() => setF({ ...f, maquinaFrioCalor: true })}
            className="flex-1 py-2 rounded-xl font-bold text-sm"
            style={{
              background: f.maquinaFrioCalor ? C.primary : C.bg,
              color: f.maquinaFrioCalor ? "#fff" : C.muted,
            }}
          >
            Sí
          </button>
          <button
            type="button"
            onClick={() => setF({ ...f, maquinaFrioCalor: false })}
            className="flex-1 py-2 rounded-xl font-bold text-sm"
            style={{
              background: !f.maquinaFrioCalor ? C.primary : C.bg,
              color: !f.maquinaFrioCalor ? "#fff" : C.muted,
            }}
          >
            No
          </button>
        </div>
      </Field>

      {isAdmin && (
        <div className="mb-3">
          <button
            type="button"
            onClick={() => setMostrarSaldoPendiente(!mostrarSaldoPendiente)}
            className="w-full rounded-xl px-3 py-3 flex items-center justify-between"
            style={{
              background: Number(f.deudaAcumulada || 0) > 0 ? C.dangerBg : C.surface,
              border: `1px solid ${
                Number(f.deudaAcumulada || 0) > 0 ? C.danger : C.border
              }`,
            }}
          >
            <div className="text-left">
              <div
                className="text-xs font-bold"
                style={{
                  color: Number(f.deudaAcumulada || 0) > 0 ? C.danger : C.ink,
                }}
              >
                Saldo antes de esta visita
              </div>
              <div className="text-[10px]" style={{ color: C.muted }}>
                {Number(f.deudaAcumulada || 0) > 0
                  ? formatMoney(f.deudaAcumulada)
                  : "Sin deuda registrada"}
              </div>
            </div>
            <ChevronRight
              size={17}
              color={Number(f.deudaAcumulada || 0) > 0 ? C.danger : C.muted}
              style={{
                transform: mostrarSaldoPendiente ? "rotate(90deg)" : "rotate(0deg)",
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
                      deudaAcumulada: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  placeholder="0"
                />
              </Field>
              {Number(f.deudaAcumulada || 0) > 0 && (
                <div className="rounded-xl px-3 py-2" style={{ background: "#fff" }}>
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
          <Field
            label="Envases permanentes"
            hint="Stock fijo asignado al cliente. Solo el administrador puede modificarlo."
          >
            <div className="flex flex-col gap-2">
              {PRODUCTOS_RETORNABLES.map((p) => (
                <div key={p.key} className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{p.label}</span>
                  <Stepper
                    value={f.envasesPermanentes[p.key] || 0}
                    onChange={(v) =>
                      setF({
                        ...f,
                        envasesPermanentes: { ...f.envasesPermanentes, [p.key]: v },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </Field>
          <Field
            label="Envases extra"
            hint="Envases adicionales que actualmente tiene el cliente. El administrador puede corregirlos manualmente."
          >
            <Card style={{ background: C.warningBg, border: "none" }}>
              <div className="flex flex-col gap-2">
                {PRODUCTOS_RETORNABLES.map((p) => (
                  <div key={p.key} className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold">{p.label}</div>
                      <div className="text-[10px]" style={{ color: C.muted }}>
                        Extra actual
                      </div>
                    </div>
                    <Stepper
                      value={Number(f.envasesExtra?.[p.key]) || 0}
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
          <div className="text-xs font-bold" style={{ color: C.primary }}>
            Envases permanentes
          </div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            {textoEnvasesPrestados(f.envasesPermanentes)}
          </div>
        </Card>
      )}
      {!isAdmin && totalEnvasesPrestados(f.envasesExtra) > 0 && (
        <Card style={{ background: C.warningBg, border: "none" }} className="mb-3">
          <div className="text-xs font-bold" style={{ color: C.warning }}>
            Envases extra
          </div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            {textoEnvasesPrestados(f.envasesExtra)}
          </div>
        </Card>
      )}
      <Field label="Dato extra / notas">
        <Textarea
          rows={2}
          value={f.notas}
          onChange={(e) => setF({ ...f, notas: e.target.value })}
          placeholder="Ej: dejar en portón, perro suelto, etc."
        />
      </Field>
      {error && (
        <div className="text-xs font-semibold mb-2" style={{ color: C.danger }}>
          {error}
        </div>
      )}
      <div className="flex gap-2 mt-2">
        <Btn variant="ghost" onClick={onCancel} full>
          Cancelar
        </Btn>
        <Btn onClick={submit} full icon={Save}>
          Guardar
        </Btn>
      </div>
    </div>
  );
}
