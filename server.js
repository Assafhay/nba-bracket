const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'playoffs2026';

if (!process.env.DATABASE_URL) {
  console.error('FATAL: DATABASE_URL is not set');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
});

// ── DB bootstrap ─────────────────────────────────────────────────────────────
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS predictions (
      player_name  TEXT PRIMARY KEY,
      data         JSONB NOT NULL,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kv (
      key   TEXT PRIMARY KEY,
      value JSONB NOT NULL
    );
  `);
}

// ── Data access ──────────────────────────────────────────────────────────────
async function loadData() {
  const { rows } = await pool.query(
    `SELECT data, submitted_at FROM predictions ORDER BY submitted_at ASC`
  );
  return rows.map(r => ({ ...r.data, submittedAt: r.submitted_at.toISOString() }));
}

async function upsertPrediction(entry) {
  const name = entry.playerName;
  const { rowCount } = await pool.query(
    `SELECT 1 FROM predictions WHERE LOWER(player_name) = LOWER($1)`,
    [name]
  );
  const updated = rowCount > 0;
  await pool.query(
    `INSERT INTO predictions (player_name, data, submitted_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (player_name)
       DO UPDATE SET data = EXCLUDED.data, submitted_at = NOW()`,
    [name, entry]
  );
  // Handle case-insensitive match where casing differs from stored row
  if (updated) {
    await pool.query(
      `UPDATE predictions
       SET data = $2, submitted_at = NOW(), player_name = $1
       WHERE LOWER(player_name) = LOWER($1)`,
      [name, entry]
    );
  }
  const { rows } = await pool.query(`SELECT COUNT(*)::int AS c FROM predictions`);
  return { updated, count: rows[0].c };
}

async function deletePrediction(name) {
  await pool.query(`DELETE FROM predictions WHERE LOWER(player_name) = LOWER($1)`, [name]);
  const { rows } = await pool.query(`SELECT COUNT(*)::int AS c FROM predictions`);
  return rows[0].c;
}

async function loadKV(key, fallback) {
  const { rows } = await pool.query(`SELECT value FROM kv WHERE key = $1`, [key]);
  return rows.length ? rows[0].value : fallback;
}

async function saveKV(key, value) {
  await pool.query(
    `INSERT INTO kv (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value]
  );
}

const loadResults  = () => loadKV('results', null);
const saveResults  = v => saveKV('results', v);
const loadSettings = () => loadKV('settings', {});
const saveSettings = v => saveKV('settings', v);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Scoring (unchanged) ──────────────────────────────────────────────────────
const ROUND_PTS = [2, 3, 5, 7];

// Canonical MVP candidates with aliases. First item per group = canonical display name.
// Keep in sync with public/admin.html
const MVP_GROUPS = [
  ['Shai Gilgeous-Alexander', 'shai', 'sga', 'gilgeous-alexander', 'gilgeous alexander', 'shai gilgeous alexander', 'שיי', 'שאי'],
  ['Nikola Jokic', 'joker', 'jokic', 'the joker', 'nikola jokić', 'יוקיץ׳', 'יוקיץ', 'ג׳וקר', "ג'וקר"],
  ['Victor Wembanyama', 'wemby', 'wembanyama', 'victor', 'wemb', 'וומבי', 'ויקטור'],
  ['Luka Doncic', 'luka', 'doncic', 'dončić', 'לוקה', 'דונצ׳יץ׳'],
  ['Anthony Edwards', 'ant', 'edwards', 'anthony', 'אדוארדס'],
  ['Stephen Curry', 'curry', 'steph', 'steph curry', 'קרי'],
  ['LeBron James', 'lebron', 'bron', 'king james', 'לברון'],
  ['Kevin Durant', 'kd', 'durant', 'kevin'],
  ['Jayson Tatum', 'tatum', "ג'ייסון טייטום", 'ג׳ייסון טייטום', 'טייטום'],
  ['Jaylen Brown', 'brown', 'jaylen', 'jalen brown', 'jb', 'בראון'],
  ['Jalen Brunson', 'brunson', 'jaylen brunson', 'ברונסון'],
  ['Cade Cunningham', 'cade', 'cunningham', 'קייד'],
  ['Donovan Mitchell', 'donovan', 'mitchell', 'spida', 'דונובן', 'מיטשל'],
  ['Giannis Antetokounmpo', 'giannis', 'greek freak', 'antetokounmpo', 'יאניס', 'אנטטוקומפו'],
  ['Tyrese Haliburton', 'haliburton', 'tyrese', 'hali', 'האליברטון'],
  ['Pascal Siakam', 'siakam', 'pascal'],
  ['Trae Young', 'trae', 'trae young'],
];
const MVP_ALIAS_TO_CANON = (() => {
  const m = new Map();
  for (const [canon, ...aliases] of MVP_GROUPS) {
    m.set(canon.toLowerCase(), canon);
    for (const a of aliases) m.set(a.toLowerCase(), canon);
  }
  return m;
})();
function canonicalMVP(name) {
  if (!name) return null;
  return MVP_ALIAS_TO_CANON.get(name.trim().toLowerCase()) || null;
}
function mvpMatches(prediction, actual) {
  if (!prediction || !actual) return false;
  const a = prediction.trim().toLowerCase();
  const b = actual.trim().toLowerCase();
  if (a === b) return true;
  const ca = canonicalMVP(prediction);
  const cb = canonicalMVP(actual);
  return !!(ca && cb && ca === cb);
}

