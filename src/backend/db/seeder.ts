import { Substation, Feeder, DistributionTransformer, Pole, ScheduledOutage } from '../../shared/types.js';

// Simple PRNG for reproducible synthetic data generation
class SeededRandom {
  private seed: number;
  constructor(seed = 42) {
    this.seed = seed;
  }
  next(): number {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  choice<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export function generateSyntheticNetwork() {
  const rng = new SeededRandom(2026);

  const centerLat = 12.9682;
  const centerLon = 77.5946;

  // 1. Substations (4)
  const substations: Substation[] = [
    { substation_id: 'SUB-01', name: 'Shanthinagar 66/11kV Substation', lat: centerLat + 0.008, lon: centerLon - 0.01 },
    { substation_id: 'SUB-02', name: 'Jayanagar 66/11kV Substation', lat: centerLat - 0.01, lon: centerLon - 0.008 },
    { substation_id: 'SUB-03', name: 'Indiranagar 66/11kV Substation', lat: centerLat + 0.012, lon: centerLon + 0.012 },
    { substation_id: 'SUB-04', name: 'Koramanagala 66/11kV Substation', lat: centerLat - 0.008, lon: centerLon + 0.01 }
  ];

  // 2. Feeders (12 feeders across 4 substations)
  const feeders: Feeder[] = [];
  substations.forEach((sub, sIdx) => {
    for (let f = 1; f <= 3; f++) {
      const fId = `F-0${sIdx + 1}-0${f}`;
      feeders.push({
        feeder_id: fId,
        substation_id: sub.substation_id,
        name: `Feeder ${fId} (${sub.name.split(' ')[0]})`
      });
    }
  });

  // 3. Distribution Transformers (~48 DTs)
  const transformers: DistributionTransformer[] = [];
  const poles: Pole[] = [];

  const pincodes = ['560078', '560004', '560011', '560027', '560034'];
  const wards = ['W-084', 'W-085', 'W-112', 'W-150', 'W-172'];

  let globalPoleCounter = 1;

  feeders.forEach((feeder, fIdx) => {
    const sub = substations.find(s => s.substation_id === feeder.substation_id)!;
    const feederAngle = (fIdx / feeders.length) * 2 * Math.PI;

    // 4 DTs per feeder
    for (let d = 1; d <= 4; d++) {
      const dtId = `D-0${fIdx + 1}${d}`;
      const dtDistance = 0.003 + rng.range(0.001, 0.004);
      const dtLat = sub.lat + Math.cos(feederAngle + (d - 2.5) * 0.1) * dtDistance;
      const dtLon = sub.lon + Math.sin(feederAngle + (d - 2.5) * 0.1) * dtDistance;

      transformers.push({
        dt_id: dtId,
        feeder_id: feeder.feeder_id,
        lat: dtLat,
        lon: dtLon,
        capacity_kva: rng.choice([100, 250, 400]),
        households_served: Math.floor(rng.range(120, 350))
      });

      // Is topology missing for this DT? (~60% missing topology requirement!)
      const isMissingTopology = rng.next() < 0.60;

      // 40 - 70 poles under this DT
      const numPoles = Math.floor(rng.range(30, 60));
      const dtPincode = rng.choice(pincodes);
      const dtWard = rng.choice(wards);

      // Main line run + 2 branches
      let currentLat = dtLat;
      let currentLon = dtLon;

      const lineAngle = feederAngle + rng.range(-0.3, 0.3);
      const branchAngle1 = lineAngle + Math.PI / 2;
      const branchAngle2 = lineAngle - Math.PI / 2;

      let parentId: string | null = null;
      const poleListForDt: Pole[] = [];

      for (let p = 1; p <= numPoles; p++) {
        const poleNumStr = String(globalPoleCounter++).padStart(6, '0');
        const poleId = `P-${poleNumStr}`;

        let angle = lineAngle;
        if (p > 15 && p <= 25) angle = branchAngle1;
        if (p > 35 && p <= 45) angle = branchAngle2;

        // Step ~35-45 meters (0.00035 degrees lat/lon approx)
        currentLat += Math.cos(angle) * 0.00038 + rng.range(-0.00005, 0.00005);
        currentLon += Math.sin(angle) * 0.00038 + rng.range(-0.00005, 0.00005);

        // ~91% fitted with IoT device, ~9% missing device
        const hasDevice = rng.next() >= 0.09;
        const deviceId = hasDevice ? `KSPDB-SD07-${dtId}-${poleNumStr}` : null;

        // ~3% missing pincode
        const polePincode = rng.next() >= 0.03 ? dtPincode : null;

        const pole: Pole = {
          pole_id: poleId,
          lat: parseFloat(currentLat.toFixed(6)),
          lon: parseFloat(currentLon.toFixed(6)),
          feeder_id: feeder.feeder_id,
          dt_id: dtId,
          seq_on_line: isMissingTopology ? null : p,
          parent_pole_id: isMissingTopology ? null : parentId,
          pole_type: rng.choice(['LT-9m-PCC', 'LT-8m-Steel', 'LT-9m-Spun']),
          ward: dtWard,
          pincode: polePincode,
          device_id: deviceId
        };

        poleListForDt.push(pole);
        poles.push(pole);

        // Parent is previous pole along main line or branch
        parentId = poleId;
      }
    }
  });

  // Scheduled outages (Mock feed)
  const now = new Date();
  const scheduledOutages: ScheduledOutage[] = [
    {
      id: 'SO-2026-07-29-014',
      scope: 'feeder',
      target_id: feeders[0].feeder_id,
      start: new Date(now.getTime() - 3600000).toISOString(),
      end: new Date(now.getTime() + 7200000).toISOString(),
      reason: 'Planned maintenance - jumper replacement & transformer oil filter'
    },
    {
      id: 'SO-2026-07-29-021',
      scope: 'dt',
      target_id: transformers[4].dt_id,
      start: new Date(now.getTime() - 1800000).toISOString(),
      end: new Date(now.getTime() + 1800000).toISOString(),
      reason: 'Routine Load Shedding'
    }
  ];

  return { substations, feeders, transformers, poles, scheduledOutages };
}
