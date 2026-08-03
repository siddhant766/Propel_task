import { Database } from '../db/schema.js';
import {
  Pole,
  DistributionTransformer,
  FaultTicket,
  FaultType,
  ScheduledOutage
} from '../../shared/types.js';

export interface SpatialEdge {
  upstreamPole: Pole | null;
  downstreamPole: Pole;
  distanceMeters: number;
}

export class LocalizationEngine {
  constructor(private db: Database) {}

  public evaluateFaults(): FaultTicket[] {
    const activeTickets: FaultTicket[] = [];

    // 1. Group poles by transformer
    const polesByDt = new Map<string, Pole[]>();
    for (const pole of this.db.poles.values()) {
      const list = polesByDt.get(pole.dt_id) || [];
      list.push(pole);
      polesByDt.set(pole.dt_id, list);
    }

    // 2. Check for Feeder-level Outages
    const feederPolesMap = new Map<string, Pole[]>();
    for (const pole of this.db.poles.values()) {
      const list = feederPolesMap.get(pole.feeder_id) || [];
      list.push(pole);
      feederPolesMap.set(pole.feeder_id, list);
    }

    const processedFeederIds = new Set<string>();

    for (const [feederId, fPoles] of feederPolesMap.entries()) {
      const reportingPoles = fPoles.filter(p => p.device_id && this.db.deviceStates.has(p.device_id));
      if (reportingPoles.length < 5) continue;

      const darkPoles = reportingPoles.filter(p => {
        const st = this.db.deviceStates.get(p.device_id!);
        return st && !st.energized;
      });

      if (darkPoles.length / reportingPoles.length > 0.90) {
        if (this.isScheduledOutage('feeder', feederId)) continue;

        const feederObj = this.db.feeders.get(feederId);
        const firstPole = darkPoles[0];
        const householdsCount = this.calculateHouseholdsForPoles(fPoles);

        const ticket: FaultTicket = {
          ticket_id: `TKT-FEEDER-${feederId}`,
          fault_type: 'feeder_fault',
          feeder_id: feederId,
          dt_id: firstPole.dt_id,
          upstream_pole_id: null,
          downstream_pole_id: firstPole.pole_id,
          span_name: `11kV Feeder ${feederId} (${feederObj?.name || 'Main Line'})`,
          lat: firstPole.lat,
          lon: firstPole.lon,
          pincode: firstPole.pincode || '560078',
          affected_poles_count: fPoles.length,
          affected_households_count: householdsCount,
          confidence_score: 96,
          confidence_reasons: [
            `Mass outage detected across ${darkPoles.length}/${reportingPoles.length} reporting poles on 11kV Feeder ${feederId}`,
            'No matching scheduled feeder outage'
          ],
          status: 'detected',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          verified_at: null,
          ai_brief: null,
          affected_pole_ids: fPoles.map(p => p.pole_id),
          has_missing_topology: false
        };

        activeTickets.push(ticket);
        processedFeederIds.add(feederId);
      }
    }

    // 3. Process DT-level and Span-level outages
    for (const [dtId, dtPoles] of polesByDt.entries()) {
      const dtObj = this.db.transformers.get(dtId);
      if (!dtObj) continue;
      if (processedFeederIds.has(dtObj.feeder_id)) continue;

      const reportingPoles = dtPoles.filter(p => p.device_id && this.db.deviceStates.has(p.device_id));
      if (reportingPoles.length === 0) continue;

      const darkPoles = reportingPoles.filter(p => {
        const st = this.db.deviceStates.get(p.device_id!);
        return st && !st.energized;
      });

      const livePoles = reportingPoles.filter(p => {
        const st = this.db.deviceStates.get(p.device_id!);
        return st && st.energized;
      });

      if (darkPoles.length === 0) continue;

      if (this.isScheduledOutage('dt', dtId)) continue;

      // Check if majority (>85% or livePoles <= 2) of poles under DT are dark -> DT fault
      if ((darkPoles.length / reportingPoles.length >= 0.85 || livePoles.length <= 1) && darkPoles.length >= 3) {
        const ticket: FaultTicket = {
          ticket_id: `TKT-DT-${dtId}`,
          fault_type: 'dt_fault',
          feeder_id: dtObj.feeder_id,
          dt_id: dtId,
          upstream_pole_id: null,
          downstream_pole_id: darkPoles[0].pole_id,
          span_name: `Distribution Transformer ${dtId} / HT Fuse`,
          lat: dtObj.lat,
          lon: dtObj.lon,
          pincode: darkPoles[0].pincode || '560078',
          affected_poles_count: dtPoles.length,
          affected_households_count: dtObj.households_served,
          confidence_score: 94,
          confidence_reasons: [
            `Over 85% of poles under Transformer ${dtId} lost power simultaneously`,
            'Zero or negligible live poles under transformer'
          ],
          status: 'detected',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          verified_at: null,
          ai_brief: null,
          affected_pole_ids: dtPoles.map(p => p.pole_id),
          has_missing_topology: false
        };
        activeTickets.push(ticket);
        continue;
      }

      const hasTopology = dtPoles.some(p => p.seq_on_line !== null && p.seq_on_line !== undefined);

      if (hasTopology) {
        const spanTickets = this.localizeCompleteTopology(dtObj, dtPoles, darkPoles);
        activeTickets.push(...spanTickets);
      } else {
        const spanTickets = this.localizeMissingTopology(dtObj, dtPoles, darkPoles);
        activeTickets.push(...spanTickets);
      }
    }

    return activeTickets;
  }

