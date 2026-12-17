import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, close } from './db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
let notes;
try {
  notes = await connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/alarm_kimi_main');
} catch {
  console.error('MongoDB unavailable; the browser app still works, but the optional notes API is unavailable.');
}
app.get('/api/health', (_req, res) => res.status(notes ? 200 : 503).json({ database: notes ? 'connected' : 'unavailable' }));
// Optional local-only example API. It does not synchronize browser data.
app.get('/api/notes', async (_req, res, next) => {
  if (!notes) return res.status(503).json({ error: 'Database unavailable' });
  try { res.json(await notes.find({}, { projection: { text: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(100).toArray()); } catch (err) { next(err); }
});
app.post('/api/notes', async (req, res, next) => {
  if (!notes) return res.status(503).json({ error: 'Database unavailable' });
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 1000) return res.status(400).json({ error: 'Text must be 1–1000 characters' });
  try { const note = { text, createdAt: new Date() }; await notes.insertOne(note); res.status(201).json(note); } catch (err) { next(err); }
});
// Only public assets, not source/configuration or hidden files.
app.use((req, res, next) => {
  if (req.path === '/') return res.sendFile(path.join(root, 'index.html'));
  if (!/^\/[a-zA-Z0-9_-]+\.(html|css|js|mp3|png|jpg|svg|ico)$/.test(req.path) || req.path.includes('..')) return res.sendStatus(404);
  return res.sendFile(path.join(root, req.path));
});
app.use((err, _req, res, _next) => { console.error('Request failed:', err.name); res.status(err.status === 400 ? 400 : 500).json({ error: 'Request failed' }); });
const server = app.listen(Number(process.env.PORT) || 3000, process.env.HOST || '127.0.0.1', () => console.log('Web server listening'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await close(); process.exit(0); }));
