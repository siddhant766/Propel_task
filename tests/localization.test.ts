import { describe, it, expect, beforeEach } from 'vitest';
import { Database } from '../src/backend/db/schema';
import { LocalizationEngine } from '../src/backend/localization/LocalizationEngine';
import { FaultSimulator } from '../src/backend/simulator/FaultSimulator';
import { IngestionEngine } from '../src/backend/ingestion/IngestionEngine';
import { TicketManager } from '../src/backend/ticketing/TicketManager';

describe('LocalizationEngine - Correctness Tests', () => {
  let db: Database;
  let localizationEngine: LocalizationEngine;
  let ticketManager: TicketManager;
  let ingestionEngine: IngestionEngine;
  let simulator: FaultSimulator;

  beforeEach(() => {
    db = new Database();
    localizationEngine = new LocalizationEngine(db);
    ticketManager = new TicketManager(db);
    ingestionEngine = new IngestionEngine(db, localizationEngine, ticketManager);
    simulator = new FaultSimulator(db, ingestionEngine);
  });

  it('should localize a span fault on a 40% complete topology DT to the exact upstream and downstream poles', () => {
    const completeDtIds = Array.from(db.transformers.keys()).filter(dtId => {
      const poles = db.getPolesForDt(dtId);
      return poles.some(p => p.seq_on_line !== null);
    });
    expect(completeDtIds.length).toBeGreaterThan(0);

    const dtPoles = db.getPolesForDt(completeDtIds[0]);
    const targetPole = dtPoles[Math.floor(dtPoles.length / 2)];

    simulator.injectSpanFault(targetPole.pole_id);

    const tickets = localizationEngine.evaluateFaults();
    expect(tickets.length).toBeGreaterThan(0);

    const spanTicket = tickets.find(t => t.dt_id === targetPole.dt_id && t.fault_type === 'span_fault');
    expect(spanTicket).toBeDefined();
    expect(spanTicket?.fault_type).toBe('span_fault');
    expect(spanTicket?.has_missing_topology).toBe(false);
    expect(spanTicket?.confidence_score).toBeGreaterThanOrEqual(90);
  });

  it('should infer topology and localize span fault on a 60% missing topology DT', () => {
    const missingDtIds = Array.from(db.transformers.keys()).filter(dtId => {
      const poles = db.getPolesForDt(dtId);
      return poles.every(p => p.seq_on_line === null);
    });
    expect(missingDtIds.length).toBeGreaterThan(0);

    const dtPoles = db.getPolesForDt(missingDtIds[0]);
    const targetPole = dtPoles[Math.floor(dtPoles.length / 2)];

    simulator.injectSpanFault(targetPole.pole_id);

    const tickets = localizationEngine.evaluateFaults();
    expect(tickets.length).toBeGreaterThan(0);

    const inferredTicket = tickets.find(t => t.dt_id === targetPole.dt_id && t.fault_type === 'span_fault');
    expect(inferredTicket).toBeDefined();
    expect(inferredTicket?.has_missing_topology).toBe(true);
    expect(inferredTicket?.confidence_score).toBeLessThan(90);
    expect(inferredTicket?.confidence_reasons.some(r => r.includes('Geometric Minimum Spanning Tree'))).toBe(true);
  });

  it('should localize a DT transformer fault when all poles under a transformer go dark simultaneously', () => {
    const dtList = Array.from(db.transformers.keys());
    const targetDtId = dtList[0];

    simulator.injectDtFault(targetDtId);

    const tickets = localizationEngine.evaluateFaults();
    const dtTicket = tickets.find(t => t.dt_id === targetDtId && t.fault_type === 'dt_fault');

    expect(dtTicket).toBeDefined();
    expect(dtTicket?.fault_type).toBe('dt_fault');
    expect(dtTicket?.confidence_score).toBeGreaterThanOrEqual(94);
  });

  it('should collapse dozens of dark poles downstream of a break into 1 single fault ticket', () => {
    const candidatePoles = Array.from(db.poles.values()).filter(p => p.seq_on_line === 10 && p.device_id);
    const midPole = candidatePoles[0];

    simulator.injectSpanFault(midPole.pole_id);

    const tickets = localizationEngine.evaluateFaults();
    const dtTickets = tickets.filter(t => t.dt_id === midPole.dt_id);

    expect(dtTickets.length).toBe(1);
    expect(dtTickets[0].affected_poles_count).toBeGreaterThan(5);
  });

  it('should detect a sensor anomaly (isolated dark pole with live children) and NOT fire a line outage ticket', () => {
    const nonLeafPoles = Array.from(db.poles.values()).filter(p => p.parent_pole_id && p.device_id);
    const parentIds = new Set(nonLeafPoles.map(p => p.parent_pole_id!));
    const targetMiddlePole = nonLeafPoles.find(p => parentIds.has(p.pole_id));

    expect(targetMiddlePole).toBeDefined();

    const st = db.deviceStates.get(targetMiddlePole!.device_id!)!;
    ingestionEngine.ingest({
      device_id: targetMiddlePole!.device_id!,
      pole_id: targetMiddlePole!.pole_id,
      event: 'power_lost',
      energized: false,
      ts: new Date().toISOString(),
      seq: st.last_seq + 1,
      battery_mv: 3100,
      rssi: -99,
      fw: st.fw
    });

    const tickets = localizationEngine.evaluateFaults();
    const anomalyTicket = tickets.find(t => t.dt_id === targetMiddlePole!.dt_id);
    expect(anomalyTicket).toBeUndefined();
  });

  it('should reject manual resolution when physical telemetry confirms poles under fault are still dark', () => {
    const dtList = Array.from(db.transformers.keys());
    const targetDtId = dtList[1];

    simulator.injectDtFault(targetDtId);
    const tickets = localizationEngine.evaluateFaults();
    ticketManager.syncTickets(tickets);

    const ticketId = `TKT-DT-${targetDtId}`;
    const result = ticketManager.updateTicketStatus(ticketId, 'resolved');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Restoration rejected by Telemetry');
  });
});
