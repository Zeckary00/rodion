# Runbook

**Not yet rehearsed on Railway.** The commands come from its documentation as of December 2026. What
was tested locally: the images in production mode, the migration command, ingestion, reindexing,
account creation, the smoke test, S3 storage against a simulated server, and Qdrant with a key on
IPv6 and IPv4.

## First deployment

Before you start: the code is on GitHub, `vat.yaml` is verified, and you have a paid Gemini key.

1. **Prepare.** Put the repository name in `.railway/railway.ts` (`REPO`). Then:

   ```bash
   npm install -g @railway/cli
   railway login
   railway init          # a new, empty project
   npm --prefix .railway install
   railway config plan
   ```

2. **Read the plan.** Expect a database, a bucket, a volume and three services (`qdrant`, `api`,
   `web`). Check that the root directories are `backend` and `frontend`, and that `qdrant` has no
   public domain. Then `railway config apply`.

3. **Set the Gemini key** for `api` in the dashboard (Variables). Never put it in the repository.

4. **Create the two public addresses:**

   ```bash
   railway domain --service api --port 8000
   railway domain --service web --port 8080
   ```

   Check the ports in the deployment logs: if Railway sets `PORT`, the services listen on that one.

5. **Redeploy `api`, then `web`,** from the dashboard. Each needs the other's address, which did not
   exist during the first deployment, so failures before this point are expected. `web` reads the
   address of the API when it is *built*: a restart is not enough.

6. **Check:** `https://<api>/ready` answers `ready`.

   Then check that failed attempts are counted per caller. `CLIENT_IP_HEADER` is `X-Real-IP`, which
   Railway's edge is said to overwrite; this sends 41 wrong invitation codes, each claiming another
   address:

   ```bash
   for i in $(seq 1 41); do
     curl -s -o /dev/null -w "%{http_code} " https://<api>/auth/register \
       -H "Content-Type: application/json" \
       -H "X-Real-IP: 198.51.100.$i" -H "X-Forwarded-For: 198.51.100.$i" \
       -d '{"email":"check@example.org","password":"0123456789ab","invite_code":"wrong"}'
   done
   ```

   Expect forty `403`, then `429`: the claimed addresses were ignored. Forty-one `403` means the
   header reaches the API as the caller wrote it: do not invite anyone, and find which header
   Railway sets itself (the deployment's HTTP logs show the headers). Your own address is then
   refused for new registrations for 15 minutes; sign-in is not affected.

7. **Create the administrator.** The password is asked for and does not stay in the history:

   ```bash
   railway ssh --service api -- python -m app.cli.create_user you@example.org --admin
   ```

8. **Load the tax code,** from inside the network since Qdrant is private:

   ```bash
   railway ssh --service api
   python -c "import urllib.request as u; u.urlretrieve('https://www.finances.gov.ma/Publication/dgi/2025/CGI-2026-FR.pdf', '/tmp/cgi.pdf')"
   sha256sum /tmp/cgi.pdf      # compare with corpus/README.md
   python -m app.cli.ingest /tmp/cgi.pdf --doc-id CGI_2026 --edition-year 2026 --doc-type tax_code \
     --title "Code Général des Impôts" --effective-from 2026-01-01 \
     --source-url https://www.finances.gov.ma/Publication/dgi/2025/CGI-2026-FR.pdf
   ```

   Expect 372 articles, no gap, 856 chunks. The original is kept in the bucket.

9. **Smoke test** from your machine. It signs in, asks a question, calculates, uploads an invoice,
   downloads a report, and deletes what it created:

   ```bash
   cd backend
   SMOKE_EMAIL=… SMOKE_PASSWORD=… uv run python -m app.cli.smoke --base-url https://<api>
   ```

10. **Turn on backups** for the database and Qdrant volumes (service, Backups tab). They are not on
    by default on every plan. Invite people with the generated `INVITE_CODE` of `api`.

## Routine

| Task | How |
|---|---|
| Deploy | Push to `main`. Migrations run first; if they fail, the old version stays. |
| Go back | Service, Deployments, three dots on the previous one, Rollback. Images are kept between one and fifteen days depending on the plan. The database is *not* rolled back. |
| New edition of the code | Ingest it under another `--doc-id` (`CGI_2027`) with its dates, and add its rates to `vat.yaml`. |
| Same document, corrected | Ingest again with the same `--doc-id`: it replaces the previous passages. |
| Find an error | Each response has an `X-Request-ID`; search for it in the logs of `api`. Logs never contain questions, answers or file contents. |
| Close registration | `REGISTRATION_MODE=closed` in `.railway/railway.ts`, then plan and apply. |

## Rebuild the search index

Qdrant holds nothing that cannot be rebuilt from the originals in the bucket:

```bash
railway ssh --service api -- python -m app.cli.reindex
```

To change the embedding model without interruption, set `EMBEDDING_MODEL` (and
`EMBEDDING_DIMENSIONS`), then build a second collection and switch to it:

```bash
python -m app.cli.reindex --collection fiscal_corpus_v2 --switch-alias
```

Between the change of variable and the switch, searches are unreliable: do it at a quiet time.

A snapshot is optional. From a shell in `api`, with the key in the `api-key` header:
`POST $QDRANT_URL/collections/fiscal_corpus_v1/snapshots`.

## Restore the database

1. Service `postgres`, Backups tab, choose the date, **Restore**.
2. Railway prepares a change that mounts the restored volume. Read it, then **Deploy**.
3. Run the smoke test. Messages and accounts created since the backup are lost.

The previous volume is kept, unmounted. Wiping a volume deletes its backups. Rehearse this once
before real users arrive. The bucket has **no** automatic backup.

## Change a secret

| Secret | How | Effect |
|---|---|---|
| `GEMINI_API_KEY` | New key in AI Studio, replace it in the dashboard, redeploy `api`, revoke the old one | None for users |
| `JWT_SECRET` | New value (`python -c "import secrets; print(secrets.token_urlsafe(48))"`), redeploy `api` | Everyone must sign in again |
| `QDRANT__SERVICE__API_KEY` | New value on `qdrant`, redeploy `qdrant` then `api` | Searches fail in between |
| `INVITE_CODE` | New value, redeploy `api` | Earlier invitations stop working |

After changing a generated secret in the dashboard, run `railway config plan` and make sure it does
not propose to replace it.

## Problems

| Symptom | Look at |
|---|---|
| `api` does not start | The first lines of its log name every invalid variable. |
| `/ready` answers 503 | The body names the store that is down. |
| The site loads but signing in fails at once | `CORS_ORIGINS` on `api`, or `web` built before the API had an address (step 5). |
| "La règle … n'a pas encore été vérifiée" | `vat.yaml` is not verified (`HUMAN_TODO.md`, item 3). |
| Answers find nothing | Was the document ingested with the current embedding model? |
