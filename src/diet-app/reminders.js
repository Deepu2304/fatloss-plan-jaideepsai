function oneHourBefore(time) {
  const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) throw new Error(`Unsupported meal time: ${time}`);
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  const totalMinutes = (hour * 60 + Number(match[2]) - 60 + 1440) % 1440;
  return { hour: Math.floor(totalMinutes / 60), minute: totalMinutes % 60 };
}

export function buildReminderNotifications(plan) {
  if (!Array.isArray(plan) || plan.length !== 7) throw new Error("A complete seven-day plan is required to schedule reminders.");
  const notifications = [];
  plan.forEach((day, index) => {
    const weekday = ((index + 1) % 7) + 1; // plan starts Monday; Capacitor numbers Sunday as 1
    day.meals.forEach((meal, mealIndex) => {
      const time = oneHourBefore(meal.time);
      notifications.push({
        id: 5101 + index * 4 + mealIndex,
        title: `${meal.type[0].toUpperCase()}${meal.type.slice(1)} prep reminder`,
        body: `Your planned ${meal.type} is about one hour away.`,
        channelId: "diet-reminders",
        schedule: { on: { weekday, ...time } },
        isExactNotification: false,
      });
    });
  });
  notifications.push({
    id: 5199,
    title: "Sunday grocery list",
    body: "Review this week’s grocery list and get ready for the meals ahead.",
    channelId: "diet-reminders",
    schedule: { on: { weekday: 1, hour: 9, minute: 0 } },
    isExactNotification: false,
  });
  return notifications;
}
