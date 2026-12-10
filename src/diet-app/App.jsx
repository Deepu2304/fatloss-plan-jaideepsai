import { useEffect, useMemo, useRef, useState } from "react";
import { mealPlan } from "./mealPlan.js";
import { amruthaMealPlan } from "./amruthaPlan.js";
import ProfileAccess, { DEFAULT_PROFILES, PROFILE_STORE_KEY, PinChangePanel } from "./ProfileAccess.jsx";
import { NuvyraLanding, NuvyraWordmark } from "./NuvyraBrand.jsx";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { routinePlans } from "./routines.js";
import { buildReminderNotifications } from "./reminders.js";
import SecureAccess from "./SecureAccess.jsx";

const MACROS = [
  [[22, 68, 14, 10], [42, 75, 14, 10], [7, 32, 8, 5], [24, 44, 14, 8]],
  [[18, 62, 11, 9], [38, 82, 14, 9], [4, 30, 8, 4], [18, 48, 12, 7]],
  [[20, 57, 12, 6], [44, 78, 13, 9], [9, 38, 10, 6], [20, 48, 14, 8]],
  [[22, 65, 13, 7], [26, 92, 16, 8], [5, 35, 8, 5], [36, 45, 12, 8]],
  [[18, 65, 12, 8], [38, 85, 15, 12], [7, 28, 9, 5], [22, 47, 13, 7]],
  [[16, 62, 12, 7], [40, 86, 17, 12], [8, 34, 12, 7], [28, 50, 16, 9]],
  [[18, 66, 12, 7], [45, 90, 16, 10], [9, 39, 10, 6], [22, 48, 14, 8]],
];

const AMRUTHA_MACROS = [
  [[20, 74, 18, 10], [32, 76, 22, 6], [9, 36, 12, 5], [23, 55, 14, 10]],
  [[19, 68, 14, 7], [30, 77, 19, 6], [10, 36, 13, 6], [19, 60, 12, 4]],
  [[16, 62, 10, 6], [37, 88, 14, 9], [9, 45, 11, 5], [20, 56, 13, 10]],
  [[21, 58, 15, 6], [32, 78, 21, 7], [8, 38, 12, 6], [22, 60, 13, 10]],
  [[22, 63, 15, 8], [22, 82, 16, 12], [12, 43, 9, 8], [22, 58, 14, 8]],
  [[20, 66, 14, 7], [31, 78, 21, 6], [9, 38, 12, 5], [21, 58, 14, 10]],
  [[16, 64, 10, 7], [32, 82, 18, 12], [10, 38, 12, 6], [20, 62, 14, 11]],
];

const SWAPS = {
  breakfast: ["Vegetable daliya with curd", "Oats with milk and banana", "Idli with mild sambar"],
  lunch: ["Rice, moong dal, steamed vegetables", "Soft rice with grilled chicken", "Rice with mild fish and vegetables"],
  snack: ["Banana with curd", "Papaya with roasted makhana", "Pear with warm milk"],
  dinner: ["Roti with lauki and curd", "Soft rice with moong dal soup", "Vegetable daliya with curd"],
};

const FOOD_GROUPS = {
  Protein: /chicken|fish|egg|curd|milk|dal|chickpea|soya|hummus|sambar|bangude|boothayi|anjal|maanji|sardine|mackerel|seer|pomfret/i,
  Produce: /banana|carrot|beans|vegetable|gourd|spinach|cucumber|pear|apple|papaya|watermelon|broccoli|capsicum|potato/i,
  Grains: /rice|roti|wheat|oats|daliya|poha|idli|rava|semolina/i,
  Pantry: /oil|ghee|honey|almond|walnut|cashew|coconut|chia|makhana|cumin|turmeric/i,
};

const sumMacros = (meals, dayIndex, swaps = {}, macroTable = MACROS) => meals.reduce((total, meal, index) => {
  const values = swaps[index]?.macros ?? macroTable[dayIndex][index];
  return Object.fromEntries(["protein", "carbs", "fat", "fiber"].map((key, i) => [key, total[key] + values[i]]));
}, { protein: 0, carbs: 0, fat: 0, fiber: 0 });

const calories = (m) => Math.round(4 * m.protein + 4 * (m.carbs - m.fiber) + 2 * m.fiber + 9 * m.fat);
const todayKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const readSaved = (key, fallback) => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
};

const profileStorageKey = (profileId, key) => `diet-user-${profileId}-${key}`;
const legacyStorageKeys = {
  doneMeals: "diet-done-meals",
  profile: "diet-profile",
  progressLogs: "diet-progress-logs",
  symptoms: "diet-symptoms",
  groceryChecks: "diet-grocery-checks",
};
const readProfileSaved = (profileId, key, fallback) => {
  try {
    const ownValue = localStorage.getItem(profileStorageKey(profileId, key));
    if (ownValue) return JSON.parse(ownValue);
    if (profileId === "deepu") {
      const legacyKey = key === "water" ? `diet-water-${todayKey()}` : legacyStorageKeys[key];
      const legacyValue = legacyKey ? localStorage.getItem(legacyKey) : null;
      if (legacyValue) return JSON.parse(legacyValue);
    }
  } catch { /* fall back to the profile defaults if browser storage is unavailable */ }
  return fallback;
};

