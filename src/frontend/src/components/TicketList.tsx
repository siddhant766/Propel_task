import React, { useState } from 'react';
import { FaultTicket } from '../../../shared/types';
import { AlertTriangle, Clock, MapPin, Users, CheckCircle2, ChevronRight, ShieldCheck } from 'lucide-react';

interface TicketListProps {
  tickets: FaultTicket[];
  selectedTicket: FaultTicket | null;
  onSelectTicket: (t: FaultTicket) => void;
}

export const TicketList: React.FC<TicketListProps> = ({ tickets, selectedTicket, onSelectTicket }) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'closed'>('active');

  const filteredTickets = tickets.filter(t => {
    if (filter === 'active') return t.status !== 'closed';
    if (filter === 'closed') return t.status === 'closed';
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'detected':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-500/20 text-red-400 border border-red-500/30">Detected</span>;
      case 'acknowledged':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">Acknowledged</span>;
      case 'crew_assigned':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-500/20 text-sky-400 border border-sky-500/30">Crew Assigned</span>;
      case 'verified':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Telemetry Verified</span>;
      case 'closed':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-400">Closed</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">{status}</span>;
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 border-r border-slate-800">
      {/* Header Tabs */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center space-x-2">
            <span>Incident Management</span>
            <span className="px-1.5 py-0.5 text-xs rounded bg-slate-800 text-slate-300 font-mono">
              {filteredTickets.length}
            </span>
          </h2>
          <p className="text-xs text-slate-400">Ranked by consumer impact & confidence</p>
        </div>

        <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-xs">
          <button
            onClick={() => setFilter('active')}
            className={`px-2.5 py-1 rounded-md font-medium transition ${
              filter === 'active' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Active
          </button>
          <button
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 rounded-md font-medium transition ${
              filter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setFilter('closed')}
            className={`px-2.5 py-1 rounded-md font-medium transition ${
              filter === 'closed' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Closed
          </button>
        </div>
      </div>

      {/* Ticket List Scrollable */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
        {filteredTickets.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            <CheckCircle2 className="w-8 h-8 text-slate-700 mx-auto mb-2" />
            <p>No active incidents reported.</p>
            <p className="text-[11px] text-slate-600 mt-1">Use Simulator panel to inject a fault scenario.</p>
          </div>
        ) : (
          filteredTickets.map(ticket => {
            const isSelected = selectedTicket?.ticket_id === ticket.ticket_id;
            return (
              <div
                key={ticket.ticket_id}
                onClick={() => onSelectTicket(ticket)}
                className={`p-3.5 cursor-pointer transition flex items-start justify-between ${
                  isSelected ? 'bg-amber-500/10 border-l-4 border-amber-500' : 'hover:bg-slate-900/60'
                }`}
              >
                <div className="space-y-1.5 flex-1 pr-2">
                  <div className="flex items-center space-x-2">
                    {getStatusBadge(ticket.status)}
                    <span className="text-xs font-mono font-bold text-slate-200">{ticket.ticket_id}</span>
                  </div>

                  <h3 className="text-xs font-bold text-white leading-tight flex items-center space-x-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span className="truncate">{ticket.span_name}</span>
                  </h3>

                  <div className="flex items-center space-x-3 text-[11px] text-slate-400">
                    <span className="flex items-center space-x-1">
                      <MapPin className="w-3 h-3 text-slate-500" />
                      <span>PIN {ticket.pincode}</span>
                    </span>
                    <span className="flex items-center space-x-1 text-amber-400 font-semibold">
                      <Users className="w-3 h-3" />
                      <span>{ticket.affected_households_count} hh</span>
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 pt-0.5">
                    <div className="flex items-center space-x-1 text-[10px] text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 font-mono">
                      <ShieldCheck className={`w-3 h-3 ${ticket.confidence_score >= 90 ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span>Confidence: {ticket.confidence_score}%</span>
                    </div>

                    {ticket.has_missing_topology && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
                        Inferred MST
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-slate-600 self-center shrink-0" />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
