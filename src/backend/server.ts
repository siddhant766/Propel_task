import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { db } from './db/schema.js';
import { LocalizationEngine } from './localization/LocalizationEngine.js';
import { TicketManager } from './ticketing/TicketManager.js';
import { IngestionEngine } from './ingestion/IngestionEngine.js';
import { FaultSimulator } from './simulator/FaultSimulator.js';
import { createApiRouter } from './api/routes.js';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Initialize Core Engines
const localizationEngine = new LocalizationEngine(db);
const ticketManager = new TicketManager(db);

let broadcastFn: (() => void) | null = null;

const ingestionEngine = new IngestionEngine(
  db,
  localizationEngine,
  ticketManager,
  () => {
    if (broadcastFn) broadcastFn();
  }
);

const simulator = new FaultSimulator(db, ingestionEngine);

const { router: apiRouter, broadcastState } = createApiRouter(
  localizationEngine,
  ticketManager,
  ingestionEngine,
  simulator,
  wss
);

broadcastFn = broadcastState;

app.use('/api', apiRouter);
app.use('/', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path === '/scheduled-outages' || req.path === '/ws') {
    return next();
  }
  // Serve static assets from frontend build if available
  const distPath = path.join(__dirname, '../../dist/frontend');
  express.static(distPath)(req, res, () => {
    res.sendFile(path.join(distPath, 'index.html'), (err) => {
      if (err) {
        res.status(200).send('KSPDB Backend Operational. Frontend building...');
      }
    });
  });
});

wss.on('connection', (ws) => {
  // Send initial state on connect
  ws.send(JSON.stringify({
    type: 'INITIAL_STATE',
    tickets: Array.from(db.tickets.values()),
    deviceStates: Array.from(db.deviceStates.values()),
    telemetryLogs: db.telemetryLogs.slice(0, 50)
  }));
});

server.listen(PORT, () => {
  console.log(`⚡ KSPDB Outage Detection & Localization Server running on http://localhost:${PORT}`);
});
