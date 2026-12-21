import {
  FieldPath,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { COLLECTION, firestore } from "./firebaseConfig";

const COLLECTION_KEYS = [
  "clientes",
  "visitas",
  "gastos",
  "stock",
  "subscriptions",
  "promotions",
];

/**
 * Elimina recursivamente propiedades con valor `undefined` para que Firestore
 * nunca rechace documentos parciales o con campos opcionales vacíos.
 */
export function sanitizeForFirestore(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item));
  }
  if (value && typeof value === "object") {
    const clean = {};
    Object.entries(value).forEach(([key, entry]) => {
      if (entry === undefined) return;
      clean[key] = sanitizeForFirestore(entry);
    });
    return clean;
  }
  return value;
}

/**
 * Compara dos arreglos de registros por `id` y devuelve únicamente
 * los documentos creados/modificados y los IDs eliminados.
 */
export function diffArrayById(prevArr = [], nextArr = []) {
  const prevById = new Map((prevArr || []).map((x) => [x.id, x]));
  const nextById = new Map((nextArr || []).map((x) => [x.id, x]));
  const upserts = [];
  for (const [id, item] of nextById) {
    const anterior = prevById.get(id);
    if (!anterior || JSON.stringify(anterior) !== JSON.stringify(item)) {
      upserts.push(item);
    }
  }
  const deletes = [...prevById.keys()].filter((id) => !nextById.has(id));
  return { upserts, deletes };
}

/**
 * Recopila todas las operaciones de escritura/borrado entre `prevDb` y `nextDb`
 * para persistirlas juntas en lote atómico.
 */
export function collectBatchOperations(prevDb = {}, nextDb = {}) {
  const operations = [];

  COLLECTION_KEYS.forEach((collectionKey) => {
    const prevArr = prevDb[collectionKey] || [];
    const nextArr = nextDb[collectionKey] || [];
    if (nextArr === prevArr) return;

    const { upserts, deletes } = diffArrayById(prevArr, nextArr);
    upserts.forEach((item) => {
      if (!item?.id) return;
      operations.push({
        type: "set",
        collectionKey,
        id: item.id,
        data: sanitizeForFirestore(item),
      });
    });
    deletes.forEach((id) => {
      if (!id) return;
      operations.push({
        type: "delete",
        collectionKey,
        id,
      });
    });
  });

  if (
    nextDb.config !== prevDb.config &&
    JSON.stringify(prevDb.config) !== JSON.stringify(nextDb.config)
  ) {
    operations.push({
      type: "setConfig",
      data: { value: sanitizeForFirestore(nextDb.config) },
    });
  }

  return operations;
}

/**
 * Ejecuta las operaciones en batches de hasta `chunkSize` (límite Firestore: 500 ops).
 * `writeBatch` funciona tanto online como offline con caché persistente.
 */
export async function commitBatchOperations({
  firestoreDb,
  writeBatchFn,
  docFn,
  collectionFn,
  collectionPrefix,
  operations = [],
  chunkSize = 450,
}) {
  if (!operations.length) return true;

  for (let i = 0; i < operations.length; i += chunkSize) {
    const chunk = operations.slice(i, i + chunkSize);
    const batch = writeBatchFn(firestoreDb);

    chunk.forEach((op) => {
      if (op.type === "setConfig") {
        batch.set(docFn(firestoreDb, collectionPrefix, "config"), op.data);
        return;
      }
      const ref = docFn(
        collectionFn(firestoreDb, `${collectionPrefix}_${op.collectionKey}`),
        op.id
      );
      if (op.type === "delete") {
        batch.delete(ref);
      } else {
        batch.set(ref, op.data);
      }
    });

    await batch.commit();
  }

  return true;
}

export function colRef(name) {
  return collection(firestore, `${COLLECTION}_${name}`);
}

export function subscribeCollection(name, onData, onError) {
  return onSnapshot(
    colRef(name),
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => {
      console.error("Error escuchando", name, err);
      onError && onError(err);
    }
  );
}

export async function upsertDoc(name, item) {
  try {
    await setDoc(doc(colRef(name), item.id), sanitizeForFirestore(item));
    return true;
  } catch (e) {
    console.error("Error guardando", name, item.id, e);
    return false;
  }
}

export async function removeDoc(name, id) {
  try {
    await deleteDoc(doc(colRef(name), id));
    return true;
  } catch (e) {
    console.error("Error borrando", name, id, e);
    return false;
  }
}

