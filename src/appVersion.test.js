import { describe, expect, it } from "vitest";
import {
  APP_BRAND_NAME,
  APP_DEFAULT_DRIVER_NAME,
  APP_VARIANT,
  APP_VERSION,
} from "./appVersion";

describe("versión y variante de la aplicación", () => {
  it("identifica esta publicación como Oeste Argentino v1.0.1", () => {
    expect(APP_VERSION).toBe("1.0.1");
    expect(APP_VARIANT).toBe("oeste-argentino");
    expect(APP_BRAND_NAME).toBe("Oeste Argentino");
    expect(APP_DEFAULT_DRIVER_NAME).toBe("Cristian");
  });

  it("no reutiliza el identificador de la variante agua-lukas", () => {
    expect(APP_VARIANT).not.toBe("agua-lukas");
    expect(APP_VARIANT).not.toBe("main");
  });
});
