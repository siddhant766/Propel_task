import { Database } from '../db/schema.js';
import { TelemetryEvent, Pole } from '../../shared/types.js';
import { IngestionEngine } from '../ingestion/IngestionEngine.js';

export class FaultSimulator {
  private activeSimulatedFaults = new Map<string, { type: string; poleIds: string[] }>();

  constructor(
    private db: Database,
    private ingestionEngine: IngestionEngine
  ) {}

  public injectSpanFault(targetPoleId?: string, simulatePacketLoss = false): { ticketId: string; affectedPoleCount: number } {
    let pole: Pole | undefined;

    if (targetPoleId) {
      pole = this.db.getPole(targetPoleId);
    } else {
      const candidatePoles = Array.from(this.db.poles.values()).filter(p => p.device_id);
      pole = candidatePoles[Math.floor(Math.random() * candidatePoles.length)];
    }

    if (!pole) throw new Error('Target pole not found');

    const dtPoles = this.db.getPolesForDt(pole.dt_id);
    const startIndex = dtPoles.findIndex(p => p.pole_id === pole!.pole_id);
    const affectedPoles = dtPoles.slice(startIndex >= 0 ? startIndex : 0);

    const nowIso = new Date().toISOString();
    const events: TelemetryEvent[] = [];

    affectedPoles.forEach((p, idx) => {
      if (!p.device_id) return;
      const deviceSt = this.db.deviceStates.get(p.device_id);
      const isFw12 = deviceSt?.fw.startsWith('1.2');

      if (isFw12) return;

      // Always send for the target break pole (idx === 0) so the boundary is exact,
      // and apply 30% packet loss to downstream poles if simulatePacketLoss is true
      if (idx > 0 && simulatePacketLoss && Math.random() < 0.30) {
        return;
      }

      const seq = (deviceSt?.last_seq || 100) + 1;
      events.push({
        device_id: p.device_id,
        pole_id: p.pole_id,
        event: 'power_lost',
        energized: false,
        ts: nowIso,
        seq: seq,
        battery_mv: 3350,
        rssi: -88,
        fw: deviceSt?.fw || '1.4.2'
      });
    });

    this.ingestionEngine.ingest(events);
    this.activeSimulatedFaults.set(`SPAN-${pole.pole_id}`, { type: 'span', poleIds: affectedPoles.map(p => p.pole_id) });

    return {
      ticketId: `TKT-${pole.pole_id}`,
      affectedPoleCount: affectedPoles.length
    };
  }

  public injectDtFault(targetDtId?: string, simulatePacketLoss = false): { dtId: string; affectedPoleCount: number } {
    let dtId = targetDtId;
    if (!dtId) {
      const dtList = Array.from(this.db.transformers.keys());
      dtId = dtList[Math.floor(Math.random() * dtList.length)];
    }

    const dtPoles = this.db.getPolesForDt(dtId);
    const nowIso = new Date().toISOString();
    const events: TelemetryEvent[] = [];

    dtPoles.forEach(p => {
      if (!p.device_id) return;
      if (simulatePacketLoss && Math.random() < 0.30) return;

      const deviceSt = this.db.deviceStates.get(p.device_id);
      const seq = (deviceSt?.last_seq || 100) + 1;

      events.push({
        device_id: p.device_id,
        pole_id: p.pole_id,
        event: 'power_lost',
        energized: false,
        ts: nowIso,
        seq: seq,
        battery_mv: 3280,
        rssi: -90,
        fw: deviceSt?.fw || '1.4.2'
      });
    });

    this.ingestionEngine.ingest(events);
    this.activeSimulatedFaults.set(`DT-${dtId}`, { type: 'dt', poleIds: dtPoles.map(p => p.pole_id) });

    return {
      dtId,
      affectedPoleCount: dtPoles.length
    };
  }

  public injectFeederFault(targetFeederId?: string, simulatePacketLoss = false): { feederId: string; affectedPoleCount: number } {
    let feederId = targetFeederId;
    if (!feederId) {
      const feederList = Array.from(this.db.feeders.keys());
      feederId = feederList[Math.floor(Math.random() * feederList.length)];
    }

    const feederPoles = this.db.getPolesForFeeder(feederId);
    const nowIso = new Date().toISOString();
    const events: TelemetryEvent[] = [];

    feederPoles.forEach(p => {
      if (!p.device_id) return;
      if (simulatePacketLoss && Math.random() < 0.25) return;

      const deviceSt = this.db.deviceStates.get(p.device_id);
      const seq = (deviceSt?.last_seq || 100) + 1;

      events.push({
        device_id: p.device_id,
        pole_id: p.pole_id,
        event: 'power_lost',
        energized: false,
        ts: nowIso,
        seq: seq,
        battery_mv: 3310,
        rssi: -92,
        fw: deviceSt?.fw || '1.4.2'
      });
    });

    this.ingestionEngine.ingest(events);
    this.activeSimulatedFaults.set(`FEEDER-${feederId}`, { type: 'feeder', poleIds: feederPoles.map(p => p.pole_id) });

    return {
      feederId,
      affectedPoleCount: feederPoles.length
    };
  }

  public injectSensorFailure(): { poleId: string; deviceId: string } {
    const reportingPoles = Array.from(this.db.poles.values()).filter(p => p.device_id);
    const randomPole = reportingPoles[Math.floor(Math.random() * reportingPoles.length)];

    const nowIso = new Date().toISOString();
    const st = this.db.deviceStates.get(randomPole.device_id!)!;

    const event: TelemetryEvent = {
      device_id: randomPole.device_id!,
      pole_id: randomPole.pole_id,
      event: 'power_lost',
      energized: false,
      ts: nowIso,
      seq: st.last_seq + 1,
      battery_mv: 3100,
      rssi: -99,
      fw: st.fw
    };

    this.ingestionEngine.ingest(event);
    return { poleId: randomPole.pole_id, deviceId: randomPole.device_id! };
  }

  public repairFault(ticketId: string): { restoredPolesCount: number } {
    const ticket = this.db.tickets.get(ticketId);
    if (!ticket) throw new Error('Ticket not found');

    const nowIso = new Date().toISOString();
    const events: TelemetryEvent[] = [];

    ticket.affected_pole_ids.forEach(poleId => {
      const pole = this.db.getPole(poleId);
      if (pole && pole.device_id) {
        const st = this.db.deviceStates.get(pole.device_id);
        const seq = (st?.last_seq || 100) + 1;

        events.push({
          device_id: pole.device_id,
          pole_id: pole.pole_id,
          event: 'power_restored',
          energized: true,
          ts: nowIso,
          seq: seq,
          battery_mv: 3600,
          rssi: -74,
          fw: st?.fw || '1.4.2'
        });
      }
    });

    this.ingestionEngine.ingest(events);
    return { restoredPolesCount: events.length };
  }

  public resetToCleanState() {
    this.db.seed();
  }
}
