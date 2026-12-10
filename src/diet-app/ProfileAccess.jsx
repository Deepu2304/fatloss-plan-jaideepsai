import { useState } from "react";
import { NuvyraWordmark } from "./NuvyraBrand.jsx";
import { makePinCredentials, verifyPin } from "./pinSecurity.js";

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
        if (!await verifyPin(pin, selected)) { setError("That PIN didn’t match. Try again."); return; }
        onUnlock(selected);
      } else {
        if (pin !== confirmPin) { setError("The PINs don’t match."); return; }
        const updated = { ...selected, ...await makePinCredentials(pin) };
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
      <NuvyraWordmark />
      <span className="eyebrow gate-eyebrow">YOUR PERSONAL WELLNESS SPACE</span>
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

export function PinChangePanel({ profile, onUpdateProfile }) {
  const [open, setOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => { setOpen(false); setCurrentPin(""); setNewPin(""); setConfirmPin(""); setMessage(""); };
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}$/.test(newPin)) { setMessage("Choose a new four-digit PIN."); return; }
    if (newPin !== confirmPin) { setMessage("The new PINs don’t match."); return; }
    if (newPin === currentPin) { setMessage("Choose a PIN different from your current one."); return; }
    setBusy(true);
    try {
      if (!await verifyPin(currentPin, profile)) { setMessage("Your current PIN didn’t match."); return; }
      onUpdateProfile({ ...profile, ...await makePinCredentials(newPin) });
      setMessage("Your profile PIN has been changed.");
      setCurrentPin(""); setNewPin(""); setConfirmPin("");
    } catch (error) {
      setMessage(error.message || "Could not change the PIN. Try again.");
    } finally { setBusy(false); }
  };

  return <section className="pin-settings">
    <div><b>Profile PIN</b><p>Change the four-digit PIN used to open {profile.name}’s profile.</p></div>
    {!open ? <button className="switch-profile" onClick={() => { setOpen(true); setMessage(""); }}>Change PIN</button> : <form className="pin-change-form" onSubmit={submit}>
      <label>Current PIN<input inputMode="numeric" autoComplete="current-password" maxLength={4} value={currentPin} onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••"/></label>
      <label>New PIN<input inputMode="numeric" autoComplete="new-password" maxLength={4} value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••"/></label>
      <label>Confirm new PIN<input inputMode="numeric" autoComplete="new-password" maxLength={4} value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="••••"/></label>
      {message && <p className={message.includes("changed") ? "pin-success" : "pin-error"} role="status">{message}</p>}
      <div className="pin-change-actions"><button className="primary" disabled={busy}>{busy ? "Saving…" : "Save new PIN"}</button><button className="switch-profile" type="button" onClick={close}>Cancel</button></div>
    </form>}
    <small>PINs are stored as salted hashes on this device. This profile lock is for convenience, not account-grade security.</small>
  </section>;
}
