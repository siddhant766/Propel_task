import React from 'react';
import { TelemetryEvent } from '../../../shared/types';
import { Radio, ShieldAlert, CheckCircle2, Zap } from 'lucide-react';

interface TelemetryFeedProps {
  logs: TelemetryEvent[];
}

export const TelemetryFeed: React.FC<TelemetryFeedProps> = ({ logs }) => {
  return (
    <div className="h-full bg-slate-950/90 border-t border-slate-800 p-3 flex flex-col font-mono text-[11px]">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
        <div className="flex items-center space-x-2 text-slate-300 font-bold">
          <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          <span>Real-Time Telemetry Stream</span>
        </div>
        <span className="text-[10px] text-slate-500 font-sans">HTTPS / MQTT Ingest Broker</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1 pr-1">
        {logs.length === 0 ? (
          <div className="text-slate-600 italic text-[10px]">Awaiting device heartbeat packets...</div>
        ) : (
          logs.slice(0, 30).map((log, idx) => {
            const isPowerLost = log.event === 'power_lost';
            const isPowerRestored = log.event === 'power_restored';

            return (
              <div
                key={idx}
                className={`flex items-center justify-between p-1.5 rounded border transition ${
                  isPowerLost
                    ? 'bg-red-500/10 border-red-500/30 text-red-300'
                    : isPowerRestored
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400'
                }`}
              >
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] text-slate-500">{new Date(log.ts).toLocaleTimeString()}</span>
                  <span className="font-bold text-slate-200">{log.pole_id}</span>
                  <span className="text-slate-500">[{log.device_id}]</span>
                </div>

                <div className="flex items-center space-x-3">
                  <span className="uppercase font-bold text-[10px]">{log.event}</span>
                  <span className="text-[10px] text-slate-500">seq:{log.seq}</span>
                  <span className="text-[10px] text-slate-500">fw:{log.fw}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
