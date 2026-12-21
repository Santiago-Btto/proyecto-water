import { describe, expect, it } from "vitest";
import { APP_VARIANT, APP_VERSION } from "./appVersion";

describe("versión de la aplicación", () => {
  it("identifica esta publicación como la versión 1.0.21", () => {
    expect(APP_VERSION).toBe("1.0.21");
    expect(APP_VARIANT).toBe("main");
  });

  it("reemplaza el identificador de la publicación anterior", () => {
    expect(APP_VERSION).not.toBe("1.0.20");
  });
});
