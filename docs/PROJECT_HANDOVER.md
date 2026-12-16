# Project handover

**Official title** — AI-Based Smart Resource Monitoring & Conservation Platform

**Platform** — AquaAlert 2.0

**Source branch:** [codex/aquaalert-2](https://github.com/amankr421/AquaAlert/tree/codex/aquaalert-2)

1. Use the [demo runbook](DEMO_RUNBOOK.md) to rehearse and decide whether to use the live browser flow or the prepared fallback.
2. Review the [final test report](FINAL_TEST_REPORT.md) for release evidence and outstanding verification.
3. Use the [deployment guide](DEPLOYMENT_GUIDE.md), [user guide](USER_GUIDE.md) and [local setup](LOCAL_SETUP.md) to operate the project.
4. Keep hardware preparation separate from the Wokwi prototype. The [hardware design and estimate](HARDWARE_IMPLEMENTATION.md) cover the next physical validation steps.
5. Preserve the prepared presentation, script and submitted academic report as separate academic artifacts. The source and Phase 8 guides are maintained on the development branch.

| Service | Handover item |
| --- | --- |
| Cloudflare Pages | Existing `aquaalert` project, verified public release and prior deployment available for rollback |
| Cloudflare Worker | Existing API gateway and origin routing |
| Render | Free `aquaalert-api` service, root [health page](https://aquaalert-api.onrender.com/healthz) |
| MongoDB Atlas | Dedicated AquaAlert database and deployment-scoped connection configuration |
| Wokwi | [Browser project](https://wokwi.com/projects/483285947992098817), ephemeral pairing, server-managed device registration |
| Secrets | Store account credentials and hosting tokens through the existing service or encrypted local configuration. Share access through the authorized service owner. |

For the presentation, have the Admin and Worker browser sessions, QR image, browser demo URL, and historical fallback available before speaking. The [known limitations](KNOWN_LIMITATIONS.md) describe the operational boundary of the demonstration.
