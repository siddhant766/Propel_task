import React from 'react';
import { ShieldAlert, Zap, Radio, RefreshCw, Layers } from 'lucide-react';

interface HeaderProps {
  summary: any;
  onReset: () => void;
  isLiveWs: boolean;
}

export const Header: React.FC<HeaderProps> = ({ summary, onReset, isLiveWs }) => {
  return (
    <header className="h-16 border-b border-slate-800 bg-slate-950/90 px-6 flex items-center justify-between z-20 sticky top-0 backdrop-blur-md">
      {/* Brand & Division */}
      <div className="flex items-center space-x-4">
        <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold shadow-lg shadow-amber-500/5">
          <Zap className="w-6 h-6 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-lg font-bold tracking-tight text-white">KSPDB Operator Control Room</h1>
            <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
              Subdivision 07 (Bengaluru East)
            </span>
          </div>
          <p className="text-xs text-slate-400">LT Distribution Network Outage Detection & Real-Time Fault Localization</p>
        </div>
      </div>

      {/* Metrics Counters */}
      <div className="hidden md:flex items-center space-x-6">
        <div className="flex items-center space-x-3 bg-slate-900/80 px-3.5 py-1.5 rounded-lg border border-slate-800">
          <Radio className="w-4 h-4 text-emerald-400 animate-spin" style={{ animationDuration: '8s' }} />
          <div>
            <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">Ingest Rate</div>
            <div className="text-xs font-mono font-bold text-emerald-400">39 msg/s (Steady)</div>
          </div>
        </div>

        <div className="flex items-center space-x-3 bg-slate-900/80 px-3.5 py-1.5 rounded-lg border border-slate-800">
          <ShieldAlert className={`w-4 h-4 ${summary?.activeTicketsCount > 0 ? 'text-red-400 animate-bounce' : 'text-slate-400'}`} />
          <div>
            <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">Active Faults</div>
            <div className={`text-xs font-mono font-bold ${summary?.activeTicketsCount > 0 ? 'text-red-400' : 'text-slate-200'}`}>
              {summary?.activeTicketsCount || 0} Incident(s)
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3 bg-slate-900/80 px-3.5 py-1.5 rounded-lg border border-slate-800">
          <Layers className="w-4 h-4 text-sky-400" />
          <div>
            <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">Topology Coverage</div>
            <div className="text-xs font-mono font-bold text-sky-400">
              40% Full / <span className="text-amber-400">60% Inferred</span>
            </div>
          </div>
        </div>
      </div>

      {/* Connection & Actions */}
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs">
          <span className={`w-2 h-2 rounded-full ${isLiveWs ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`} />
          <span className="text-slate-300 font-mono text-[11px]">{isLiveWs ? 'WebSocket Connected' : 'Polling Sync'}</span>
        </div>

        <button
          onClick={onReset}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition"
          title="Reset System to Clean Telemetry State"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Network</span>
        </button>
      </div>
    </header>
  );
};