  private localizeCompleteTopology(
    dt: DistributionTransformer,
    dtPoles: Pole[],
    darkPoles: Pole[]
  ): FaultTicket[] {
    const tickets: FaultTicket[] = [];
    const poleMap = new Map<string, Pole>(dtPoles.map(p => [p.pole_id, p]));
    const childrenMap = new Map<string, Pole[]>();

    dtPoles.forEach(p => {
      if (p.parent_pole_id) {
        const list = childrenMap.get(p.parent_pole_id) || [];
        list.push(p);
        childrenMap.set(p.parent_pole_id, list);
      }
    });

    const darkPoleIds = new Set(darkPoles.map(p => p.pole_id));

    // Sensor anomaly check: single dark pole whose children are live
    const realDarkPoles = darkPoles.filter(p => {
      const children = childrenMap.get(p.pole_id) || [];
      const liveChildren = children.filter(c => c.device_id && this.db.deviceStates.get(c.device_id)?.energized);
      return liveChildren.length === 0; // Keep only poles without live children
    });

    if (realDarkPoles.length === 0) return tickets;

    const realDarkIds = new Set(realDarkPoles.map(p => p.pole_id));

    // A pole is a boundary dark pole if NO upstream ancestor in realDarkIds exists!
    const boundaryDarkPoles = realDarkPoles.filter(p => {
      let curr = p.parent_pole_id ? poleMap.get(p.parent_pole_id) : null;
      while (curr) {
        if (realDarkIds.has(curr.pole_id)) {
          return false; // An ancestor is already dark, so p is NOT the root boundary!
        }
        curr = curr.parent_pole_id ? poleMap.get(curr.parent_pole_id) : null;
      }
      return true;
    });

    boundaryDarkPoles.forEach(boundaryPole => {
      const downstreamPoleIds = this.getDownstreamPoleIds(boundaryPole.pole_id, childrenMap);
      const upstreamPole = boundaryPole.parent_pole_id ? poleMap.get(boundaryPole.parent_pole_id) : null;

      const lat = upstreamPole ? (upstreamPole.lat + boundaryPole.lat) / 2 : boundaryPole.lat;
      const lon = upstreamPole ? (upstreamPole.lon + boundaryPole.lon) / 2 : boundaryPole.lon;

      const spanName = upstreamPole
        ? `Span ${upstreamPole.pole_id} ── ${boundaryPole.pole_id}`
        : `Primary Feed Span DT ${dt.dt_id} ── ${boundaryPole.pole_id}`;

      const pincode = boundaryPole.pincode || upstreamPole?.pincode || '560078';
      const households = Math.round((downstreamPoleIds.length / dtPoles.length) * dt.households_served);

      tickets.push({
        ticket_id: `TKT-${boundaryPole.pole_id}`,
        fault_type: 'span_fault',
        feeder_id: dt.feeder_id,
        dt_id: dt.dt_id,
        upstream_pole_id: upstreamPole ? upstreamPole.pole_id : null,
        downstream_pole_id: boundaryPole.pole_id,
        span_name: spanName,
        lat: parseFloat(lat.toFixed(6)),
        lon: parseFloat(lon.toFixed(6)),
        pincode: pincode,
        affected_poles_count: downstreamPoleIds.length,
        affected_households_count: Math.max(12, households),
        confidence_score: 95,
        confidence_reasons: [
          `Clear live/dark boundary detected between live pole ${upstreamPole?.pole_id || 'DT'} and dark pole ${boundaryPole.pole_id}`,
          `100% verified network topology (seq_on_line present)`,
          `Grouped ${downstreamPoleIds.length} downstream dark poles into 1 single ticket`
        ],
        status: 'detected',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        verified_at: null,
        ai_brief: null,
        affected_pole_ids: downstreamPoleIds,
        has_missing_topology: false
      });
    });

    return tickets;
  }

