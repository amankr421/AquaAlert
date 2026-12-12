const nodemailer = require("nodemailer");
const User = require("../models/User");

let transporterPromise;

async function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = (async () => {
      const testAccount = await nodemailer.createTestAccount();
      console.log("📧 Ethereal test email account created:", testAccount.user);
      return nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    })();
  }
  return transporterPromise;
}

async function getAdminRecipients() {
  if (process.env.ALERT_ADMIN_EMAILS && process.env.ALERT_ADMIN_EMAILS.trim()) {
    return process.env.ALERT_ADMIN_EMAILS
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  }

  const admins = await User.find({ role: "Admin" }).select("email -_id").lean();
  return admins.map((a) => a.email).filter(Boolean);
}

async function sendPoorWaterAlert(reading) {
  const recipients = await getAdminRecipients();
  if (!recipients.length) {
    console.log("📧 Skipped poor-water email: no admin recipients configured.");
    return { skipped: true, reason: "no-recipients" };
  }

  const transporter = await getTransporter();
  const from = process.env.ALERT_FROM_EMAIL || "AquaAlert <no-reply@aquaalert.local>";

  const subject = `Critical sensor abnormality on ${reading.device_id}`;
  const text = [
    `AquaAlert detected a critical sensor abnormality.`,
    "",
    `Device: ${reading.device_id}`,
    `Operational classification: ${reading.prediction}`,
    `Time: ${new Date(reading.createdAt || Date.now()).toISOString()}`,
    "",
    "Measured values:",
    `pH: ${reading.ph}`,
    `Turbidity: ${reading.turbidity}`,
    `Temperature: ${reading.temp}`,
    `TDS: ${reading.tds}`,
    `Conductivity: ${reading.conductivity}`,
    `DO: ${reading.do}`,
    "",
    "Action required: Check the admin dashboard immediately.",
  ].join("\n");

  const html = `
    <h2 style="margin-bottom:8px;color:#b00020;">Critical sensor abnormality</h2>
    <p><strong>Operational classification:</strong> Poor</p>
    <p><strong>Device:</strong> ${reading.device_id}</p>
    <p><strong>Time:</strong> ${new Date(reading.createdAt || Date.now()).toISOString()}</p>
    <hr />
    <ul>
      <li><strong>pH:</strong> ${reading.ph}</li>
      <li><strong>Turbidity:</strong> ${reading.turbidity}</li>
      <li><strong>Temperature:</strong> ${reading.temp}</li>
      <li><strong>TDS:</strong> ${reading.tds}</li>
      <li><strong>Conductivity:</strong> ${reading.conductivity}</li>
      <li><strong>DO:</strong> ${reading.do}</li>
    </ul>
    <p style="color:#b00020;"><strong>Action required:</strong> Check the admin dashboard immediately.</p>
  `;

  const info = await transporter.sendMail({
    from,
    to: recipients.join(","),
    subject,
    text,
    html,
  });

  const preview = nodemailer.getTestMessageUrl(info);
  console.log("📧 Poor-water alert email sent. Preview URL:", preview);
  return { skipped: false, messageId: info.messageId, preview };
}

module.exports = { sendPoorWaterAlert };
