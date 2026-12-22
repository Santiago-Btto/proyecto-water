/**
 * Extrae únicamente dígitos ASCII (0-9) para bloquear letras, signos o decimales.
 */
export function sanitizeDigitsInput(rawValue, { maxDigits = 4 } = {}) {
  const digits = String(rawValue ?? "").replace(/\D+/g, "");
  return maxDigits > 0 ? digits.slice(0, maxDigits) : digits;
}

/**
 * Normaliza texto ingresado en el Stepper mientras el usuario escribe en el celular.
 */
export function parseStepperTypedInput(
  rawValue,
  { min = 0, maxDigits = 4 } = {}
) {
  const digits = sanitizeDigitsInput(rawValue, { maxDigits });
  if (!digits) {
    return {
      isEmpty: true,
      displayText: "",
      numericValue: null,
    };
  }

  const parsed = Number.parseInt(digits, 10);
  const safeMin = Math.max(0, Number(min) || 0);
  return {
    isEmpty: false,
    displayText: String(parsed),
    numericValue: parsed >= safeMin ? parsed : null,
  };
}

export function resolveStepperBlurValue({ draft, value = 0, min = 0 } = {}) {
  const safeMin = Math.max(0, Number(min) || 0);
  const digits = sanitizeDigitsInput(draft, { maxDigits: 0 });
  if (!digits) {
    return safeMin;
  }
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed)) {
    return Math.max(safeMin, Number(value) || 0);
  }
  return Math.max(safeMin, parsed);
}

export function formatStepperDisplayValue(value, min = 0) {
  const safeMin = Math.max(0, Number(min) || 0);
  return String(Math.max(safeMin, Math.floor(Number(value) || 0)));
}
