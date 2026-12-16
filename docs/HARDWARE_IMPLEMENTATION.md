# Proposed physical monitoring node

AquaAlert 2.0 demonstrates the sensor-to-cloud workflow with six Wokwi potentiometers. This design describes the proposed tank installation and its validation work before field use.

```mermaid
flowchart LR
  subgraph Tank["Overhead village water tank"]
    direction TB
    W["Water or representative sampling chamber"]
    S["pH · turbidity · temperature<br/>TDS · conductivity · dissolved oxygen"]
    W --> S
  end
  subgraph Box["Serviceable sealed enclosure outside tank"]
    direction TB
    A["Probe transmitters and input protection"]
    B["Calibrated ADC or digital interface"]
    C["ESP32 · local LEDs and buzzer"]
    D["Protected regulated low-voltage power"]
    A --> B --> C
    D --> A
    D --> C
  end
  S -->|"Strain-relieved cables through sealed glands"| A
  C -->|"Wi-Fi and authenticated HTTPS"| Cloud["AquaAlert backend"]
  Cloud --> QR["Tank QR label at ground-level access"]
```

Keep the probe assembly accessible for cleaning and calibration. Locate the enclosure above splash and flood exposure at a serviceable point. Confirm ingress rating, ventilation or condensation control, strain relief, surge protection, isolation and grounding with the site installer. Check Wi-Fi signal and power at the mounting location. Agree on sampling, installation and site-access procedure with the facility owner and a qualified installer. Select wetted components suitable for their intended water-contact use.

| Channel | Unit | Proposed interface and calibration |
| --- | --- | --- |
| pH | pH scale | High-impedance conditioned probe input or transmitter. Use fresh buffers bracketing the operating range. |
| Turbidity | NTU | Compatible optical transmitter. Use manufacturer-approved zero and calibration standards and control bubbles and fouling. |
| Temperature | °C | Waterproof temperature probe. Check against a reference thermometer. |
| TDS | ppm | Conditioned transmitter or validated EC-based estimate. Record the conversion factor and verify with the selected standard and reference method. |
| Conductivity | µS/cm | AC-excited conductivity transmitter. Use conductivity standards and document temperature compensation. |
| Dissolved oxygen | mg/L | Compatible optical or electrochemical interface. Follow the sensor manual for air-saturation calibration, temperature compensation and maintenance. |

Use the exact board and transmitter datasheets to size the power supply and verify current, signal range, isolation and protocol. 5 V analog outputs and industrial current loops need proper conditioning before an ESP32 input. The Wokwi design uses six ADC1 inputs so it can sample while Wi-Fi is active. Choose a calibrated ADC or isolated digital interface when the probe or required precision calls for it. Keep records of reference standards, calibration, drift, cleaning and lab comparisons. The simulator's potentiometer scaling does not establish calibration or field accuracy. [ESP32 ADC and calibration](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc/index.html) · [USGS field measurement guidance](https://pubs.usgs.gov/publication/tm9A6.8/full)

## Per-unit hardware estimate

The twelve line items below are from slide 5 of the prepared light-theme presentation. Their sum was independently recalculated as **₹39,570**. This is a planning estimate. Installation, connectivity and maintenance are separate. Supplier pricing and parts selection still need confirmation.

| Component | INR |
| --- | ---: |
| ESP32 board | 580 |
| Industrial pH sensor | 6,387 |
| Turbidity sensor | 1,052 |
| TDS sensor | 1,513 |
| EC sensor | 7,668 |
| Temperature sensor | 856 |
| Dissolved oxygen sensor | 17,714 |
| Waterproof enclosure | 1,000 |
| Power supply | 500 |
| ADC and interfacing | 800 |
| PCB, wiring and connectors | 500 |
| Calibration solutions | 1,000 |
| **Total** | **39,570** |
