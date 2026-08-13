// api/register.js
//
// Vercel serverless function — framework-free.
// Handles registration through the Supabase register_entry() function
// and optionally sends the confirmation SMS.

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({
        success: false,
        error: 'method_not_allowed'
      });
    }

    const { code, name, phone, ageConfirmed } = req.body || {};

    if (!code) {
      return res.status(400).json({
        success: false,
        error: 'missing_code'
      });
    }

    const { data, error } = await supabase.rpc('register_entry', {
      p_code: code,
      p_name: name,
      p_phone: phone,
      p_age_confirmed: !!ageConfirmed
    });

    if (error) {
      console.error('register_entry failed:', error);

      return res.status(500).json({
        success: false,
        error: 'server_error'
      });
    }

    if (!data || data.success !== true) {
      return res.status(200).json(data || {
        success: false,
        error: 'registration_failed'
      });
    }

    // SMS is deliberately optional.
    // Registration must succeed even if SMS credentials aren't configured.
    if (
      phone &&
      process.env.AFRICASTALKING_API_KEY &&
      process.env.AFRICASTALKING_USERNAME
    ) {
      sendConfirmationSms(phone, data.entry_number).catch((err) => {
        console.error(
          'SMS confirmation failed after successful registration:',
          err
        );
      });
    }

    return res.status(200).json(data);

  } catch (err) {
    console.error('register endpoint crashed:', err);

    return res.status(500).json({
      success: false,
      error: 'server_error'
    });
  }
};

async function sendConfirmationSms(phone, entryNumber) {
  const message =
    "You're in! Sparkle Launch Challenge Entry #" +
    entryNumber +
    " confirmed. We'll text you again before the live draw.";

  const response = await fetch(
    'https://api.africastalking.com/version1/messaging',
    {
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
    }
  );

  if (!response.ok) {
    throw new Error(
      'SMS provider responded with ' + response.status
    );
  }
}