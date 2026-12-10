import test from "node:test";
import assert from "node:assert/strict";
import { mealPlan } from "../src/diet-app/mealPlan.js";
import { amruthaMealPlan } from "../src/diet-app/amruthaPlan.js";
import { routinePlans } from "../src/diet-app/routines.js";
import { buildReminderNotifications } from "../src/diet-app/reminders.js";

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
  for (const [plan, expectedBreakfastMinutes] of [[mealPlan, 6 * 60], [amruthaMealPlan, 6 * 60 + 30]]) {
    const reminders = buildReminderNotifications(plan);
    assert.equal(reminders.length, 29);
    assert.equal(new Set(reminders.map((item) => item.id)).size, 29);
    const breakfast = reminders.find((item) => item.title === "Breakfast prep reminder" && item.schedule.on.weekday === 2);
    const breakfastMinutes = breakfast.schedule.on.hour * 60 + breakfast.schedule.on.minute;
    assert.equal(breakfastMinutes, expectedBreakfastMinutes);
    const grocery = reminders.find((item) => item.title === "Sunday grocery list");
    assert.deepEqual(grocery.schedule.on, { weekday: 1, hour: 9, minute: 0 });
  }
});
