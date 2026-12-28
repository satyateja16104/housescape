# Supabase and Google login setup

For you to do once, before part 1 of step 4. About 30 minutes, on free plans. Nothing to install.

Checked against the Supabase, Render and Google pages on 28 December 2026. Button names may have changed since.

**Never paste a password or key into a chat, an issue or a commit.** They go only into the two `.env` files, which git ignores.

## 1. Two Supabase projects

The free plan allows 2 active projects, and this uses both. If you already have one, skip `housescape-test` and say so.

1. Sign up at https://supabase.com/dashboard and create an organisation on the Free plan.
2. Create the project `housescape`:
   - Region: **Southeast Asia (Singapore)**. It cannot be changed later. Render, where the backend will run, has no region in India; Singapore is its nearest one, and the backend and the database should be close together.
   - Database password: use the generate button and keep it in your password manager.
3. Create `housescape-test` the same way, with another password. The automatic tests empty its tables, so they must never use the real project.

## 2. Settings of `housescape`

1. **Settings > JWT Keys**: the current key should be **ECC (P-256)**. If it says "Legacy" or "HS256", choose to migrate to the new signing keys, then rotate to the new one. The backend needs this to check logins without a secret.
2. **Data API** settings: turn the Data API **off**. The app reaches the data only through its own backend. Login keeps working, because it is a separate service; part 1 checks this.
3. **Authentication > URL Configuration**:
   - Site URL: `http://localhost:5173` (the live address replaces it in step 5)
   - Redirect URLs: add `http://localhost:5173/**`

In `housescape-test`, only do point 2.

## 3. Google login

1. In Supabase, open **Authentication > Providers > Google** and copy the **callback URL**. Keep the page open.
2. At https://console.cloud.google.com, create a project named `Housescape`.
3. Open **Google Auth Platform**:
   - **Branding**: app name `Housescape`, your email as the contact. Leave the logo empty: a logo needs a review by Google.
   - **Audience**: **External**.
   - **Data Access**: only `openid`, `userinfo.email` and `userinfo.profile`. With just these, Google asks for no review.
   - **Clients > Create client**: type **Web application**.
     - Authorized JavaScript origins: `http://localhost:5173`
     - Authorized redirect URIs: the callback URL from point 1
4. Copy the client ID and the client secret into the Google page in Supabase, switch Google on and save.
5. Under **Audience**, choose **Publish app**, so that people other than you can log in.

## 4. The `.env` files

Add these lines to `backend/.env`. Keep the lines that are there.

```
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
DATABASE_URL=
TEST_DATABASE_URL=
```

Create `frontend/.env` with:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=
```

| Value | Where to find it |
|---|---|
| Both URLs | The **Connect** button of `housescape` |
| Publishable key | **Settings > API Keys** of `housescape`. It starts with `sb_publishable_` and is safe in a browser |
| `DATABASE_URL` | **Connect > Session pooler** of `housescape`. Not "Direct connection", which needs IPv6 |
| `TEST_DATABASE_URL` | The same place in `housescape-test` |

- Put the database password where the address says `[YOUR-PASSWORD]`. If it contains characters such as `@`, `/`, `#` or `%`, reset it to one with only letters and numbers; they break the address.
- Do **not** use the secret key (`sb_secret_`) or the older `anon` and `service_role` keys. The app does not need them, and Supabase is retiring the older two in 2027.

## 5. Done when

- [ ] Both projects show as active, in Singapore
- [ ] The JWT key is ECC (P-256) and the Data API is off
- [ ] Google is switched on in Supabase, and the Google app is published
- [ ] All five lines above are filled in

Part 1 starts with a check of these values that prints only "works" or what is wrong, never the values.
