import React, { useState } from 'react';
import { Zap, AlertTriangle, Radio, RefreshCw, Layers, CheckCircle2, Flame, Wrench } from 'lucide-react';
import {
  injectSpanFault,
  injectDtFault,
  injectFeederFault,
  injectSensorFailure,
  resetSimulator
} from '../services/api';

interface SimulatorPanelProps {
  onRefresh: () => void;
}

export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({ onRefresh }) => {
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAction = async (actionFn: () => Promise<any>, msg: string) => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await actionFn();
      setStatusMessage(msg);
      onRefresh();
    } catch (err: any) {
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel p-4 rounded-xl border border-slate-800 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Flame className="w-4 h-4 text-amber-400 animate-pulse" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-white">Interactive Fault Simulator</h3>
        </div>
        <span className="text-[10px] font-mono bg-amber-500/10 text-amber-300 px-2 py-0.5 rounded border border-amber-500/20">
          Live Scenario Controls
        </span>
      </div>

      {statusMessage && (
        <div className="p-2 rounded bg-slate-900 border border-slate-800 text-[11px] text-amber-300 font-mono flex items-center space-x-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <button
          disabled={loading}
          onClick={() => handleAction(() => injectSpanFault(), 'Span Fault Injected (Snapped Conductor)')}
          className="p-2.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-semibold flex items-center justify-center space-x-2 transition disabled:opacity-50"
        >
          <Zap className="w-4 h-4 text-red-400" />
          <span>Inject Span Fault</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleAction(() => injectDtFault(), 'Distribution Transformer Outage Injected')}
          className="p-2.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center justify-center space-x-2 transition disabled:opacity-50"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400" />
          <span>Inject DT Outage</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleAction(() => injectFeederFault(), '11kV Feeder Tripping Injected')}
          className="p-2.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 border border-orange-500/30 text-xs font-semibold flex items-center justify-center space-x-2 transition disabled:opacity-50"
        >
          <Layers className="w-4 h-4 text-orange-400" />
          <span>Inject Feeder Trip</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleAction(() => injectSensorFailure(), 'Sensor Anomaly Injected (Single Dark Pole)')}
          className="p-2.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs font-semibold flex items-center justify-center space-x-2 transition disabled:opacity-50"
        >
          <Radio className="w-4 h-4 text-sky-400" />
          <span>Inject Sensor Anomaly</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleAction(() => resetSimulator(), 'System Reset to 100% Clean State')}
          className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-center space-x-2 transition disabled:opacity-50"
        >
          <RefreshCw className="w-4 h-4 text-slate-400" />
          <span>Reset Network</span>
        </button>
      </div>
    </div>
  );
};
