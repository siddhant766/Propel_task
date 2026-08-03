import { generateSyntheticNetwork } from './seeder.js';
import {
  Substation,
  Feeder,
  DistributionTransformer,
  Pole,
  TelemetryEvent,
  FaultTicket,
  ScheduledOutage,
  DeviceState
} from '../../shared/types.js';

export class Database {
  public substations: Map<string, Substation> = new Map();
  public feeders: Map<string, Feeder> = new Map();
  public transformers: Map<string, DistributionTransformer> = new Map();
  public poles: Map<string, Pole> = new Map();
  public poleByDeviceId: Map<string, Pole> = new Map();
  
  // Real-time device states
  public deviceStates: Map<string, DeviceState> = new Map();

  // Active & historical tickets
  public tickets: Map<string, FaultTicket> = new Map();

  // Telemetry event log
  public telemetryLogs: TelemetryEvent[] = [];

  // Scheduled outages
  public scheduledOutages: ScheduledOutage[] = [];

  constructor() {
    this.seed();
  }

  public seed() {
    const data = generateSyntheticNetwork();

    this.substations.clear();
    data.substations.forEach(s => this.substations.set(s.substation_id, s));

    this.feeders.clear();
    data.feeders.forEach(f => this.feeders.set(f.feeder_id, f));

    this.transformers.clear();
    data.transformers.forEach(t => this.transformers.set(t.dt_id, t));

    this.poles.clear();
    this.poleByDeviceId.clear();
    this.deviceStates.clear();

    const nowIso = new Date().toISOString();

    data.poles.forEach(p => {
      this.poles.set(p.pole_id, p);
      if (p.device_id) {
        this.poleByDeviceId.set(p.device_id, p);
        this.deviceStates.set(p.device_id, {
          device_id: p.device_id,
          pole_id: p.pole_id,
          energized: true,
          last_seen_ts: nowIso,
          last_seq: 100,
          fw: '1.4.2',
          battery_mv: 3600,
          rssi: -75,
          status: 'online'
        });
      }
    });

    this.scheduledOutages = data.scheduledOutages;
    this.tickets.clear();
    this.telemetryLogs = [];
  }

  public getPole(poleId: string): Pole | undefined {
    return this.poles.get(poleId);
  }

  public getPoleByDevice(deviceId: string): Pole | undefined {
    return this.poleByDeviceId.get(deviceId);
  }

  public getTransformer(dtId: string): DistributionTransformer | undefined {
    return this.transformers.get(dtId);
  }

  public getPolesForDt(dtId: string): Pole[] {
    return Array.from(this.poles.values()).filter(p => p.dt_id === dtId);
  }

  public getPolesForFeeder(feederId: string): Pole[] {
    return Array.from(this.poles.values()).filter(p => p.feeder_id === feederId);
  }
}

export const db = new Database();
