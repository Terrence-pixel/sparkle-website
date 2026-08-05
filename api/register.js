// api/register.js
//
// Vercel serverless function — framework-free (not Next.js). Deploys
// alongside the static site automatically as /api/register.
//
// All the real validation logic lives in the register_entry() Postgres
// function (see database/schema.sql) — this endpoint is just the HTTP
// wrapper around it, plus the SMS confirmation.
//
// Requires environment variables (set in Vercel, never committed):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   AFRICASTALKING_API_KEY
//   AFRICASTALKING_USERNAME

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'method_not_allowed' });
  }

  const { code, name, phone, ageConfirmed } = req.body || {};

  if (!code) {
    return res.status(400).json({ success: false, error: 'missing_code' });
  }

  const { data, error } = await supabase.rpc('register_entry', {
    p_code: code,
    p_name: name,
    p_phone: phone,
    p_age_confirmed: !!ageConfirmed
  });

  if (error) {
    console.error('register_entry failed:', error);
    return res.status(500).json({ success: false, error: 'server_error' });
  }

  if (data.success && phone) {
    // Fire-and-forget — a slow or failed SMS should never block registration.
    sendConfirmationSms(phone, data.entry_number).catch((err) => {
      console.error('SMS confirmation failed for a successful registration:', err);
    });
  }

  return res.status(200).json(data);
};

async function sendConfirmationSms(phone, entryNumber) {
  // Africa's Talking. Swap for Twilio if that's the preferred provider —
  // only this function needs to change.
  const message = "You're in! Sparkle Launch Challenge Entry #" + entryNumber + " confirmed. We'll text you again before the live draw.";

  const response = await fetch('https://api.africastalking.com/version1/messaging', {
    method: 'POST',
    headers: {
      apiKey: process.env.AFRICASTALKING_API_KEY,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: new URLSearchParams({
      username: process.env.AFRICASTALKING_USERNAME,
      to: phone,
      message
    })
  });

  if (!response.ok) {
    throw new Error('SMS provider responded with ' + response.status);
  }
}