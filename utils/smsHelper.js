// utils/smsHelper.js
// Sends SMS alerts via Twilio
// Free trial: sign up at twilio.com, get a free phone number + $15 credit

const sendSMSAlert = async ({ confidence, location }) => {
  if (!process.env.TWILIO_SID || !process.env.TWILIO_AUTH) {
    console.log('Twilio not configured — skipping SMS alert');
    return;
  }

  try {
    const twilio = require('twilio')(process.env.TWILIO_SID, process.env.TWILIO_AUTH);

    const recipients = (process.env.SMS_RECIPIENTS || '').split(',').filter(Boolean);
    if (recipients.length === 0) {
      console.log('No SMS recipients configured');
      return;
    }

    const body = `[HEALTH ALERT] Outbreak risk detected in ${location || 'your area'} with ${(confidence * 100).toFixed(0)}% confidence. Check the Smart Health dashboard immediately.`;

    for (const to of recipients) {
      await twilio.messages.create({ body, from: process.env.TWILIO_FROM, to: to.trim() });
    }

    console.log(`✅ SMS alerts sent to ${recipients.length} recipients`);
  } catch (err) {
    console.error('SMS send error:', err.message);
    throw err;
  }
};

module.exports = { sendSMSAlert };