const FIRST_ROUND_CFG = [
  {top:'thunder',   bottomSeed:8},
  {top:'lakers',    bottom:'rockets'},
  {top:'nuggets',   bottom:'timberwolves'},
  {top:'spurs',     bottomSeed:7},
  {top:'pistons',   bottomSeed:8},
  {top:'cavaliers', bottom:'raptors'},
  {top:'knicks',    bottom:'hawks'},
  {top:'celtics',   bottomSeed:7},
];

function isTeamEliminated(team, r, si, results) {
  if (r === 0) {
    const m = FIRST_ROUND_CFG[si];
    if (m.bottomSeed && team !== m.top) {
      const conf    = si < 4 ? 'west' : 'east';
      const gameKey = m.bottomSeed === 7 ? '78' : 'final';
      const actual  = results.playIn?.[conf]?.[gameKey];
      if (actual && actual !== team) return true;
    }
  }
  const counts = [8, 4, 2, 1];
  for (let rr = 0; rr < 4; rr++) {
    for (let ss = 0; ss < counts[rr]; ss++) {
      const actual = results.bracket?.[rr]?.[ss];
      if (!actual?.w || actual.w === team) continue;
      let teamA, teamB;
      if (rr === 0) {
        const m = FIRST_ROUND_CFG[ss];
        teamA = m.top;
        const conf = ss < 4 ? 'west' : 'east';
        if (m.bottomSeed === 7) teamB = results.playIn?.[conf]?.['78']    || null;
        else if (m.bottomSeed === 8) teamB = results.playIn?.[conf]?.['final'] || null;
        else teamB = m.bottom;
      } else {
        const a = rr === 3 ? 0 : ss * 2;
        const b = rr === 3 ? 1 : ss * 2 + 1;
        teamA = results.bracket?.[rr-1]?.[a]?.w;
        teamB = results.bracket?.[rr-1]?.[b]?.w;
      }
      if (team === teamA || team === teamB) return true;
    }
  }
  return false;
}

function couldMatchupBeAccurate(r, si, prediction, results) {
  if (r === 0) {
    const m = FIRST_ROUND_CFG[si];
    if (!m.bottomSeed) return true;
    const conf    = si < 4 ? 'west' : 'east';
    const gameKey = m.bottomSeed === 7 ? '78' : 'final';
    const actual  = results.playIn?.[conf]?.[gameKey];
    if (!actual) return true;
    return actual === prediction.playIn?.[conf]?.[gameKey];
  }
  const a = r === 3 ? 0 : si * 2;
  const b = r === 3 ? 1 : si * 2 + 1;
  const actA = results.bracket?.[r-1]?.[a]?.w;
  const actB = results.bracket?.[r-1]?.[b]?.w;
  if (!actA || !actB) return true;
  return prediction.bracket?.[r-1]?.[a]?.w === actA &&
         prediction.bracket?.[r-1]?.[b]?.w === actB;
}