function MacroBar({ label, value, target, color }) {
  const percent = target ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return <div className="macro-bar"><div className="macro-label"><span>{label}</span><strong>{value}g <small>{target ? `/ ${target}g` : "· target pending"}</small></strong></div><div className="track"><span style={{ width: `${percent}%`, background: color }} /></div></div>;
}

function PasswordChangePanel({ onSave }) {
  const [open, setOpen] = useState(false); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (event) => { event.preventDefault(); setMessage(""); if (password.length < 8) return setMessage("Use at least 8 characters."); if (password !== confirm) return setMessage("The passwords do not match."); setBusy(true); try { await onSave(password); setMessage("Your sign-in password has been changed."); setPassword(""); setConfirm(""); } catch (error) { setMessage(error.message || "Could not change password."); } finally { setBusy(false); } };
  return <section className="pin-settings"><div><b>Account password</b><p>Change the password you use to sign in to NUVYRA.</p></div>{!open ? <button className="switch-profile" onClick={() => setOpen(true)}>Change password</button> : <form className="pin-change-form" onSubmit={submit}><label>New password<input type="password" minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label><label>Confirm new password<input type="password" minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></label>{message && <p role="status" className={message.includes("changed") ? "pin-success" : "pin-error"}>{message}</p>}<div className="pin-change-actions"><button className="primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</button><button type="button" className="switch-profile" onClick={() => { setOpen(false); setMessage(""); }}>Cancel</button></div></form>}</section>;
}

export function DietDashboard({ userProfile, onSwitchProfile, onUpdateProfile, cloudState, onCloudStateChange, onPrivacySettings, onChangePassword, onManageAccess }) {
  const [tab, setTab] = useState("plan");
  const [dayIndex, setDayIndex] = useState(0);
  const [swaps, setSwaps] = useState({});
  const [doneMeals, setDoneMeals] = useState(() => cloudState?.doneMeals ?? readProfileSaved(userProfile.id, "doneMeals", {}));
  const [water, setWater] = useState(() => cloudState?.water ?? readProfileSaved(userProfile.id, `water-${todayKey()}`, 0));
  const [profile, setProfile] = useState(() => cloudState?.profile ?? readProfileSaved(userProfile.id, "profile", { weight: userProfile.weight ?? "", waist: "", energy: 3, workoutKm: "" }));
  const [logs, setLogs] = useState(() => cloudState?.progressLogs ?? readProfileSaved(userProfile.id, "progressLogs", []));
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [symptomLogs, setSymptomLogs] = useState(() => cloudState?.symptoms ?? readProfileSaved(userProfile.id, "symptoms", []));
  const [symptomNote, setSymptomNote] = useState("");
  const [checkedGroceries, setCheckedGroceries] = useState(() => cloudState?.groceryChecks ?? readProfileSaved(userProfile.id, "groceryChecks", {}));
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([{ role: "assistant", content: "Hi, I’m NutriBot. I can help with general meal planning and food swaps. I can’t diagnose or treat medical conditions." }]);
  const [chatText, setChatText] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [profileForm, setProfileForm] = useState(userProfile);
  const [reminderStatus, setReminderStatus] = useState("");
  const [remindersEnabled, setRemindersEnabled] = useState(() => readSaved("diet-reminders-enabled", false));
  const [moreOpen, setMoreOpen] = useState(false);
  const previousReminderProfile = useRef(userProfile.id);

  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, "doneMeals"), JSON.stringify(doneMeals)); }, [doneMeals, userProfile.id]);
  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, `water-${todayKey()}`), JSON.stringify(water)); }, [water, userProfile.id]);
  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, "profile"), JSON.stringify(profile)); }, [profile, userProfile.id]);
  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, "progressLogs"), JSON.stringify(logs)); }, [logs, userProfile.id]);
  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, "symptoms"), JSON.stringify(symptomLogs)); }, [symptomLogs, userProfile.id]);
  useEffect(() => { localStorage.setItem(profileStorageKey(userProfile.id, "groceryChecks"), JSON.stringify(checkedGroceries)); }, [checkedGroceries, userProfile.id]);
  useEffect(() => onCloudStateChange?.({ doneMeals, water, profile, progressLogs: logs, symptoms: symptomLogs, groceryChecks: checkedGroceries }), [doneMeals, water, profile, logs, symptomLogs, checkedGroceries, onCloudStateChange]);
  useEffect(() => { setProfileForm(userProfile); }, [userProfile]);

  useEffect(() => {
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!chatOpen || !siteKey) return undefined;
    let widgetId;
    const renderWidget = () => {
      const mount = document.getElementById("turnstile-widget");
      if (!mount || !window.turnstile || widgetId !== undefined) return;
      widgetId = window.turnstile.render(mount, {
        sitekey: siteKey,
        callback: (token) => setCaptchaToken(token),
        "expired-callback": () => setCaptchaToken(""),
        "error-callback": () => setCaptchaToken(""),
        theme: "light",
      });
    };
    if (!document.querySelector("script[data-turnstile]")) {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = "true";
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else renderWidget();
    return () => { if (widgetId !== undefined) window.turnstile?.remove(widgetId); };
  }, [chatOpen]);

  const selectedPlan = userProfile.id === "amrutha" ? amruthaMealPlan : mealPlan;
  const macroTable = userProfile.id === "amrutha" ? AMRUTHA_MACROS : MACROS;
  const day = selectedPlan[dayIndex];
  const dayMeals = day.meals;
  const currentMacros = useMemo(() => sumMacros(dayMeals, dayIndex, swaps, macroTable), [dayMeals, dayIndex, swaps, macroTable]);
  const weekData = useMemo(() => selectedPlan.map((item, i) => ({ day: item.day, macros: sumMacros(item.meals, i, {}, macroTable), kcal: calories(sumMacros(item.meals, i, {}, macroTable)) })), [selectedPlan, macroTable]);
  const groceryGroups = useMemo(() => {
    const items = new Map();
    selectedPlan.forEach((d) => d.meals.forEach((meal) => meal.items.forEach((item) => {
      const name = item.name.replace(/\s*\([^)]*\)/g, "").trim();
      const existing = items.get(name) ?? { name, portions: new Set(), count: 0 };
      existing.portions.add(item.portion);
      existing.count += 1;
      items.set(name, existing);
    })));
    const groups = { Protein: [], Produce: [], Grains: [], Pantry: [], Other: [] };
    items.forEach((item) => {
      const group = Object.entries(FOOD_GROUPS).find(([, pattern]) => pattern.test(item.name))?.[0] ?? "Other";
      groups[group].push({ ...item, portions: [...item.portions] });
    });
    return groups;
  }, [selectedPlan]);

  const persistWater = (delta) => setWater((value) => Math.max(0, Math.min(20, value + delta)));
  const toggleMeal = (key) => setDoneMeals((current) => ({ ...current, [key]: !current[key] }));
  const selectSwap = (mealIndex) => {
    const key = `${dayIndex}-${mealIndex}`;
    const profileSwaps = userProfile.id === "amrutha" ? {
      breakfast: ["Idli, sambar and curd", "Neer dosa, eggs and fruit", "Oats, milk, banana and nut butter"],
      lunch: ["Rice with bangude curry and vegetables", "Rice with boothayi curry and palya", "Rice with anjal or maanji and vegetables"],
      snack: ["Milk, dates and walnuts", "Curd, banana and peanuts", "Fruit, curd and sesame"],
      dinner: ["Rice, dal, vegetables and curd", "Roti, egg curry and palya", "Rice ganji with fully cooked eggs"],
    } : SWAPS;
    const choices = (profileSwaps[dayMeals[mealIndex].type] ?? profileSwaps.lunch).filter((choice) => day.day !== "Saturday" || !/chicken|fish|egg|anjal|maanji|bangude|boothayi/i.test(choice));
    const current = swaps[mealIndex]?.choice ?? -1;
    const next = (current + 1) % choices.length;
    const label = choices[next];
    setSwaps((all) => ({ ...all, [mealIndex]: { choice: next, label, macros: macroTable[dayIndex][mealIndex] } }));
  };
  const saveProgress = (event) => {
    event.preventDefault();
    const row = { date: todayKey(), weight: Number(profile.weight), waist: profile.waist ? Number(profile.waist) : null, energy: Number(profile.energy), water, workoutKm: profile.workoutKm ? Number(profile.workoutKm) : null };
    setLogs((current) => [...current.filter((item) => item.date !== row.date), row].sort((a, b) => a.date.localeCompare(b.date)));
  };
  const saveProfileDetails = (event) => {
    event.preventDefault();
    const updated = { ...profileForm, age: profileForm.age === "" ? "" : Number(profileForm.age), height: profileForm.height === "" ? "" : Number(profileForm.height), weight: profileForm.weight === "" ? "" : Number(profileForm.weight), targetWeight: profileForm.targetWeight === "" ? "" : Number(profileForm.targetWeight) };
    onUpdateProfile(updated);
    setProfile((current) => ({ ...current, weight: updated.weight }));
  };
  const logSymptom = (event) => {
    event.preventDefault();
    if (!selectedSymptoms.length && !symptomNote.trim()) return;
    setSymptomLogs((all) => [{ date: todayKey(), tags: selectedSymptoms, note: symptomNote.trim() }, ...all].slice(0, 30));
    setSymptomNote("");
  };
  const sendChat = async (event) => {
    event.preventDefault();
    const content = chatText.trim();
    if (!content || chatBusy) return;
    if (!captchaToken) { setChatError("Complete the security check before sending."); return; }
    const next = [...chatMessages, { role: "user", content }].slice(-8);
    setChatMessages(next);
    setChatText("");
    setChatError("");
    setChatBusy(true);
    try {
      const chatUrl = import.meta.env.VITE_CHAT_API_URL || (Capacitor.isNativePlatform() ? "https://fatloss-plan-jaideepsai.netlify.app/api/chat" : "/api/chat");
      const response = await fetch(chatUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.filter((message) => message.role !== "assistant" || next.indexOf(message) > 0), turnstileToken: captchaToken }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Chat is temporarily unavailable.");
      setChatMessages((current) => [...current, { role: "assistant", content: payload.answer }].slice(-8));
    } catch (error) {
      setChatError(error.message || "Chat is temporarily unavailable.");
    } finally {
      setChatBusy(false);
      setCaptchaToken("");
      window.turnstile?.reset();
    }
  };

  const configureReminders = async (enable) => {
    setReminderStatus("");
    if (!Capacitor.isNativePlatform()) {
      setReminderStatus("Meal and Sunday grocery notifications work in the Android app. Install the Android build to enable them.");
      return;
    }
    try {
      if (enable) {
        let permission = await LocalNotifications.checkPermissions();
        if (permission.display !== "granted") permission = await LocalNotifications.requestPermissions();
        if (permission.display !== "granted") throw new Error("Allow notifications in Android settings to turn reminders on.");
        await LocalNotifications.createChannel({ id: "nuvyra-routine", name: "NUVYRA daily rhythm", description: "Water, meals, movement, wind-down and grocery reminders", importance: 4 });
        await LocalNotifications.createChannel({ id: "nuvyra-alarm", name: "NUVYRA wake-up reminder", description: "Your fixed 7:00 AM wake-up reminder", importance: 5 });
        await LocalNotifications.cancel({ notifications: Array.from({ length: 400 }, (_, index) => ({ id: 5100 + index })) });
        const result = await LocalNotifications.schedule({ notifications: buildReminderNotifications(selectedPlan, userProfile.id) });
        localStorage.setItem("diet-reminders-enabled", "true");
        setRemindersEnabled(true);
        const exactWarning = result?.warnings?.length ? " Android may use an inexact wake-up reminder if exact-alarm access is not allowed." : "";
        setReminderStatus(`Reminders are on: fixed 7:00 AM wake-up, hourly water nudges from 8:00 AM–9:00 PM, meals, movement, 10:00 PM wind-down, and Sunday groceries.${exactWarning}`);
      } else {
        await LocalNotifications.cancel({ notifications: Array.from({ length: 400 }, (_, index) => ({ id: 5100 + index })) });
        localStorage.setItem("diet-reminders-enabled", "false");
        setRemindersEnabled(false);
        setReminderStatus("Reminders are off.");
      }
    } catch (error) {
      setReminderStatus(error.message || "Could not update reminders. Check Android notification permission and try again.");
    }
  };

  useEffect(() => {
    if (previousReminderProfile.current !== userProfile.id && remindersEnabled && Capacitor.isNativePlatform()) configureReminders(true);
    previousReminderProfile.current = userProfile.id;
  }, [userProfile.id, remindersEnabled]);

  const tabs = [["plan", "Plan"], ["dashboard", "Insights"], ["routine", "Routine"], ["track", "Trackers"], ["symptoms", "Check-in"], ["groceries", "Groceries"], ["foods", "Food guide"], ["profile", "Profile"]];
  const tabIcons = { plan: "◷", dashboard: "▥", routine: "↗", track: "⌁", symptoms: "♡", groceries: "⌑", foods: "✳", profile: "○" };
  const primaryTabs = tabs.filter(([id]) => ["plan", "dashboard", "routine", "groceries", "profile"].includes(id));
  const secondaryTabs = tabs.filter(([id]) => ["track", "symptoms", "foods"].includes(id));
  const targetProtein = profile.weight ? Math.round(Number(profile.weight) * (userProfile.id === "amrutha" ? 1.4 : 1.2)) : null;
  const completedCount = Object.entries(doneMeals).filter(([key, value]) => value && key.startsWith(`${todayKey()}-`)).length;
  const weeklyAverage = weekData.reduce((sum, entry) => sum + entry.macros.protein, 0) / weekData.length;

  return <main className="app-shell">
    <header className="hero">
      <div className="hero-brand"><NuvyraWordmark compact /></div>
      <div className="hero-kicker">Personalized · Portion-aware · Flexible</div>
      <h1>{userProfile.id === "amrutha" ? "Udupi Coastal Meal Plan" : "Gut-Friendly Diet Plan"}</h1>
      <p>{userProfile.name}’s goal: {userProfile.goal || "Build healthy habits"} · meals, routines and progress stay separate</p>
      <div className="hero-pills"><span>👤 {userProfile.name}</span><span>🏋️ {profile.weight || "Weight not set"}{profile.weight ? " kg" : ""}</span><span>📏 {userProfile.height || "Height not set"}{userProfile.height ? " cm" : ""}</span><span>🌿 Saturday vegetarian</span><span>🚫 Exclusions respected</span>{onManageAccess && <button className="switch-profile" onClick={onManageAccess}>Manage profile access</button>}<button className="switch-profile" onClick={onSwitchProfile}>Sign out</button></div>
      <div className="quick-stats"><div><b>🔥 {completedCount}</b><small>meals checked</small></div><button onClick={() => persistWater(1)} aria-label="Add one glass of water">💧 {water}/8 glasses <span>＋</span></button><div><b>🎯 {targetProtein ? `${targetProtein}g` : "Not set"}</b><small>{userProfile.id === "amrutha" ? "exercise protein guide" : "starting protein guide"}</small></div></div>
    </header>

    <nav className="tabs" aria-label="Diet app sections">
      {tabs.map(([id, label]) => <button className={`${tab === id ? "active" : ""} ${secondaryTabs.some(([secondaryId]) => secondaryId === id) ? "secondary-tab" : ""}`} key={id} onClick={() => { setTab(id); setMoreOpen(false); }} aria-current={tab === id ? "page" : undefined}><span className="tab-icon" aria-hidden="true">{tabIcons[id]}</span><span>{label}</span></button>)}
      <button className={`more-tab ${moreOpen || secondaryTabs.some(([id]) => id === tab) ? "active" : ""}`} onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen}><span className="tab-icon" aria-hidden="true">···</span><span>{moreOpen ? "Close" : "More"}</span></button>
    </nav>
    {moreOpen && <nav className="more-menu" aria-label="More sections">{secondaryTabs.map(([id, label]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); setMoreOpen(false); }}><span className="tab-icon" aria-hidden="true">{tabIcons[id]}</span>{label}</button>)}</nav>}

    <section className="content page-enter" key={tab}>
      {tab === "plan" && <>
        <div className="day-picker">{selectedPlan.map((item, index) => <button key={item.day} className={dayIndex === index ? "selected" : ""} onClick={() => { setDayIndex(index); setSwaps({}); }}>{item.day.slice(0, 3)}{item.day === "Saturday" && <span>🌿</span>}</button>)}</div>
        <div className="plan-actions"><span>Tap a meal for preparation steps. Swap suggestions are starting ideas; re-check portions.</span><button onClick={() => window.print()}>Print / save PDF</button></div>
        <div className="day-title"><div><span className="eyebrow">{day.day === "Saturday" ? "STRICTLY VEGETARIAN" : userProfile.id === "amrutha" ? "UDUPI-INSPIRED · FISH OPTIONS" : "NON-VEG ALLOWED"}</span><h2>{day.day}</h2></div><strong>{calories(currentMacros)} kcal <small>estimated</small></strong></div>
        <div className="macro-summary"><MacroBar label="Protein" value={currentMacros.protein} target={targetProtein} color="#1b4332"/><MacroBar label="Carbs" value={currentMacros.carbs} target={null} color="#d99c28"/><MacroBar label="Fat" value={currentMacros.fat} target={null} color="#8a6cb8"/><MacroBar label="Fiber" value={currentMacros.fiber} target={null} color="#4b9567"/></div>
        <div className="macro-note">Meal and daily totals are calculated from the displayed meal estimates. Actual values vary by brand, recipe and cooked weight.</div>
        <div className="meal-grid">{dayMeals.map((meal, index) => {
          const macros = swaps[index]?.macros ? { protein: swaps[index].macros[0], carbs: swaps[index].macros[1], fat: swaps[index].macros[2], fiber: swaps[index].macros[3] } : Object.fromEntries(["protein", "carbs", "fat", "fiber"].map((key, i) => [key, macroTable[dayIndex][index][i]]));
          const key = `${todayKey()}-${day.day}-${index}`;
          return <article className="meal-card" key={key}><div className="meal-top"><span>{meal.label}</span><small>{meal.time}</small></div><h3>{swaps[index]?.label ?? meal.items.map((item) => item.name).slice(0, 2).join(" + ")}</h3><ul className="ingredient-list">{meal.items.map((item) => <li key={`${item.name}-${item.portion}`}><span>{item.name}</span><b>{item.portion}</b></li>)}</ul><div className="meal-macros"><strong>{calories(macros)} kcal</strong><span>P {macros.protein}g</span><span>C {macros.carbs}g</span><span>F {macros.fat}g</span><span>Fiber {macros.fiber}g</span></div><details><summary>Preparation steps</summary><ol>{meal.prep.map((step, i) => <li key={i}>{step}</li>)}</ol></details><div className="meal-actions"><button onClick={() => toggleMeal(key)}>{doneMeals[key] ? "✓ Done" : "○ Mark done"}</button><button onClick={() => selectSwap(index)}>↻ Suggest a swap</button></div>{swaps[index] && <p className="swap-note">Swap idea: {swaps[index].label}. Check portions and adjust the macro estimate before using this as an exact equivalent.</p>}</article>;
        })}</div>
        {currentMacros.protein < targetProtein && <div className="protein-alert"><b>Protein estimate below your guide.</b> Consider a larger portion of lentils or curd; on non-Saturdays, eggs, chicken or fish are options. Confirm personal targets with a dietitian.</div>}
      </>}

      {tab === "dashboard" && <section className="panel"><div className="section-heading"><span className="eyebrow">SEVEN-DAY VIEW</span><h2>Nutrition dashboard</h2><p>Daily totals add up from the meal-level estimates shown in the plan.</p></div><div className="average-cards"><div><b>{Math.round(weeklyAverage)}g</b><span>Average protein</span></div><div><b>{Math.round(weekData.reduce((n, d) => n + d.kcal, 0) / 7)}</b><span>Average kcal</span></div><div><b>{completedCount}</b><span>Meals checked off</span></div></div><div className="chart-wrap"><h3>Protein by day</h3>{weekData.map((entry, i) => <div className="chart-row" key={entry.day}><span>{entry.day.slice(0, 3)}{i === 5 ? " 🌿" : ""}</span><div className="track"><span style={{ width: `${Math.min(100, entry.macros.protein / Math.max(targetProtein, 1) * 100)}%` }} /></div><b>{entry.macros.protein}g</b></div>)}</div><div className="table-scroll"><table><thead><tr><th>Day</th><th>kcal*</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Fiber</th></tr></thead><tbody>{weekData.map((entry, i) => <tr key={entry.day}><td>{entry.day}{i === 5 ? " 🌿" : ""}</td><td>{entry.kcal}</td><td>{entry.macros.protein}g</td><td>{entry.macros.carbs}g</td><td>{entry.macros.fat}g</td><td>{entry.macros.fiber}g</td></tr>)}</tbody></table></div><p className="macro-note">*Calories use 4/4/9 kcal per gram, with fiber estimated at 2 kcal/g. These are planning estimates, not laboratory analysis.</p></section>}

      {tab === "routine" && <section className="panel"><div className="section-heading"><span className="eyebrow">BUILT AROUND {userProfile.name.toUpperCase()}’S GOAL</span><h2>{routinePlans[userProfile.id]?.title}</h2><p>{routinePlans[userProfile.id]?.summary}</p></div><div className="routine-columns"><div><h3>Suggested daily rhythm</h3><ol className="routine-timeline">{routinePlans[userProfile.id]?.schedule.map((item) => <li key={item}>{item}</li>)}</ol></div><div className="reminder-card"><span className="eyebrow">ANDROID NOTIFICATIONS</span><h3>Your daily rhythm, on time</h3><p>Fixed 7:00 AM wake-up and 10:00 PM wind-down reminders, hourly water nudges with a fresh motivational line from 8:00 AM to 9:00 PM, meal preparation, walks, scheduled workouts, and Sunday groceries.</p><button className="primary" onClick={() => configureReminders(!remindersEnabled)}>{remindersEnabled ? "Turn reminders off" : "Turn reminders on"}</button>{reminderStatus && <p role="status">{reminderStatus}</p>}<small>Times use your device’s local time. Allow notifications; Android may also ask for Alarms & reminders access for the fixed wake-up alert. Sleep reminders cannot put the whole phone into sleep mode.</small></div></div><h3 className="routine-week-title">Weekly movement plan</h3><div className="routine-week">{routinePlans[userProfile.id]?.week.map(([dayName, focus, ...options]) => <article key={dayName}><span className="eyebrow">{dayName}</span><h4>{focus}</h4>{options.map((text, index) => <p key={`${index}-${text}`}><b>{index % 2 === 0 ? "Home" : "Gym"}:</b> {text}</p>)}</article>)}</div><div className="precautions"><h3>Helpful precautions</h3><ul>{routinePlans[userProfile.id]?.safety.map((text) => <li key={text}>{text}</li>)}</ul><p>For most adults, public health guidance is to build toward 150–300 minutes of moderate activity weekly and strength work on at least two days, as ability and health allow. Start below that if needed and progress gradually.</p></div></section>}

      {tab === "track" && <section className="panel"><div className="section-heading"><span className="eyebrow">SAVED ON THIS DEVICE</span><h2>Progress trackers</h2><p>Your entries stay in this browser’s local storage.</p></div><form className="form-grid" onSubmit={saveProgress}><label>Weight (kg)<input type="number" min="30" max="300" step="0.1" value={profile.weight} onChange={(e) => setProfile({ ...profile, weight: e.target.value })}/></label><label>Waist (cm)<input type="number" min="30" max="250" step="0.1" value={profile.waist} onChange={(e) => setProfile({ ...profile, waist: e.target.value })}/></label><label>Energy today<select value={profile.energy} onChange={(e) => setProfile({ ...profile, energy: e.target.value })}><option value="1">Low</option><option value="2">Below average</option><option value="3">Okay</option><option value="4">Good</option><option value="5">High</option></select></label><label>Workout distance (km)<input type="number" min="0" max="100" step="0.1" value={profile.workoutKm} onChange={(e) => setProfile({ ...profile, workoutKm: e.target.value })}/></label><label>Water glasses<input type="number" min="0" max="20" value={water} onChange={(e) => setWater(Number(e.target.value))}/></label><button className="primary" type="submit">Save today’s check-in</button></form><div className="water-control"><button onClick={() => persistWater(-1)}>−</button><span>💧 {water} of 8 glasses</span><button onClick={() => persistWater(1)}>＋</button></div><div className="table-scroll"><table><thead><tr><th>Date</th><th>Weight</th><th>Waist</th><th>Energy</th><th>Workout</th><th>Water</th></tr></thead><tbody>{logs.slice().reverse().map((row) => <tr key={row.date}><td>{row.date}</td><td>{row.weight || "—"}</td><td>{row.waist ?? "—"}</td><td>{row.energy}/5</td><td>{row.workoutKm ?? "—"} km</td><td>{row.water} glasses</td></tr>)}</tbody></table></div></section>}

      {tab === "symptoms" && <section className="panel"><div className="section-heading"><span className="eyebrow">OPTIONAL DAILY CHECK-IN</span><h2>How are you feeling?</h2><p>Record patterns to discuss with your clinician. This does not diagnose symptoms or automatically prescribe food changes.</p></div><form onSubmit={logSymptom}><div className="symptom-grid">{["Acidity", "Bloating", "Gas", "Nausea", "Low energy", "No symptoms"].map((tag) => <label key={tag}><input type="checkbox" checked={selectedSymptoms.includes(tag)} onChange={(e) => setSelectedSymptoms((all) => e.target.checked ? [...all, tag] : all.filter((item) => item !== tag))}/>{tag}</label>)}</div><textarea value={symptomNote} onChange={(e) => setSymptomNote(e.target.value)} maxLength={500} placeholder="Optional note (stored only in this browser)"/><button className="primary" type="submit">Save check-in</button></form><div className="history-list">{symptomLogs.map((entry, i) => <article key={`${entry.date}-${i}`}><b>{entry.date}</b><span>{entry.tags.join(" · ") || "Note"}</span>{entry.note && <p>{entry.note}</p>}</article>)}</div></section>}

      {tab === "groceries" && <section className="panel"><div className="section-heading"><span className="eyebrow">GENERATED FROM THIS WEEK’S MEALS</span><h2>Grocery list</h2><p>Tick items as you shop. Quantities are meal portions from the plan; combine them with your household needs.</p></div>{Object.entries(groceryGroups).map(([group, items]) => <div className="grocery-group" key={group}><h3>{group}</h3>{items.map((item) => <label key={item.name} className={checkedGroceries[item.name] ? "checked" : ""}><input type="checkbox" checked={!!checkedGroceries[item.name]} onChange={(e) => setCheckedGroceries((all) => ({ ...all, [item.name]: e.target.checked }))}/><span><b>{item.name}</b><small>{item.count} meal entries · {item.portions.slice(0, 2).join(" / ")}</small></span></label>)}</div>)}</section>}

      {tab === "profile" && <section className="panel"><div className="section-heading"><span className="eyebrow">PROFILE DETAILS · {onPrivacySettings ? "SECURE ACCOUNT" : "SAVED ON THIS DEVICE"}</span><h2>{userProfile.name}’s plan settings</h2><p>Update body measurements and goals to personalize the guide. Health notes stay with this profile and are not sent to the chatbot.</p></div><form className="form-grid" onSubmit={saveProfileDetails}><label>Age<input type="number" min="13" max="110" value={profileForm.age} onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value })}/></label><label>Height (cm)<input type="number" min="100" max="230" step="0.1" value={profileForm.height} onChange={(e) => setProfileForm({ ...profileForm, height: e.target.value })}/></label><label>Current weight (kg)<input type="number" min="30" max="300" step="0.1" value={profileForm.weight} onChange={(e) => setProfileForm({ ...profileForm, weight: e.target.value })}/></label><label>Target weight (kg)<input type="number" min="30" max="300" step="0.1" value={profileForm.targetWeight} onChange={(e) => setProfileForm({ ...profileForm, targetWeight: e.target.value })}/></label><label>Goal<input value={profileForm.goal || ""} onChange={(e) => setProfileForm({ ...profileForm, goal: e.target.value })}/></label><label>Activity<input value={profileForm.activity || ""} onChange={(e) => setProfileForm({ ...profileForm, activity: e.target.value })}/></label><label>Health notes<input value={profileForm.healthNotes || ""} onChange={(e) => setProfileForm({ ...profileForm, healthNotes: e.target.value })}/></label><label>Allergies / food notes<input value={profileForm.allergies || ""} onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}/></label><button className="primary" type="submit">Save profile details</button></form><div className="profile-plan-note"><b>Starting guide</b><p>{userProfile.id === "amrutha" ? `At ${profileForm.weight || 48} kg, a general exercise protein range starts around ${Math.round(Number(profileForm.weight || 48) * 1.4)} g/day. A gentle calorie surplus and gradual strength progression may support weight gain; calorie needs vary, so use weight trend and a registered dietitian to adjust.` : "Targets are starting estimates based on the saved profile. Adjust with a qualified dietitian as needed."}</p>{userProfile.id === "amrutha" && <p>For PCOS, current international guidance does not identify one diet composition as best for everyone. This is a balanced food plan, not PCOS treatment.</p>}</div><>{onPrivacySettings ? <><PasswordChangePanel onSave={onChangePassword} /><section className="pin-settings"><div><b>Privacy and sharing</b><p>Change cloud-sync or Deepu admin-access consent.</p></div><button className="switch-profile" onClick={onPrivacySettings}>Privacy settings</button></section></> : <PinChangePanel profile={userProfile} onUpdateProfile={onUpdateProfile} />}<button className="switch-profile" onClick={onSwitchProfile}>{onPrivacySettings ? "Sign out" : "Switch profile"}</button></></section>}

      {tab === "foods" && <section className="panel"><div className="section-heading"><span className="eyebrow">FLEXIBLE FOOD GUIDE</span><h2>Food notes</h2><p>Food tolerance varies. Use your own symptom history and clinical advice to decide what works for you.</p></div><div className="food-columns"><div><h3>Meal-plan defaults</h3><p>Soft-cooked grains, well-cooked lentils, mild vegetables, fruit, eggs and simply cooked chicken or fish on Sunday–Friday.</p><p>Saturday is vegetarian: plant foods and dairy only. No meat, fish or eggs.</p><p>Protein swaps include moong or masoor dal, chickpeas, soya chunks, curd, milk, eggs, chicken or fish depending on the day.</p></div><div><h3>Excluded from meals</h3><ul><li>Paneer</li><li>Tofu</li><li>Rajma</li><li>Dal makhani</li></ul><p>Use curd, milk, eggs on non-vegetarian days, moong/masoor/chana dal, chickpeas or soya chunks as alternatives.</p></div></div></section>}
    </section>

    <footer>Nutrition figures are estimates. Speak with a registered dietitian or clinician for personalized nutrition or gastritis care.</footer>

    <button className="chat-fab" onClick={() => setChatOpen(!chatOpen)} aria-label="Open NutriBot">🤖</button>
    {chatOpen && <aside className="chat-panel"><div className="chat-header"><div><b>NutriBot</b><small>General meal-planning help</small></div><button onClick={() => setChatOpen(false)} aria-label="Close chat">×</button></div><div className="chat-body">{chatMessages.map((message, index) => <div className={`bubble ${message.role}`} key={`${index}-${message.role}`}>{message.content}</div>)}{chatBusy && <div className="bubble assistant">Thinking…</div>}{chatError && <p className="chat-error">{chatError}</p>}</div><form className="chat-form" onSubmit={sendChat}><textarea maxLength={2000} value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Ask about meal planning…"/><div id="turnstile-widget" />{!import.meta.env.VITE_TURNSTILE_SITE_KEY && <small className="chat-error">Chat needs the Turnstile site key and server configuration.</small>}<button className="primary" disabled={chatBusy || !chatText.trim()}>Send</button></form><small className="chat-disclaimer">Avoid sharing private health details. Not for diagnosis or urgent care.</small></aside>}
  </main>;
}

export default function App() {
  const [profiles, setProfiles] = useState(() => readSaved(PROFILE_STORE_KEY, DEFAULT_PROFILES));
  const [activeProfile, setActiveProfile] = useState(null);
  const [showLanding, setShowLanding] = useState(true);
  useEffect(() => { localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify(profiles)); }, [profiles]);
  if (showLanding) return <NuvyraLanding onEnter={() => setShowLanding(false)} />;
  if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) return <SecureAccess onHome={() => setShowLanding(true)} />;
  if (!activeProfile) return <ProfileAccess profiles={profiles} onProfilesChange={setProfiles} onUnlock={setActiveProfile} />;
  return <DietDashboard userProfile={activeProfile} onSwitchProfile={() => setActiveProfile(null)} onUpdateProfile={(updated) => { setProfiles((all) => all.map((profile) => profile.id === updated.id ? updated : profile)); setActiveProfile(updated); }} />;
}
