const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

export async function hashPin(pin, salt) {
  if (!globalThis.crypto?.subtle) throw new Error("PIN setup requires a secure site (HTTPS or localhost).");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromBase64(salt), iterations: 250_000, hash: "SHA-256" }, key, 256);
  return toBase64(new Uint8Array(bits));
}

export function createPinSalt() {
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure PIN storage is unavailable in this browser.");
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}

export function equalPinHashes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export async function verifyPin(pin, profile) {
  if (!/^\d{4}$/.test(pin) || !profile?.pinHash || !profile?.pinSalt) return false;
  return equalPinHashes(await hashPin(pin, profile.pinSalt), profile.pinHash);
}

export async function makePinCredentials(pin) {
  if (!/^\d{4}$/.test(pin)) throw new Error("Enter a four-digit PIN.");
  const pinSalt = createPinSalt();
  return { pinSalt, pinHash: await hashPin(pin, pinSalt) };
}
