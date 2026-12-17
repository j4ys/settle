# Deployment

Settle runs on one small server with Docker Compose. Everything for it is in
[`deploy`](../deploy). Replace `settle.example.com` below with your own domain.

## What you need

- A server with 1 GB of memory, for example the smallest DigitalOcean droplet of
  that size. Choose Ubuntu 24.04 or later, and log in with an SSH key.
- A domain whose DNS you can change.
- A private bucket for backups at any S3-compatible service, such as Cloudflare R2
  or DigitalOcean Spaces. Give the app a key that can reach only that bucket.

## First time

1. **DNS.** Add an `A` record from your domain to the server's IP address. Do this
   first, because the HTTPS certificate needs it.

2. **Google.** Open your OAuth client at
   <https://console.cloud.google.com/apis/credentials> and add this redirect URI:

   ```
   https://settle.example.com/api/auth/callback/google
   ```

   On the "Audience" page, check that the app is published ("In production").
   While it is in testing, only the test users you list there can sign in.

3. **Server.** Connect with `ssh root@<ip address>`, then:

   ```sh
   git clone https://github.com/j4ys/settle.git /opt/settle
   cd /opt/settle/deploy
   ./setup-server.sh
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

   Fill in every value in `.env`. The file explains each one.

4. **Start.** The first build takes a few minutes.

   ```sh
   ./deploy.sh
   ```

5. **Check.** Open your domain and sign in with the email from `OWNER_EMAILS`. Then
   make the first backup and restore it once, as described below.

## Updating

```sh
cd /opt/settle/deploy && ./deploy.sh
```

This gets the latest code from `main`, builds it and restarts what changed. If the
build fails, the old version keeps running. Database migrations run as the app
starts.

After changing `.env`, run the same command.

## Backups

A backup is made every night at 02:00 Indian time and kept for 30 days. Run these
in `/opt/settle/deploy`:

| Command | What it does |
|---|---|
| `docker compose exec backup backup now` | Makes a backup straight away |
| `docker compose exec backup backup list` | Lists the backups |
| `docker compose logs backup` | Shows whether recent backups worked |

Nothing tells you when a backup fails, so look at the list now and then.

To restore one:

```sh
docker compose stop app
docker compose exec backup backup restore settle-2026-12-17-203000.dump
docker compose up --detach --wait
```

The restore goes into a new database, which then takes the place of the old one. A
broken backup therefore changes nothing. The old data stays in a database named
`settle_before_<time>`. Once you are happy with the result, delete it:

```sh
docker compose exec postgres dropdb -U settle settle_before_<time>
```

To move to a new server, set it up as above with the same `.env`, then restore the
latest backup.

## When something is wrong

| Command | What it shows |
|---|---|
| `docker compose ps` | Whether each part is running |
| `docker compose logs --tail 100 app` | Requests and errors |
| `docker compose logs --tail 100 web` | Problems with the HTTPS certificate |