function getPredMatchupTeams(r, si, prediction) {
  if (r === 0) {
    const m = FIRST_ROUND_CFG[si];
    let bottom = m.bottom || null;
    const conf = si < 4 ? 'west' : 'east';
    if (m.bottomSeed === 7) bottom = prediction.playIn?.[conf]?.['78']    || null;
    if (m.bottomSeed === 8) bottom = prediction.playIn?.[conf]?.['final'] || null;
    return { top: m.top, bottom };
  }
  const a = r === 3 ? 0 : si * 2;
  const b = r === 3 ? 1 : si * 2 + 1;
  return {
    top:    prediction.bracket?.[r-1]?.[a]?.w || null,
    bottom: prediction.bracket?.[r-1]?.[b]?.w || null,
  };
}

function maxInProgressSeriesPts(r, si, prediction, results) {
  const pred = prediction.bracket?.[r]?.[si];
  if (!pred?.w) return 0;
  if (isTeamEliminated(pred.w, r, si, results)) return 0;
  const pts = ROUND_PTS[r];

  if (!couldMatchupBeAccurate(r, si, prediction, results)) return pts;

  const actual = results.bracket?.[r]?.[si];
  const prog = actual?.progress || { top: 0, bottom: 0 };
  const topWins = +prog.top || 0;
  const botWins = +prog.bottom || 0;
  const { top, bottom } = getPredMatchupTeams(r, si, prediction);
  const pw = pred.w === top ? topWins : botWins;
  const pl = pred.w === top ? botWins : topWins;

  if (pl >= 4) {
    if (pred.s === '4-3' && pw === 3) return pts / 2;
    return 0;
  }
  if (pw >= 4) {
    let bonus = 0;
    if (pred.s) {
      const x = parseInt(pred.s.split('-')[1]);
      if (pl === x) bonus = 2;
      else if (Math.abs(pl - x) === 1) bonus = 1;
    }
    return pts + bonus;
  }

  let bonusA = 0;
  if (pred.s) {
    const x = parseInt(pred.s.split('-')[1]);
    if (pl <= x) bonusA = 2;
    else if (pl === x + 1 && x <= 2) bonusA = 1;
  }
  const scenA = pts + bonusA;
  const scenB = pred.s === '4-3' ? pts / 2 : 0;

  return Math.max(scenA, scenB);
}

// Canonical player → playoff team. Lets max-score skip MVP picks whose teams are already out.
const MVP_TEAM = {
  'Shai Gilgeous-Alexander': 'thunder',
  'Nikola Jokic':            'nuggets',
  'Victor Wembanyama':       'spurs',
  'Luka Doncic':             'lakers',
  'Anthony Edwards':         'timberwolves',
  'Stephen Curry':           'warriors',
  'LeBron James':            'lakers',
  'Jayson Tatum':            'celtics',
  'Jaylen Brown':            'celtics',
  'Jalen Brunson':           'knicks',
  'Cade Cunningham':         'pistons',
  'Donovan Mitchell':        'cavaliers',
  'Trae Young':              'hawks',
};
function mvpTeam(pick) {
  const canon = canonicalMVP(pick);
  return canon ? (MVP_TEAM[canon] || null) : null;
}
function isEliminatedMvp(pick, results) {
  const team = mvpTeam(pick);
  if (!team) return false;
  return isTeamEliminated(team, 3, 0, results);
}

