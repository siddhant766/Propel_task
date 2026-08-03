import { Router } from 'express';
import { db } from '../db/schema.js';
import { LocalizationEngine } from '../localization/LocalizationEngine.js';
import { TicketManager } from '../ticketing/TicketManager.js';
import { IngestionEngine } from '../ingestion/IngestionEngine.js';
import { FaultSimulator } from '../simulator/FaultSimulator.js';
import { WebSocketServer, WebSocket } from 'ws';

export function createApiRouter(
  localizationEngine: LocalizationEngine,
  ticketManager: TicketManager,
  ingestionEngine: IngestionEngine,
  simulator: FaultSimulator,
  wss: WebSocketServer
) {
  const router = Router();

  const broadcastState = () => {
    const payload = JSON.stringify({
      type: 'STATE_UPDATE',
      tickets: Array.from(db.tickets.values()),
      deviceStates: Array.from(db.deviceStates.values()),
      telemetryLogs: db.telemetryLogs.slice(0, 50)
    });

    wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  };

  // 1. Network Topology APIs
  router.get('/network/summary', (req, res) => {
    const totalPoles = db.poles.size;
    const totalDts = db.transformers.size;
    const totalFeeders = db.feeders.size;
    const fittedPoles = Array.from(db.poles.values()).filter(p => p.device_id).length;
    const missingTopPoles = Array.from(db.poles.values()).filter(p => p.seq_on_line === null).length;

    const darkDeviceCount = Array.from(db.deviceStates.values()).filter(d => !d.energized).length;
    const activeTicketsCount = Array.from(db.tickets.values()).filter(t => t.status !== 'closed').length;

    res.json({
      substationsCount: db.substations.size,
      feedersCount: totalFeeders,
      dtCount: totalDts,
      polesCount: totalPoles,
      fittedDevicesCount: fittedPoles,
      missingTopologyPolesCount: missingTopPoles,
      missingTopologyPercentage: Math.round((missingTopPoles / totalPoles) * 100),
      darkDeviceCount,
      activeTicketsCount
    });
  });

  router.get('/network/poles', (req, res) => {
    const polesList = Array.from(db.poles.values()).map(pole => {
      const deviceState = pole.device_id ? db.deviceStates.get(pole.device_id) : undefined;
      return {
        ...pole,
        energized: deviceState ? deviceState.energized : true,
        deviceStatus: deviceState ? deviceState.status : 'no_device'
      };
    });
    res.json(polesList);
  });

  router.get('/network/transformers', (req, res) => {
    res.json(Array.from(db.transformers.values()));
  });

  router.get('/network/feeders', (req, res) => {
    res.json(Array.from(db.feeders.values()));
  });

  // 2. Ingestion Endpoint
  router.post('/telemetry/ingest', (req, res) => {
    const payload = req.body;
    const result = ingestionEngine.ingest(payload);
    broadcastState();
    res.json({ status: 'ok', ...result });
  });

  router.get('/telemetry/logs', (req, res) => {
    res.json(db.telemetryLogs.slice(0, 100));
  });

  // 3. Tickets APIs
  router.get('/tickets', (req, res) => {
    res.json(Array.from(db.tickets.values()));
  });

  router.patch('/tickets/:id/status', (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    const result = ticketManager.updateTicketStatus(id, status);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    broadcastState();
    res.json(db.tickets.get(id));
  });

  // 4. Scheduled Outage Mock Endpoint (Spec §4)
  router.get('/scheduled-outages', (req, res) => {
    res.json(db.scheduledOutages);
  });

  // 5. Simulator Endpoints
  router.post('/simulator/inject-span-fault', (req, res) => {
    const { targetPoleId } = req.body || {};
    try {
      const result = simulator.injectSpanFault(targetPoleId);
      broadcastState();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/simulator/inject-dt-fault', (req, res) => {
    const { targetDtId } = req.body || {};
    try {
      const result = simulator.injectDtFault(targetDtId);
      broadcastState();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/simulator/inject-feeder-fault', (req, res) => {
    const { targetFeederId } = req.body || {};
    try {
      const result = simulator.injectFeederFault(targetFeederId);
      broadcastState();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/simulator/inject-sensor-failure', (req, res) => {
    try {
      const result = simulator.injectSensorFailure();
      broadcastState();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/simulator/repair-fault', (req, res) => {
    const { ticketId } = req.body || {};
    try {
      const result = simulator.repairFault(ticketId);
      broadcastState();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/simulator/reset', (req, res) => {
    simulator.resetToCleanState();
    broadcastState();
    res.json({ success: true, message: 'System reset to clean state' });
  });

  return { router, broadcastState };
}
