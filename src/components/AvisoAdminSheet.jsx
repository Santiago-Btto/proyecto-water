import React, { useState } from "react";
import { Bell } from "lucide-react";
import { C } from "../constants";
import { CLIENT_ALERT_REASONS, hasActiveClientAlert } from "../clientAdminAlerts";
import { Btn, Field, Sheet, Textarea } from "./ui";

export default function AvisoAdminSheet({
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
