import { describe, expect, it } from "vitest";
import { APP_VARIANT, APP_VERSION } from "./appVersion";

describe("versión de la aplicación", () => {
  it("identifica esta publicación como la versión 1.1.13", () => {
    expect(APP_VERSION).toBe("1.1.13");
    expect(APP_VARIANT).toBe("agua-lukas");
  });

  it("reemplaza el identificador de la publicación anterior", () => {
    expect(APP_VERSION).not.toBe("1.1.12");
  });
});
