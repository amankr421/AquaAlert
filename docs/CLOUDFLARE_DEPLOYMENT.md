# Cloudflare deployment

The AquaAlert route is Cloudflare Pages → HTTPS Worker relay → private VPC Service and named Tunnel → loopback Node/Express → Atlas. The origin uses the embedded release model and preserves the existing API and bcrypt hashes. Local MQTT, Socket.IO and FastAPI use the local profile. See the [Phase 7 report](PHASE_7_REPORT.md) for service status and [deployment findings](DEPLOYMENT_FEASIBILITY.md) for the Worker compatibility tests.

## Prepare the origin

1. Select a dedicated Atlas Free project and an application database. Create a database user scoped to that database and allowlist the approved origin's outbound IP or documented CIDRs. Initialize indexes and bootstrap the first hosted Admin using [production configuration](PRODUCTION_CONFIGURATION.md). Use an empty database for staging.
2. Check out the full repository at the origin and run `npm ci --omit=dev --prefix backend`. The full checkout supplies the committed model. Start with the environment below and `npm start --prefix backend`.

   ```dotenv
   NODE_ENV=production
   BIND_HOST=127.0.0.1
   PORT=5019
   CLIENT_ORIGIN=https://YOUR-PROJECT.pages.dev
   TELEMETRY_TRUST_PROXY_IP=127.0.0.1
   REQUIRE_HTTPS=true
   LIVE_TRANSPORT=poll
   ML_INFERENCE=embedded
   ENABLE_LOCAL_DEMO=false
   ENABLE_TEST_EMAIL=false
   ```

   Inject `MONGO_URI` and `JWT_SECRET` through the origin's secret store. Keep the API loopback-only and configure the ingress proxy to overwrite forwarded scheme and client IP headers. Configure the exact proxy IP if the trusted ingress is not on loopback.

3. The AquaAlert named Tunnel connects to the private HTTP VPC Service `aquaalert-origin` at `127.0.0.1:5019`. Put the connector token in the origin's secret store as `TUNNEL_TOKEN`, then run `cloudflared tunnel --no-autoupdate --protocol http2 run`. Keep the connector and Node processes supervised on the same host. The public API depends on that host being online. Workers VPC is free during the open beta and the Worker is limited by its plan. [Workers VPC setup](https://developers.cloudflare.com/workers-vpc/get-started/) · [Workers VPC pricing](https://developers.cloudflare.com/workers-vpc/platform/pricing/)
4. Check that the public HTTPS endpoint returns `{"status":"ok"}` on `/healthz`, rejects unauthorized telemetry, and persists records after a process restart. Complete the staged staff and IoT checks before publishing a production deployment.

## Publish Pages after the API is ready

```powershell
$env:VITE_API_URL='https://YOUR-APPROVED-API-HOST'
$env:VITE_PUBLIC_BASE_URL='https://YOUR-PROJECT.pages.dev'
$env:VITE_LIVE_TRANSPORT='poll'
npm.cmd ci --prefix frontend
npm.cmd run build --prefix frontend
npx.cmd wrangler pages project create YOUR-PROJECT --production-branch main
npx.cmd wrangler pages deploy frontend/dist --project-name YOUR-PROJECT --branch main
```

Run project creation once for a new direct-upload project. Keep a root `404.html` out of the output so Pages serves the React router for direct tank routes. Open and refresh a known tank URL, check an unknown code, test staff roles, and scan a QR on a real phone before claiming mobile verification. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Pages SPA routes](https://developers.cloudflare.com/pages/configuration/serving-pages/)

## Reproduce the Worker relay

Run once against a dedicated named tunnel. Reuse the service ID when redeploying.

```powershell
npx.cmd wrangler@4.172.1 vpc service create aquaalert-origin --type http --http-port 5019 --ipv4 127.0.0.1 --tunnel-id YOUR-TUNNEL-ID
```

Save a Wrangler JSON config beside [the Worker entry point](../deploy/cloudflare/api-proxy.mjs) or use an absolute value for `main`. Deploy with `npx.cmd wrangler@4.172.1 deploy --config PATH-TO-CONFIG`.

```json
{
  "name": "aquaalert-api",
  "main": "./api-proxy.mjs",
  "compatibility_date": "2026-12-09",
  "workers_dev": true,
  "preview_urls": false,
  "vpc_services": [{ "binding": "AQUAALERT_ORIGIN", "service_id": "YOUR-SERVICE-ID" }]
}
```

## Rollback

Roll back Pages to the prior deployment and restore the previous Node release and approved CORS origins. If a relay release regresses, use `wrangler rollback` with the AquaAlert Worker config and a known-good version. On a first release, stop the dedicated connector to suspend public API access. Keep Atlas records and indexes. Disable the trial device and revoke its token when a rehearsal ends.
