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


// Geocodificación y cálculo de rutas desde el backend para evitar bloqueos CORS
// y centralizar las solicitudes a los servicios públicos.
app.get('/api/geocode', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Falta la dirección para buscar.' });

  // Proveedor principal: Nominatim. Respaldo: Photon (datos OpenStreetMap).
  const errors = [];
  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '1');
    url.searchParams.set('countrycodes', 'pe');
    url.searchParams.set('q', q);
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'RutaMoto/2.2 (route planning application)',
        'Accept': 'application/json',
        'Accept-Language': 'es-PE,es;q=0.9'
      },
      signal: AbortSignal.timeout(12000)
    });
    if (response.ok) {
      const results = await response.json();
      if (results.length) {
        return res.json({
          name: q,
          lat: Number(results[0].lat),
          lon: Number(results[0].lon),
          display_name: results[0].display_name,
          provider: 'nominatim'
        });
      }
      errors.push('Nominatim: dirección no encontrada');
    } else {
      const body = (await response.text()).slice(0, 300);
      errors.push(`Nominatim HTTP ${response.status}: ${body}`);
    }
  } catch (error) {
    errors.push(`Nominatim: ${error.message}`);
  }

  try {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', q + ', Perú');
    url.searchParams.set('limit', '1');
    url.searchParams.set('lang', 'es');
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'RutaMoto/2.2 (route planning application)',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const body = (await response.text()).slice(0, 300);
      errors.push(`Photon HTTP ${response.status}: ${body}`);
    } else {
      const data = await response.json();
      const feature = data.features?.[0];
      if (feature?.geometry?.coordinates?.length === 2) {
        const [lon, lat] = feature.geometry.coordinates;
        const props = feature.properties || {};
        const display = [props.name, props.street, props.housenumber, props.city, props.state, props.country]
          .filter(Boolean).join(', ');
        return res.json({
          name: q,
          lat: Number(lat),
          lon: Number(lon),
          display_name: display || q,
          provider: 'photon'
        });
      }
      errors.push('Photon: dirección no encontrada');
    }
  } catch (error) {
    errors.push(`Photon: ${error.message}`);
  }

  console.error('Geocoding providers failed:', errors.join(' | '));
  const notFound = errors.every(e => e.toLowerCase().includes('no encontrada'));
  return res.status(notFound ? 404 : 502).json({
    error: notFound
      ? `No se encontró la dirección: ${q}. Prueba agregando distrito, ciudad y Perú.`
      : 'Los servicios de búsqueda de direcciones no están disponibles temporalmente. Intenta nuevamente en unos minutos.'
  });
});

app.post('/api/route-table', async (req, res) => {
  const coords = req.body?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2 || coords.length > 41 ||
      coords.some(p => !Number.isFinite(Number(p.lon)) || !Number.isFinite(Number(p.lat)))) {
    return res.status(400).json({ error: 'Coordenadas inválidas o demasiados puntos (máximo 40 entregas más el inicio).' });
  }
  try {
    const joined = coords.map(p => `${Number(p.lon)},${Number(p.lat)}`).join(';');
    const response = await fetch(`https://router.project-osrm.org/table/v1/driving/${joined}?annotations=distance,duration`, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) return res.status(502).json({ error: 'El servicio de distancias no respondió. Intenta con menos destinos.' });
    const data = await response.json();
    if (data.code !== 'Ok' || !data.distances) return res.status(502).json({ error: 'No se pudo calcular la matriz de distancias viales.' });
    return res.json({ distances: data.distances });
  } catch (error) {
    console.error('Route table error:', error.message);
    return res.status(502).json({ error: 'Error consultando el servicio de distancias. Intenta nuevamente.' });
  }
});
app.post('/api/route', async (req, res) => {
  const coords = req.body?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2 || coords.length > 41 ||
      coords.some(p => !Number.isFinite(Number(p.lon)) || !Number.isFinite(Number(p.lat)))) {
    return res.status(400).json({ error: 'Coordenadas inválidas para trazar la ruta.' });
  }
  try {
    const joined = coords.map(p => `${Number(p.lon)},${Number(p.lat)}`).join(';');
    const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${joined}?overview=full&geometries=geojson&steps=false`, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) return res.status(502).json({ error: 'El servicio de trazado no respondió.' });
    const data = await response.json();
    if (data.code !== 'Ok' || !data.routes?.length) return res.status(502).json({ error: 'No existe un recorrido vial continuo entre esos puntos.' });
    return res.json(data);
  } catch (error) {
    console.error('Route geometry error:', error.message);
    return res.status(502).json({ error: 'Error consultando el trazado vial. Intenta nuevamente.' });
  }
});

app.use(express.static(path.join(__dirname)));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
const port = process.env.PORT || 3000;
initDb().then(() => app.listen(port, () => console.log(`RutaMoto listening on ${port}`)))
  .catch(err => { console.error('Database initialization failed:', err); process.exit(1); });
