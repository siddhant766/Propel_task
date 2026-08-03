import { Database } from '../db/schema.js';
import { FaultTicket, TicketStatus } from '../../shared/types.js';
import { DispatchBriefAI } from '../ai/DispatchBriefAI.js';

export class TicketManager {
  private aiBriefGenerator = new DispatchBriefAI();

  constructor(private db: Database) {}

  public syncTickets(detectedTickets: FaultTicket[]) {
    const activeDetectedIds = new Set(detectedTickets.map(t => t.ticket_id));

    // 1. Process new or updated detected tickets
    for (const ticket of detectedTickets) {
      const existing = this.db.tickets.get(ticket.ticket_id);
      if (!existing) {
        // Generate AI brief for new ticket asynchronously
        ticket.ai_brief = this.aiBriefGenerator.generateBrief(ticket);
        this.db.tickets.set(ticket.ticket_id, ticket);
      } else {
        // Update counts / confidence if still in detected / acknowledged phase
        if (existing.status === 'detected' || existing.status === 'acknowledged') {
          existing.affected_poles_count = ticket.affected_poles_count;
          existing.affected_households_count = ticket.affected_households_count;
          existing.confidence_score = ticket.confidence_score;
          existing.updated_at = new Date().toISOString();
        }
      }
    }

    // 2. Telemetry Auto-Verification: Check existing active tickets to see if power is restored
    for (const [ticketId, ticket] of this.db.tickets.entries()) {
      if (ticket.status === 'closed') continue;

      if (!activeDetectedIds.has(ticketId)) {
        // The fault is no longer detected by localization engine (i.e. power restored to poles!)
        const isRestored = this.checkPolesRestored(ticket);
        if (isRestored) {
          ticket.status = 'verified';
          ticket.verified_at = new Date().toISOString();
          ticket.updated_at = new Date().toISOString();

          // Auto-close verified ticket after short delay
          setTimeout(() => {
            ticket.status = 'closed';
            ticket.updated_at = new Date().toISOString();
          }, 2000);
        }
      }
    }
  }

  public updateTicketStatus(ticketId: string, newStatus: TicketStatus): { success: boolean; error?: string } {
    const ticket = this.db.tickets.get(ticketId);
    if (!ticket) return { success: false, error: 'Ticket not found' };

    // If operator attempts to resolve ticket manually
    if (newStatus === 'resolved' || newStatus === 'closed') {
      const isRestored = this.checkPolesRestored(ticket);
      if (!isRestored) {
        const darkCount = this.countDarkPoles(ticket);
        return {
          success: false,
          error: `Restoration rejected by Telemetry: ${darkCount} pole(s) under this fault domain are still dark. Physical telemetry confirmation is required to resolve.`
        };
      }
    }

    ticket.status = newStatus;
    ticket.updated_at = new Date().toISOString();
    return { success: true };
  }

  private checkPolesRestored(ticket: FaultTicket): boolean {
    for (const poleId of ticket.affected_pole_ids) {
      const pole = this.db.getPole(poleId);
      if (pole && pole.device_id) {
        const st = this.db.deviceStates.get(pole.device_id);
        if (st && !st.energized) {
          return false; // Still dark!
        }
      }
    }
    return true; // All reporting poles live!
  }

  private countDarkPoles(ticket: FaultTicket): number {
    let dark = 0;
    for (const poleId of ticket.affected_pole_ids) {
      const pole = this.db.getPole(poleId);
      if (pole && pole.device_id) {
        const st = this.db.deviceStates.get(pole.device_id);
        if (st && !st.energized) dark++;
      }
    }
    return dark;
  }
}
