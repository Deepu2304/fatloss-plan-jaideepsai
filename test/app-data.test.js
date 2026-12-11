import test from "node:test";
import assert from "node:assert/strict";
import { mealPlan } from "../src/diet-app/mealPlan.js";
import { amruthaMealPlan } from "../src/diet-app/amruthaPlan.js";
import { routinePlans } from "../src/diet-app/routines.js";
import { buildReminderNotifications } from "../src/diet-app/reminders.js";
import { mergeProfileDetails, mergeProfileState, readLocalProfileState } from "../src/diet-app/profileStorageSync.js";
import { makePinCredentials, verifyPin } from "../src/diet-app/pinSecurity.js";

test("both profiles have seven days and Saturday meal items are vegetarian", () => {
  for (const plan of [mealPlan, amruthaMealPlan]) {
    assert.equal(plan.length, 7);
    const saturday = plan.find((day) => day.day === "Saturday");
    assert.ok(saturday);
    assert.doesNotMatch(JSON.stringify(saturday).toLowerCase(), /\b(chicken|fish|egg|eggs|meat|prawn|seafood)\b/);
  }
});

test("the four excluded foods do not appear in either meal plan", () => {
  for (const plan of [mealPlan, amruthaMealPlan]) assert.doesNotMatch(JSON.stringify(plan).toLowerCase(), /paneer|tofu|rajma|dal makhani/);
});

test("each profile has a seven-day goal-specific routine", () => {
  for (const id of ["deepu", "amrutha"]) {
    assert.ok(routinePlans[id].title);
    assert.equal(routinePlans[id].week.length, 7);
    assert.ok(routinePlans[id].safety.length >= 4);
  }
});

test("prep reminders use each profile's actual times and grocery reminder is Sunday morning", () => {
  for (const [plan, profileId, expectedBreakfastMinutes] of [[mealPlan, "deepu", 6 * 60], [amruthaMealPlan, "amrutha", 6 * 60 + 30]]) {
    const reminders = buildReminderNotifications(plan, profileId);
    assert.equal(reminders.length, 151);
    assert.equal(new Set(reminders.map((item) => item.id)).size, reminders.length);
    const breakfast = reminders.find((item) => item.title === "Breakfast prep reminder" && item.schedule.on.weekday === 2);
    const breakfastMinutes = breakfast.schedule.on.hour * 60 + breakfast.schedule.on.minute;
    assert.equal(breakfastMinutes, expectedBreakfastMinutes);
    const grocery = reminders.find((item) => item.title === "Sunday grocery list");
    assert.deepEqual(grocery.schedule.on, { weekday: 1, hour: 9, minute: 0 });
    const wake = reminders.find((item) => item.title === "Good morning · 7:00 AM" && item.schedule.on.weekday === 2);
    assert.deepEqual(wake.schedule.on, { weekday: 2, hour: 7, minute: 0 });
    assert.equal(wake.isExactNotification, true);
    const water = reminders.filter((item) => item.title === "Water break" && item.schedule.on.weekday === 2);
    assert.equal(water.length, 14);
    assert.deepEqual(water.map((item) => item.schedule.on.hour), Array.from({ length: 14 }, (_, i) => i + 8));
    assert.ok(water.every((item) => item.body.includes("“") && item.body.includes("”")));
    const workout = reminders.find((item) => item.title === "Strength session" && item.schedule.on.weekday === 2);
    assert.equal(workout.schedule.on.hour, profileId === "amrutha" ? 17 : 11);
  }
});

test("cloud opt-in merges device data and keeps cloud values on conflicts", () => {
  const local = {
    doneMeals: { breakfast: true, lunch: true },
    water: 5,
    profile: { weight: 99, waist: 104 },
    progressLogs: [{ date: "2026-12-09", weight: 99 }, { date: "2026-12-10", weight: 98 }],
    symptoms: [{ date: "2026-12-09", tags: ["Bloating"], note: "local" }],
    groceryChecks: { rice: true },
  };
  const cloud = {
    doneMeals: { lunch: false, dinner: true },
    water: 3,
    profile: { weight: 97 },
    progressLogs: [{ date: "2026-12-10", weight: 97 }],
    groceryChecks: { eggs: true },
  };
  const merged = mergeProfileState(cloud, local);
  assert.deepEqual(merged.doneMeals, { breakfast: true, lunch: false, dinner: true });
  assert.equal(merged.water, 3);
  assert.deepEqual(merged.profile, { weight: 97, waist: 104 });
  assert.deepEqual(merged.progressLogs, [{ date: "2026-12-09", weight: 99 }, { date: "2026-12-10", weight: 97 }]);
  assert.deepEqual(merged.groceryChecks, { rice: true, eggs: true });
  assert.deepEqual(mergeProfileDetails({ age: 31 }, { goal: "Fat loss", age: 30 }), { goal: "Fat loss", age: 31 });
});

test("local state migration reads this profile and the legacy Deepu water key", () => {
  const values = new Map([
    ["diet-user-deepu-doneMeals", JSON.stringify({ mealA: true })],
    ["diet-user-deepu-water-2026-12-10", JSON.stringify(2)],
    ["diet-user-deepu-profile", JSON.stringify({ weight: 100 })],
  ]);
  const storage = { getItem: (key) => values.has(key) ? values.get(key) : null };
  const local = readLocalProfileState("deepu", storage, new Date(2026, 11, 10));
  assert.deepEqual(local, { doneMeals: { mealA: true }, water: 2, profile: { weight: 100 } });
});

test("profile PINs are salted, verifiable, and replaceable without storing the PIN", async () => {
  const first = { id: "deepu", ...await makePinCredentials("1234") };
  const second = { id: "deepu", ...await makePinCredentials("5678") };
  assert.notEqual(first.pinSalt, second.pinSalt);
  assert.notEqual(first.pinHash, second.pinHash);
  assert.equal(await verifyPin("1234", first), true);
  assert.equal(await verifyPin("0000", first), false);
  const replaced = { ...first, ...await makePinCredentials("5678") };
  assert.equal(await verifyPin("1234", replaced), false);
  assert.equal(await verifyPin("5678", replaced), true);
});
