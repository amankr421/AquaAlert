# Known limitations

| Area | Demonstration implications |
| --- | --- |
| Wokwi Community gateway | Standalone Chrome paired AQ-808 over certificate-verified HTTPS. The in-app browser showed Public Gateway WebSocket failures before TLS. The earlier ESP32 TLS EOF has no confirmed source. Compilation queues, browser throttling and shared network interruptions can still delay the demo. An issuing-chain change can require updating the firmware trust anchor. |
| Free Render | Idle sleep can delay the first request. Warm it once near the start of the demo. A historical measured cold request took 18.7 s, followed by 219 ms warm. The browser client’s API timeout is 12 s. |
| Model data | The bundled 450-row dataset has unverified provenance, license and label derivation. Only two held-out Good examples were available, and the selected forest missed both. |
| Water safety | The readings and model describe monitored conditions. Laboratory testing and appropriate local guidance are needed for drinking-water decisions. |
| Hardware | Six Wokwi potentiometers simulate the inputs. Probe compatibility, installation, calibration and field validation are proposed work. |
| Citizen metadata | The public API shares village name and a general maintenance stage. District and state, and a distinct worker-assigned stage, are absent from the public response. |
| Hosting capacity | Consider a longer multi-device load test and field maintenance plan before any field rollout. This rehearsal tests a capstone demonstration workload. |

See the [final test report](FINAL_TEST_REPORT.md) for the current browser run, repeatability limits and manual checks.
