# Subtrak User & Owner Guide

## For Users (Free, Plus, and Pro)

### 1. Installing Subtrak & Trying the Demo
- Visit **`https://getsubtrak.vercel.app`** to explore the **Interactive demo** in your browser or tap **Install Subtrak** to choose your device:
  - **Android:** Download the installable **`.apk`** (or install via Chrome) for automatic on-device renewal and free-trial notifications with an **Open billing page** action button so you can cancel immediately.
  - **iPhone & iPad:** Tap **Share → Add to Home Screen** in Safari for a full-screen offline app, and tap **Add to Calendar** on any subscription to get native Apple Calendar alerts with a clickable billing page link.
  - **Desktop (Windows / Mac):** Click **Install Desktop App** (Chrome/Edge) or **File → Add to Dock** (Safari on Mac).
- Once installed on your device, pick your currency and tap the services you already pay for (or add custom ones with an optional billing/cancel page URL). No account or bank login is required.

### 2. Daily Tracking
- **Overview:** Shows your monthly or yearly total on the 30-day dial, what charges next, and spending by category. Tap **Trak** (the black cat) to cycle helpful tips or hold to pet him.
- **Subscriptions:** Search by name, switch between **Active**, **Trials**, and **Cancelled**, sort by **Soonest**, **Price**, or **Name**, and filter by category.
- **Add / Edit (`+`):** Pick from 62 popular services (pre-filled with typical prices and cancel steps) or choose **Create custom subscription**. Toggle **Free trial** to track trial end dates before they bill.
- **Subscription Detail:**
  - Tap **Download .ics** (Web) or **Add to Calendar** (iPhone/iPad/Android) to save a reminder directly to your calendar app.
  - Tap **Log use (+1)** in **Worth-it check-in** to see your cost per use over the last 30 days.
  - Follow **Cancel assist** to open the provider's cancellation page, then tap **Mark as cancelled** to record what you kept each year (with Undo).
- **Calendar:** See which days bills hit with official service icons (trials ending are ringed in orange). Tap a day to filter, or tap the bell icon on any charge to save a `.ics` reminder.

### 3. Backups & Moving to Another Device
- **Save a backup:** Go to **Settings → Your data → Download backup** (or **Export backup** on phones/tablets) to save a `.json` file.
- **Restore a backup:** Go to **Settings → Your data → Import backup**, choose your `.json` file (or paste its JSON text), review the preview count and currency, and tap **Restore**. Every restore supports one-tap **Undo**.
- **Privacy:** Open **Settings → Privacy** (or `/privacy`) anytime to see exactly what is stored.

### 4. Plans (Free, Plus, Pro)
- **Free:** Up to 3 active subscriptions, calendar, trial warnings, cancel steps, and `.json` backup/restore.
- **Plus:** Unlimited active subscriptions and `.csv` spreadsheet export.
- **Pro:** Everything in Plus, plus **Away mode** (see every renewal while you travel) and a 1-year `.ics` calendar export with two reminders per charge.
- Activate Plus/Pro by pasting a signed license key in **Settings → Enter license key** (or via your optional signed-in account once public sign-in is enabled).

---

## For the Owner / Admin (Phone & PC)

### Manage Buyers From Your Phone (`https://getsubtrak.vercel.app/app/admin`)
1. Open **`https://getsubtrak.vercel.app/app/admin`** on your iPhone, Android, iPad, or desktop browser (or tap **Owner dashboard** inside **Settings → Account** once signed in as the owner).
2. Sign in with your owner email and 6-digit email code (requires your email in `private.admins` in Supabase).
3. **Check GCash payments:** Tap **Copy** (or **Share**) on the buyer's GCash reference to verify it in your GCash app, then tap **Approve** (turns Plus/Pro on automatically) or **Reject** (choose a quick reason or write a custom note).
4. **Browse buyers & history:** Filter buyers by **All / Paid / Free** and search checked payment history by email or reference. You see plans and last-saved timestamps only — never what subscriptions anyone tracks.
5. **Sync live prices:** Update Plus/Pro monthly prices or launch offer dates on Supabase directly, or tap **Sync app prices**.

### Local PC Admin Dashboard (`npm run admin`)
1. Start the local admin server on your own computer:
   ```bash
   npm run admin
   ```
   It listens only on `127.0.0.1:4000` with a per-run session token, strict CSP, and never transmits your Ed25519 signing secret (`Documents/subtrak-license/license-secret.json`).
2. **Checking payments & issuing keys:**
   - **Payments tab:** Review pending Supabase/practice payments with copyable GCash references and custom rejection reasons.
   - **Make a key tab:** For manual GCash receipts, paste the buyer's receipt message to generate or renew a 1-month Ed25519 license key, or run `npm run license -- make plus "name, ref"`.
   - **Accounts tab:** Sign in with your owner email + 6-digit code to sync prices to Supabase and view buyers.
3. **Revoking a leaked/refunded key:** Open the **Keys** tab and click **Turn off** (writes into `revokedSerials` in `src/config/payments.ts`), then redeploy.
4. **Updating prices or Trak's voice:** Edit prices, launch offer dates, or Trak's voice (`soft`, `squeaky`, `low`) in the **Prices & offer** or **Trak’s sounds** tabs, run tests, and redeploy.
