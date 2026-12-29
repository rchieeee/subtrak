# Subtrak accounts on Supabase

Everything accounts need lives in `setup.sql`: the tables (in a `private` schema
nobody can read directly), and the functions the app and the admin page call.
Do these steps once, in order.

## 1. Send sign-in codes from your own email

Subtrak signs people in with a 6-digit code, and Supabase's built-in email can't
send one: it sends a link, only to your own team, a few times an hour. New free
projects can only change the email after you connect your own email account.

1. Make a Gmail account just for Subtrak. Turn on 2-Step Verification, then
   create an **App Password** (Google Account → Security → App passwords).
2. In Supabase: **Authentication → Emails → SMTP Settings**, turn on custom SMTP:
   - Host `smtp.gmail.com`, port `587`
   - Username: the Gmail address. Password: the App Password.
   - Sender email: the same address. Sender name: `Subtrak`.
3. **Authentication → Emails → Templates**: do this in **Magic Link** and again
   in **Confirm signup**. People signing in for the first time get Confirm
   signup, because signing in creates their account.
   - Subject: `Your Subtrak sign-in code`
   - Body: open [`email/sign-in-code.html`](email/sign-in-code.html), copy all
     of it, and paste it over everything in the **Source** box. Check
     **Preview**, then **Save**.

4. Codes must be 6 digits. If the Email provider settings show an OTP length,
   leave it at 6. The email says a code expires in 1 hour, which is Supabase's
   default. If you change **Email OTP expiration** (Authentication → Sign In /
   Providers → Email), change that line in the email too.

Never paste the App Password into the project or a chat.

## 2. Run the setup

**SQL Editor → New query**, paste all of `setup.sql`, then **Run**. It is safe to
run again after an update.

It also holds the landing page's shared pet count for Trak (`public.pet_trak`):
one number, no names. Until this has run since the pet count was added, the
landing page shows only each visitor's own pets.

## 3. Make yourself the owner

In the SQL Editor, run this with your own email, in lowercase:

```sql
insert into private.admins (email) values ('you@example.com');
```

## 4. Connect the app

In `src/config/backend.ts` set `mode: 'supabase'` and fill in:

- `url`: **Project Settings → Data API → Project URL** (`https://….supabase.co`)
- `publishableKey`: **Project Settings → API Keys → Publishable key**
  (`sb_publishable_…`)

Never use the **secret** or **service_role** key. The app refuses them, and
nothing in Subtrak needs them: leave them in the Supabase dashboard. If one ever
ends up in a chat, a file or GitHub, delete it in **Project Settings → API Keys**
and create a new one.

## 5. Sign in on the admin page

Run `npm run admin`, open **Accounts** and sign in with your email and its code.
Signing in also sends the app's prices to Supabase. Until you do, signed-in
buyers see "Not on sale right now", so nobody pays a price Supabase doesn't know.

## 6. Try it, then open sign-in to everyone

Run `npx expo start --web`, sign in as a buyer with a second email, send a test
reference number, and approve it on the admin page. Then try **Delete account**
in the app once, so you know Supabase allows it.

Sign-in shows in the published app only after you set `publicSignIn: true` in
`src/config/backend.ts`. Do that once codes arrive by email and the privacy page
is up.

## Good to know

- A free Supabase project pauses after about a week with no visits. Open the
  dashboard and restore it if the app says it can't reach the server.
- You see each account's plan, payments and when its list was saved. You never
  see what is in anyone's list.
- The Subtrak icon at the top of the sign-in email loads from your GitHub repo.
  If you make the repo private, the email still works, just without the icon.

## Optional: Web Push renewal alerts for iPhone Home Screen & Desktop PWAs

Android `.apk` builds use local on-device `expo-notifications` with zero server
setup. If you also want automatic push notifications (with an **Open billing page**
button) on installed iOS 16.4+ Home Screen PWAs and Desktop PWAs:

1. Generate a VAPID key pair once locally:
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Run [`push-setup.sql`](push-setup.sql) in the Supabase SQL Editor (after `setup.sql`).
3. Put **only the Public Key** in `src/config/notifications.ts` (`vapidPublicKey`).
   Never put the Private Key in the repo.
4. Set the secrets and deploy [`functions/send-renewal-push/index.ts`](functions/send-renewal-push/index.ts):
   ```bash
   supabase secrets set VAPID_PUBLIC_KEY="<public>" VAPID_PRIVATE_KEY="<private>" VAPID_SUBJECT="mailto:you@example.com" CRON_SECRET="<random-secret>"
   supabase functions deploy send-renewal-push --no-verify-jwt
   ```
5. Schedule a 15-minute `pg_cron` HTTP call to `https://hzqkfojridutynwggwhz.supabase.co/functions/v1/send-renewal-push` sending header `x-cron-secret: <random-secret>`.
