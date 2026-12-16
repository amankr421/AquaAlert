# Deployment guide

The production site is [AquaAlert Pages](https://aquaalert.pages.dev/). Its [Cloudflare Worker gateway](https://aquaalert-api.aman06052004.workers.dev/healthz) talks to [Render](https://aquaalert-api.onrender.com/healthz). Render runs Express, connects to Atlas and loads the checked-in Random Forest export. The Wokwi browser firmware sends its certificate-verified pairing and telemetry requests directly to Render.

## Frontend release

1. Work on the development branch and run the production build. Set `VITE_API_URL=https://aquaalert-api.aman06052004.workers.dev`, `VITE_PUBLIC_BASE_URL=https://aquaalert.pages.dev`, and `VITE_LIVE_TRANSPORT=poll` before building. These are public frontend values.
2. Publish `frontend/dist` to the existing `aquaalert` Pages project. Its direct-upload production label is `main`. This label is independent of the Git source branch.
3. Open the root, staff login, directory and an existing direct tank URL. Confirm real public data, the API health response and the canonical QR origin. The current Phase 8 frontend is [512418b0](https://512418b0.aquaalert.pages.dev/). The prior verified redesign release is [38bdf8b5](https://38bdf8b5.aquaalert.pages.dev/).

```powershell
npm.cmd run build --prefix frontend
npx.cmd wrangler@4.172.1 pages deploy frontend/dist --project-name aquaalert --branch main
```

## Backend and rollback

Render deployment, configuration and origin rollback details live in the [Render guide](RENDER_DEPLOYMENT.md). The [production configuration](PRODUCTION_CONFIGURATION.md) covers credentials and environment variables. Keep secrets in their respective hosting secret stores. Preview and run the regression suite before production changes. Use the previous known-good Pages deployment for UI rollback and a previously validated Render release for backend rollback. Rollbacks preserve Atlas records. Verify the selected gateway and origin after any rollback.

Render Free can sleep after idle periods. Open health once before presenting and wait until it reports OK. [Render limits](https://render.com/docs/free) · [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
