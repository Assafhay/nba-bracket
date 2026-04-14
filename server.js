const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'playoffs2026';
const DATA_FILE     = path.join(__dirname, 'data', 'predictions.json');
const RESULTS_FILE  = path.join(__dirname, 'data', 'results.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');

// Ensure data dir + files exist
if (!fs.existsSync(path.join(__dirname, 'data'))) fs.mkdirSync(path.join(__dirname, 'data'));
if (!fs.existsSync(DATA_FILE))     fs.writeFileSync(DATA_FILE, '[]');
if (!fs.existsSync(RESULTS_FILE))  fs.writeFileSync(RESULTS_FILE, 'null');
if (!fs.existsSync(SETTINGS_FILE)) fs.writeFileSync(SETTINGS_FILE, '{}');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function loadData() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return []; }
}
function saveData(data) { fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2)); }

function loadResults() {
  try { return JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8')); }
  catch { return null; }
}
function saveResults(data) { fs.writeFileSync(RESULTS_FILE, JSON.stringify(data, null, 2)); }

function loadSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); }
  catch { return {}; }
}
function saveSettings(data) { fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2)); }

// ── Scoring ──────────────────────────────────────────────────────────────────
const ROUND_PTS = [2, 3, 5, 7];

// Series length bonus only applies when both teams in the matchup were correctly predicted
function matchupAccurate(r, si, prediction, results) {
  if (r === 0) return true; // First round matchups are fixed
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

  // Play-in: 1pt per correct pick
  ['west', 'east'].forEach(conf => {
    ['78', '910', 'final'].forEach(game => {
      const pred   = prediction.playIn?.[conf]?.[game];
      const actual = results.playIn?.[conf]?.[game];
      if (pred && actual && pred === actual) score += 1;
    });
  });

  // Bracket rounds
  for (let r = 0; r < 4; r++) {
    for (let si = 0; si < counts[r]; si++) {
      const pred   = prediction.bracket?.[r]?.[si];
      const actual = results.bracket?.[r]?.[si];
      if (!actual?.w || !pred?.w) continue;

      const pts = ROUND_PTS[r];
      if (pred.w === actual.w) {
        score += pts;                                               // Correct winner
        if (pred.s && actual.s && matchupAccurate(r, si, prediction, results)) {
          if (pred.s === actual.s) {
            score += 2;                                             // Exact series score (matchup must match)
          } else if (Math.abs(totalGames(pred.s) - totalGames(actual.s)) <= 1) {
            score += 1;                                             // Off by 1 game (matchup must match)
          }
        }
      } else if (pred.s === '4-3' && matchupAccurate(r, si, prediction, results)) {
        score += pts / 2;                                           // Game 7 prediction, wrong team (matchup must match)
      }
    }
  }

  // Conference champion bonus (+9 per conf)
  for (let conf = 0; conf < 2; conf++) {
    const actual = results.bracket?.[2]?.[conf];
    const pred   = prediction.bracket?.[2]?.[conf];
    if (actual?.w && pred?.w === actual.w) score += 9;
  }

  // NBA champion bonus (+12)
  const actualFinals = results.bracket?.[3]?.[0];
  const predFinals   = prediction.bracket?.[3]?.[0];
  if (actualFinals?.w && predFinals?.w === actualFinals.w) score += 12;

  // Finals MVP (+4)
  if (results.mvp && prediction.finalsMVP) {
    if (prediction.finalsMVP.trim().toLowerCase() === results.mvp.trim().toLowerCase()) score += 4;
  }

  return score;
}

// ── Endpoints ────────────────────────────────────────────────────────────────

// Submit predictions
app.post('/api/submit', (req, res) => {
  const prediction = req.body;
  if (!prediction.playerName?.trim()) return res.status(400).json({ error: 'Name is required' });

  const data = loadData();
  const name = prediction.playerName.trim();
  const idx  = data.findIndex(p => p.playerName.toLowerCase() === name.toLowerCase());
  const entry = { ...prediction, playerName: name, submittedAt: new Date().toISOString() };

  if (idx >= 0) {
    data[idx] = entry;
  } else {
    data.push(entry);
  }

  saveData(data);
  res.json({ success: true, count: data.length, updated: idx >= 0 });
});

// Admin: get all predictions
app.get('/api/predictions', (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Invalid admin key' });
  res.json(loadData());
});

// Get actual results (public — used to show live bracket to users)
app.get('/api/results', (req, res) => {
  res.json(loadResults() || {});
});

// Admin: get/set settings
app.get('/api/settings', (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  res.json(loadSettings());
});
app.post('/api/settings', (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  saveSettings({ ...loadSettings(), ...req.body });
  res.json({ ok: true });
});

// Admin: set actual results
app.post('/api/results', (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  saveResults(req.body);
  res.json({ ok: true });
});

// Admin: delete a prediction by name
app.delete('/api/predictions/:name', (req, res) => {
  if (req.query.key !== ADMIN_KEY) return res.status(401).json({ error: 'Unauthorized' });
  const name = decodeURIComponent(req.params.name);
  const data = loadData().filter(p => p.playerName.toLowerCase() !== name.toLowerCase());
  saveData(data);
  res.json({ ok: true, count: data.length });
});

// Public standings
app.get('/api/standings', (req, res) => {
  const predictions = loadData();
  const results     = loadResults();
  const standings   = predictions
    .map(p => ({
      name:        p.playerName,
      score:       calculateScore(p, results),
      champion:    p.bracket?.[3]?.[0]?.w  || null,
      mvp:         p.finalsMVP             || null,
      submittedAt: p.submittedAt           || null,
      // Full prediction data for expandable detail view
      playIn:      p.playIn,
      bracket:     p.bracket,
      finalsMVP:   p.finalsMVP,
    }))
    .sort((a, b) => b.score - a.score);
  const resultsSet    = !!(results?.bracket?.some(r => r.some(g => g?.w)));
  const showStandings = !!(loadSettings().showStandings);
  res.json({ standings, resultsSet, results: results || {}, showStandings });
});

app.listen(PORT, () => {
  console.log(`\n  NBA Bracket 2026 server running on http://localhost:${PORT}`);
  console.log(`  Admin:     http://localhost:${PORT}/admin.html?key=${ADMIN_KEY}`);
  console.log(`  Standings: http://localhost:${PORT}/standings.html\n`);
});
