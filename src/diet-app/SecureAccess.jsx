import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { DietDashboard } from "./App.jsx";
import { DEFAULT_PROFILES } from "./ProfileAccess.jsx";
import { NuvyraMark, NuvyraWordmark } from "./NuvyraBrand.jsx";
import { mergeProfileDetails, mergeProfileState, readLocalProfileDetails, readLocalProfileState } from "./profileStorageSync.js";

const supabase = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}) : null;

async function syncExistingLocalData(profileId) {
  const localState = readLocalProfileState(profileId);
  const localDetails = readLocalProfileDetails(profileId);
  if (!Object.keys(localState).length && !Object.keys(localDetails).length) return;

  const [stateResult, detailsResult] = await Promise.all([
    supabase.from("profile_state").select("state").eq("profile_id", profileId).maybeSingle(),
    supabase.from("profile_details").select("details").eq("profile_id", profileId).maybeSingle(),
  ]);
  if (stateResult.error || detailsResult.error) throw new Error(stateResult.error?.message || detailsResult.error?.message || "Could not read this profile’s existing cloud data.");

  if (Object.keys(localState).length) {
    const state = mergeProfileState(stateResult.data?.state || {}, localState);
    const { error } = await supabase.from("profile_state").upsert({ profile_id: profileId, state, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
  if (Object.keys(localDetails).length) {
    const details = mergeProfileDetails(detailsResult.data?.details || {}, localDetails);
    const { error } = await supabase.from("profile_details").upsert({ profile_id: profileId, details, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
}

function AccessShell({ children, variant = "default", onHome }) {
  return <main className={`profile-gate ${variant === "login" ? "login-gate" : ""}`}>
    {variant === "login" && <button className="gate-home" onClick={onHome}>← <span>Home</span></button>}
    <section className={`profile-gate-card ${variant === "login" ? "login-card" : ""}`}>{variant !== "login" && <NuvyraWordmark />}{children}</section>
  </main>;
}

function Login({ onAuthed, onHome }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setMessage(""); setBusy(true);
    try {
      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error; onAuthed(data.session);
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) onAuthed(data.session);
        else setMessage("Check your email to confirm the account. Ask Deepu to assign your profile after confirmation.");
      }
    } catch (error) { setMessage(error.message || "Could not sign in."); }
    finally { setBusy(false); }
  };
  return <AccessShell variant="login" onHome={onHome}>
    <div className="login-layout">
      <aside className="login-story"><NuvyraMark className="login-mark"/><span className="eyebrow">YOUR SPACE · YOUR PACE</span><h2>Good habits fit the life you live.</h2><p>One calm place for your meals, movement, and progress.</p><div className="login-points"><span><i>01</i> A plan made for your goals</span><span><i>02</i> A routine you can return to</span><span><i>03</i> Your profile stays yours</span></div></aside>
      <section className="login-panel"><span className="eyebrow gate-eyebrow">SECURE PERSONAL ACCESS</span><h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1><p className="login-intro">{mode === "login" ? "Sign in to continue to your personal plan." : "Create an account, then Deepu can assign your profile."}</p><form className="pin-form auth-form" onSubmit={submit}><label>Email address<input type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} /></label>{message && <p role="status" className="pin-error">{message}</p>}<button className="primary auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<span aria-hidden="true">→</span></button><button type="button" className="auth-mode" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>{mode === "login" ? "New to NUVYRA? Create an account" : "Already have an account? Sign in"}</button></form><div className="login-footnote"><span className="secure-dot"/>One account opens only its assigned profile. Deepu manages profile access.</div></section>
    </div>
  </AccessShell>;
}

function Consent({ profile, onConfirm, onSignOut }) {
  const [sync, setSync] = useState(Boolean(profile.cloud_sync_consent_at));
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const save = async () => {
    setBusy(true); setMessage("");
    try {
      const { error: syncError } = await supabase.rpc("nuvyra_set_cloud_sync_consent", { p_profile_id: profile.id, p_consent: sync });
      if (syncError) throw syncError;
      if (sync) await syncExistingLocalData(profile.id);
      await onConfirm(sync);
    } catch (error) { setMessage(error.message || "Could not save these choices."); }
    finally { setBusy(false); }
  };
  return <AccessShell><span className="eyebrow gate-eyebrow">{profile.display_name.toUpperCase()} · PROFILE SETTINGS</span><h1>Your profile, your choice</h1><p>Turn on cloud sync to use your progress on both the Android app and website. When you opt in, saved data on this device is merged with your cloud profile; existing cloud values take priority when they conflict. Deepu can review assigned profiles.</p><div className="profile-plan-note"><label className="consent-row"><input type="checkbox" checked={sync} onChange={(e) => setSync(e.target.checked)} /><span><b>Sync my profile across devices</b><small>Meal checkoffs, water, trackers, symptoms, grocery checks, and profile details. If you leave this off, new data stays on this device.</small></span></label></div>{message && <p role="alert" className="pin-error">{message}</p>}<div className="consent-actions"><button className="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : sync ? "Sync and continue" : "Continue on this device"}</button><button className="switch-profile" onClick={onSignOut}>Sign out</button></div></AccessShell>;
}

function Admin({ profiles, reload, onSignOut, onReturnToPlan }) {
  const [selected, setSelected] = useState(null); const [state, setState] = useState(null); const [details, setDetails] = useState(null); const [error, setError] = useState("");
  const [newId, setNewId] = useState(""); const [newName, setNewName] = useState(""); const [email, setEmail] = useState(""); const [status, setStatus] = useState(""); const [assignEmail, setAssignEmail] = useState("");
  const open = async (profile) => {
    setSelected(profile); setState(null); setDetails(null); setError("");
    const [stateRes, detailsRes] = await Promise.all([
      supabase.from("profile_state").select("state,updated_at").eq("profile_id", profile.id).maybeSingle(),
      supabase.from("profile_details").select("details,updated_at").eq("profile_id", profile.id).maybeSingle(),
    ]);
    if (stateRes.error || detailsRes.error) setError(stateRes.error?.message || detailsRes.error?.message);
    else { setState(stateRes.data); setDetails(detailsRes.data); }
  };
  const createProfile = async (event) => {
    event.preventDefault(); setStatus("");
    const id = newId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const { error: createError } = await supabase.rpc("nuvyra_admin_create_profile", { p_profile_id: id, p_display_name: newName.trim(), p_owner_email: email.trim() || null, p_details: {} });
    if (createError) setStatus(createError.message); else { setStatus(`Created ${newName}. They can sign up with ${email || "their email"}, then sign in to open only this profile.`); setNewId(""); setNewName(""); setEmail(""); await reload(); }
  };
  const assignProfile = async (event) => {
    event.preventDefault(); setStatus("");
    const { error: assignError } = await supabase.rpc("nuvyra_admin_assign_profile", { p_profile_id: selected.id, p_owner_email: assignEmail.trim() });
    if (assignError) setStatus(assignError.message); else { setStatus(`Assigned ${selected.display_name} to ${assignEmail}.`); setAssignEmail(""); await reload(); }
  };
  const d = details?.details || {}; const s = state?.state || {};
  return <AccessShell><div className="admin-header"><div><span className="eyebrow gate-eyebrow">NUVYRA ADMIN</span><h1>Profile access</h1><p>Only accounts you assign can open a profile. You can view every profile and its progress here.</p></div><nav className="admin-nav" aria-label="Profile access navigation"><button className="admin-home" onClick={onReturnToPlan}><span aria-hidden="true">⌂</span> Home</button><button className="switch-profile" onClick={onSignOut}>Sign out</button></nav></div><div className="admin-profile-list">{profiles.map((profile) => <button key={profile.id} className={`admin-profile-row ${selected?.id === profile.id ? "selected" : ""}`} onClick={() => open(profile)}><span className="avatar">{profile.display_name.slice(0, 1)}</span><span><b>{profile.display_name}</b><small>{profile.owner_email || "No account assigned"}</small></span><em>{profile.owner_email ? "Assigned · admin access" : "Unassigned"}</em></button>)}</div>{selected && <section className="profile-plan-note"><b>{selected.display_name} · Profile overview</b>{error && <p className="pin-error">{error}</p>}<p>Goal: {d.goal || "Not set"} · Weight: {d.weight || s.profile?.weight || "Not logged"} kg · Target: {d.targetWeight || "Not set"}</p><p>Latest check-ins: {(s.progressLogs || []).slice(-5).reverse().map((row) => `${row.date}: ${row.weight || "—"} kg`).join(" · ") || "No progress logs yet"}</p><small>Updated {state?.updated_at ? new Date(state.updated_at).toLocaleString() : "No cloud progress yet"}</small></section>}{selected && <form className="admin-assign-form" onSubmit={assignProfile}><label>Assign this profile to an account email<input type="email" required value={assignEmail} onChange={(e) => setAssignEmail(e.target.value)} placeholder="The user’s verified email" /></label><button className="switch-profile">Assign account</button></form>}{status && <p role="status">{status}</p>}<section className="admin-create"><h2>Add a future profile</h2><p>Create a profile and optionally assign it to a verified account email. Members cannot create or switch profiles.</p><form className="admin-create-form" onSubmit={createProfile}><label>Profile ID<input required pattern="[A-Za-z0-9_-]{2,48}" value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="e.g. profile-3" /></label><label>Display name<input required maxLength={64} value={newName} onChange={(e) => setNewName(e.target.value)} /></label><label>Account email (optional)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label><button className="primary">Create profile</button></form></section></AccessShell>;
}

export default function SecureAccess({ onHome }) {
  const [session, setSession] = useState(null); const [role, setRole] = useState(""); const [profile, setProfile] = useState(null); const [profiles, setProfiles] = useState([]); const [cloudState, setCloudState] = useState(null); const [cloudDetails, setCloudDetails] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [syncStatus, setSyncStatus] = useState(""); const [localOnly, setLocalOnly] = useState(false); const [editingConsent, setEditingConsent] = useState(false); const [adminView, setAdminView] = useState(false);
  const loadSession = useCallback(async (current) => {
    setSession(current); setRole(""); setProfile(null); setProfiles([]); setCloudState(null); setCloudDetails(null); setError(""); setLocalOnly(false); setEditingConsent(false); setAdminView(false);
    if (!current) { setLoading(false); return; }
    const roleRes = await supabase.from("app_roles").select("role").eq("user_id", current.user.id).maybeSingle();
    if (roleRes.error) { setError(roleRes.error.message); setLoading(false); return; }
    const currentRole = roleRes.data?.role || "member"; setRole(currentRole);
    if (currentRole === "admin") {
      const list = await supabase.from("app_profiles").select("id,display_name,owner_email,owner_user_id,cloud_sync_consent_at,admin_progress_consent_at").order("created_at");
      if (list.error) setError(list.error.message); else {
        const rows = list.data || []; setProfiles(rows);
        const own = rows.find((row) => row.owner_user_id === current.user.id);
        if (own) {
          setProfile(own);
          if (own.cloud_sync_consent_at) {
            const [stateRes, detailsRes] = await Promise.all([supabase.from("profile_state").select("state").eq("profile_id", own.id).maybeSingle(), supabase.from("profile_details").select("details").eq("profile_id", own.id).maybeSingle()]);
            if (stateRes.error || detailsRes.error) setError(stateRes.error?.message || detailsRes.error?.message);
            else { setCloudState(stateRes.data?.state || {}); setCloudDetails(detailsRes.data?.details || null); }
          }
        }
      }
    } else {
      const owned = await supabase.from("app_profiles").select("id,display_name,owner_email,owner_user_id,cloud_sync_consent_at,admin_progress_consent_at").eq("owner_user_id", current.user.id).maybeSingle();
      if (owned.error) setError(owned.error.message); else if (owned.data) {
        setProfile(owned.data);
        if (owned.data.cloud_sync_consent_at) {
          const [stateRes, detailsRes] = await Promise.all([supabase.from("profile_state").select("state").eq("profile_id", owned.data.id).maybeSingle(), supabase.from("profile_details").select("details").eq("profile_id", owned.data.id).maybeSingle()]);
          if (stateRes.error || detailsRes.error) setError(stateRes.error?.message || detailsRes.error?.message);
          else { setCloudState(stateRes.data?.state || {}); setCloudDetails(detailsRes.data?.details || null); }
        }
      }
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => { if (mounted) loadSession(data.session); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => { if (mounted) loadSession(next); });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadSession]);
  const signOut = async () => { await supabase.auth.signOut(); setSession(null); setProfile(null); setRole(""); };
  const reload = async () => {
    const { data } = await supabase.auth.getSession(); await loadSession(data.session);
  };
  const handleCloudState = useCallback((next) => {
    if (!profile?.cloud_sync_consent_at) return;
    const timer = setTimeout(async () => {
      setSyncStatus("Saving securely…");
      const { error: saveError } = await supabase.from("profile_state").upsert({ profile_id: profile.id, state: next, updated_at: new Date().toISOString() });
      setSyncStatus(saveError ? `Cloud save failed: ${saveError.message}` : "Synced to your profile");
    }, 900);
    return () => clearTimeout(timer);
  }, [profile]);
  const profileData = useMemo(() => {
    if (!profile) return null;
    const base = DEFAULT_PROFILES.find((item) => item.id === profile.id) || { ...DEFAULT_PROFILES[0], id: profile.id };
    let localDetails = {};
    if (localOnly) { try { localDetails = JSON.parse(localStorage.getItem(`nuvyra-local-profile-${profile.id}`) || "{}"); } catch { /* use safe defaults */ } }
    return { ...base, ...(localOnly ? localDetails : cloudDetails || {}), id: profile.id, name: profile.display_name };
  }, [profile, cloudDetails, localOnly]);
  if (loading) return <AccessShell><p>Loading secure profile…</p></AccessShell>;
  if (!session) return <Login onAuthed={(next) => loadSession(next)} onHome={onHome} />;
  if (error) return <AccessShell><h1>Couldn’t load your access</h1><p role="alert" className="pin-error">{error}</p><button className="switch-profile" onClick={signOut}>Sign out</button></AccessShell>;
  if (role === "admin" && adminView) return <Admin profiles={profiles} reload={reload} onSignOut={signOut} onReturnToPlan={() => setAdminView(false)} />;
  if (role === "admin" && !profile) return <AccessShell><h1>Deepu’s profile is not assigned</h1><p>Check that this sign-in uses the email assigned to the Deepu profile.</p><button className="switch-profile" onClick={() => setAdminView(true)}>Open profile access</button><button className="switch-profile" onClick={signOut}>Sign out</button></AccessShell>;
  if (!profile) return <AccessShell><span className="eyebrow gate-eyebrow">PROFILE ASSIGNMENT</span><h1>Waiting for your profile</h1><p>Your account is secure, but no NUVYRA profile has been assigned to it yet. Ask Deepu to assign the profile after your account is confirmed.</p><button className="switch-profile" onClick={signOut}>Sign out</button></AccessShell>;
  if ((!profile.cloud_sync_consent_at && !localOnly) || editingConsent) return <Consent profile={profile} onConfirm={async (sync) => { await reload(); if (role === "admin") setAdminView(false); setLocalOnly(!sync); if (!sync) setSyncStatus("Cloud sync is off. This device’s data stays local."); setEditingConsent(false); }} onSignOut={signOut} />;
  const updateDetails = async (updated) => {
    if (localOnly) { setCloudDetails(updated); localStorage.setItem(`nuvyra-local-profile-${profile.id}`, JSON.stringify(updated)); return; }
    const { error: saveError } = await supabase.from("profile_details").upsert({ profile_id: profile.id, details: updated, updated_at: new Date().toISOString() });
    if (saveError) setSyncStatus(`Profile save failed: ${saveError.message}`); else { setCloudDetails(updated); setSyncStatus("Profile details synced"); }
  };
  return <><DietDashboard userProfile={profileData} onSwitchProfile={signOut} onManageAccess={role === "admin" ? () => setAdminView(true) : undefined} cloudState={localOnly ? null : cloudState} onCloudStateChange={localOnly ? undefined : handleCloudState} onUpdateProfile={updateDetails} onPrivacySettings={() => setEditingConsent(true)} onChangePassword={async (password) => { const { error: passwordError } = await supabase.auth.updateUser({ password }); if (passwordError) throw passwordError; }} />{!localOnly && <div className="cloud-sync-status" role="status">{syncStatus || "Secure cloud sync is on"}</div>}</>;
}
