# Fesvebi: staging accounts and secrets

## Background

Fesvebi is a non-profit web platform for school scholarships. The code is in the public GitHub repo `gdogadze/fesvebi`:

- `apps/web`: a Next.js site, to be hosted on Vercel
- `apps/api`: a NestJS API, to be hosted on Render
- Supabase provides the Postgres database and file storage
- Every night a GitHub Actions workflow will store an encrypted database backup in Cloudflare R2

The code and configuration are ready in two draft pull requests:

| PR | Branch | Contains | Needs |
|---|---|---|---|
| #88 | `feat/10-staging` | Staging on Render and Vercel | Part A |
| #89 | `feat/11-backups` | Nightly backup and monthly restore test | Part B |

What is missing is the accounts and the secret values. This file covers only that. No code needs to change.

## Rules

- **Never put a secret value in a chat, a file in the repo, or this file.** Keep the values in a password manager and enter them only where a step says so. If an AI assistant helps with this, give it variable names and error messages, not values.
- Connect GitHub as **`gdogadze`** everywhere (Render, Vercel, terminal).
- Use the free plan everywhere. If a service asks for payment, stop and decide first. This is most likely with Cloudflare R2: it has a free tier, but its checkout may ask for a card.

## Part A: staging

Do these in order, because later steps need values from earlier ones.

### 1. Supabase (database and files)
postgresql://postgres.kqsfdkfvznktskyolmhk:<password>@aws-1-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=/opt/render/project/src/infra/supabase-ca.crt
1. Create a project in region **Frankfurt (eu-central-1)**. If you can choose the Postgres version, take **17**.
   - Use a database password with **only letters and digits**. Other characters break the connection string.
   - Save the password now, because Supabase does not show it again.
2. Database Settings → SSL Configuration → turn on **Enforce SSL on incoming connections**.
3. Storage → create two buckets with exactly these names:
   - `public-files`, set to public (Supabase reserves the name `public`)
   - `private`, not public
4. Storage → S3 → create an access key. Save the access key ID, secret access key, endpoint and region.
5. Click **Connect** → **Session pooler** and copy the connection string. Replace the password placeholder with your password.
   - It must use port **5432**. Do not take the "Direct connection" (it does not work from Render) or the "Transaction pooler".

The string looks like this. The rest of this file calls it `POOLER`:

```
postgresql://postgres.<project-ref>:<password>@<pooler-host>:5432/postgres
```

- [ ] Saved: `POOLER`, project ref, four S3 values

### 2. Sentry (error reports)

1. Create two projects: one for **Next.js** (web) and one for **NestJS** (API). Skip the installation steps Sentry shows, because the code already has them.
2. In the settings of both projects, find the security and privacy options and turn on **Prevent Storing of IP Addresses**.
3. Copy each project's DSN from Settings → Client Keys (DSN).

- [ ] Saved: web DSN, API DSN

### 3. Resend (email)

1. Create an API key. "Sending access" is enough.
2. Do not add a domain yet. Without one, Resend only delivers to your own address, which is what staging needs.

- [ ] Saved: API key

### 4. Render (API)

1. New → **Blueprint** → connect `gdogadze/fesvebi`.
2. Choose the branch **`feat/10-staging`**, not `main`. The file `render.yaml` in that branch describes the service.
3. Enter the values Render asks for:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `POOLER?sslmode=verify-full&sslrootcert=/opt/render/project/src/infra/supabase-ca.crt` |
| `DIRECT_URL` | The same as `DATABASE_URL` |
| `BETTER_AUTH_URL` | The site's Vercel URL, without a slash at the end: the same as `NEXT_PUBLIC_SITE_URL` in step 5. If the site gets a different URL, correct both |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Leave both empty until there is a Google OAuth client. Its redirect URI is `<site URL>/api/auth/callback/google` |
| `S3_ENDPOINT` | Endpoint from Supabase, like `https://<project-ref>.storage.supabase.co/storage/v1/s3` |
| `S3_REGION` | Region from Supabase |
| `S3_ACCESS_KEY` | Access key ID from Supabase |
| `S3_SECRET_KEY` | Secret access key from Supabase |
| `PUBLIC_FILES_BASE_URL` | `https://<project-ref>.supabase.co/storage/v1/object/public/public-files` |
| `RESEND_API_KEY` | From Resend |
| `WEB_REVALIDATE_URL` | The site's Vercel URL with `/api/revalidate` at the end |
| `WEB_REVALIDATE_SECRET` | A random string, e.g. from `openssl rand -base64 32` |
| `JOB_SECRET` | Another random string from `openssl rand -base64 32` |
| `SENTRY_DSN` | **API** DSN from Sentry |

   Render asks only when the Blueprint is created. If the service already exists, add a new variable by hand under the service's **Environment**. `BETTER_AUTH_SECRET` is not in the table because Render generates it.

4. Click **Deploy Blueprint** and wait for the build. Database migrations and the seed run at the end of it.

- [ ] `https://<render-url>/health` shows `{"status":"ok"}`. After 15 minutes without visits the free service sleeps, and the next request takes about a minute.

### 5. Vercel (web)

1. On the **Hobby** plan, import `gdogadze/fesvebi`.
2. Set **Root Directory** to `apps/web`. Leave the build settings as they are.
3. Before the first deploy, add these variables for **both Production and Preview**:

