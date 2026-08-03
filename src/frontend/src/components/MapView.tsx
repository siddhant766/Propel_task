import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, Tooltip } from 'react-leaflet';
import { Pole, DistributionTransformer, FaultTicket } from '../../../shared/types';
import { Zap, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface MapViewProps {
  poles: Pole[];
  transformers: DistributionTransformer[];
  tickets: FaultTicket[];
  selectedTicket: FaultTicket | null;
  onSelectTicket: (t: FaultTicket) => void;
}

export const MapView: React.FC<MapViewProps> = ({
  poles,
  transformers,
  tickets,
  selectedTicket,
  onSelectTicket
}) => {
  const centerLat = 12.9682;
  const centerLon = 77.5946;

  const poleMap = new Map<string, Pole>(poles.map(p => [p.pole_id, p]));
  const activeTickets = tickets.filter(t => t.status !== 'closed');

  return (
    <div className="relative w-full h-full dark-map">
      <MapContainer
        center={[centerLat, centerLon]}
        zoom={14}
        style={{ width: '100%', height: '100%' }}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* 1. Render Distribution Transformers */}
        {transformers.map(dt => (
          <CircleMarker
            key={dt.dt_id}
            center={[dt.lat, dt.lon]}
            radius={8}
            pathOptions={{
              color: '#06b6d4',
              fillColor: '#0891b2',
              fillOpacity: 0.9,
              weight: 2
            }}
          >
            <Tooltip permanent={false} direction="top">
              <div className="font-sans text-xs">
                <strong>DT {dt.dt_id}</strong> ({dt.capacity_kva} kVA)
                <br />
                {dt.households_served} households
              </div>
            </Tooltip>
          </CircleMarker>
        ))}

        {/* 2. Render Poles (Sampled for rendering performance if needed) */}
        {poles.slice(0, 1500).map(pole => {
          const isEnergized = (pole as any).energized !== false;
          return (
            <CircleMarker
              key={pole.pole_id}
              center={[pole.lat, pole.lon]}
              radius={isEnergized ? 3 : 5}
              pathOptions={{
                color: isEnergized ? '#10b981' : '#ef4444',
                fillColor: isEnergized ? '#059669' : '#dc2626',
                fillOpacity: isEnergized ? 0.6 : 0.9,
                weight: isEnergized ? 1 : 2
              }}
            >
              <Tooltip permanent={false}>
                <div className="text-[11px] font-mono">
                  <strong>{pole.pole_id}</strong> (DT: {pole.dt_id})
                  <br />
                  State: {isEnergized ? '🟢 Live' : '🔴 Dark'}
                  <br />
                  {pole.seq_on_line ? `Seq: ${pole.seq_on_line}` : 'Topology: Inferred'}
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* 3. Render Active Fault Spans */}
        {activeTickets.map(ticket => {
          const upPole = ticket.upstream_pole_id ? poleMap.get(ticket.upstream_pole_id) : null;
          const downPole = ticket.downstream_pole_id ? poleMap.get(ticket.downstream_pole_id) : null;

          const positions: [number, number][] = [];
          if (upPole) positions.push([upPole.lat, upPole.lon]);
          if (downPole) positions.push([downPole.lat, downPole.lon]);

          if (positions.length < 2 && downPole) {
            // DT to Downstream Pole
            const dt = transformers.find(t => t.dt_id === ticket.dt_id);
            if (dt) positions.unshift([dt.lat, dt.lon]);
          }

          const isSelected = selectedTicket?.ticket_id === ticket.ticket_id;

          return (
            <React.Fragment key={ticket.ticket_id}>
              {positions.length === 2 && (
                <Polyline
                  positions={positions}
                  pathOptions={{
                    color: '#ef4444',
                    weight: isSelected ? 6 : 4,
                    dashArray: '8, 8',
                    opacity: 0.95
                  }}
                />
              )}

              {/* Pulsing Fault Marker at Midpoint */}
              <CircleMarker
                center={[ticket.lat, ticket.lon]}
                radius={isSelected ? 14 : 10}
                pathOptions={{
                  color: '#f59e0b',
                  fillColor: '#ef4444',
                  fillOpacity: 1,
                  weight: 3
                }}
                eventHandlers={{
                  click: () => onSelectTicket(ticket)
                }}
              >
                <Popup>
                  <div className="p-1 max-w-xs font-sans text-xs">
                    <div className="flex items-center space-x-1.5 text-red-600 font-bold mb-1">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{ticket.span_name}</span>
                    </div>
                    <p className="text-slate-700 text-[11px] mb-2 font-medium">
                      PIN {ticket.pincode} • {ticket.affected_households_count} Households Impacted
                    </p>
                    <button
                      onClick={() => onSelectTicket(ticket)}
                      className="w-full py-1 text-center bg-amber-500 hover:bg-amber-600 text-white rounded text-xs font-semibold"
                    >
                      Inspect Incident Ticket
                    </button>
                  </div>
                </Popup>
              </CircleMarker>
            </React.Fragment>
          );
        })}
      </MapContainer>

      {/* Map Overlay Legend */}
      <div className="absolute bottom-4 left-4 z-[400] glass-panel px-3 py-2 rounded-lg text-xs flex items-center space-x-4 border border-slate-800 shadow-xl">
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-slate-300">Live Pole</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
          <span className="text-slate-300">Dark Pole / Span Break</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
          <span className="text-slate-300">Transformer (DT)</span>
        </div>
      </div>
    </div>
  );
};
