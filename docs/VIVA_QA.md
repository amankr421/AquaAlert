# Viva Q&A + Report Outline

## Likely questions
1. **Why Random Forest?** Handles non-linear feature interactions, robust to noise/outliers, no scaling needed, gives feature importance and class probabilities (confidence).
2. **Why MQTT, not HTTP?** Lightweight pub/sub, low bandwidth/power, built for IoT; decouples device from backend.
3. **Why a microservice for ML?** Model loaded once, language separation (Python ML / Node web), independent scaling & replacement.
4. **Accuracy is 94% — is it good?** Misleading: dataset is imbalanced (Poor 80%). Macro-F1 is 0.61 and "Good" recall is 0. Fixes: class_weight='balanced', stratified split, SMOTE, more "Good" samples, cross-validation.
5. **Only 2 real sensors?** pH & turbidity come from potentiometers; temperature, TDS, conductivity, DO are simulated/derived in firmware. With real hardware, add DS18B20, TDS meter, DO probe.
6. **What if the ML service crashes?** Backend uses WHO-limit rule-based fallback and flags `source: rules`.
7. **How is real-time achieved?** Socket.io pushes each reading/alert to the browser; REST is used for initial load and history.
8. **Why MongoDB?** Schema-flexible time-series style documents; easy to add sensors/fields.
9. **Limitations?** Public broker, no auth, simulated sensors, small dataset, no calibration drift handling.
10. **Future scope:** SMS/email alerts, JWT multi-user, multi-location sensors, LSTM time-series forecasting, mobile app, TLS-secured MQTT, MongoDB time-series collections.

## Report chapters
1 Introduction · 2 Literature survey · 3 Problem statement & objectives · 4 System analysis (SRS, feasibility) · 5 Design (architecture, DFD, ER/schema, sequence diagram) · 6 Implementation (IoT, ML, backend, frontend) · 7 Testing (unit, API, scenario tests Good/Moderate/Poor) · 8 Results (screenshots, metrics, confusion matrix) · 9 Limitations & future scope · 10 References
