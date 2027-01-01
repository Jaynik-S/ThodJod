# Operating ThodJod

## Live Google Cloud releases

Whenever asked to deploy ThodJod live to Google Cloud, update the displayed app version **before building the production image**.

1. From the repository root, run `npm version patch --no-git-tag-version` unless a specific release version was requested. For an explicit version, replace `patch` with that version. Bump once per release. Reuse the same version for retries and the original image for rollbacks.
2. Review and commit the root `package.json` and `package-lock.json` changes together. Build and deploy from that commit. The web app reads the root version at build time and adds the `v` prefix.
3. After deployment, reload the live site and verify the new version in the lobby and the in-game menu or host controls. Include the verified version in the deployment report.

## Single-server deployment

Use one instance with a persistent PostgreSQL database. Each process holds its rooms in memory, serializes work per room and advances deadlines. Multiple replicas and overlapping rolling restarts are unsupported. Stop the previous instance before starting its replacement.

1. Build the production image with `docker build -t thodjod:local .`. The build context excludes local data, mockups and credentials. The runtime uses the unprivileged node account.
2. Supply `DATABASE_URL`, `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=3017` and `ORIGIN=https://your.domain` to the container. Use the exact browser origin, including any nonstandard port. With Compose set `PUBLIC_ORIGIN` instead of `ORIGIN` and use a long random hexadecimal `POSTGRES_PASSWORD`. The loopback database mapping is for development. Omit it on public hosts. Keep the database on a private network. Use a dedicated database role and verified TLS for remote database connections.
3. Terminate HTTPS at a reverse proxy and forward the entire origin to the app, including WebSocket upgrades under `/socket.io/`. Preserve the Origin header. Use an idle timeout of at least 75 seconds. For example, a Caddy site on the same host as Compose can use the following configuration.

```caddyfile
your.domain {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3017
}
```

4. Limit new connections, simultaneous connections and traffic per source at the edge. Configure process restart on failure. Check `GET /healthz` for HTTP 200 and database connectivity. Test with independent browsers over the actual HTTPS origin. Confirm WebSocket upgrade, draw, refresh and host controls before inviting players.
5. Back up PostgreSQL and test restores. Check in forward migrations under `apps/server/drizzle` with an updated journal. Run `npm run migrate` from a source checkout for a migration-only pass. Startup also migrates automatically. Stop traffic and take a backup before changing the stored room format. Restore a compatible app and database together for rollback.

## Trust and retention

- A room code is an invitation. Anyone with the code can claim a free seat before the host locks or starts. There are no accounts or identity checks. This is intended for casual games.
- The server issues a 32-byte random bearer token and stores only its SHA-256 digest. The raw token lives in browser local storage, including a reservation after an explicit midgame leave. Use a dedicated origin, restrict third-party scripts and keep tokens, database URLs, backups and WebSocket bodies out of logs. A compromised browser can access its own seat. The database contains private hands and undealt cards.
- Socket.IO accepts only WebSocket transport with an exact configured origin, 4 KiB message limit, per-socket request limits and one in-flight operation. These controls complement edge limits. All command payloads pass a strict schema. Seat, authority, expected version, recent command IDs, engine rules and physical card conservation are enforced before a write. Failed persistence stops the server so the next process reloads the durable state.
- Each client receives only its own hand, public counts, visible board, placements and up to 120 public history entries. Timer deadlines are UTC epoch milliseconds. Keep the server clock synchronized. A 250 ms sweep handles idle deadlines and room expiry. `ROOM_TTL_HOURS` defaults to 24. Backup retention is independent.
- Monitor memory, room count, database size and write latency under your own expected load. All retained rooms are loaded on startup. This implementation has no distributed scheduler, cross-region failover, account recovery, public matchmaking or live abuse monitoring.
