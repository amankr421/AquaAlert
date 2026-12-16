export const citizenCopy = {
  en: {
    language: "Language", directory: "Find your village water tank", intro: "Search for a tank to see the latest water status and local notices.",
    search: "Village, tank name or tank code", placeholder: "Village, tank name or AQ-001", submit: "Find tanks",
    loading: "Loading water information…", retry: "Try again", error: "Water information could not be loaded.", empty: "No matching tanks were found.",
    missing: "Water tank not found", archived: "This tank is no longer available", back: "Find another tank",
    village: "Village", tankCode: "Tank code", demo: "Demonstration tank", simulated: "Simulated readings",
    wokwi: "Wokwi simulation", software: "Software simulation", unknown: "Reading source unverified",
    justNow: "Updated just now", updated: (relative) => `Updated ${relative}`, lastChecked: (relative) => `Last checked ${relative}`,
    lastJustNow: "Last checked just now", noMeasurement: "No measurement available yet",
    demoGuidance: "Example guidance for a real tank",
    status: {
      normal: ["Water condition is normal", "The monitored readings are within the configured range.", "Follow any local drinking-water advice."],
      attention: ["Water quality needs attention", "A reading is unusual and needs further inspection.", "Check the public notice and follow local guidance."],
      critical: ["Avoid drinking this water", "Monitoring detected a significant water quality problem.", "Use another drinking-water source until local authorities investigate and clear this water for drinking."],
      unavailable: ["Current water status unavailable", "Fresh monitoring data is unavailable. The current water condition cannot be confirmed.", "Check local guidance before using this water for drinking."],
      maintenance: ["Maintenance in progress", "The monitoring team is working on a reported water quality issue.", "Follow local advice while the work and verification are pending."],
    },
    maintenanceLabel: "Maintenance update",
    maintenance: {
      abnormality_detected: ["A water quality issue was detected", "The monitoring team has been notified."],
      investigation_pending: ["Investigation pending", "The issue is waiting for investigation."],
      maintenance_in_progress: ["Maintenance in progress", "Corrective work is currently underway."],
      verification_pending: ["Corrective work is awaiting verification", "The team needs to check fresh readings before closing the issue."],
      condition_resolved: ["Corrective work has been verified", "The team has closed the monitored issue. Drinking-water safety still requires laboratory testing."],
    },
    measurements: "Water readings", lastMeasurementsTitle: "Last recorded readings",
    lastCondition: (condition) => `Last recorded condition: ${condition}`,
    recordedConditions: { Good: "Normal readings", Moderate: "Needs attention", Poor: "Critical" },
    lastMeasurements: "These readings may be outdated. The current water condition cannot be confirmed.",
    low: "Below the monitoring range", high: "Above the monitoring range",
    advisory: "Public notice", advisoryEnglish: "Public notice in English",
    demoAdvisory: "Demonstration data only. Sensor readings do not certify drinking water.",
    disclaimer: "Laboratory testing is needed to confirm that water is safe to drink.",
    report: "Report a problem", reportIntro: "Tell the monitoring team about a problem with this water supply.",
    name: "Your name", issue: "Type of problem", chooseIssue: "Choose a problem type",
    description: "Describe the problem", sending: "Sending…", send: "Send report",
    received: "Your report was received.", reference: "Reference ID", required: "Complete all required fields.",
    reportError: "Your report could not be sent. Check the details and try again.", limited: "Too many reports were sent. Try again later.",
    categories: ["Unusual water colour", "Unusual smell", "Visible particles", "Water supply issue", "Other concern"],
    parameters: [
      ["pH", "How acidic or alkaline the water is."], ["Cloudiness (turbidity)", "How cloudy the water is."],
      ["Temperature", "How warm or cool the water is."], ["Dissolved solids (TDS)", "How much material is dissolved in the water."],
      ["Electrical conductivity", "Helps show how much dissolved salt is present."], ["Dissolved oxygen", "How much oxygen is dissolved in the water."],
    ],
  },
  hi: {
    language: "भाषा", directory: "अपने गाँव की पानी की टंकी खोजें", intro: "पानी की स्थिति और स्थानीय सूचनाएँ देखने के लिए टंकी खोजें।",
    search: "गाँव, टंकी का नाम या कोड", placeholder: "गाँव, टंकी का नाम या AQ-001", submit: "टंकी खोजें",
    loading: "पानी की जानकारी लोड हो रही है…", retry: "फिर कोशिश करें", error: "पानी की जानकारी लोड नहीं हो सकी।", empty: "कोई टंकी नहीं मिली।",
    missing: "टंकी नहीं मिली", archived: "इस टंकी की जानकारी अब उपलब्ध नहीं है", back: "दूसरी टंकी खोजें",
    village: "गाँव", tankCode: "टंकी का कोड", demo: "प्रदर्शन की टंकी", simulated: "सिमुलेशन की माप",
    wokwi: "Wokwi सिमुलेशन", software: "सॉफ़्टवेयर सिमुलेशन", unknown: "माप के स्रोत की पुष्टि बाकी है",
    justNow: "अभी अपडेट हुआ", updated: (relative) => `${relative} अपडेट हुआ`, lastChecked: (relative) => `आखिरी जाँच ${relative}`,
    lastJustNow: "आखिरी जाँच अभी हुई", noMeasurement: "अभी तक कोई माप उपलब्ध नहीं है",
    demoGuidance: "असली टंकी के लिए उदाहरण के तौर पर सलाह",
    status: {
      normal: ["पानी की स्थिति सामान्य है", "जिन बातों की निगरानी हो रही है, उनकी माप तय सीमा में है।", "पीने के पानी के लिए स्थानीय सलाह का पालन करें।"],
      attention: ["पानी की जाँच आवश्यक है", "एक माप सामान्य नहीं है। इसकी आगे जाँच की ज़रूरत है।", "जन सूचना देखें और स्थानीय सलाह का पालन करें।"],
      critical: ["पानी पीने से बचें", "पानी की निगरानी में एक गंभीर समस्या पाई गई है।", "जब तक स्थानीय अधिकारी जाँच करके पीने की अनुमति न दें, पीने के लिए किसी दूसरे स्रोत का उपयोग करें।"],
      unavailable: ["वर्तमान जानकारी उपलब्ध नहीं है", "ताज़ा माप उपलब्ध नहीं है। अभी पानी की स्थिति की पुष्टि नहीं हो सकती।", "यह पानी पीने से पहले स्थानीय सलाह लें।"],
      maintenance: ["सुधार कार्य जारी है", "निगरानी दल पानी की समस्या को ठीक करने पर काम कर रहा है।", "काम और उसकी पुष्टि पूरी होने तक स्थानीय सलाह का पालन करें।"],
    },
    maintenanceLabel: "सुधार कार्य की जानकारी",
    maintenance: {
      abnormality_detected: ["पानी की माप में समस्या मिली", "निगरानी दल को सूचना दे दी गई है।"],
      investigation_pending: ["जाँच बाकी है", "समस्या की जाँच अभी बाकी है।"],
      maintenance_in_progress: ["सुधार कार्य जारी है", "समस्या को ठीक करने का काम चल रहा है।"],
      verification_pending: ["सुधार कार्य की पुष्टि बाकी है", "समस्या बंद करने से पहले दल ताज़ा माप जाँचेगा।"],
      condition_resolved: ["सुधार कार्य की पुष्टि हो गई है", "दल ने निगरानी में मिली समस्या बंद कर दी है। पीने के पानी की सुरक्षा के लिए प्रयोगशाला जाँच ज़रूरी है।"],
    },
    measurements: "पानी की माप", lastMeasurementsTitle: "आखिरी दर्ज माप",
    lastCondition: (condition) => `आखिरी दर्ज स्थिति: ${condition}`,
    recordedConditions: { Good: "सामान्य माप", Moderate: "जाँच आवश्यक", Poor: "गंभीर" },
    lastMeasurements: "ये माप पुरानी हो सकती हैं। पानी की मौजूदा स्थिति की पुष्टि नहीं हो सकती।",
    low: "तय सीमा से कम", high: "तय सीमा से ज़्यादा",
    advisory: "जन सूचना", advisoryEnglish: "अंग्रेज़ी में जन सूचना",
    demoAdvisory: "ये केवल प्रदर्शन के आँकड़े हैं। सेंसर की माप पीने के पानी की सुरक्षा प्रमाणित नहीं करती।",
    disclaimer: "पानी पीने के लिए सुरक्षित है या नहीं, इसकी पुष्टि के लिए प्रयोगशाला जाँच ज़रूरी है।",
    report: "समस्या की शिकायत करें", reportIntro: "इस पानी की आपूर्ति से जुड़ी समस्या निगरानी दल को बताएँ।",
    name: "आपका नाम", issue: "समस्या का प्रकार", chooseIssue: "समस्या का प्रकार चुनें",
    description: "समस्या का विवरण", sending: "भेजा जा रहा है…", send: "शिकायत भेजें",
    received: "आपकी शिकायत मिल गई है।", reference: "संदर्भ संख्या", required: "सभी ज़रूरी जानकारी भरें।",
    reportError: "शिकायत नहीं भेजी जा सकी। जानकारी जाँचकर फिर कोशिश करें।", limited: "बहुत अधिक शिकायतें भेजी गई हैं। बाद में कोशिश करें।",
    categories: ["पानी का रंग असामान्य", "असामान्य गंध", "पानी में दिखाई देने वाले कण", "पानी की आपूर्ति की समस्या", "अन्य समस्या"],
    parameters: [
      ["पीएच", "पानी कितना अम्लीय या क्षारीय है।"], ["मटमैलापन", "पानी कितना धुँधला या मटमैला है।"],
      ["तापमान", "पानी कितना गर्म या ठंडा है।"], ["घुले पदार्थ (टीडीएस)", "पानी में कितने पदार्थ घुले हैं।"],
      ["विद्युत चालकता", "पानी में घुले लवणों का अंदाज़ा देती है।"], ["घुली ऑक्सीजन", "पानी में कितनी ऑक्सीजन घुली है।"],
    ],
  },
};

export const citizenLocale = (language) => language === "hi" ? "hi-IN" : "en-IN";

export function citizenStatus(tank) {
  if (!tank.latestReading || tank.freshness !== "fresh") return "unavailable";
  if (["offline", "stale", "unavailable", "awaiting", "disabled"].includes(tank.monitoringStatus)) return "unavailable";
  if (tank.status === "critical" || tank.status === "attention") return tank.status;
  if (tank.status !== "normal") return "unavailable";
  if (tank.maintenanceStatus === "maintenance_in_progress") return "maintenance";
  return tank.monitoringStatus === "online" ? "normal" : "unavailable";
}
