import React, { useMemo, useRef, useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { APP_BRAND_NAME } from "../appVersion";
import { C } from "../constants";
import { hoyISO, urlWhatsApp } from "../utils/formatters";
import { Btn, Card, Field, Input, Sheet, Textarea } from "./ui";
import {
  buildRemitoPrintableHtml,
  buildRemitoWhatsAppMessage,
  createRemitoFrioCalor,
} from "../remitoFrioCalor";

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

export default function RemitoFrioCalorSheet({
  cliente,
  subscription = null,
  visita = null,
  repartidorNombre = APP_BRAND_NAME,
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
