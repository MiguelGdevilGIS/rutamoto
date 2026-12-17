const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const app = express();
app.use(express.json({ limit: '2mb' }));
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
    ? { rejectUnauthorized: false } : false,
});

async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS days (
    work_date DATE PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS day_history (
    work_date DATE PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
}
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s));
app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true, database: 'connected' }); }
  catch (e) { res.status(503).json({ ok: false, error: 'Database unavailable' }); }
});
app.get('/api/day/:date', async (req, res) => {
  if (!validDate(req.params.date)) return res.status(400).json({ error: 'Fecha inválida' });
  try {
    const r = await pool.query('SELECT data FROM days WHERE work_date=$1', [req.params.date]);
    res.json(r.rows[0]?.data || null);
  } catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo leer la jornada' }); }
});
app.put('/api/day/:date', async (req, res) => {
  if (!validDate(req.params.date)) return res.status(400).json({ error: 'Fecha inválida' });
  if (!req.body || typeof req.body !== 'object' || !Array.isArray(req.body.stops)) return res.status(400).json({ error: 'Datos de jornada inválidos' });
  try {
    await pool.query(`INSERT INTO days(work_date,data,updated_at) VALUES($1,$2,NOW())
      ON CONFLICT(work_date) DO UPDATE SET data=EXCLUDED.data, updated_at=NOW()`, [req.params.date, req.body]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo guardar la jornada' }); }
});
app.get('/api/history', async (_req, res) => {
  try { const r = await pool.query('SELECT data FROM day_history ORDER BY work_date DESC LIMIT 100'); res.json(r.rows.map(x => x.data)); }
  catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo leer el historial' }); }
});
app.put('/api/history/:date', async (req, res) => {
  if (!validDate(req.params.date)) return res.status(400).json({ error: 'Fecha inválida' });
  if (!req.body || typeof req.body !== 'object') return res.status(400).json({ error: 'Cierre inválido' });
  try {
    await pool.query(`INSERT INTO day_history(work_date,data,updated_at) VALUES($1,$2,NOW())
      ON CONFLICT(work_date) DO UPDATE SET data=EXCLUDED.data, updated_at=NOW()`, [req.params.date, req.body]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo guardar el cierre' }); }
});

app.use(express.static(path.join(__dirname)));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
const port = process.env.PORT || 3000;
initDb().then(() => app.listen(port, () => console.log(`RutaMoto listening on ${port}`)))
  .catch(err => { console.error('Database initialization failed:', err); process.exit(1); });