function calculateMaxScore(prediction, results) {
  if (!results) return 0;
  let score = calculateScore(prediction, results);
  const counts = [8, 4, 2, 1];

  for (let r = 0; r < 4; r++) {
    for (let si = 0; si < counts[r]; si++) {
      if (results.bracket?.[r]?.[si]?.w) continue;
      score += maxInProgressSeriesPts(r, si, prediction, results);
    }
  }

  for (let conf = 0; conf < 2; conf++) {
    const actual = results.bracket?.[2]?.[conf];
    const pred   = prediction.bracket?.[2]?.[conf];
    if (!actual?.w && pred?.w && !isTeamEliminated(pred.w, 2, conf, results)) score += 9;
  }

  const af = results.bracket?.[3]?.[0];
  const pf = prediction.bracket?.[3]?.[0];
  if (!af?.w && pf?.w && !isTeamEliminated(pf.w, 3, 0, results)) score += 12;

  ['west', 'east'].forEach(conf => {
    const pick = prediction.cfMVP?.[conf];
    if (!results.cfMVP?.[conf] && pick && !isEliminatedMvp(pick, results)) score += 3;
  });

  if (!results.mvp && prediction.finalsMVP && !isEliminatedMvp(prediction.finalsMVP, results)) score += 4;

  ['west', 'east'].forEach(conf => {
    ['78', '910', 'final'].forEach(game => {
      if (!results.playIn?.[conf]?.[game] && prediction.playIn?.[conf]?.[game]) score += 1;
    });
  });

  return score;
}

function matchupAccurate(r, si, prediction, results) {
  if (r === 0) {
    const m = FIRST_ROUND_CFG[si];
    if (!m.bottomSeed) return true;
    const conf    = si < 4 ? 'west' : 'east';
    const gameKey = m.bottomSeed === 7 ? '78' : 'final';
    const actualPI = results.playIn?.[conf]?.[gameKey];
    const predPI   = prediction.playIn?.[conf]?.[gameKey];
    return !!(actualPI && predPI && actualPI === predPI);
  }
  const a = r === 3 ? 0 : si * 2;
  const b = r === 3 ? 1 : si * 2 + 1;
  const predA = prediction.bracket?.[r-1]?.[a]?.w;
  const predB = prediction.bracket?.[r-1]?.[b]?.w;
  const actA  = results.bracket?.[r-1]?.[a]?.w;
  const actB  = results.bracket?.[r-1]?.[b]?.w;
  return !!(predA && predB && actA && actB && predA === actA && predB === actB);
}

function calculateScore(prediction, results) {
  if (!results || !results.bracket) return 0;
  let score = 0;
  const totalGames = s => s ? 4 + parseInt(s.split('-')[1]) : 0;
  const counts = [8, 4, 2, 1];

  ['west', 'east'].forEach(conf => {
    ['78', '910', 'final'].forEach(game => {
      const pred   = prediction.playIn?.[conf]?.[game];
      const actual = results.playIn?.[conf]?.[game];
      if (pred && actual && pred === actual) score += 1;
    });
  });

  for (let r = 0; r < 4; r++) {
    for (let si = 0; si < counts[r]; si++) {
      const pred   = prediction.bracket?.[r]?.[si];
      const actual = results.bracket?.[r]?.[si];
      if (!actual?.w || !pred?.w) continue;

      const pts = ROUND_PTS[r];
      if (pred.w === actual.w) {
        score += pts;
        if (pred.s && actual.s && matchupAccurate(r, si, prediction, results)) {
          if (pred.s === actual.s) {
            score += 2;
          } else if (Math.abs(totalGames(pred.s) - totalGames(actual.s)) <= 1) {
            score += 1;
          }
        }
      } else if (pred.s === '4-3' && actual.s === '4-3' && matchupAccurate(r, si, prediction, results)) {
        score += pts / 2;
      }
    }
  }

  for (let conf = 0; conf < 2; conf++) {
    const actual = results.bracket?.[2]?.[conf];
    const pred   = prediction.bracket?.[2]?.[conf];
    if (actual?.w && pred?.w === actual.w) score += 9;
  }

  const actualFinals = results.bracket?.[3]?.[0];
  const predFinals   = prediction.bracket?.[3]?.[0];
  if (actualFinals?.w && predFinals?.w === actualFinals.w) score += 12;

  ['west', 'east'].forEach(conf => {
    if (mvpMatches(prediction.cfMVP?.[conf], results.cfMVP?.[conf])) score += 3;
  });

  if (mvpMatches(prediction.finalsMVP, results.mvp)) score += 4;

  return score;
}

// ── Endpoints ────────────────────────────────────────────────────────────────
app.get('/api/status', async (req, res) => {
  const s = await loadSettings();
  res.json({ lockPredictions: !!(s.lockPredictions), showStandings: !!(s.showStandings) });
});

