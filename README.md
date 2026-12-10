# NUVYRA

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

## Secure profile access

The legacy 4-digit profile gate is a convenience lock stored in one browser. Account-grade shared access is enabled only when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured. Apply `supabase/migrations/20261210170000_secure_profile_access.sql` in the Supabase SQL Editor first. In Netlify, add the project URL and browser-safe publishable/anon key as build environment variables, then trigger a new deploy. Never put a Supabase service-role or secret key in source control or a `VITE_` variable.

Set the Supabase Auth Site URL to `https://fatloss-plan-jaideepsai.netlify.app` and allow that URL as a redirect. Keep email confirmation enabled. Users sign up with their own email, confirm it, and then Deepu assigns the account to exactly one profile. Supabase's built-in email sender may restrict delivery; configure a verified SMTP sender in Supabase Auth settings for reliable invitations and confirmations.

### Bootstrap the Deepu admin

First choose the email address Deepu will use to sign in. In Supabase SQL Editor, before that account signs up, replace the placeholder below with that address and run:

```sql
update public.app_profiles
set owner_email = lower(trim('YOUR-VERIFIED-EMAIL@example.com'))
where id = 'deepu';
```

Then Deepu creates an account using that exact address and confirms the email. A database trigger attaches the account to Deepu and grants the admin role. This is the only automatic admin assignment. Amrutha and future members must use their own confirmed email and be assigned by the Deepu admin. Each member account is bound to one profile; the app provides no profile switch while signed in.

Members choose separately whether to sync data to Supabase and whether Deepu may view their details and progress. Existing browser data is only synced after the member enables cloud sync. With sync disabled, their assigned profile continues to work locally in that browser. Deepu's admin dashboard shows only profile data whose owner enabled admin access. Owners can withdraw either choice from the profile access screen; withdrawing admin access blocks further admin reads immediately.

## Android app

The standalone Android project is in the sibling `DietPlanAndroid` folder in the local `React` directory. Use Android Studio with JDK 21 to build and install it. The app asks for notification permission when reminders are enabled; it schedules preparation reminders an hour before that profile’s meal times and a grocery-list reminder on Sundays.

## Nutrition and activity notes

Macro totals are planning estimates based on the displayed meals, not laboratory analysis. For Amrutha, the app provides a general balanced plan and does not claim to treat PCOS. PCOS guidance does not identify one diet or exercise style as best for everyone. Exercise suggestions are gradual starting points; stop for concerning symptoms and seek clinical advice when needed.

Sources: [2023 international PCOS guideline](https://academic.oup.com/humrep/article/38/9/1655/7241786), [WHO adult physical activity guidance](https://www.who.int/initiatives/behealthy/physical-activity/).
