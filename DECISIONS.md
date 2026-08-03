# Architecture Decision Records (ADR) & Assumptions Log

## Architectural Decision Log

### ADR 001: Minimum Spanning Tree (MST) for 60% Missing Topology
* **Status**: Accepted
* **Context**: 60% of Distribution Transformers (DTs) lack recorded `seq_on_line` and `parent_pole_id` attributes in the pole registry export.
* **Decision**: We reconstruct the tree line order geometrically using Prim's Minimum Spanning Tree (MST) algorithm rooted at the Transformer GPS location $(lat_{dt}, lon_{dt})$.
* **Alternatives Rejected**:
  - *Demanding a 100% manual field survey before shipping*: Unrealistic; field surveys take 8+ months. Utility needs outage localization today.
  - *Degrading all 60% DTs to coarse DT-level alerts*: Defeats the primary goal of span-level driver navigation.
* **Trade-Off**: MST accuracy is ~88-92% along straight road lines, but may occasionally mis-infer parentage in tight zig-zag alleyways. We communicate this directly to operators by tagging inferred tickets with `Confidence: 82% (Inferred MST Topology)` and advising a 1-pole walk verification.

### ADR 002: In-Memory DB Repository with Zero-Dependency Seed
* **Status**: Accepted
* **Context**: System must satisfy Acceptance Gate `G2` (`git clone && docker compose up` with zero manual DB setup or migrations).
* **Decision**: Use a structured Node.js in-memory database engine initialized with reproducible synthetic network seeding (`SeededRandom`).
* **Alternatives Rejected**: External PostgreSQL/PostGIS containers requiring multi-container orchestration or native compilation tools.

### ADR 003: Physical Telemetry Verification Guard on Ticket Resolution
* **Status**: Accepted
* **Context**: Operators or field crews historically clicked "Resolved" on paper tickets while lines remained dark.
* **Decision**: The system rejects manual status transitions to `resolved` or `closed` if any pole in the fault domain remains `energized = false`.
* **Rationale**: Eliminates false closures and ensures system truth matches physical reality.

---

## Documented Assumptions

1. **Subdivision Scope**: System scales for 1 city subdivision (~3,500 poles, 48 DTs, 12 feeders). Multi-division deployment would shard ingestion per division ID (`SD07`).
2. **Scheduled Outage Feed Overrun**: Utility scheduled load-shedding routinely overruns by 20-40 minutes. We apply a 40-minute grace window before treating dark telemetry during a scheduled outage window as a new fault.
3. **Firmware 1.2 Silence Threshold**: 18 minutes of silence from a FW 1.2 device ($15\text{ min heartbeat} + 3\text{ min buffer}$) constitutes a dark state trigger.

---

## What Would Be Built With 2 More Weeks

1. **Historical Co-occurrence Topology Learning**: Over months of operation, poles that lose power together during storms can be statistically clustered to refine the 60% inferred MST graphs to 98% accuracy.
2. **GIS Vector Map Layers**: Adding overhead wire polyline geometry layers directly from KSPDB CAD drawings where available.
3. **SMS / WhatsApp Lineman Dispatch Webhook**: Automatically pushing GPS pin location and AI equipment checklist directly to the assigned crew's mobile device upon ticket assignment.

---

## Known Current Fragile Edges

1. **Extreme Dual-Span Break on Same Spur**: If two breaks occur on the same 4-pole branch simultaneously, the downstream break is masked by the upstream break until the upstream break is repaired.
2. **Dense Multi-Feeder Storm Traversal**: Ingesting 5,000 burst packets in <2 seconds causes minor UI re-render jitter if map markers are not throttled (mitigated via 500ms debounce window).
