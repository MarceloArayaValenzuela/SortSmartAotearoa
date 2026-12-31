/*
  Sort Smart Aotearoa: saves anonymous results, and shows them to people with the passphrase.

  POST /api/results          the game sends one play (one row, updated as they play)
  GET  /api/results?ready    the game asks if results can be saved right now
  GET  /api/results          the private results page reads the rows (passphrase needed)

  Settings in Vercel (never in this file, because the code is public):
  - SORT_SMART_RESULTS_DATABASE_URL   added by Vercel when the Neon database was connected
  - RESULTS_KEY                       the passphrase for results.html, 16 characters or more

  It saves no name, email, location or internet address, and only the day, not the time.
*/
import { neon } from '@neondatabase/serverless';

const ITEMS = ['plastic_bottle', 'juice_carton', 'pizza_box', 'glass_jar', 'tin_can', 'drink_can',
  'aluminium_tray', 'polystyrene_tray', 'chip_bag', 'banana_peel', 'battery', 'lightbulb'];
const QUESTIONS = ['before_lids', 'before_yellow', 'before_food', 'before_batteries'];
const ANSWERS = ['always', 'usually', 'sometimes', 'never', 'none', 'skipped'];
const NUMBERS = ['items_tried', 'first_try_score', 'latest_score', 'rounds', 'seconds'];
const FLAGS = ['safety_both_right', 'passed', 'certificate'];
const COLUMNS = ['play_id', 'seq', 'day', 'test', ...QUESTIONS, ...NUMBERS, ...FLAGS, 'meets_o1', ...ITEMS];
const WHOLE = ['seq', ...NUMBERS];
const MAX_ROWS = 100000; // stops a flood of junk from filling the database
const PAGE = 5000;
const type = (c) => (WHOLE.includes(c) ? 'integer' : 'text');

const CREATE = `CREATE TABLE IF NOT EXISTS plays (${COLUMNS.map((c) =>
  `${c} ${type(c)} NOT NULL${c === 'play_id' ? ' PRIMARY KEY' : ''}`).join(', ')})`;
// One row per play. Updates can arrive out of order, so only a newer one replaces the row.
const SAVE = `INSERT INTO plays (${COLUMNS.join(', ')})
  SELECT ${COLUMNS.map((c, i) => `CAST($${i + 1} AS ${type(c)})`).join(', ')}
  WHERE EXISTS (SELECT 1 FROM plays WHERE play_id = CAST($1 AS text))
     OR (SELECT count(*) FROM plays) < ${MAX_ROWS}
  ON CONFLICT (play_id) DO UPDATE SET ${COLUMNS.slice(1).map((c) => `${c} = EXCLUDED.${c}`).join(', ')}
  WHERE plays.seq < EXCLUDED.seq`;
const READ = `SELECT ${COLUMNS.join(', ')} FROM plays WHERE play_id > CAST($1 AS text) ORDER BY play_id LIMIT ${PAGE}`;

// Vercel puts the connection's name in front. The short name works too, if it is ever reconnected.
function databaseUrl() {
  return process.env.SORT_SMART_RESULTS_DATABASE_URL || process.env.DATABASE_URL;
}

async function query(text, values) {
  const sql = neon(databaseUrl());
  try {
    return await sql.query(text, values);
  } catch (error) {
    if (error.code !== '42P01') throw error; // 42P01: the table isn't there yet
  }
  try {
    await sql.query(CREATE, []);
    // Only this receiver may read or write the table, not Neon's own public data service.
    await sql.query('ALTER TABLE plays ENABLE ROW LEVEL SECURITY', []);
  } catch (error) {
    // Two first plays at the same moment: the other one made the table.
    if (error.code !== '23505' && error.code !== '42P07') throw error;
  }
  return sql.query(text, values);
}

function whole(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max ? value : 0;
}

// Accept only the values we expect, so nobody can store text, names or formulas.
function toRow(d) {
  if (!d || typeof d !== 'object' || typeof d.play_id !== 'string' || !/^[0-9a-f]{24}$/.test(d.play_id)) return null;
  const first = d.first && typeof d.first === 'object' ? d.first : {};
  const out = {
    play_id: 'p-' + d.play_id,
    seq: whole(d.seq, 1000),
    day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
    test: d.test === true ? 'yes' : 'no'
  };
  QUESTIONS.forEach((q) => { out[q] = ANSWERS.includes(d[q]) ? d[q] : ''; });
  ITEMS.forEach((i) => { out[i] = first[i] === true ? 'right' : first[i] === false ? 'wrong' : ''; });
  // Work these out here, so every row agrees with its own answers.
  const right = ITEMS.filter((i) => out[i] === 'right').length;
  const safe = out.battery === 'right' && out.lightbulb === 'right';
  out.items_tried = ITEMS.filter((i) => out[i]).length;
  out.first_try_score = right;
  out.latest_score = whole(d.latest_score, 12);
  out.rounds = whole(d.rounds, 1000);
  out.seconds = whole(d.seconds, 86400);
  out.safety_both_right = safe ? 'yes' : 'no';
  out.passed = d.passed === true ? 'yes' : 'no';
  out.certificate = d.certificate === true ? 'yes' : 'no';
  // O1: at least 9 of 12 right on the first try, including both safety items.
  out.meets_o1 = out.items_tried < 12 ? '' : right >= 9 && safe ? 'yes' : 'no';
  return COLUMNS.map((c) => out[c]);
}

async function samePassphrase(given, expected) {
  const [a, b] = await Promise.all([given, expected].map(async (t) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))));
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

function reply(status, data) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function save(request) {
  // Only the game on this same site may send results.
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!origin || origin.replace(/^https?:\/\//, '') !== host) return reply(403, { error: 'not from the game' });
  if (Number(request.headers.get('content-length')) > 4000) return reply(413, { error: 'too long' });
  let row = null;
  try {
    const body = await request.text();
    if (body.length <= 4000) row = toRow(JSON.parse(body));
  } catch { /* not a result */ }
  if (!row) return reply(400, { error: 'not a result' });
  await query(SAVE, row);
  return reply(200, { saved: true });
}

async function read(request, after) {
  const key = process.env.RESULTS_KEY || '';
  if (key.length < 16) return reply(503, { error: 'no passphrase set' });
  const given = decodeURIComponent((request.headers.get('authorization') || '').replace(/^Bearer /, ''));
  if (!(await samePassphrase(given, key))) return reply(401, { error: 'wrong passphrase' });
  const rows = await query(READ, [after]);
  return reply(200, {
    columns: COLUMNS, rows: rows.map((r) => COLUMNS.map((c) => r[c])),
    next: rows.length === PAGE ? rows[rows.length - 1].play_id : null
  });
}

export default {
  async fetch(request) {
    try {
      const params = new URL(request.url, 'https://game').searchParams;
      if (request.method === 'GET' && params.has('ready')) return reply(200, { ready: Boolean(databaseUrl()) });
      if (request.method !== 'GET' && request.method !== 'POST') return reply(405, { error: 'not allowed' });
      if (!databaseUrl()) return reply(503, { error: 'no database connected' });
      return request.method === 'POST' ? await save(request) : await read(request, params.get('after') || '');
    } catch (error) {
      console.error('Sort Smart results:', error.code || '', error.message);
      return reply(500, { error: 'something went wrong' });
    }
  }
};
