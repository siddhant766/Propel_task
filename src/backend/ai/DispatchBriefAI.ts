import { FaultTicket, DispatchBrief } from '../../shared/types.js';

export class DispatchBriefAI {
  /**
   * Generates structured dispatch instructions & equipment recommendations for a fault ticket
   */
  public generateBrief(ticket: FaultTicket): DispatchBrief {
    // Check if an OPENAI_API_KEY or GEMINI_API_KEY is available (if configured)
    // Otherwise provide deterministic, high-quality rule-based dispatch brief

    if (ticket.fault_type === 'feeder_fault') {
      return {
        summary: `Critical 11kV Feeder tripreport for ${ticket.span_name}. Mass outage impacting ~${ticket.affected_households_count} households across ${ticket.affected_poles_count} poles.`,
        suggested_action: 'Dispatch Senior Substation Engineer immediately. Inspect 11kV Vacuum Circuit Breaker (VCB) and feeder line isolators at Substation before sending field crews.',
        required_materials: [
          '11kV Line Tester & Discharge Rods',
          'Thermal Imaging Scanner',
          'Heavy-Duty Insulation Testing Megger (5kV)',
          'Feeder Circuit Breaker Spare Relay Units'
        ],
        safety_warnings: [
          'Ensure Substation VCB is locked out and earthed before line inspection.',
          'Verify zero back-feed from local diesel generators.'
        ],
        estimated_repair_time_mins: 90
      };
    }

    if (ticket.fault_type === 'dt_fault') {
      return {
        summary: `Distribution Transformer ${ticket.dt_id} primary HT fuse blown or coil failure. Affecting ${ticket.affected_households_count} domestic consumers in PIN ${ticket.pincode}.`,
        suggested_action: 'Dispatch transformer maintenance unit with bucket truck. Test HT horn gap fuse and oil dielectric strength.',
        required_materials: [
          '11kV HG Fuse Wire (20A / 30A rated)',
          'Operating Pole / Insulated Discharge Stick',
          'Transformer Oil Sample Test Kit',
          'LT Busbar Clamp Connections'
        ],
        safety_warnings: [
          'De-energize 11kV AB switch upstream before replacing HT fuses.',
          'Wear 11kV rated rubber safety gloves and face shield.'
        ],
        estimated_repair_time_mins: 60
      };
    }

    // Span Fault
    const materialList = [
      '50m 3x70+1x50 sq.mm LT Aerial Bunched (AB) Cable',
      'LT Suspension / Anchoring Assemblies (2 sets)',
      'Piercing Connectors & Insulation Tape',
      'Pole Extension Ladder & Safety Belts'
    ];

    if (ticket.has_missing_topology) {
      materialList.push('Portable Line Tracer (Inferred Topology Verification)');
    }

    return {
      summary: `Snapped low-tension span detected at ${ticket.span_name} (PIN ${ticket.pincode}). Affecting ${ticket.affected_poles_count} downstream poles (${ticket.affected_households_count} households).`,
      suggested_action: `Send 2-person line crew with ladder vehicle directly to GPS coordinates (${ticket.lat}, ${ticket.lon}). ${
        ticket.has_missing_topology
          ? 'Note: Line order was inferred geometrically. Walk 1 pole upstream to verify boundary.'
          : 'Exact span verified by complete registry topology.'
      }`,
      required_materials: materialList,
      safety_warnings: [
        'Beware of live sagging conductor hanging near domestic service drops.',
        'Ensure streetlamp circuit is isolated before climbing.'
      ],
      estimated_repair_time_mins: 45
    };
  }
}
