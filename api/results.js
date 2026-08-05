// api/results.js
//
// Public. No auth. Returns whether the draw has happened, and if so, the
// published seed and the list of winning entry numbers — never names or
// phone numbers.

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

  const { data, error } = await supabase
    .from('draws')
    .select('seed, winner_count, run_at, selected_entry_numbers')
    .order('run_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('results endpoint failed:', error);
    return res.status(500).json({ error: 'server_error' });
  }

  if (!data) {
    return res.status(200).json({ drawn: false });
  }

  return res.status(200).json({
    drawn: true,
    seed: data.seed,
    winnerCount: data.winner_count,
    runAt: data.run_at,
    winningEntryNumbers: data.selected_entry_numbers
  });
};