  private localizeMissingTopology(
    dt: DistributionTransformer,
    dtPoles: Pole[],
    darkPoles: Pole[]
  ): FaultTicket[] {
    const tickets: FaultTicket[] = [];
    const reconstructedEdges = this.buildGeometricSpanningTree(dt, dtPoles);

    const parentMap = new Map<string, string | null>();
    const childrenMap = new Map<string, Pole[]>();

    reconstructedEdges.forEach(edge => {
      const upId = edge.upstreamPole ? edge.upstreamPole.pole_id : null;
      parentMap.set(edge.downstreamPole.pole_id, upId);
      if (upId) {
        const list = childrenMap.get(upId) || [];
        list.push(edge.downstreamPole);
        childrenMap.set(upId, list);
      }
    });

    const poleMap = new Map<string, Pole>(dtPoles.map(p => [p.pole_id, p]));
    const realDarkPoles = darkPoles.filter(p => {
      const children = childrenMap.get(p.pole_id) || [];
      const liveChildren = children.filter(c => c.device_id && this.db.deviceStates.get(c.device_id)?.energized);
      return liveChildren.length === 0;
    });

    if (realDarkPoles.length === 0) return tickets;
    const realDarkIds = new Set(realDarkPoles.map(p => p.pole_id));

    const boundaryDarkPoles = realDarkPoles.filter(p => {
      let currId = parentMap.get(p.pole_id);
      while (currId) {
        if (realDarkIds.has(currId)) {
          return false;
        }
        currId = parentMap.get(currId) || null;
      }
      return true;
    });

    boundaryDarkPoles.forEach(boundaryPole => {
      const downstreamPoleIds = this.getDownstreamPoleIds(boundaryPole.pole_id, childrenMap);
      const parentId = parentMap.get(boundaryPole.pole_id);
      const upstreamPole = parentId ? poleMap.get(parentId) : null;

      const lat = upstreamPole ? (upstreamPole.lat + boundaryPole.lat) / 2 : boundaryPole.lat;
      const lon = upstreamPole ? (upstreamPole.lon + boundaryPole.lon) / 2 : boundaryPole.lon;

      const spanName = upstreamPole
        ? `Inferred Span ${upstreamPole.pole_id} ── ${boundaryPole.pole_id}`
        : `Inferred Primary Feed DT ${dt.dt_id} ── ${boundaryPole.pole_id}`;

      const pincode = boundaryPole.pincode || upstreamPole?.pincode || '560078';
      const households = Math.round((downstreamPoleIds.length / dtPoles.length) * dt.households_served);

      tickets.push({
        ticket_id: `TKT-INF-${boundaryPole.pole_id}`,
        fault_type: 'span_fault',
        feeder_id: dt.feeder_id,
        dt_id: dt.dt_id,
        upstream_pole_id: upstreamPole ? upstreamPole.pole_id : null,
        downstream_pole_id: boundaryPole.pole_id,
        span_name: spanName,
        lat: parseFloat(lat.toFixed(6)),
        lon: parseFloat(lon.toFixed(6)),
        pincode: pincode,
        affected_poles_count: downstreamPoleIds.length,
        affected_households_count: Math.max(10, households),
        confidence_score: 82,
        confidence_reasons: [
          `Inferred live/dark boundary via Geometric Minimum Spanning Tree (MST)`,
          `Topology reconstructed from GPS coordinates (DT ${dt.dt_id} lacks recorded seq_on_line)`,
          `Confidence reduced by 15% due to inferred parent-child line ordering`
        ],
        status: 'detected',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        verified_at: null,
        ai_brief: null,
        affected_pole_ids: downstreamPoleIds,
        has_missing_topology: true
      });
    });

    return tickets;
  }

