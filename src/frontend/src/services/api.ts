import { FaultTicket, Pole, DistributionTransformer, TelemetryEvent } from '../../../shared/types';

export async function fetchSummary() {
  const res = await fetch('/api/network/summary');
  return res.json();
}

export async function fetchPoles(): Promise<Pole[]> {
  const res = await fetch('/api/network/poles');
  return res.json();
}

export async function fetchTransformers(): Promise<DistributionTransformer[]> {
  const res = await fetch('/api/network/transformers');
  return res.json();
}

export async function fetchTickets(): Promise<FaultTicket[]> {
  const res = await fetch('/api/tickets');
  return res.json();
}

export async function fetchTelemetryLogs(): Promise<TelemetryEvent[]> {
  const res = await fetch('/api/telemetry/logs');
  return res.json();
}

export async function updateTicketStatus(ticketId: string, status: string) {
  const res = await fetch(`/api/tickets/${ticketId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update ticket status');
  }
  return data;
}

// Simulator triggers
export async function injectSpanFault(targetPoleId?: string) {
  const res = await fetch('/api/simulator/inject-span-fault', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetPoleId })
  });
  return res.json();
}

export async function injectDtFault(targetDtId?: string) {
  const res = await fetch('/api/simulator/inject-dt-fault', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetDtId })
  });
  return res.json();
}

export async function injectFeederFault(targetFeederId?: string) {
  const res = await fetch('/api/simulator/inject-feeder-fault', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetFeederId })
  });
  return res.json();
}

export async function injectSensorFailure() {
  const res = await fetch('/api/simulator/inject-sensor-failure', { method: 'POST' });
  return res.json();
}

export async function repairFault(ticketId: string) {
  const res = await fetch('/api/simulator/repair-fault', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticketId })
  });
  return res.json();
}

export async function resetSimulator() {
  const res = await fetch('/api/simulator/reset', { method: 'POST' });
  return res.json();
}
