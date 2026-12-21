import { describe, expect, it } from "vitest";
import { findPotentialDuplicateClients } from "./clientDuplicateCheck";

describe("clientDuplicateCheck", () => {
  const existing = [
    {
      id: "c1",
      nombre: "Juan Pérez",
      direccion: "San Martín 1250",
      telefono: "261 555-1234",
    },
    {
      id: "c2",
      nombre: "María Gómez",
      direccion: "Belgrano 440",
      telefono: "261 444-9988",
    },
  ];

  it("detects duplicate phone numbers even with +54 / 0 / 15 formatting differences", () => {
    const matches = findPotentialDuplicateClients({
      clientes: existing,
      nombre: "Cliente Nuevo",
      direccion: "Otra calle 999",
      telefono: "+54 9 261 15 5551234",
    });

    expect(matches).toHaveLength(1);
    expect(matches[0].cliente.id).toBe("c1");
    expect(matches[0].reasons).toContain("Mismo teléfono");
  });

  it("detects matching names ignoring accents and case, and matching addresses", () => {
    const matches = findPotentialDuplicateClients({
      clientes: existing,
      nombre: "juan perez",
      direccion: "San Martin 1250 Depto 2",
      telefono: "",
    });

    expect(matches).toHaveLength(1);
    expect(matches[0].reasons).toEqual(["Dirección parecida", "Nombre parecido"]);
  });

  it("excludes the current client when editing", () => {
    const matches = findPotentialDuplicateClients({
      clientes: existing,
      nombre: "Juan Pérez",
      direccion: "San Martín 1250",
      telefono: "2615551234",
      excludeClientId: "c1",
    });

    expect(matches).toEqual([]);
  });

  it("avoids false positives on very short partial inputs", () => {
    const matches = findPotentialDuplicateClients({
      clientes: existing,
      nombre: "Ju",
      direccion: "San",
      telefono: "123",
    });

    expect(matches).toEqual([]);
  });
});
