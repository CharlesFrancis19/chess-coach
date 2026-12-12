export type CoachKeys = Readonly<Record<string, string>>;

/** Guarda la key del proveedor solo en el mapa en memoria. */
export function setCoachKey(keys: CoachKeys, provider: string, key: string): CoachKeys {
  if (key.length === 0) {
    return clearCoachKey(keys, provider);
  }
  return { ...keys, [provider]: key };
}

export function clearCoachKey(keys: CoachKeys, provider: string): CoachKeys {
  if (!(provider in keys)) {
    return keys;
  }
  const next = { ...keys };
  delete next[provider];
  return next;
}
