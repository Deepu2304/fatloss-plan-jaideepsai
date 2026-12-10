# Personal Diet Plans

A two-profile meal-planning app for Deepu and Amrutha. It includes separate 4-digit profile locks, seven-day meal plans, meal and daily macro estimates, progress tracking, grocery lists, daily routines, and home/gym workout suggestions.

## Local development

```bash
npm install
npm test
npm run dev
```

Run `npm run build` before publishing. Netlify publishes the TanStack Start app from `dist/client` and the secure chat endpoint from `netlify/functions/chat.mjs`.

## Chat configuration

Set these as Netlify environment variables. Keep secret values out of GitHub and client-side `VITE_` variables.

- `OPENAI_API_KEY`, `OPENAI_MODEL`
- `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `ALLOWED_ORIGINS` with the production site and `http://localhost` for the Android WebView

Configure the Turnstile site key for both the production hostname and `localhost` if chat is enabled in the Android app.

## Android app

The standalone Android project is in the sibling `DietPlanAndroid` folder in the local `React` directory. Use Android Studio with JDK 21 to build and install it. The app asks for notification permission when reminders are enabled; it schedules preparation reminders an hour before that profile’s meal times and a grocery-list reminder on Sundays.

## Nutrition and activity notes

Macro totals are planning estimates based on the displayed meals, not laboratory analysis. For Amrutha, the app provides a general balanced plan and does not claim to treat PCOS. PCOS guidance does not identify one diet or exercise style as best for everyone. Exercise suggestions are gradual starting points; stop for concerning symptoms and seek clinical advice when needed.

Sources: [2023 international PCOS guideline](https://academic.oup.com/humrep/article/38/9/1655/7241786), [WHO adult physical activity guidance](https://www.who.int/initiatives/behealthy/physical-activity/).
