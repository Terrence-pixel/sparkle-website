// api/admin/run-draw.js
//
// Internal-only. Requires an `x-admin-secret` header matching ADMIN_SECRET.
//
// THE METHOD (publish this before the draw, per the transparency commitment):
//   1. Take every valid entry number, sorted ascending.
//   2. Hash the public seed with SHA-256, use the first 4 bytes to seed a
//      Mulberry32 pseudo-random generator (a small, well-documented,
//      deterministic PRNG — the same seed always produces the same
//      sequence, on any machine).
//   3. Fisher-Yates shuffle the entry numbers using that generator.
//   4. The first `winnerCount` entries after shuffling are the winners.
//
// Anyone can reproduce this exact result themselves — no database access
// needed — given the published seed and the published list of entry
// numbers. That reproducibility is the actual transparency mechanism,
// not just "trust us."

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  if (req.headers['x-admin-secret'] !== process.env.ADMIN_SECRET) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const { seed, winnerCount } = req.body || {};
  const count = Number(winnerCount) || 100;

  if (!seed || typeof seed !== 'string' || !seed.trim()) {
    return res.status(400).json({ error: 'seed_required' });
  }

  const { data: existingDraw } = await supabase.from('draws').select('id').limit(1);
  if (existingDraw && existingDraw.length > 0) {
    return res.status(409).json({ error: 'draw_already_run' });
  }

  const { data: registrations, error: fetchError } = await supabase
    .from('registrations')
    .select('entry_number')
    .order('entry_number', { ascending: true });

  if (fetchError) {
    console.error('run-draw: failed to fetch registrations', fetchError);
    return res.status(500).json({ error: 'server_error' });
  }

  const entryNumbers = registrations.map((r) => r.entry_number);

  if (entryNumbers.length === 0) {
    return res.status(400).json({ error: 'no_entries' });
  }

  const winners = seededSelect(entryNumbers, seed.trim(), Math.min(count, entryNumbers.length));

  const { error: insertError } = await supabase.from('draws').insert({
    seed: seed.trim(),
    winner_count: winners.length,
    selected_entry_numbers: winners
  });

  if (insertError) {
    console.error('run-draw: failed to record draw', insertError);
    return res.status(500).json({ error: 'server_error' });
  }

  const { error: updateError } = await supabase
    .from('registrations')
    .update({ is_selected: true })
    .in('entry_number', winners);

  if (updateError) {
    console.error('run-draw: failed to flag winners', updateError);
    // The draw record itself is already saved and is the source of truth —
    // this flag is a convenience for the admin view, not load-bearing.
  }

  return res.status(200).json({ success: true, seed: seed.trim(), winners: winners });
};

function seededSelect(entryNumbers, seedString, count) {
  const hash = crypto.createHash('sha256').update(seedString).digest();
  let state = hash.readUInt32BE(0);

  function mulberry32() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const arr = entryNumbers.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(mulberry32() * (i + 1));
    var tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, count);
}