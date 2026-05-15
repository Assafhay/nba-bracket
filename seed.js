// One-shot data seeder. Run with: node seed.js
// Requires DATABASE_URL env var. Idempotent: re-running re-applies the same state.

const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('FATAL: DATABASE_URL is not set');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
});

const PREDICTIONS = [
  {"playerName":"Assaf","playIn":{"west":{"78":"suns","910":"clippers","final":"clippers"},"east":{"78":"76ers","910":"hornets","final":"magic"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-3"},{"w":"nuggets","s":"4-1"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-0"},{"w":"cavaliers","s":"4-1"},{"w":"knicks","s":"4-1"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-1"},{"w":"nuggets","s":"4-3"},{"w":"pistons","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"SGA","cfMVP":{"west":"SGA","east":"Tatum"},"submittedAt":"2026-04-14T12:40:48.049Z"},
  {"playerName":"Tsafrir","playIn":{"west":{"78":"trailblazers","910":"warriors","final":"warriors"},"east":{"78":"magic","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-2"},{"w":"nuggets","s":"4-3"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-2"},{"w":"cavaliers","s":"4-1"},{"w":"knicks","s":"4-1"},{"w":"celtics","s":"4-0"}],[{"w":"thunder","s":"4-2"},{"w":"spurs","s":"4-3"},{"w":"pistons","s":"4-1"},{"w":"celtics","s":"4-1"}],[{"w":"spurs","s":"4-3"},{"w":"pistons","s":"4-3"}],[{"w":"spurs","s":"4-2"}]],"finalsMVP":"Wemby","cfMVP":{"west":"Wemby","east":"Cade"},"submittedAt":"2026-04-14T21:55:50.706Z"},
  {"playerName":"עור","playIn":{"west":{"78":"suns","910":"warriors","final":"trailblazers"},"east":{"78":"76ers","910":"heat","final":"magic"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-3"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-1"},{"w":"raptors","s":"4-3"},{"w":"knicks","s":"4-2"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-1"},{"w":"nuggets","s":"4-2"},{"w":"pistons","s":"4-1"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-3"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"שיי","cfMVP":{"west":"שיי","east":"ג'ייסון טייטום"},"submittedAt":"2026-04-14T12:59:29.487Z"},
  {"playerName":"Raz","playIn":{"west":{"78":"trailblazers","910":"clippers","final":"clippers"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-3"},{"w":"nuggets","s":"4-1"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-0"},{"w":"cavaliers","s":"4-1"},{"w":"knicks","s":"4-1"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-1"},{"w":"nuggets","s":"4-3"},{"w":"pistons","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-1"}]],"finalsMVP":"Shai ","cfMVP":{"west":"Shai","east":"Tatum"},"submittedAt":"2026-04-14T13:10:29.554Z"},
  {"playerName":"Tal","playIn":{"west":{"78":"trailblazers","910":"warriors","final":"warriors"},"east":{"78":"magic","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-1"},{"w":"rockets","s":"4-1"},{"w":"nuggets","s":"4-1"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-3"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-3"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-0"},{"w":"nuggets","s":"4-2"},{"w":"cavaliers","s":"4-1"},{"w":"celtics","s":"4-3"}],[{"w":"nuggets","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"nuggets","s":"4-2"}]],"finalsMVP":"Joker","cfMVP":{"west":"Joker","east":"Jaylen Brown"},"submittedAt":"2026-04-14T13:56:02.816Z"},
  {"playerName":"Appendicitis","playIn":{"west":{"78":"trailblazers","910":"clippers","final":"clippers"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-2"},{"w":"nuggets","s":"4-3"},{"w":"spurs","s":"4-0"},{"w":"pistons","s":"4-2"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-3"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-0"},{"w":"nuggets","s":"4-3"},{"w":"pistons","s":"4-1"},{"w":"knicks","s":"4-2"}],[{"w":"thunder","s":"4-3"},{"w":"knicks","s":"4-2"}],[{"w":"thunder","s":"4-1"}]],"finalsMVP":"SGA","cfMVP":{"west":"SGA","east":"Brunson"},"submittedAt":"2026-04-14T17:04:07.517Z"},
  {"playerName":"Stav","playIn":{"west":{"78":"trailblazers","910":"clippers","final":"clippers"},"east":{"78":"magic","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-1"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-1"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-0"},{"w":"celtics","s":"4-0"}],[{"w":"thunder","s":"4-1"},{"w":"nuggets","s":"4-2"},{"w":"pistons","s":"4-2"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-1"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"Shai","cfMVP":{"west":"Shai","east":"Tatum"},"submittedAt":"2026-04-14T17:45:04.313Z"},
  {"playerName":"Alon","playIn":{"west":{"78":"trailblazers","910":"clippers","final":"suns"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-1"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-1"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-2"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-0"},{"w":"spurs","s":"4-3"},{"w":"pistons","s":"4-1"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"Shai Gilgeous-Alexander","cfMVP":{"west":"Shai Gilgeous-Alexander","east":"Jaylen Brown"},"submittedAt":"2026-04-14T17:59:40.399Z"},
  {"playerName":"Gogi","playIn":{"west":{"78":"trailblazers","910":"warriors","final":"suns"},"east":{"78":"magic","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"lakers","s":"4-2"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-0"},{"w":"hornets","s":"4-3"},{"w":"cavaliers","s":"4-1"},{"w":"knicks","s":"4-2"},{"w":"celtics","s":"4-0"}],[{"w":"thunder","s":"4-1"},{"w":"spurs","s":"4-3"},{"w":"cavaliers","s":"4-2"},{"w":"celtics","s":"4-1"}],[{"w":"spurs","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"spurs","s":"4-2"}]],"finalsMVP":"Victor wembanyama ","cfMVP":{"west":"Victor wembanyama ","east":"Jaylen brown"},"submittedAt":"2026-04-14T18:00:10.193Z"},
  {"playerName":"Or Kliger","playIn":{"west":{"78":"trailblazers","910":"clippers","final":"clippers"},"east":{"78":"76ers","910":"heat","final":"heat"}},"bracket":[[{"w":"thunder","s":"4-2"},{"w":"lakers","s":"4-1"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-2"},{"w":"raptors","s":"4-3"},{"w":"knicks","s":"4-1"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"},{"w":"nuggets","s":"4-2"},{"w":"pistons","s":"4-1"},{"w":"knicks","s":"4-3"}],[{"w":"nuggets","s":"4-3"},{"w":"knicks","s":"4-2"}],[{"w":"nuggets","s":"4-1"}]],"finalsMVP":"Nikola Jokic","cfMVP":{"west":"Nikola Jokic","east":"Jalen Brunson"},"submittedAt":"2026-04-14T18:05:13.817Z"},
  {"playerName":"Roni","playIn":{"west":{"78":"trailblazers","910":"warriors","final":"warriors"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-2"},{"w":"nuggets","s":"4-2"},{"w":"spurs","s":"4-0"},{"w":"pistons","s":"4-2"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-1"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-1"},{"w":"spurs","s":"4-3"},{"w":"cavaliers","s":"4-3"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-0"},{"w":"cavaliers","s":"4-3"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"Shai Gilgeous-Alexander","cfMVP":{"west":"Shai Gilgeous-Alexander","east":"Donovan Mitchell"},"submittedAt":"2026-04-14T18:29:42.168Z"},
  {"playerName":"Yotam","playIn":{"west":{"78":"suns","910":"warriors","final":"trailblazers"},"east":{"78":"magic","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-1"},{"w":"rockets","s":"4-2"},{"w":"nuggets","s":"4-3"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-1"},{"w":"cavaliers","s":"4-3"},{"w":"knicks","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-2"},{"w":"nuggets","s":"4-3"},{"w":"pistons","s":"4-2"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-3"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-3"}]],"finalsMVP":"Shai","cfMVP":{"west":"Shai","east":"Jaylen Brown"},"submittedAt":"2026-04-14T21:52:57.225Z"},
  {"playerName":"Jackie Levi","playIn":{"west":{"78":"suns","910":"clippers","final":"trailblazers"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-2"},{"w":"nuggets","s":"4-3"},{"w":"spurs","s":"4-1"},{"w":"pistons","s":"4-1"},{"w":"cavaliers","s":"4-2"},{"w":"knicks","s":"4-2"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-1"},{"w":"nuggets","s":"4-3"},{"w":"pistons","s":"4-3"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-1"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-3"}]],"finalsMVP":"Shai","cfMVP":{"west":"Shai","east":"Brown"},"submittedAt":"2026-04-14T22:05:50.272Z"},
  {"playerName":"Ori jnana","playIn":{"west":{"78":"suns","910":"clippers","final":"trailblazers"},"east":{"78":"76ers","910":"hornets","final":"hornets"}},"bracket":[[{"w":"thunder","s":"4-0"},{"w":"rockets","s":"4-1"},{"w":"nuggets","s":"4-3"},{"w":"spurs","s":"4-2"},{"w":"pistons","s":"4-2"},{"w":"cavaliers","s":"4-3"},{"w":"knicks","s":"4-3"},{"w":"celtics","s":"4-1"}],[{"w":"thunder","s":"4-1"},{"w":"spurs","s":"4-2"},{"w":"pistons","s":"4-2"},{"w":"celtics","s":"4-2"}],[{"w":"thunder","s":"4-3"},{"w":"celtics","s":"4-3"}],[{"w":"thunder","s":"4-2"}]],"finalsMVP":"Shai","cfMVP":{"west":"Shai ","east":"Jaylen brown"},"submittedAt":"2026-04-14T22:13:31.450Z"},
];

const RESULTS = {
  playIn: {
    west: { "78": "trailblazers", "910": "warriors", "final": "suns" },
    east: { "78": "76ers",        "910": "hornets",  "final": "magic" }
  },
  bracket: [
    [
      { w: "thunder",       s: "4-0", progress: { top: 3, bottom: 0 } },
      { w: "lakers",        s: "4-2", progress: { top: 3, bottom: 2 } },
      { w: "timberwolves",  s: "4-2", progress: { top: 2, bottom: 3 } },
      { w: "spurs",         s: "4-1", progress: { top: 3, bottom: 1 } },
      { w: "pistons",       s: "4-3", progress: { top: 3, bottom: 3 } },
      { w: "cavaliers",     s: "4-3", progress: { top: 3, bottom: 3 } },
      { w: "knicks",        s: "4-2", progress: { top: 3, bottom: 2 } },
      { w: "76ers",         s: "4-3", progress: { top: 3, bottom: 3 } }
    ],
    [
      { w: null, s: null, progress: { top: 1, bottom: 0 } },
      { w: null, s: null, progress: { top: 1, bottom: 0 } },
      { w: null, s: null, progress: { top: 1, bottom: 0 } },
      { w: null, s: null, progress: { top: 1, bottom: 0 } }
    ],
    [
      { w: null, s: null, progress: { top: 0, bottom: 0 } },
      { w: null, s: null, progress: { top: 0, bottom: 0 } }
    ],
    [
      { w: null, s: null, progress: { top: 0, bottom: 0 } }
    ]
  ],
  mvp: null,
  cfMVP: { west: null, east: null }
};

const SETTINGS = { lockPredictions: true, showStandings: true };

(async () => {
  try {
    console.log('Initializing schema...');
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

    console.log(`Seeding ${PREDICTIONS.length} predictions...`);
    for (const p of PREDICTIONS) {
      await pool.query(
        `INSERT INTO predictions (player_name, data, submitted_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_name)
           DO UPDATE SET data = EXCLUDED.data, submitted_at = EXCLUDED.submitted_at`,
        [p.playerName, p, p.submittedAt]
      );
    }

    console.log('Seeding results...');
    await pool.query(
      `INSERT INTO kv (key, value) VALUES ('results', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [RESULTS]
    );

    console.log('Seeding settings...');
    await pool.query(
      `INSERT INTO kv (key, value) VALUES ('settings', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [SETTINGS]
    );

    const { rows } = await pool.query(`SELECT COUNT(*)::int AS c FROM predictions`);
    console.log(`Done. ${rows[0].c} predictions in DB.`);
    process.exit(0);
  } catch (e) {
    console.error('Seed failed:', e);
    process.exit(1);
  }
})();