export function subscribeConfigDoc(fallback, onData, onError) {
  const ref = doc(firestore, COLLECTION, "config");
  return onSnapshot(
    ref,
    (snap) => {
      const fromCache = Boolean(snap.metadata?.fromCache);
      const online =
        typeof navigator === "undefined" || navigator.onLine !== false;
      if (!snap.exists() && fromCache && online) {
        return;
      }
      onData(snap.exists() ? snap.data().value : fallback, {
        exists: snap.exists(),
        fromCache,
      });
    },
    (err) => {
      console.error("Error escuchando config", err);
      onError && onError(err);
    }
  );
}

/**
 * Actualiza únicamente `value.minAppVersions.<variant>` en Firestore sin tocar
 * ni sobrescribir el resto de `config` (`repartidores`, `adminPin`, `precios`, etc.).
 */
export async function updateMinAppVersionField({
  firestoreDb = firestore,
  docFn = doc,
  updateDocFn = updateDoc,
  fieldPathCtor = FieldPath,
  collectionPrefix = COLLECTION,
  variant,
  version,
} = {}) {
  if (!variant || !version) return false;
  try {
    const ref = docFn(firestoreDb, collectionPrefix, "config");
    await updateDocFn(
      ref,
      new fieldPathCtor("value", "minAppVersions", variant),
      version
    );
    return true;
  } catch (error) {
    console.error("Error publicando versión mínima", error);
    return false;
  }
}

export function publishMinAppVersion(variant, version) {
  return updateMinAppVersionField({ variant, version });
}

export async function setConfigDoc(value) {
  try {
    await setDoc(doc(firestore, COLLECTION, "config"), {
      value: sanitizeForFirestore(value),
    });
    return true;
  } catch (e) {
    console.error("Error guardando config", e);
    return false;
  }
}

export async function commitStateChangesBatch(prevDb, nextDb) {
  const operations = collectBatchOperations(prevDb, nextDb);
  if (!operations.length) return true;
  try {
    await commitBatchOperations({
      firestoreDb: firestore,
      writeBatchFn: writeBatch,
      docFn: doc,
      collectionFn: collection,
      collectionPrefix: COLLECTION,
      operations,
    });
    return true;
  } catch (error) {
    console.error("Error guardando cambios en lote", error);
    return false;
  }
}

export async function migrarFormatoViejoSiHaceFalta() {
  try {
    for (const name of ["clientes", "visitas", "gastos"]) {
      const nuevaCol = await getDocs(colRef(name));
      if (!nuevaCol.empty) continue;
      const viejoDoc = await getDoc(doc(firestore, COLLECTION, name));
      if (!viejoDoc.exists()) continue;
      const arrViejo = viejoDoc.data().value || [];
      if (arrViejo.length === 0) continue;
      await Promise.all(arrViejo.map((item) => upsertDoc(name, item)));
    }
  } catch (e) {
    console.error("La migración de datos viejos falló (no crítico):", e);
  }
}

export async function migrarStockViejoSiHaceFalta() {
  try {
    const nuevaCol = await getDocs(colRef("stock"));
    if (!nuevaCol.empty) return;

    const configSnap = await getDoc(doc(firestore, COLLECTION, "config"));
    if (!configSnap.exists()) return;

    const config = configSnap.data().value || {};
    const viejo = config.stockRepartidores;
    if (!viejo || Object.keys(viejo).length === 0) return;

    await Promise.all(
      Object.entries(viejo).map(([repartidorId, stock]) =>
        upsertDoc("stock", {
          id: repartidorId,
          b20: Number(stock?.b20) || 0,
          b12: Number(stock?.b12) || 0,
          sifon: Number(stock?.sifon) || 0,
        })
      )
    );
  } catch (e) {
    console.error("La migración de stock viejo falló (no crítico):", e);
  }
}

export async function migrarEnvasesClientesSiHaceFalta({
  envasesPermanentesDe,
  envasesExtraDe,
}) {
  try {
    const snap = await getDocs(colRef("clientes"));
    const pendientes = snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .filter(
        (c) => !c.envasesPermanentes || !c.envasesExtra || c.envasesPrestados
      );

    await Promise.all(
      pendientes.map((c) => {
        const actualizado = {
          ...c,
          envasesPermanentes: envasesPermanentesDe(c),
          envasesExtra: envasesExtraDe(c),
        };
        delete actualizado.envasesPrestados;
        return upsertDoc("clientes", actualizado);
      })
    );
  } catch (e) {
    console.error("La migración de envases de clientes falló (no crítico):", e);
  }
}
