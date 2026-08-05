// api/admin/registrations.js
//
// Internal-only. Requires an `x-admin-secret` header matching ADMIN_SECRET.
// Not linked from the public site — only the admin dashboard calls this.

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  if (req.headers['x-admin-secret'] !== process.env.ADMIN_SECRET) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const { data, error } = await supabase
    .from('registrations')
    .select('entry_number, name, phone, is_selected, created_at')
    .order('entry_number', { ascending: true });

  if (error) {
    console.error('admin/registrations failed:', error);
    return res.status(500).json({ error: 'server_error' });
  }

  return res.status(200).json({
    count: data.length,
    registrations: data
  });
};