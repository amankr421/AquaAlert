# Production configuration

| Location | Variables |
| --- | --- |
| Origin secrets | `MONGO_URI` with the scoped Atlas account, `JWT_SECRET` generated for this environment |
| Dedicated Tunnel connector secret | `TUNNEL_TOKEN` |
| Origin runtime | `NODE_ENV`, `BIND_HOST`, `PORT`, `CLIENT_ORIGIN`, `REQUIRE_HTTPS`, `TELEMETRY_TRUST_PROXY_IP`, `LIVE_TRANSPORT`, `ML_INFERENCE` |
| Local-only integration | `ENABLE_LOCAL_DEMO`, `MQTT_BROKER`, `MQTT_TOPIC`, `ML_URL` for FastAPI |
| Browser build | `VITE_API_URL`, `VITE_PUBLIC_BASE_URL`, `VITE_LIVE_TRANSPORT` |
| One-time operator initialization | `HOSTED_MONGO_URI`, `HOSTED_DATABASE`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` |

Use an Atlas Free cluster with a database user holding read/write privileges only on the chosen application database. Allowlist the origin's approved egress IP or provider CIDRs and the bootstrap operator's current IP while needed. Keep TLS certificate verification enabled. Keep the local MongoDB, JWT secret and existing personal Admin separate. [Atlas connection security](https://www.mongodb.com/docs/atlas/driver-connection/) · [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)

From an allowlisted operator terminal, set the one-time variables privately and run `node backend/scripts/initialize-hosted.js` at the repository root. The script creates indexes and the initial Admin, with an optional `--indexes-only` run for index rollout. The bootstrap script has no public endpoint. Clear initialization secrets from the terminal and remove temporary Atlas IP grants afterward. Demo seed scripts stay local. Use a JWT secret of at least 32 characters, exact HTTPS frontend origins, and no public MongoDB or FastAPI ports.

## Take ownership of the hosted administrator

The deployed setup account has a generated password. On the origin computer, use PowerShell 7 under the same Windows user. The local bootstrap password is protected by Windows user encryption. Run the following in a private terminal and use the two printed lines to sign in at [AquaAlert staff](https://aquaalert.pages.dev/staff).

```powershell
$setup = Import-Clixml (Join-Path $env:LOCALAPPDATA 'AquaAlert/Hosted/origin-secrets.clixml')
$setup.AdminEmail
ConvertFrom-SecureString $setup.AdminPassword -AsPlainText
```

In **Account Settings**, set your name and email, then change the password to revoke earlier sessions. The encrypted local file also contains origin secrets used for restart. Keep it private.

## Restart on the origin computer

After a Windows restart, use these local launchers from separate PowerShell 7 terminals under the same Windows user. The launchers read the encrypted secrets from the local profile.

```powershell
& (Join-Path $env:LOCALAPPDATA 'AquaAlert/Hosted/Start-Origin.ps1')
& (Join-Path $env:LOCALAPPDATA 'AquaAlert/Hosted/Start-Tunnel.ps1')
```

If the network changes, update only the AquaAlert Atlas project's access list to the current origin IPv4 with a `/32` entry, then verify public `/healthz`. The running origin uses the standard TLS replica-set URI supplied by Atlas because this Windows network rejected Node's SRV lookups. Keep TLS and hostname verification enabled.
