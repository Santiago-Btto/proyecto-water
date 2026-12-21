function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePhoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function phonesMatch(phoneA, phoneB) {
  const a = normalizePhoneDigits(phoneA);
  const b = normalizePhoneDigits(phoneB);
  if (a.length < 6 || b.length < 6) return false;
  if (a === b) return true;
  if (a.length >= 7 && b.length >= 7) {
    return a.slice(-7) === b.slice(-7);
  }
  return false;
}

function namesLookSimilar(nameA, nameB) {
  const a = normalizeText(nameA);
  const b = normalizeText(nameB);
  if (a.length < 3 || b.length < 3) return false;
  if (a === b) return true;
  if (a.length >= 6 && b.length >= 6 && (a.includes(b) || b.includes(a))) {
    return true;
  }
  return false;
}

function addressesLookSimilar(addrA, addrB) {
  const a = normalizeText(addrA);
  const b = normalizeText(addrB);
  if (a.length < 5 || b.length < 5) return false;
  if (a === b) return true;
  if (a.length >= 7 && b.length >= 7 && (a.includes(b) || b.includes(a))) {
    return true;
  }
  return false;
}

/**
 * Busca clientes existentes que coincidan por teléfono, nombre similar o dirección similar
 * para advertir posibles duplicados sin bloquear el alta.
 */
export function findPotentialDuplicateClients({
  clientes = [],
  nombre = "",
  direccion = "",
  telefono = "",
  excludeClientId = null,
  limit = 4,
} = {}) {
  const list = Array.isArray(clientes) ? clientes : [];
  const matches = [];

  for (const cliente of list) {
    if (!cliente || (excludeClientId && cliente.id === excludeClientId)) continue;

    const reasons = [];
    if (phonesMatch(telefono, cliente.telefono)) {
      reasons.push("Mismo teléfono");
    }
    if (addressesLookSimilar(direccion, cliente.direccion)) {
      reasons.push("Dirección parecida");
    }
    if (namesLookSimilar(nombre, cliente.nombre)) {
      reasons.push("Nombre parecido");
    }

    if (reasons.length > 0) {
      matches.push({ cliente, reasons });
    }
  }

  return matches
    .sort((a, b) => b.reasons.length - a.reasons.length)
    .slice(0, limit);
}
