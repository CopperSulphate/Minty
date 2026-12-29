# Minty — Desktop Web & Android App (Supabase Cloud Sync)

**Live Website (Desktop / Mobile PWA):** https://coppersulphate.github.io/Minty/  
**Android APK Download:** https://github.com/CopperSulphate/Minty/releases/latest

One shared React + Tailwind codebase that builds to:
- **Desktop / Browser PWA** (installable from Chrome/Edge, offline-capable)
- **Android APK / Play Store AAB** (via Capacitor, with native biometrics, share/export sheet, status bar & back-button handling)
- **Optional Supabase Cloud Sync** (free tier Postgres + RLS + Auth + authenticated Gemini AI Edge Function)

Your original single-file backup remains untouched at [`minty_money_refreshed_and_growing_patiently.tsx`](./minty_money_refreshed_and_growing_patiently.tsx).

---

## 1. Prerequisites

Install once on your computer:
1. **Node.js (LTS)** — https://nodejs.org
2. **Android Studio** *(only needed when building the Android APK/AAB)* — https://developer.android.com/studio

---

## 2. Configure Supabase (Free Tier)

1. Copy `.env.example` to `.env` and fill in your project credentials (safe public client key protected by RLS):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY_HERE
   ```
   *(If you leave `.env` unconfigured, Minty still works 100% locally with zero errors.)*
2. Database schema lives in [`supabase/migrations/0001_create_user_state.sql`](./supabase/migrations/0001_create_user_state.sql):
   - Table `public.user_state` (one JSONB document per authenticated user)
   - Strict Row Level Security (`to authenticated`, `(select auth.uid()) = user_id`)
   - Auto-updating `updated_at` trigger
3. Gemini AI Edge Function proxy lives in [`supabase/functions/minty-chat/index.ts`](./supabase/functions/minty-chat/index.ts):
   - Verifies the signed-in user JWT before forwarding requests to Gemini
   - Set **`GEMINI_API_KEY`** as an Edge Function secret in your Supabase Dashboard (**Project Settings → Edge Functions → Secrets**) so the key never ships in the browser bundle or Android APK.

> **Free-tier tip:** Supabase pauses free projects after 7 days of inactivity. Open Minty once a week or click **Restore** in the Supabase dashboard if it pauses.

---

## 3. Publish Open Source on GitHub (Website + Auto-Built APK)

You don't even need Android Studio installed locally—two GitHub Actions workflows build and publish everything for free:

1. **Create a public GitHub repository** (e.g. `minty`) and push this folder to the `main` branch.
   - `.env` is already in `.gitignore` so your keys never get committed.
   - [`LICENSE`](./LICENSE) is set to MIT.
2. **Enable GitHub Pages (free website hosting):**
   - Go to **Repo Settings → Pages → Source → GitHub Actions**.
   - Every push to `main` runs [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) and deploys your desktop/browser PWA to `https://<your-username>.github.io/<repo-name>/`.
3. **(Optional) Add Supabase secrets so the hosted website & APK include cloud sync:**
   - Go to **Repo Settings → Secrets and variables → Actions → New repository secret** and add:
     - `VITE_SUPABASE_URL` — your Supabase project URL
     - `VITE_SUPABASE_PUBLISHABLE_KEY` — your `sb_publishable_...` key *(safe to bundle in clients; protected by RLS)*
   - *(Anyone who forks the repo without these secrets automatically gets a clean 100% local-only build.)*
4. **Publish the Android `.apk` on GitHub Releases:**
   - Create and push a version tag:
     ```bash
     git tag v1.0.0
     git push origin v1.0.0
     ```
   - [`.github/workflows/build-android-apk.yml`](./.github/workflows/build-android-apk.yml) automatically builds `Minty-android.apk` in the cloud and attaches it to your **GitHub Releases** page!
   - *(You can also trigger it manually from **Actions → Build Android APK & Release → Run workflow**.)*
5. **Recommended for public APK updates — add a release signing keystore:**
   - Without keystore secrets, the workflow produces an installable debug-signed APK right away.
   - To let users upgrade cleanly over older versions without uninstalling, generate a keystore once (`keytool -genkey -v -keystore minty-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias minty`), base64-encode it, and save these 4 GitHub Secrets:
     - `ANDROID_KEYSTORE_BASE64`
     - `ANDROID_KEYSTORE_PASSWORD`
     - `ANDROID_KEY_ALIAS`
     - `ANDROID_KEY_PASSWORD`

> **Note for open-source contributors:** Because Minty uses a single shared Supabase project only when you supply your own URL/publishable key, **never** commit `.env`, `sb_secret_...` keys, `minty-release.jks`, or `GEMINI_API_KEY`.

---

## 4. Run the Desktop / Browser Version Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

To deploy for free on **Cloudflare Pages**, **Vercel (Hobby)**, or **GitHub Pages**:
- Build command: `npm run build`
- Output directory: `dist`
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host's environment variables.

In Chrome or Edge, click the **Install** icon in the address bar to install Minty as a standalone desktop window.

---

## 5. Build the Android App Locally (APK / AAB)

```bash
npm install
npm run build
npx cap add android
npm run cap:sync
npm run cap:open
```

Inside **Android Studio**:
- Wait for Gradle sync to finish
- Plug in your Android phone (with USB Debugging on) or pick an emulator and press **Run**
- To build a sideloadable APK: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (free forever!)
- For Google Play Store later: **Build → Generate Signed Bundle / APK → Android App Bundle** *(one-time \$25 developer fee)*

Whenever you change code in `src/`, run:
```bash
npm run cap:sync
```

---

## 6. What Was Adapted for Android & Desktop

| Area | File | Improvement |
|---|---|---|
| Cloud Sync & Auth | `src/lib/cloudSync.ts`, `src/components/CloudSyncCard.tsx` | Offline-first sync with Supabase Auth + timestamp check; keeps PIN lock per-device |
| Biometric Unlock | `src/lib/platform.ts` | Native Android `BiometricPrompt` (`@capgo/capacitor-native-biometric`) with WebAuthn fallback |
| JSON / CSV Export | `src/lib/platform.ts` | Native Android Cache write + Share sheet (`@capacitor/filesystem` + `@capacitor/share`) |
| Safe Areas & Shell | `index.html`, `src/index.css`, `src/lib/platform.ts` | `viewport-fit=cover`, safe-area header/dock/toast padding, status bar sync, hardware back button |
| Gemini AI Proxy | `supabase/functions/minty-chat/index.ts` | Authenticated server-side proxy so `GEMINI_API_KEY` is never exposed on clients |
| Offline PWA | `public/manifest.webmanifest`, `public/sw.js` | Standalone installable desktop/mobile web app |

---

## Notes
- After running `npm install`, commit the generated `package-lock.json` to keep dependency versions pinned.
- Never commit `.env` or any secret keys (`sb_secret_...`, `GEMINI_API_KEY`).