| Variable | Value |
|---|---|
| `API_INTERNAL_URL` | The Render URL, without a slash at the end |
| `NEXT_PUBLIC_SITE_URL` | The site's Vercel URL, without a slash at the end |
| `NEXT_PUBLIC_SENTRY_DSN` | **Web** DSN from Sentry |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `1x00000000000000000000AA` (Cloudflare's public test key, not a secret) |
| `REVALIDATE_SECRET` | The same value as `WEB_REVALIDATE_SECRET` in Render |

4. Deploy. If the site gets a different URL than you entered, correct `NEXT_PUBLIC_SITE_URL` and redeploy. Changed variables only apply to new deployments.

- [ ] The site opens
- [ ] `https://<vercel-url>/api/v1/openapi.json` shows JSON. This proves that the web reaches the API.

**Part A is done.** See "Hand back" below. You don't have to wait for Part B.

## Part B: backups

### 6. Cloudflare R2 (backup storage)

1. In the Cloudflare dashboard, open **R2 object storage** and complete the checkout for the free tier.
2. Create a bucket. Keep it private, which is the default.
3. Bucket → Settings → Object Lifecycle Rules → add a rule that deletes objects after **30 days**.
4. R2 overview → API Tokens → **Manage** → create a token with **Object Read & Write**, limited to this bucket. Save both keys now, because the secret one is shown only once.

- [ ] Saved: bucket name, account ID, access key ID, secret access key

### 7. Encryption key and GitHub secrets

Run this in a terminal on the Mac:

```bash
brew install gnupg
export GPG_TTY=$(tty)
export GH_TOKEN=$(gh auth token --user gdogadze) GH_REPO=gdogadze/fesvebi

# Asks you to choose a passphrase. Save it in the password manager.
gpg --quick-generate-key "Fesvebi staging backup" default default never

# The second command asks for the passphrase.
gpg --armor --export "Fesvebi staging backup" | gh secret set BACKUP_GPG_PUBLIC_KEY
gpg --armor --export-secret-keys "Fesvebi staging backup" | gh secret set BACKUP_GPG_PRIVATE_KEY
```

Then run these one at a time. Each one asks for its value, so the value does not end up in the shell history:

```bash
gh secret set BACKUP_GPG_PASSPHRASE
gh secret set BACKUP_DATABASE_URL
gh secret set BACKUP_S3_ENDPOINT
gh secret set BACKUP_S3_BUCKET
gh secret set BACKUP_S3_ACCESS_KEY_ID
gh secret set BACKUP_S3_SECRET_ACCESS_KEY
```

| Secret | Value |
|---|---|
| `BACKUP_GPG_PASSPHRASE` | The passphrase you chose |
| `BACKUP_DATABASE_URL` | `POOLER?sslmode=verify-full&sslrootcert=/infra/supabase-ca.crt` (the path differs from the one for Render) |
| `BACKUP_S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com`, or `https://<account-id>.eu.r2.cloudflarestorage.com` if the bucket has EU jurisdiction |
| `BACKUP_S3_BUCKET` | Bucket name |
| `BACKUP_S3_ACCESS_KEY_ID` | Access key ID from R2 |
| `BACKUP_S3_SECRET_ACCESS_KEY` | Secret access key from R2 |

Make the offline copy of the private key, for example on a USB drive, and keep the passphrase somewhere else. Without both, the backups cannot be read.

```bash
gpg --armor --export-secret-keys "Fesvebi staging backup" > /Volumes/<usb-drive>/fesvebi-backup-key.asc
```

- [ ] `gh secret list` shows all eight `BACKUP_…` names
- [ ] The offline copy exists

## Part C: scheduled jobs

The workflow `jobs-tick.yml` calls the API every hour, and fails until both secrets exist. Set them in the terminal of step 7:

```bash
gh secret set API_URL
gh secret set JOB_SECRET
```

| Secret | Value |
|---|---|
| `API_URL` | The Render URL, starting with `https://` and without a slash at the end |
| `JOB_SECRET` | The same value as `JOB_SECRET` in Render |

- [ ] The workflow **Jobs tick**, started by hand in the Actions tab, succeeds

## Hand back

Give these to the Claude Code session that works on the Fesvebi repo. None of them is secret:

- After Part A: the **Render URL** and the **Vercel URL**
- After Part B: "the backup secrets are set"

That session then tests staging, triggers one web and one API test error, removes the temporary test route, merges #88, runs a real backup and restore, and merges #89.

Two small things will still need you:

1. Confirm that both test errors appear in the two Sentry projects.
2. After #88 is merged, change the Blueprint's branch in Render from `feat/10-staging` to `main`.

## If something fails

Remove connection strings and keys from any message before you share it.

| Symptom | Likely cause |
|---|---|
| Render build stops at `prisma migrate deploy` or `prisma db seed` | Wrong password or placeholder left in `POOLER`, wrong pooler, or a typo in the part after `?` |
| Certificate or SSL error | The `sslrootcert` path is wrong. Render uses `/opt/render/project/src/infra/…`, GitHub uses `/infra/…` |
| Render builds but cannot find `infra/supabase-ca.crt` | The Blueprint uses `main` instead of `feat/10-staging` |
| Vercel build says `Invalid environment` | The variable it names is missing, or a URL ends with a slash |
| The site opens but `/api/v1/openapi.json` does not | The Render service is still waking up, or `API_INTERNAL_URL` is wrong. Correct it and redeploy |
