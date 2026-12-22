import { describe, expect, it } from "vitest";
import {
  formatStepperDisplayValue,
  parseStepperTypedInput,
  resolveStepperBlurValue,
  sanitizeDigitsInput,
} from "./stepperInput";

describe("stepperInput", () => {
  it("filtra letras, signos, espacios y decimales dejando solo números enteros", () => {
    expect(sanitizeDigitsInput("30")).toBe("30");
    expect(sanitizeDigitsInput("30abc!.-,+ ")).toBe("30");
    expect(sanitizeDigitsInput("abc")).toBe("");
    expect(sanitizeDigitsInput("123456", { maxDigits: 4 })).toBe("1234");
  });

  it("normaliza ceros a la izquierda y respeta el campo vacío mientras se edita", () => {
    expect(parseStepperTypedInput("030")).toEqual({
      isEmpty: false,
      displayText: "30",
      numericValue: 30,
    });
    expect(parseStepperTypedInput("0")).toEqual({
      isEmpty: false,
      displayText: "0",
      numericValue: 0,
    });
    expect(parseStepperTypedInput("abc")).toEqual({
      isEmpty: true,
      displayText: "",
      numericValue: null,
    });
    expect(parseStepperTypedInput("1", { min: 2 })).toEqual({
      isEmpty: false,
      displayText: "1",
      numericValue: null,
    });
  });

  it("vuelve al mínimo al salir si quedó vacío o debajo del mínimo", () => {
    expect(resolveStepperBlurValue({ draft: "", value: 30, min: 0 })).toBe(0);
    expect(resolveStepperBlurValue({ draft: "30", value: 0, min: 0 })).toBe(30);
    expect(resolveStepperBlurValue({ draft: "1", value: 5, min: 2 })).toBe(2);
    expect(formatStepperDisplayValue(30)).toBe("30");
    expect(formatStepperDisplayValue(-4, 0)).toBe("0");
  });
});
