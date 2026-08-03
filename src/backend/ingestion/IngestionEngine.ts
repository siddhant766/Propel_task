import { Database } from '../db/schema.js';
import { TelemetryEvent, DeviceState } from '../../shared/types.js';
import { LocalizationEngine } from '../localization/LocalizationEngine.js';
import { TicketManager } from '../ticketing/TicketManager.js';

export class IngestionEngine {
  private eventBuffer: TelemetryEvent[] = [];
  private lastSilenceCheck: number = Date.now();

  constructor(
    private db: Database,
    private localizationEngine: LocalizationEngine,
    private ticketManager: TicketManager,
    private onStateChange?: () => void
  ) {
    // Start background silence detector for FW 1.2 devices
    setInterval(() => this.checkDeviceSilence(), 30000);
  }

  /**
   * Ingest a batch or single telemetry event from HTTPS / WebSocket / Simulator
   */
  public ingest(events: TelemetryEvent | TelemetryEvent[]): { ingested: number; skipped: number } {
    const eventList = Array.isArray(events) ? events : [events];
    let ingested = 0;
    let skipped = 0;

    for (const evt of eventList) {
      if (this.processSingleEvent(evt)) {
        ingested++;
      } else {
        skipped++;
      }
    }

    if (ingested > 0) {
      // Re-evaluate faults and auto-verify tickets after ingesting new telemetry
      const activeTickets = this.localizationEngine.evaluateFaults();
      this.ticketManager.syncTickets(activeTickets);
      if (this.onStateChange) this.onStateChange();
    }

    return { ingested, skipped };
  }

  private processSingleEvent(evt: TelemetryEvent): boolean {
    const pole = this.db.getPoleByDevice(evt.device_id) || this.db.getPole(evt.pole_id);
    if (!pole) return false; // Unknown pole/device

    const currentState = this.db.deviceStates.get(evt.device_id);

    // 1. Deduplication via seq number
    if (currentState && evt.event !== 'boot') {
      if (evt.seq <= currentState.last_seq && evt.seq > currentState.last_seq - 100) {
        return false; // Skip duplicate / stale out-of-order sequence packet
      }
    }

    // 2. Log event
    this.db.telemetryLogs.unshift(evt);
    if (this.db.telemetryLogs.length > 500) {
      this.db.telemetryLogs.pop();
    }

    // 3. Update device state
    const newState: DeviceState = {
      device_id: evt.device_id,
      pole_id: pole.pole_id,
      energized: evt.energized,
      last_seen_ts: evt.ts,
      last_seq: evt.seq,
      fw: evt.fw,
      battery_mv: evt.battery_mv,
      rssi: evt.rssi,
      status: evt.energized ? 'online' : 'dark'
    };

    this.db.deviceStates.set(evt.device_id, newState);
    return true;
  }

  /**
   * Firmware 1.2 Silence Detector:
   * FW 1.2 devices (~8% fleet) don't send 'power_lost'. They simply stop sending heartbeats.
   * If silence > 18 minutes (1080s) and FW is 1.2.x, mark energized = false.
   */
  private checkDeviceSilence() {
    const now = new Date().getTime();

    for (const [deviceId, st] of this.db.deviceStates.entries()) {
      if (st.fw.startsWith('1.2') && st.energized) {
        const lastSeen = new Date(st.last_seen_ts).getTime();
        const silenceMs = now - lastSeen;

        // 18 minutes silence threshold
        if (silenceMs > 18 * 60 * 1000) {
          st.energized = false;
          st.status = 'dark';
          this.db.deviceStates.set(deviceId, st);

          // Re-evaluate localization
          const activeTickets = this.localizationEngine.evaluateFaults();
          this.ticketManager.syncTickets(activeTickets);
          if (this.onStateChange) this.onStateChange();
        }
      }
    }
  }
}
