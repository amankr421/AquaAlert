# AquaAlert 2.0 Phase 2 Local Setup

These PowerShell commands use a dedicated local MongoDB database. Use Node with the repository's npm lockfiles, MongoDB, and Python 3.10–3.13 for the pinned ML dependencies. For example, use `py -3.13` in the ML terminal. Run `npm ci` in `backend` and `frontend` if the local dependencies are absent.

## Start the local MongoDB, model and frontend

Start a MongoDB service bound to loopback, or start a separate process with its own data directory. The demo below uses port 27027. Adjust the executable path for your MongoDB installation.

```powershell
$phase2Data = Join-Path $env:LOCALAPPDATA 'AquaAlertPhase2Data'
New-Item -ItemType Directory -Path $phase2Data -Force
mongod --bind_ip 127.0.0.1 --port 27027 --dbpath $phase2Data
```

Open a terminal from the repository root for the ML service.

```powershell
Set-Location ml-service
py -3.13 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8003
```

In a frontend terminal from the repository root:

```powershell
Set-Location frontend
$env:VITE_API_URL = 'http://127.0.0.1:5005'
npm.cmd run dev -- --host 127.0.0.1 --port 5176 --strictPort
```

## Configure and seed the API

In a backend terminal, set explicit local values. These environment variables take precedence over the checkout's existing ignored `.env`. Use an approved secret-management method for persistent environments. Disposable local credentials can be entered without recording the password in the shell command history.

```powershell
Set-Location backend
$env:MONGO_URI = 'mongodb://127.0.0.1:27027/aquaalert_dev_phase2'
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
$env:PORT = '5005'
$env:BIND_HOST = '127.0.0.1'
$env:CLIENT_ORIGIN = 'http://127.0.0.1:5176,http://localhost:5176'
$env:ML_URL = 'http://127.0.0.1:8003'
$env:ENABLE_LOCAL_DEMO = 'false'
$env:ENABLE_TEST_EMAIL = 'false'
$env:BOOTSTRAP_ADMIN_EMAIL = 'admin-local@example.invalid'
$env:BOOTSTRAP_ADMIN_NAME = 'Your full name'
$env:BOOTSTRAP_ADMIN_PASSWORD = Read-Host 'Choose a local admin password (at least 12 characters)' -MaskInput
npm.cmd run bootstrap:admin
Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
```

Bootstrap uses a local database named `aquaalert_dev` or `aquaalert_test`, optionally with a suffix. The same authorized bootstrap command is safe to repeat. If another Admin already exists, use authenticated Admin user management. Passwords must meet bcrypt's 72-byte maximum. The current backend requires a JWT secret of at least 32 characters.

To keep personal records apart from the capstone demo, bootstrap a different loopback database such as `aquaalert_dev_personal` and leave demo mode off. While signed into an existing local demo, **Settings → Create a personal administrator** also supports a separate login for that same workspace.

Start the backend with `npm.cmd start`, then sign in as your bootstrap administrator. Use **Staff accounts** for Operators and Workers. Use **Villages & tanks** to register locations and assign Operators, and **IoT devices** to register physical devices. Physical telemetry requires authenticated HTTPS.

Demo seeding is optional. For an isolated capstone demo, stop the backend while setting up its demo configuration, then choose three distinct demo emails away from the bootstrap account.

```powershell
$env:ENABLE_LOCAL_DEMO = 'true'
$env:DEMO_ADMIN_EMAIL = 'demo-admin@example.invalid'
$env:DEMO_OPERATOR_EMAIL = 'demo-operator@example.invalid'
$env:DEMO_WORKER_EMAIL = 'demo-worker@example.invalid'
$env:DEMO_ADMIN_PASSWORD = Read-Host 'Demo admin password' -MaskInput
$env:DEMO_OPERATOR_PASSWORD = Read-Host 'Demo operator password' -MaskInput
$env:DEMO_WORKER_PASSWORD = Read-Host 'Demo worker password' -MaskInput
npm.cmd run seed:demo
npm.cmd run report:legacy
Remove-Item Env:DEMO_ADMIN_PASSWORD,Env:DEMO_OPERATOR_PASSWORD,Env:DEMO_WORKER_PASSWORD
npm.cmd start
```

Open [the Admin dashboard](http://127.0.0.1:5176/admin) and sign in. In **Simulation lab**, choose a registered demonstration tank and send readings. The public tank page labels their source as simulated.

For MQTT, run a loopback broker such as Mosquitto in a separate terminal. Before starting the backend, point `MQTT_BROKER` at that loopback socket and set `MQTT_TOPIC`. In a PowerShell process with the same non-secret demo settings, set `SIMULATOR_DEVICE_ID` to a registered demo device ID and run `npm.cmd run simulate` from `backend`. Production startup disables the local demo transport.

## Verify

With a separate local MongoDB running and dependencies installed in both apps:

```powershell
# From backend
$env:TEST_MONGO_URI = 'mongodb://127.0.0.1:27027/aquaalert_test'
npm.cmd test
# From frontend
npm.cmd run build
```

The test runner appends a unique suffix to the test database and never drops an existing database. It tests a simulated ML outage. The actual FastAPI and broker smoke covers successful ML inference independently. See the [Phase 2 report](PHASE_2_REPORT.md) for verified results. The Compose layout requires explicit `JWT_SECRET` and is outside the tested native seed/bootstrap path. Atlas is the production target, with staged account and index rollout still required.
