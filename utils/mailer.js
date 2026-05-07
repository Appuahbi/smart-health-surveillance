// utils/mailer.js
// Sends email alerts using Nodemailer + Gmail SMTP
// For Gmail: enable 2FA then create an "App Password" (16-char string)

const nodemailer = require('nodemailer');

const createTransporter = () => {
  return nodemailer.createTransport({
    host:   process.env.EMAIL_HOST  || 'smtp.gmail.com',
    port:   parseInt(process.env.EMAIL_PORT) || 587,
    secure: false, // false = STARTTLS (port 587); true = SSL (port 465)
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

const sendEmailAlert = async ({ title, message, confidence, location, severity }) => {
  // Skip if email credentials not configured
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log('Email not configured — skipping email alert');
    return;
  }

  const transporter = createTransporter();

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: #dc2626; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
        <h2 style="margin:0;">⚠️ Health Surveillance Alert</h2>
      </div>
      <div style="background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; border-radius: 0 0 8px 8px;">
        <h3 style="color: #111827;">${title}</h3>
        <p style="color: #374151;">${message}</p>
        ${confidence ? `<p><strong>Confidence:</strong> ${(confidence * 100).toFixed(1)}%</p>` : ''}
        ${location ? `<p><strong>Location:</strong> ${location}</p>` : ''}
        <hr/>
        <p style="font-size: 12px; color: #9ca3af;">This is an automated alert from Smart Health Surveillance System.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from:    `"Smart Health System" <${process.env.EMAIL_USER}>`,
    to:      process.env.ALERT_EMAIL_RECIPIENTS || process.env.EMAIL_USER,
    subject: `[ALERT] ${title}`,
    html,
  });

  console.log('✅ Email alert sent');
};

module.exports = { sendEmailAlert };
