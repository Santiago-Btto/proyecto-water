import React, { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, Droplet, Minus, Plus, X } from "lucide-react";
import { C, DIAS } from "../constants";
import { APP_VERSION } from "../appVersion";
import {
  formatStepperDisplayValue,
  parseStepperTypedInput,
  resolveStepperBlurValue,
} from "../stepperInput";

export function Screen({ children }) {
  return (
    <div
      className="app-screen"
      style={{
        margin: "0 auto",
        background: C.bg,
        display: "flex",
        flexDirection: "column",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        color: C.ink,
        position: "relative",
      }}
    >
      {children}
    </div>
  );
}

export function TopBar({ title, subtitle, onBack, right, tone = "light" }) {
  const dark = tone === "dark";
  return (
    <div
      style={{
        background: dark ? C.primaryDark : C.surface,
        borderBottom: `1px solid ${dark ? C.primaryDark : C.border}`,
        flexShrink: 0,
      }}
      className="px-4 py-3 flex items-center gap-3"
    >
      {onBack && (
        <button
          onClick={onBack}
          className="p-1 -ml-1 rounded-full active:bg-black/5"
        >
          <ArrowLeft size={20} color={dark ? "#fff" : C.ink} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <div
          className="font-extrabold tracking-tight text-lg truncate"
          style={{ color: dark ? "#fff" : C.ink }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="text-xs truncate"
            style={{ color: dark ? C.accentSoft : C.muted }}
          >
            {subtitle}
          </div>
        )}
      </div>
      {right}
    </div>
  );
}

export function Card({ children, style, className = "", onClick }) {
  return (
    <div
      onClick={onClick}
      className={"rounded-2xl p-4 " + className}
      style={{ background: C.surface, border: `1px solid ${C.border}`, ...style }}
    >
      {children}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  size = "md",
  full,
  disabled,
  type = "button",
  icon: Icon,
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold active:scale-95 transition disabled:opacity-40 disabled:active:scale-100";
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2.5 text-sm",
    lg: "px-5 py-3.5 text-base",
  };
  const styles = {
    primary: { background: C.primary, color: "#fff" },
    accent: { background: C.accent, color: "#fff" },
    ghost: {
      background: "transparent",
      color: C.primary,
      border: `1px solid ${C.border}`,
    },
    danger: { background: C.dangerBg, color: C.danger },
    dark: { background: C.primaryDark, color: "#fff" },
    subtle: { background: C.accentSoft, color: C.primary },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={base + " " + sizes[size] + (full ? " w-full" : "")}
      style={styles[variant]}
    >
      {Icon && <Icon size={size === "lg" ? 18 : 16} />}
      {children}
    </button>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div className="mb-3">
      {label && (
        <div className="text-xs font-semibold mb-1" style={{ color: C.muted }}>
          {label}
        </div>
      )}
      {children}
      {hint && (
        <div className="text-xs mt-1" style={{ color: C.mutedLight }}>
          {hint}
        </div>
      )}
    </div>
  );
}

export function Input(props) {
  return (
    <input
      {...props}
      className={
        "w-full rounded-xl px-3 py-2.5 text-sm outline-none " +
        (props.className || "")
      }
      style={{
        background: C.bg,
        border: `1px solid ${C.border}`,
        color: C.ink,
        ...(props.style || {}),
      }}
    />
  );
}

export function Textarea(props) {
  return (
    <textarea
      {...props}
      className="w-full rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
      style={{ background: C.bg, border: `1px solid ${C.border}`, color: C.ink }}
    />
  );
}

export function DayPills({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {DIAS.map((d) => {
        const active = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            onClick={() =>
              onChange(active ? value.filter((x) => x !== d) : [...value, d])
            }
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background: active ? C.primary : C.bg,
              color: active ? "#fff" : C.muted,
              border: `1px solid ${active ? C.primary : C.border}`,
            }}
          >
            {d.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  maxDigits = 4,
  label = "Cantidad",
}) {
  const numericValue = Math.max(min, Number(value) || 0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() =>
    formatStepperDisplayValue(numericValue, min)
  );

  useEffect(() => {
    if (!editing) {
      setDraft(formatStepperDisplayValue(numericValue, min));
    }
  }, [numericValue, min, editing]);

  function commitButtonDelta(delta) {
    setEditing(false);
    onChange(Math.max(min, numericValue + delta));
  }

  function handleFocus(e) {
    setEditing(true);
    if (numericValue === 0) {
      setDraft("");
      return;
    }
    setDraft(String(numericValue));
    const inputEl = e.currentTarget;
    setTimeout(() => {
      try {
        inputEl?.select?.();
      } catch {
        // Algunos navegadores móviles bloquean select() tras enfocar.
      }
    }, 0);
  }

  function handleChange(e) {
    const parsed = parseStepperTypedInput(e.target.value, {
      min,
      maxDigits,
    });
    setDraft(parsed.displayText);
    if (parsed.isEmpty) {
      onChange(min);
    } else if (parsed.numericValue !== null) {
      onChange(parsed.numericValue);
    }
  }

  function handleBlur() {
    const finalValue = resolveStepperBlurValue({
      draft,
      value: numericValue,
      min,
    });
    setEditing(false);
    setDraft(String(finalValue));
    if (finalValue !== numericValue) {
      onChange(finalValue);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => commitButtonDelta(-1)}
        aria-label={`Restar ${label}`}
        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold flex-shrink-0"
        style={{
          background: C.bg,
          border: `1px solid ${C.border}`,
          color: C.ink,
        }}
      >
        <Minus size={14} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={maxDigits}
        aria-label={label}
        placeholder={String(min)}
        value={editing ? draft : formatStepperDisplayValue(numericValue, min)}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        className="w-12 h-8 text-center font-mono font-bold text-sm rounded-lg outline-none tabular-nums"
        style={{
          background: editing ? C.surface : C.bg,
          border: `1px solid ${editing ? C.primary : C.border}`,
          color: C.ink,
        }}
      />
      <button
        type="button"
        onClick={() => commitButtonDelta(1)}
        aria-label={`Sumar ${label}`}
        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold flex-shrink-0"
        style={{ background: C.primary, color: "#fff" }}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function Sheet({
  title,
  onClose,
  children,
  footer,
  closeOnBackdrop = true,
}) {
  return (
    <div
      className="absolute inset-0 z-50 flex flex-col justify-end"
      style={{ background: "rgba(11,43,60,0.45)" }}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-t-3xl flex flex-col"
        style={{ background: C.surface, maxHeight: "88%" }}
      >
        <div
          className="flex items-center justify-between px-4 py-3 flex-shrink-0"
          style={{ borderBottom: `1px solid ${C.border}` }}
        >
          <div className="font-extrabold text-base">{title}</div>
          <button
            onClick={onClose}
            className="p-1 rounded-full active:bg-black/5"
          >
            <X size={20} color={C.muted} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3">{children}</div>
        {footer && (
          <div
            className="px-4 py-3 flex-shrink-0"
            style={{ borderTop: `1px solid ${C.border}` }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
        style={{ background: C.accentSoft }}
      >
        <Icon size={26} color={C.primary} />
      </div>
      <div className="font-bold text-sm mb-1">{title}</div>
      <div className="text-xs mb-4" style={{ color: C.muted }}>
        {text}
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone = "muted" }) {
  const tones = {
    muted: { bg: C.bg, fg: C.muted },
    neutral: { bg: C.bg, fg: C.muted },
    success: { bg: C.successBg, fg: C.success },
    warning: { bg: C.warningBg, fg: C.warning },
    danger: { bg: C.dangerBg, fg: C.danger },
    accent: { bg: C.accentSoft, fg: C.primary },
  };
  const t = tones[tone] || tones.muted;
  return (
    <span
      className="px-2 py-0.5 rounded-md text-xs font-bold"
      style={{ background: t.bg, color: t.fg }}
    >
      {children}
    </span>
  );
}

export function Meter({
  label,
  value,
  unit,
  onClick,
  active = false,
  hint = "Tocar para ver quiénes",
}) {
  const clickable = typeof onClick === "function";
  return (
    <div
      onClick={onClick}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`rounded-2xl p-3 flex-1 ${
        clickable ? "active:scale-95 transition" : ""
      }`}
      style={{
        background: C.primaryDark,
        minWidth: 128,
        cursor: clickable ? "pointer" : "default",
        border: active ? `2px solid ${C.accent}` : "2px solid transparent",
        boxShadow: active ? `0 0 0 2px ${C.accentSoft}` : "none",
      }}
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <div
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: C.accentSoft, opacity: 0.75 }}
        >
          {label}
        </div>
        {clickable && (
          <ChevronRight
            size={13}
            color={C.accent}
            style={{
              transform: active ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
          />
        )}
      </div>
      <div
        className="font-mono font-bold text-lg tabular-nums"
        style={{ color: "#fff", letterSpacing: "0.02em" }}
      >
        {value}
        {unit && (
          <span
            className="text-xs font-semibold ml-1"
            style={{ color: C.accent }}
          >
            {unit}
          </span>
        )}
      </div>
      {clickable && (
        <div
          className="text-[10px] mt-1 font-semibold"
          style={{ color: C.accentSoft, opacity: active ? 1 : 0.65 }}
        >
          {active ? "Ocultar detalle" : hint}
        </div>
      )}
    </div>
  );
}

export function BrandMark({ size = 22, color = C.accent }) {
  return (
    <Droplet
      size={size}
      color={color}
      fill={color}
      fillOpacity={0.18}
      strokeWidth={2.2}
    />
  );
}

export function VersionCornerBadge() {
  return (
    <div className="flex justify-end px-4 pt-3">
      <span
        className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap"
        style={{
          color: C.muted,
          background: C.surface,
          border: `1px solid ${C.border}`,
        }}
      >
        Versión {APP_VERSION}
      </span>
    </div>
  );
}
