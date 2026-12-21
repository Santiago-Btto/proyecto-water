import { describe, expect, it, vi } from "vitest";
import {
  collectBatchOperations,
  commitBatchOperations,
  diffArrayById,
  sanitizeForFirestore,
  updateMinAppVersionField,
} from "./firestorePersistence";

describe("firestorePersistence", () => {
  it("sanitizes undefined fields recursively without stripping nulls or falsy numbers", () => {
    const clean = sanitizeForFirestore({
      id: "c1",
      nombre: "Juan",
      nota: undefined,
      deuda: 0,
      alerta: null,
      items: [{ tipo: "b20", extra: undefined }],
    });

    expect(clean).toEqual({
      id: "c1",
      nombre: "Juan",
      deuda: 0,
      alerta: null,
      items: [{ tipo: "b20" }],
    });
    expect("nota" in clean).toBe(false);
    expect("extra" in clean.items[0]).toBe(false);
  });

  it("diffs arrays by id accurately", () => {
    const prev = [
      { id: "1", v: 1 },
      { id: "2", v: 2 },
    ];
    const next = [
      { id: "1", v: 1 },
      { id: "2", v: 3 },
      { id: "3", v: 4 },
    ];

    expect(diffArrayById(prev, next)).toEqual({
      upserts: [
        { id: "2", v: 3 },
        { id: "3", v: 4 },
      ],
      deletes: [],
    });

    expect(diffArrayById(next, [{ id: "1", v: 1 }])).toEqual({
      upserts: [],
      deletes: ["2", "3"],
    });
  });

  it("collects atomic batch operations across changed collections and config", () => {
    const prevDb = {
      clientes: [{ id: "c1", nombre: "Ana", deudaAcumulada: 0 }],
      visitas: [],
      gastos: [],
      stock: [{ id: "r1", b20: 10 }],
      subscriptions: [],
      promotions: [],
      config: { adminPin: "1234" },
    };
    const nextDb = {
      ...prevDb,
      clientes: [{ id: "c1", nombre: "Ana", deudaAcumulada: 2000, extra: undefined }],
      visitas: [{ id: "v1", clienteId: "c1", total: 2000 }],
      stock: [{ id: "r1", b20: 9 }],
    };

    const ops = collectBatchOperations(prevDb, nextDb);
    expect(ops).toEqual([
      {
        type: "set",
        collectionKey: "clientes",
        id: "c1",
        data: { id: "c1", nombre: "Ana", deudaAcumulada: 2000 },
      },
      {
        type: "set",
        collectionKey: "visitas",
        id: "v1",
        data: { id: "v1", clienteId: "c1", total: 2000 },
      },
      {
        type: "set",
        collectionKey: "stock",
        id: "r1",
        data: { id: "r1", b20: 9 },
      },
    ]);
  });

  it("commits operations in chunks below Firestore 500-op batch limit", async () => {
    const batches = [];
    const writeBatchFn = vi.fn(() => {
      const calls = [];
      const batch = {
        set: vi.fn((ref, data) => calls.push({ type: "set", ref, data })),
        delete: vi.fn((ref) => calls.push({ type: "delete", ref })),
        commit: vi.fn(async () => {}),
        calls,
      };
      batches.push(batch);
      return batch;
    });

    const ops = Array.from({ length: 5 }, (_, idx) => ({
      type: idx === 4 ? "delete" : "set",
      collectionKey: "clientes",
      id: `c${idx}`,
      data: { id: `c${idx}` },
    }));
    ops.push({ type: "setConfig", data: { value: { adminPin: "9999" } } });

    await commitBatchOperations({
      firestoreDb: { tag: "db" },
      writeBatchFn,
      docFn: (parent, ...segments) =>
        typeof parent === "string"
          ? [parent, ...segments].join("/")
          : segments.join("/"),
      collectionFn: (_db, col) => col,
      collectionPrefix: "repartoAgua",
      operations: ops,
      chunkSize: 4,
    });

    expect(writeBatchFn).toHaveBeenCalledTimes(2);
    expect(batches[0].calls).toHaveLength(4);
    expect(batches[1].calls).toHaveLength(2);
    expect(batches[1].calls[0]).toEqual({
      type: "delete",
      ref: "repartoAgua_clientes/c4",
    });
    expect(batches[1].calls[1].ref).toBe("repartoAgua/config");
    expect(batches[0].commit).toHaveBeenCalledTimes(1);
    expect(batches[1].commit).toHaveBeenCalledTimes(1);
  });

  it("updates only value.minAppVersions.<variant> without touching repartidores or adminPin", async () => {
    const updateDocFn = vi.fn(async () => {});
    class FakeFieldPath {
      constructor(...segments) {
        this.segments = segments;
      }
    }

    const ok = await updateMinAppVersionField({
      firestoreDb: { tag: "db" },
      docFn: (_db, col, id) => `${col}/${id}`,
      updateDocFn,
      fieldPathCtor: FakeFieldPath,
      collectionPrefix: "repartoAgua",
      variant: "agua-lukas",
      version: "1.1.14",
    });

    expect(ok).toBe(true);
    expect(updateDocFn).toHaveBeenCalledTimes(1);
    const [refArg, pathArg, valArg] = updateDocFn.mock.calls[0];
    expect(refArg).toBe("repartoAgua/config");
    expect(pathArg.segments).toEqual(["value", "minAppVersions", "agua-lukas"]);
    expect(valArg).toBe("1.1.14");
  });
});
