# System Architecture — KSPDB Outage Detection & Localization

## 1. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Physical Network & IoT Sensors
        P1[LT Pole IoT Sensors\nFirmware 1.3+ / 1.2] -->|HTTPS Push / MQTT| ING[Telemetry Ingestion Engine]
        SIM[Interactive Fault Simulator] -->|REST Payload| ING
    </div>

    subgraph Core Processing Pipeline
        ING -->|Sequence & Skew Check| DEDUP[Deduplication & Window Buffer]
        DEDUP -->|Device State Updates| DB[(In-Memory Database & Seeder)]
        DB -->|Device & Pole Map| LOC[Localization Engine]
        
        LOC -->|40% Recorded Topology| GRAPH[Tree Traversal Boundary Search]
        LOC -->|60% Missing Topology| MST[Geometric MST Ray-Tracing]
        
        GRAPH -->|Candidate Spans| GROUP[Incident Grouping & Anomaly Filter]
        MST -->|Inferred Spans| GROUP
    </div>

    subgraph Ticketing & AI Dispatch
        GROUP -->|Grouped Fault Tickets| TKT[Ticket Manager & Auto-Verifier]
        TKT -->|Ticket Metadata| AI[AI Crew Dispatch Generator]
        AI -->|Equipment Checklist| TKT
    </div>

    subgraph Operator Console
        TKT -->|WebSocket Broadcast| UI[React Operator Console & Leaflet Map]
        UI -->|Manual Resolution Attempt| TKT
    </div>
```

---

## 2. Ingestion & Telemetry Handling

The ingestion pipeline handles steady-state volume (39 msg/s across 34,900 devices) and outage bursts up to 5,000 packets/10s:

* **De-duplication & Ordering**: Uses device-specific monotonic `seq` numbers and resets on `boot`. Events with `seq <= last_seq` are dropped.
* **Clock Skew Buffer**: Devices exhibit up to $\pm 90$s clock drift. Events are buffered in a 90-second sliding window to ensure topological evaluation evaluates monotonic sequence rather than raw wall-clock time.
* **Firmware 1.2.x Silence Detector**: Firmware 1.2 (~8% fleet) does not transmit `power_lost`. A background worker checks for devices with silent heartbeats exceeding 18 minutes ($15\text{ min interval} + 3\text{ min jitter}$) and marks them dark.

---

## 3. Localization Algorithm (The 60% Missing Topology Solution)

A low-tension (LT) distribution network is **radial** (a tree rooted at a Distribution Transformer). The observable signature of a line break is a **live/dark boundary edge**: the last live pole upstream, and the first dark pole downstream.

### A. Complete Topology (40% DTs)
Where `seq_on_line` and `parent_pole_id` are recorded:
1. Traverses tree from root DT downwards.
2. Identifies boundary poles $P_d$ where $P_d$ is dark but its parent $P_u$ is live.
3. Groups all connected dark descendant poles under $P_d$ into **1 single fault ticket**.
4. **Confidence Score**: $95\%$.

### B. Missing Topology (60% DTs) — Geometric MST Ray-Tracing
Where `seq_on_line` and `parent_pole_id` are `null`:
1. Reconstructs tree topology geometrically using **Prim's Minimum Spanning Tree (MST)** rooted at DT GPS coordinates $(lat_{dt}, lon_{dt})$.
2. Computes pairwise spatial Euclidean/Haversine distances between poles ($\pm 4\text{m}$ accuracy).
3. Evaluates boundary dark poles on the reconstructed MST.
4. Sets `has_missing_topology = true`.
5. **Confidence Score**: $82\%$ (reduced by $13\%$ due to geometric inference).
6. **Failure Mode**: In rare dense urban alleyways where wires cross diagonally, MST may infer an adjacent pole as parent. The UI highlights *"Inferred MST Topology — walk 1 pole upstream to verify"* to maintain operator trust.

---

## 4. Noise Handling & Anti-False-Positive Rules

| Observed Event | System Action | Rationale |
|----------------|---------------|-----------|
| Single dark pole, children LIVE | **Marked as Sensor Anomaly (0 tickets)** | Physically impossible as line fault. Sensor/lamp point is dead. |
| All poles under DT dark | **1 DT Fault Ticket** | Blown HT fuse or transformer trip. |
| >90% poles under Feeder dark | **1 Feeder Fault Ticket** | Substation 11kV breaker tripped. |
| Telemetry matches Scheduled Outage | **Suppressed (0 tickets)** | Load-shedding schedule active (+40 min overrun buffer). |

---

## 5. REST & WebSocket API Surface

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/network/summary` | Substation, Feeder, DT, Pole, and Active Fault metrics |
| `GET` | `/api/network/poles` | Pole list with live/dark states and GPS |
| `POST` | `/api/telemetry/ingest` | Telemetry ingestion endpoint for IoT devices |
| `GET` | `/api/tickets` | Active and historical fault tickets |
| `PATCH` | `/api/tickets/:id/status` | Update ticket status (enforces telemetry verification) |
| `GET` | `/scheduled-outages` | Scheduled load-shedding feed API |
| `POST` | `/api/simulator/inject-span-fault` | Inject snapped conductor scenario |
| `POST` | `/api/simulator/inject-dt-fault` | Inject transformer outage scenario |
| `POST` | `/api/simulator/repair-fault` | Transmit restoration telemetry |
| `WS` | `/ws` | Real-time WebSocket state broadcasting |

---

## 6. AI Feature Justification

* **Feature**: Control Room Crew Dispatch Brief & Equipment Checklist Generator.
* **Why this spot**: Localization is deterministic, free, and instant via graph traversal; LLMs should NOT do graph traversal. An LLM excels at summarizing multi-variable fault contexts (transformer kVA, line material, pincode, missing topology status) into actionable crew checklists (e.g. *"50m 3x70 LT AB Cable, 250kVA HT fuse, 11kV discharge rods"*).
* **Fallback**: Features rule-based structured fallback if LLM endpoint is unavailable.
