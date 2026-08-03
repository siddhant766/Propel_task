import React, { useState } from 'react';
import { FaultTicket } from '../../../shared/types';
import {
  X,
  AlertTriangle,
  MapPin,
  Users,
  ShieldCheck,
  CheckCircle2,
  Wrench,
  Bot,
  RefreshCw,
  AlertOctagon,
  CornerDownRight,
  ShieldAlert
} from 'lucide-react';
import { updateTicketStatus, repairFault } from '../services/api';

interface TicketDrawerProps {
  ticket: FaultTicket | null;
  onClose: () => void;
  onRefresh: () => void;
}

export const TicketDrawer: React.FC<TicketDrawerProps> = ({ ticket, onClose, onRefresh }) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  if (!ticket) return null;

  const handleStatusChange = async (newStatus: string) => {
    setErrorMsg(null);
    setToastMsg(null);
    setLoading(true);
    try {
      await updateTicketStatus(ticket.ticket_id, newStatus);
      setToastMsg(`Ticket status updated to '${newStatus}'`);
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Action rejected');
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateRepair = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await repairFault(ticket.ticket_id);
      setToastMsg('Restoration telemetry transmitted! Poles energized.');
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-96 h-full bg-slate-950 border-l border-slate-800 flex flex-col shadow-2xl z-30">
      {/* Drawer Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
        <div className="flex items-center space-x-2">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <div>
            <span className="text-xs font-mono font-bold text-amber-400">{ticket.ticket_id}</span>
            <h3 className="text-sm font-bold text-white">Incident Details</h3>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Drawer Body Scrollable */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Toast / Error Banner */}
        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start space-x-2 animate-shake">
            <AlertOctagon className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <strong className="block font-bold text-red-200">Telemetry Pushback</strong>
              <p>{errorMsg}</p>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Location & Impact Box */}
        <div className="bg-slate-900/80 p-3.5 rounded-xl border border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 uppercase font-semibold text-[10px] tracking-wider">Fault Location</span>
            <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-bold uppercase text-[10px]">
              {ticket.fault_type.replace('_', ' ')}
            </span>
          </div>

          <div className="text-sm font-bold text-white">{ticket.span_name}</div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400">GPS Coordinates</div>
              <div className="font-mono text-emerald-400 font-semibold">{ticket.lat}, {ticket.lon}</div>
            </div>
            <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400">PIN Code</div>
              <div className="font-mono text-amber-400 font-semibold">{ticket.pincode}</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1 text-slate-300">
            <span>Affected Households: <strong className="text-amber-300">{ticket.affected_households_count}</strong></span>
            <span>Downstream Poles: <strong className="text-slate-100">{ticket.affected_poles_count}</strong></span>
          </div>
        </div>

        {/* Confidence & Reasoning */}
        <div className="bg-slate-900/60 p-3.5 rounded-xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300 flex items-center space-x-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Localization Confidence</span>
            </span>
            <span className="text-xs font-mono font-bold text-emerald-400">{ticket.confidence_score}%</span>
          </div>

          <div className="space-y-1 pt-1">
            {ticket.confidence_reasons.map((reason, idx) => (
              <div key={idx} className="text-[11px] text-slate-400 flex items-start space-x-1.5">
                <CornerDownRight className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />
                <span>{reason}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Crew Dispatch Brief */}
        {ticket.ai_brief && (
          <div className="bg-slate-900/90 p-3.5 rounded-xl border border-amber-500/30 shadow-lg space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300 flex items-center space-x-1.5">
                <Bot className="w-4 h-4 text-amber-400" />
                <span>AI Crew Dispatch Brief</span>
              </span>
              <span className="text-[10px] text-slate-500 font-mono">LLM Output</span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-2.5 rounded-lg border border-slate-800">
              {ticket.ai_brief.summary}
            </p>

            <div className="space-y-1">
              <div className="text-[10px] uppercase font-semibold text-slate-400">Required Materials Checklist</div>
              <div className="space-y-1">
                {ticket.ai_brief.required_materials.map((mat, i) => (
                  <div key={i} className="text-[11px] text-slate-300 flex items-center space-x-1.5 bg-slate-950 px-2 py-1 rounded border border-slate-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>{mat}</span>
                  </div>
                ))}
              </div>
            </div>

            {ticket.ai_brief.safety_warnings.length > 0 && (
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 space-y-1">
                <div className="font-bold flex items-center space-x-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  <span>Safety Advisory</span>
                </div>
                {ticket.ai_brief.safety_warnings.map((warn, wIdx) => (
                  <p key={wIdx} className="text-slate-300">• {warn}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Workflow Actions */}
        <div className="space-y-2 pt-2">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Ticket Workflow Controls</div>

          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={loading || ticket.status === 'acknowledged'}
              onClick={() => handleStatusChange('acknowledged')}
              className="py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-semibold disabled:opacity-50"
            >
              Acknowledge
            </button>

            <button
              disabled={loading || ticket.status === 'crew_assigned'}
              onClick={() => handleStatusChange('crew_assigned')}
              className="py-2 px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 text-xs font-semibold disabled:opacity-50"
            >
              Assign Crew
            </button>
          </div>

          <button
            disabled={loading}
            onClick={() => handleStatusChange('resolved')}
            className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-center space-x-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Attempt Manual Resolution</span>
          </button>

          {/* Simulate Physical Restoration */}
          <button
            disabled={loading}
            onClick={handleSimulateRepair}
            className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 flex items-center justify-center space-x-2"
          >
            <Wrench className="w-4 h-4" />
            <span>Simulate Physical Line Repair</span>
          </button>
        </div>
      </div>
    </div>
  );
};