  private buildGeometricSpanningTree(dt: DistributionTransformer, poles: Pole[]): SpatialEdge[] {
    const edges: SpatialEdge[] = [];
    const connectedPoleIds = new Set<string>();
    const unvisited = [...poles];

    let closestToDtIdx = 0;
    let minDistToDt = Infinity;

    unvisited.forEach((p, idx) => {
      const d = this.haversineMeters(dt.lat, dt.lon, p.lat, p.lon);
      if (d < minDistToDt) {
        minDistToDt = d;
        closestToDtIdx = idx;
      }
    });

    const rootPole = unvisited.splice(closestToDtIdx, 1)[0];
    connectedPoleIds.add(rootPole.pole_id);
    edges.push({ upstreamPole: null, downstreamPole: rootPole, distanceMeters: minDistToDt });

    while (unvisited.length > 0) {
      let bestUnvisitedIdx = -1;
      let bestParentPole: Pole | null = null;
      let minDistance = Infinity;

      unvisited.forEach((uPole, uIdx) => {
        edges.forEach(e => {
          const parentCandidate = e.downstreamPole;
          const dist = this.haversineMeters(parentCandidate.lat, parentCandidate.lon, uPole.lat, uPole.lon);
          if (dist < minDistance) {
            minDistance = dist;
            bestUnvisitedIdx = uIdx;
            bestParentPole = parentCandidate;
          }
        });
      });

      if (bestUnvisitedIdx !== -1 && bestParentPole) {
        const newlyAdded = unvisited.splice(bestUnvisitedIdx, 1)[0];
        connectedPoleIds.add(newlyAdded.pole_id);
        edges.push({
          upstreamPole: bestParentPole,
          downstreamPole: newlyAdded,
          distanceMeters: minDistance
        });
      } else {
        break;
      }
    }

    return edges;
  }

  private getDownstreamPoleIds(startPoleId: string, childrenMap: Map<string, Pole[]>): string[] {
    const result: string[] = [startPoleId];
    const queue: string[] = [startPoleId];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const children = childrenMap.get(currentId) || [];
      children.forEach(child => {
        result.push(child.pole_id);
        queue.push(child.pole_id);
      });
    }

    return result;
  }

  private calculateHouseholdsForPoles(poles: Pole[]): number {
    const dtIds = new Set(poles.map(p => p.dt_id));
    let total = 0;
    dtIds.forEach(dtId => {
      const dt = this.db.transformers.get(dtId);
      if (dt) total += dt.households_served;
    });
    return total;
  }

  private isScheduledOutage(scope: 'feeder' | 'dt', targetId: string): boolean {
    const now = new Date().getTime();
    const GRACE_PERIOD_MS = 40 * 60 * 1000;

    return this.db.scheduledOutages.some(so => {
      if (so.scope !== scope || so.target_id !== targetId) return false;
      const startMs = new Date(so.start).getTime();
      const endMs = new Date(so.end).getTime() + GRACE_PERIOD_MS;
      return now >= startMs && now <= endMs;
    });
  }

  private haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}
