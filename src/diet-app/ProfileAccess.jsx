import { useState } from "react";

export const PROFILE_STORE_KEY = "diet-profile-registry";
export const DEFAULT_PROFILES = [
  {
    id: "deepu", name: "Deepu", subtitle: "Existing plan", location: "", age: "", height: 180,
    weight: 100, targetWeight: "", goal: "Fat loss", activity: "Existing routine", healthNotes: "",
    allergies: "Not recorded", vegetarianDays: ["Saturday"],
    exclusions: ["paneer", "tofu", "rajma", "dal makhani"], pinSalt: "", pinHash: "",
  },
  {
    id: "amrutha", name: "Amrutha", subtitle: "Udupi · fish-friendly", location: "Udupi",
    age: 23, height: 162.6, weight: 48, targetWeight: 53,
    goal: "Healthy weight gain, strength and physique", activity: "Light activity; strength training 2–3 days/week",
    healthNotes: "PCOS", allergies: "None reported", vegetarianDays: ["Saturday"],
    exclusions: ["paneer", "tofu", "rajma", "dal makhani"], pinSalt: "", pinHash: "",
  },
];

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

async function hashPin(pin, salt) {
  if (!globalThis.crypto?.subtle) throw new Error("PIN setup requires a secure site (HTTPS or localhost).");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromBase64(salt), iterations: 250_000, hash: "SHA-256" }, key, 256);
  return toBase64(new Uint8Array(bits));
}

function sameHash(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export default function ProfileAccess({ profiles, onProfilesChange, onUnlock }) {
  const [selectedId, setSelectedId] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = profiles.find((profile) => profile.id === selectedId);

  const choose = (profile) => {
    setSelectedId(profile.id);
    setPin("");
    setConfirmPin("");
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    if (!/^\d{4}$/.test(pin)) { setError("Enter a four-digit PIN."); return; }
    setBusy(true);
    setError("");
    try {
      if (selected.pinHash) {
        const submittedHash = await hashPin(pin, selected.pinSalt);
        if (!sameHash(submittedHash, selected.pinHash)) { setError("That PIN didn’t match. Try again."); return; }
        onUnlock(selected);
      } else {
        if (pin !== confirmPin) { setError("The PINs don’t match."); return; }
        const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)));
        const pinHash = await hashPin(pin, salt);
        const updated = { ...selected, pinSalt: salt, pinHash };
        onProfilesChange(profiles.map((profile) => profile.id === updated.id ? updated : profile));
        onUnlock(updated);
      }
    } catch (cause) {
      setError(cause.message || "Could not check the PIN.");
    } finally {
      setBusy(false);
    }
  };

  return <main className="profile-gate">
    <section className="profile-gate-card">
      <span className="eyebrow">PERSONAL DIET PLANS</span>
      <h1>Who’s eating today?</h1>
      <p>Choose a profile to open its separate meal plan and progress logs.</p>
      <div className="profile-tiles">{profiles.map((profile) => <button className={selectedId === profile.id ? "profile-tile selected" : "profile-tile"} key={profile.id} onClick={() => choose(profile)}><span className="avatar">{profile.name.slice(0, 1)}</span><b>{profile.name}</b><small>{profile.subtitle}</small><em>{profile.pinHash ? "Enter profile PIN" : "Set a 4-digit PIN"}</em></button>)}</div>
      {selected && <form className="pin-form" onSubmit={submit}>
        <h2>{selected.pinHash ? `Enter ${selected.name}’s PIN` : `Create a PIN for ${selected.name}`}</h2>
        <label>4-digit PIN<input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={4} pattern="[0-9]{4}" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••" /></label>
        {!selected.pinHash && <label>Confirm PIN<input inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{4}" value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••" /></label>}
        {error && <p className="pin-error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "Checking…" : selected.pinHash ? "Open profile" : "Save PIN and open"}</button>
      </form>}
      <div className="pin-privacy">PINs are stored as salted hashes on this device. This is a casual profile lock, not account-grade security; someone with browser developer tools can bypass it. Profile information and trackers are stored locally in this browser.</div>
    </section>
  </main>;
}
