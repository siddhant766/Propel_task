import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { MapView } from './components/MapView';
import { TicketList } from './components/TicketList';
import { TicketDrawer } from './components/TicketDrawer';
import { SimulatorPanel } from './components/SimulatorPanel';
import { TelemetryFeed } from './components/TelemetryFeed';
import { Pole, DistributionTransformer, FaultTicket, TelemetryEvent } from '../../shared/types';
import {
  fetchSummary,
  fetchPoles,
  fetchTransformers,
  fetchTickets,
  fetchTelemetryLogs,
  resetSimulator
} from './services/api';

export function App() {
  const [summary, setSummary] = useState<any>(null);
  const [poles, setPoles] = useState<Pole[]>([]);
  const [transformers, setTransformers] = useState<DistributionTransformer[]>([]);
  const [tickets, setTickets] = useState<FaultTicket[]>([]);
  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryEvent[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<FaultTicket | null>(null);
  const [isLiveWs, setIsLiveWs] = useState(false);

  const loadData = async () => {
    try {
      const [sumData, polesData, dtData, tktData, logsData] = await Promise.all([
        fetchSummary(),
        fetchPoles(),
        fetchTransformers(),
        fetchTickets(),
        fetchTelemetryLogs()
      ]);

      setSummary(sumData);
      setPoles(polesData);
      setTransformers(dtData);
      setTickets(tktData);
      setTelemetryLogs(logsData);

      // Keep selected ticket state updated if changed
      if (selectedTicket) {
        const match = tktData.find((t: FaultTicket) => t.ticket_id === selectedTicket.ticket_id);
        if (match) setSelectedTicket(match);
      }
    } catch (err) {
      console.error('Data load error:', err);
    }
  };

  useEffect(() => {
    loadData();

    // WebSocket connection for instant updates
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setIsLiveWs(true);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'INITIAL_STATE' || msg.type === 'STATE_UPDATE') {
          if (msg.tickets) setTickets(msg.tickets);
          if (msg.telemetryLogs) setTelemetryLogs(msg.telemetryLogs);
          fetchSummary().then(setSummary);
        }
      } catch (err) {
        console.error('WS message error:', err);
      }
    };

    ws.onclose = () => {
      setIsLiveWs(false);
    };

    // Fast backup polling (every 3 seconds)
    const interval = setInterval(loadData, 3000);

    return () => {
      ws.close();
      clearInterval(interval);
    };
  }, []);

  const handleReset = async () => {
    await resetSimulator();
    setSelectedTicket(null);
    loadData();
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950">
      {/* Top Header Navigation */}
      <Header summary={summary} onReset={handleReset} isLiveWs={isLiveWs} />

      {/* Main Layout Grid */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Side: Incident List Sidebar */}
        <div className="w-80 h-full shrink-0">
          <TicketList
            tickets={tickets}
            selectedTicket={selectedTicket}
            onSelectTicket={setSelectedTicket}
          />
        </div>

        {/* Center Main: Interactive GIS Map & Simulator Control */}
        <div className="flex-1 flex flex-col h-full relative">
          <div className="flex-1 relative">
            <MapView
              poles={poles}
              transformers={transformers}
              tickets={tickets}
              selectedTicket={selectedTicket}
              onSelectTicket={setSelectedTicket}
            />

            {/* Floating Simulator Control Bar */}
            <div className="absolute top-4 left-4 right-4 z-[400]">
              <SimulatorPanel onRefresh={loadData} />
            </div>
          </div>

          {/* Bottom Panel: Telemetry Stream Feed */}
          <div className="h-44 shrink-0">
            <TelemetryFeed logs={telemetryLogs} />
          </div>
        </div>

        {/* Right Side: Selected Ticket Inspection Drawer */}
        {selectedTicket && (
          <TicketDrawer
            ticket={selectedTicket}
            onClose={() => setSelectedTicket(null)}
            onRefresh={loadData}
          />
        )}
      </div>
    </div>
  );
}

export default App;