app.post('/api/submit', async (req, res) => {
  try {
    const prediction = req.body;
    if (!prediction.playerName?.trim()) return res.status(400).json({ error: 'Name is required' });
    if ((await loadSettings()).lockPredictions) return res.status(423).json({ error: 'Predictions are locked' });

    const name = prediction.playerName.trim();
    const entry = { ...prediction, playerName: name, submittedAt: new Date().toISOString() };
    const { updated, count } = await upsertPrediction(entry);
    res.json({ success: true, count, updated });
  } catch (e) {
    console.error('submit error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/predictions', async (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Invalid admin key' });
  res.json(await loadData());
});

app.get('/api/results', async (req, res) => {
  res.json((await loadResults()) || {});
});

app.get('/api/settings', async (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  res.json(await loadSettings());
});
app.post('/api/settings', async (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  await saveSettings({ ...(await loadSettings()), ...req.body });
  res.json({ ok: true });
});

app.post('/api/results', async (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  await saveResults(req.body);
  res.json({ ok: true });
});

app.delete('/api/predictions/:name', async (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  const name = decodeURIComponent(req.params.name);
  const count = await deletePrediction(name);
  res.json({ ok: true, count });
});

app.get('/api/standings', async (req, res) => {
  const predictions = await loadData();
  const results     = await loadResults();
  const standings   = predictions
    .map(p => ({
      name:        p.playerName,
      score:       calculateScore(p, results),
      maxScore:    calculateMaxScore(p, results),
      champion:    p.bracket?.[3]?.[0]?.w  || null,
      mvp:         p.finalsMVP             || null,
      submittedAt: p.submittedAt           || null,
      playIn:      p.playIn,
      bracket:     p.bracket,
      finalsMVP:   p.finalsMVP,
      cfMVP:       p.cfMVP,
    }))
    .sort((a, b) => b.score - a.score);
  const playInSet     = !!(results?.playIn && Object.values(results.playIn).some(conf => Object.values(conf).some(v => v)));
  const resultsSet    = !!(results?.bracket?.some(r => r.some(g => g?.w))) || playInSet;
  const showStandings = !!((await loadSettings()).showStandings);
  res.json({ standings, resultsSet, results: results || {}, showStandings });
});

app.get('/api/stats', async (req, res) => {
  const predictions = await loadData();
  const results     = (await loadResults()) || {};
  const total       = predictions.length;

  function tally(arr) {
    const out = {};
    arr.forEach(v => { if (v) out[v] = (out[v] || 0) + 1; });
    return out;
  }

  const playIn = { west: {}, east: {} };
  ['west','east'].forEach(conf => {
    ['78','910','final'].forEach(g => {
      playIn[conf][g] = tally(predictions.map(p => p.playIn?.[conf]?.[g] || null));
    });
  });

  const slotCounts = [8,4,2,1];
  const bracket = [0,1,2,3].map(r =>
    Array.from({length: slotCounts[r]}, (_, si) =>
      tally(predictions.map(p => p.bracket?.[r]?.[si]?.w || null))
    )
  );

  const series = [0,1,2,3].map(r =>
    Array.from({length: slotCounts[r]}, (_, si) =>
      tally(predictions.map(p => p.bracket?.[r]?.[si]?.s || null))
    )
  );

  function tallyMVP(arr) {
    const counts = {};
    arr.forEach(v => {
      if (!v?.trim()) return;
      const canon = canonicalMVP(v);
      const label = canon || v.trim();
      counts[label] = (counts[label] || 0) + 1;
    });
    return counts;
  }

  const mvp   = tallyMVP(predictions.map(p => p.finalsMVP || null));
  const cfMVP = {
    west: tallyMVP(predictions.map(p => p.cfMVP?.west || null)),
    east: tallyMVP(predictions.map(p => p.cfMVP?.east || null)),
  };

  res.json({ total, playIn, bracket, series, mvp, cfMVP, results });
});

// ── Start ────────────────────────────────────────────────────────────────────
initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`\n  NBA Bracket 2026 server running on http://localhost:${PORT}`);
      console.log(`  Admin:     http://localhost:${PORT}/admin.html?key=${ADMIN_KEY}`);
      console.log(`  Standings: http://localhost:${PORT}/standings.html\n`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
