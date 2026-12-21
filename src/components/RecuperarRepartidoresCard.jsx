import React, { useEffect, useState } from "react";
import { AlertCircle, RotateCcw, X } from "lucide-react";
import { C, PRODUCTOS } from "../constants";
import { clone, formatMoney } from "../utils/formatters";
import {
  dismissRecoveryNotice,
  findOrphanedDriverProfiles,
  getRecoverySignature,
  hasAnyConfiguredPrice,
  hasNonEmptyStock,
  inferPricesFromVisits,
  isRecoveryDismissed,
  restoreDriverProfile,
} from "../driverRecovery";
import { Btn, Card, Input } from "./ui";

export default function RecuperarRepartidoresCard({
  db,
  mutate,
  defaultDriverName = "Repartidor",
}) {
  const orphans = findOrphanedDriverProfiles({
    clientes: db?.clientes,
    visitas: db?.visitas,
    stock: db?.stock,
    repartidores: db?.config?.repartidores,
  });

  const needsPrices = !hasAnyConfiguredPrice(db?.config?.precios);
  const inferredPrices = needsPrices
    ? inferPricesFromVisits({
        visitas: db?.visitas,
        clientes: db?.clientes,
        productKeys: PRODUCTOS.map((p) => p.key),
      })
    : {};
  const hasInferredPrices = Object.values(inferredPrices).some(
    (price) => Number(price) > 0
  );
  const needsStockReactivation =
    !db?.config?.stockActivo && hasNonEmptyStock(db?.stock);

  const signature = getRecoverySignature({
    orphanIds: orphans.map((o) => o.id),
    needsPrices: needsPrices && hasInferredPrices,
    needsStock: needsStockReactivation,
  });

  const [namesById, setNamesById] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [dismissedLocalSig, setDismissedLocalSig] = useState("");

  useEffect(() => {
    setNamesById((prev) => {
      const next = { ...prev };
      let changed = false;
      orphans.forEach((orphan, index) => {
        if (!next[orphan.id]) {
          next[orphan.id] =
            orphans.length === 1
              ? defaultDriverName
              : `${defaultDriverName} ${index + 1}`;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [orphans.map((o) => o.id).join("|"), defaultDriverName]);

  if (
    !signature ||
    dismissedLocalSig === signature ||
    isRecoveryDismissed({ config: db?.config, signature })
  ) {
    return null;
  }

  function handleDismiss() {
    setDismissedLocalSig(signature);
    const next = clone(db);
    next.config = dismissRecoveryNotice({
      config: next.config || {},
      signature,
    });
    mutate(next);
  }

  function handleRestoreDriver(orphanId) {
    const result = restoreDriverProfile({
      config: db.config,
      id: orphanId,
      nombre: namesById[orphanId] || defaultDriverName,
    });
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setErrorMsg("");
    const next = clone(db);
    next.config = result.config;
    mutate(next);
  }

  function handleRestorePrices() {
    const next = clone(db);
    next.config.precios = {
      ...(next.config.precios || {}),
      ...inferredPrices,
    };
    mutate(next);
  }

  function handleReactivateStock() {
    const next = clone(db);
    next.config.stockActivo = true;
    mutate(next);
  }

  return (
    <Card
      className="mb-4"
      style={{
        background: C.warningBg,
        border: `1.5px solid ${C.warning}`,
      }}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-start gap-2">
          <AlertCircle size={18} color={C.warning} className="flex-shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-extrabold" style={{ color: C.warning }}>
              Recuperación de perfiles y ajustes
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.ink }}>
              Tus clientes, visitas y stock están a salvo en la base de datos.
              Podés restaurar los vínculos originales con un toque.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Quitar aviso"
          title="Quitar aviso"
          className="p-1 rounded-lg active:bg-black/5 flex-shrink-0"
        >
          <X size={16} color={C.muted} />
        </button>
      </div>

      {orphans.length > 0 && (
        <div className="flex flex-col gap-2 mt-3">
          {orphans.map((orphan, idx) => (
            <div
              key={orphan.id}
              className="rounded-xl p-3"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
            >
              <div className="text-xs font-bold" style={{ color: C.ink }}>
                Repartidor vinculado ({orphan.clientesCount} cliente
                {orphan.clientesCount === 1 ? "" : "s"} · {orphan.visitasCount}{" "}
                visita{orphan.visitasCount === 1 ? "" : "s"})
              </div>
              {orphan.hasStock && (
                <div className="text-[11px] mt-0.5" style={{ color: C.muted }}>
                  En camioneta: {orphan.stock.b20}×20L · {orphan.stock.b12}×12L ·{" "}
                  {orphan.stock.sifon}×Sifón
                </div>
              )}
              <div className="flex gap-2 mt-2">
                <Input
                  value={
                    namesById[orphan.id] ??
                    (orphans.length === 1
                      ? defaultDriverName
                      : `${defaultDriverName} ${idx + 1}`)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setNamesById((prev) => ({ ...prev, [orphan.id]: val }));
                    setErrorMsg("");
                  }}
                  placeholder="Nombre del repartidor"
                />
                <Btn
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => handleRestoreDriver(orphan.id)}
                >
                  Recuperar
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="text-xs font-semibold mt-2" style={{ color: C.danger }}>
          {errorMsg}
        </div>
      )}

      {needsPrices && hasInferredPrices && (
        <div
          className="rounded-xl p-3 mt-3"
          style={{ background: C.surface, border: `1px solid ${C.border}` }}
        >
          <div className="text-xs font-bold mb-1" style={{ color: C.ink }}>
            Precios detectados de últimas ventas
          </div>
          <div className="text-[11px] mb-2" style={{ color: C.muted }}>
            {PRODUCTOS.filter((p) => inferredPrices[p.key] > 0)
              .map((p) => `${p.corto}: ${formatMoney(inferredPrices[p.key])}`)
              .join(" · ")}
          </div>
          <Btn size="sm" variant="subtle" onClick={handleRestorePrices}>
            Restaurar estos precios
          </Btn>
        </div>
      )}

      {needsStockReactivation && (
        <div
          className="rounded-xl p-3 mt-3 flex items-center justify-between gap-2"
          style={{ background: C.surface, border: `1px solid ${C.border}` }}
        >
          <div className="text-xs font-semibold" style={{ color: C.ink }}>
            Hay stock cargado en camionetas
          </div>
          <Btn size="sm" variant="subtle" onClick={handleReactivateStock}>
            Activar stock
          </Btn>
        </div>
      )}

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={handleDismiss}
          className="text-xs font-semibold underline"
          style={{ color: C.muted }}
        >
          Quitar este aviso
        </button>
      </div>
    </Card>
  );
}
