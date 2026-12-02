import { describe, expect, it } from "vitest";
import {
  buildDriverClientMutation,
  resolveFormDefaultDays,
} from "./driverClientSave";

const emptyContainers = () => ({ b20: 0, b12: 0, sifon: 0, jugo: 0 });
const permOf = (c) => ({ ...emptyContainers(), ...(c?.envasesPermanentes || c?.envasesPrestados || {}) });
const extraOf = (c) => ({ ...emptyContainers(), ...(c?.envasesExtra || {}) });

describe("resolveFormDefaultDays", () => {
  it("uses defaultDiasVisita only when initial is null or undefined", () => {
    expect(resolveFormDefaultDays(null, ["Miércoles"])).toEqual(["Miércoles"]);
    expect(resolveFormDefaultDays(undefined, ["Lunes", "Jueves"])).toEqual(["Lunes", "Jueves"]);
    expect(resolveFormDefaultDays(null, null)).toEqual([]);
  });

  it("preserves initial.diasVisita when editing an existing client", () => {
    expect(
      resolveFormDefaultDays({ id: "c1", diasVisita: ["Viernes"] }, ["Miércoles"])
    ).toEqual(["Viernes"]);
  });
});

describe("buildDriverClientMutation", () => {
  it("creates a new driver client with today's creadoEl, empty containers, and day ordering", () => {
    const existing = [
      {
        id: "c1",
        nombre: "Primero",
        repartidorId: "r1",
        diasVisita: ["Miércoles"],
        ordenPorDia: { Miércoles: 1 },
      },
      {
        id: "c2",
        nombre: "Segundo",
        repartidorId: "r1",
        diasVisita: ["Miércoles"],
        ordenPorDia: { Miércoles: 2 },
      },
    ];

    const result = buildDriverClientMutation({
      clientes: existing,
      repartidorId: "r1",
      newId: "c3",
      todayISO: "2026-12-02",
      emptyContainersFn: emptyContainers,
      envasesPermanentesDeFn: permOf,
      envasesExtraDeFn: extraOf,
      formData: {
        nombre: "Nuevo En Ruta",
        direccion: "San Martín 450",
        diasVisita: ["Miércoles"],
        deudaAcumulada: -50,
        _ubicacionesPorDia: [{ dia: "Miércoles", ubicacion: "despues:c1" }],
      },
    });

    expect(result.ok).toBe(true);
    const created = result.clientes.find((c) => c.id === "c3");
    expect(created).toBeDefined();
    expect(created.repartidorId).toBe("r1");
    expect(created.creadoEl).toBe("2026-12-02");
    expect(created.deudaAcumulada).toBe(0);
    expect(created.envasesPermanentes).toEqual(emptyContainers());
    expect(created.envasesExtra).toEqual(emptyContainers());
    expect(created._ubicacionesPorDia).toBeUndefined();
    expect(created.ordenPorDia?.Miércoles).toBe(2);
    expect(result.clientes.find((c) => c.id === "c2")?.ordenPorDia?.Miércoles).toBe(3);
  });

  it("updates an existing client belonging to the driver without overwriting containers", () => {
    const existing = [
      {
        id: "c1",
        nombre: "Ana",
        repartidorId: "r1",
        diasVisita: ["Lunes"],
        envasesPermanentes: { b20: 2, b12: 0, sifon: 0, jugo: 0 },
        envasesExtra: { b20: 1, b12: 0, sifon: 0, jugo: 0 },
        creadoEl: "2026-10-01",
      },
    ];

    const result = buildDriverClientMutation({
      clientes: existing,
      repartidorId: "r1",
      newId: "unused",
      todayISO: "2026-12-02",
      emptyContainersFn: emptyContainers,
      envasesPermanentesDeFn: permOf,
      envasesExtraDeFn: extraOf,
      formData: {
        id: "c1",
        nombre: "Ana Actualizada",
        direccion: "Belgrano 100",
        diasVisita: ["Lunes"],
        repartidorId: "other-driver",
        _ubicacionesPorDia: [{ dia: "Lunes", ubicacion: "mantener" }],
      },
    });

    expect(result.ok).toBe(true);
    expect(result.clientes[0].nombre).toBe("Ana Actualizada");
    expect(result.clientes[0].repartidorId).toBe("r1");
    expect(result.clientes[0].envasesPermanentes.b20).toBe(2);
    expect(result.clientes[0].envasesExtra.b20).toBe(1);
    expect(result.clientes[0].creadoEl).toBe("2026-10-01");
  });

  it("rejects editing a client assigned to another driver", () => {
    const result = buildDriverClientMutation({
      clientes: [{ id: "c1", nombre: "Ajeno", repartidorId: "r2", diasVisita: ["Lunes"] }],
      repartidorId: "r1",
      newId: "unused",
      todayISO: "2026-12-02",
      emptyContainersFn: emptyContainers,
      envasesPermanentesDeFn: permOf,
      envasesExtraDeFn: extraOf,
      formData: { id: "c1", nombre: "Cambio", diasVisita: ["Lunes"] },
    });

    expect(result.ok).toBe(false);
    expect(result.clientes[0].nombre).toBe("Ajeno");
  });

  it("places a new client at the end of the route when ubicacion is 'final'", () => {
    const existing = [
      {
        id: "c1",
        nombre: "Primero",
        repartidorId: "r1",
        diasVisita: ["Lunes"],
        ordenPorDia: { Lunes: 1 },
      },
    ];

    const result = buildDriverClientMutation({
      clientes: existing,
      repartidorId: "r1",
      newId: "c2",
      todayISO: "2026-12-02",
      emptyContainersFn: emptyContainers,
      envasesPermanentesDeFn: permOf,
      envasesExtraDeFn: extraOf,
      formData: {
        nombre: "Al Final",
        direccion: "Mitre 10",
        diasVisita: ["Lunes"],
        _ubicacionesPorDia: [{ dia: "Lunes", ubicacion: "final" }],
      },
    });

    expect(result.ok).toBe(true);
    expect(result.cliente.ordenPorDia?.Lunes).toBe(2);
  });
});
