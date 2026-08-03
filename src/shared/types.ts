export interface Pole {
  pole_id: string;
  lat: number;
  lon: number;
  feeder_id: string;
  dt_id: string;
  seq_on_line?: number | null;
  parent_pole_id?: string | null;
  pole_type: string;
  ward: string;
  pincode?: string | null;
  device_id?: string | null;
}

export interface DistributionTransformer {
  dt_id: string;
  feeder_id: string;
  lat: number;
  lon: number;
  capacity_kva: number;
  households_served: number;
}

export interface Feeder {
  feeder_id: string;
  substation_id: string;
  name: string;
}

export interface Substation {
  substation_id: string;
  name: string;
  lat: number;
  lon: number;
}

export type TelemetryEventType = 'heartbeat' | 'power_lost' | 'power_restored' | 'boot';

export interface TelemetryEvent {
  device_id: string;
  pole_id: string;
  event: TelemetryEventType;
  energized: boolean;
  ts: string;
  seq: number;
  battery_mv: number;
  rssi: number;
  fw: string;
}

export type FaultType = 'span_fault' | 'dt_fault' | 'feeder_fault' | 'sensor_anomaly';
export type TicketStatus = 'detected' | 'acknowledged' | 'crew_assigned' | 'resolved' | 'verified' | 'closed';

export interface DispatchBrief {
  summary: string;
  suggested_action: string;
  required_materials: string[];
  safety_warnings: string[];
  estimated_repair_time_mins: number;
}

export interface FaultTicket {
  ticket_id: string;
  fault_type: FaultType;
  feeder_id: string;
  dt_id: string;
  upstream_pole_id: string | null;
  downstream_pole_id: string | null;
  span_name: string;
  lat: number;
  lon: number;
  pincode: string;
  affected_poles_count: number;
  affected_households_count: number;
  confidence_score: number;
  confidence_reasons: string[];
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  verified_at: string | null;
  ai_brief: DispatchBrief | null;
  affected_pole_ids: string[];
  has_missing_topology: boolean;
}

export interface ScheduledOutage {
  id: string;
  scope: 'feeder' | 'dt';
  target_id: string;
  start: string;
  end: string;
  reason: string;
}

export interface DeviceState {
  device_id: string;
  pole_id: string;
  energized: boolean;
  last_seen_ts: string;
  last_seq: number;
  fw: string;
  battery_mv: number;
  rssi: number;
  status: 'online' | 'dark' | 'offline_sensor_fault' | 'unresponsive';
}
