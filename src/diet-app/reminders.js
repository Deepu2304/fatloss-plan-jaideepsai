function oneHourBefore(time) {
  const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) throw new Error(`Unsupported meal time: ${time}`);
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  const totalMinutes = (hour * 60 + Number(match[2]) - 60 + 1440) % 1440;
  return { hour: Math.floor(totalMinutes / 60), minute: totalMinutes % 60 };
}

const WATER_QUOTES = [
  "Small, steady choices add up.",
  "Make room for one kind choice today.",
  "Progress grows through repeatable habits.",
  "A little care is still care.",
  "Keep showing up at your own pace.",
  "Your next step can be a small one.",
  "Consistency is built one day at a time.",
];

export function buildReminderNotifications(plan, profileId = "deepu") {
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
        channelId: "nuvyra-routine",
        schedule: { on: { weekday, ...time } },
        isExactNotification: false,
        allowWhileIdle: true,
      });
    });

    notifications.push({
      id: 5200 + index,
      title: "Good morning · 7:00 AM",
      body: "Your fixed wake-up reminder. Start gently and take the morning at your pace.",
      channelId: "nuvyra-alarm",
      schedule: { on: { weekday, hour: 7, minute: 0 } },
      isExactNotification: true,
      allowWhileIdle: true,
      foreground: true,
    });
    notifications.push({
      id: 5210 + index,
      title: "Wind down · 10:00 PM",
      body: "A gentle nudge to finish up and get ready for sleep.",
      channelId: "nuvyra-routine",
      schedule: { on: { weekday, hour: 22, minute: 0 } },
      isExactNotification: false,
      allowWhileIdle: true,
    });
    notifications.push({
      id: 5220 + index,
      title: "A little movement",
      body: "Your daily walk reminder is here. Keep it comfortable and easy.",
      channelId: "nuvyra-routine",
      schedule: { on: { weekday, hour: 10, minute: 30 } },
      isExactNotification: false,
      allowWhileIdle: true,
    });

    if ([0, 2, 4].includes(index)) {
      notifications.push({
        id: 5230 + index,
        title: "Strength session",
        body: profileId === "amrutha" ? "Your planned strength session is at 5:30 PM. Choose home or gym movements and keep good form." : "Your planned strength session is at 11:30 AM. Choose home or gym movements and keep good form.",
        channelId: "nuvyra-routine",
        schedule: { on: { weekday, hour: profileId === "amrutha" ? 17 : 11, minute: 30 } },
        isExactNotification: false,
        allowWhileIdle: true,
      });
    }

    for (let hour = 8; hour <= 21; hour += 1) {
      const quote = WATER_QUOTES[(index * 3 + hour) % WATER_QUOTES.length];
      notifications.push({
        id: 5300 + index * 14 + (hour - 8),
        title: "Water break",
        body: `Pause for a sip if you’re thirsty. “${quote}”`,
        channelId: "nuvyra-routine",
        schedule: { on: { weekday, hour, minute: 0 } },
        isExactNotification: false,
        allowWhileIdle: true,
      });
    }
  });
  notifications.push({
    id: 5199,
    title: "Sunday grocery list",
    body: "Review this week’s grocery list and get ready for the meals ahead.",
    channelId: "nuvyra-routine",
    schedule: { on: { weekday: 1, hour: 9, minute: 0 } },
    isExactNotification: false,
    allowWhileIdle: true,
  });
  return notifications;
}
