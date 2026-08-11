// api/validate-serial.js
//
// Vercel serverless function — framework-free (not Next.js). Deploys
// alongside the static site automatically as /api/validate-serial.
//
// Called when someone lands on the site via a bottle's QR code, before the
// registration form is shown, so we can tell them immediately whether their
// code is valid, already used, or unrecognized — without letting them fill
// out the form first only to be rejected at submit.
//
// Requires environment variables (set in Vercel, never committed):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ status: 'invalid' });
  }

  const code = (req.query.code || '').trim();

  if (!code) {
    return res.status(200).json({ status: 'invalid' });
  }

  const { data, error } = await supabase
  .from('serials')
  .select('status')
  .eq('code', code)
  .single();

if (error) {
  console.error('validate-serial Supabase error:', error);
  return res.status(500).json({
    status: 'error',
    message: error.message,
    code: error.code
  });
}

if (!data) {
  return res.status(200).json({ status: 'invalid' });
}

  // 'unused' or 'used'
  return res.status(200).json({ status: data.status });
};