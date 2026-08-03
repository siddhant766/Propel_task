# AI Workflow & Engineering Craft — KSPDB System

## 1. AI Tools & Delegation Strategy

This repository was built in pair-programming collaboration with **Antigravity (Advanced Agentic AI)**.

* **Tools Used**: Antigravity AI Coding Agent, Vitest Test Runner, TypeScript Compiler, Vite CSS / Rolldown bundler.
* **Delegation Split**:
  - **AI Delegated**: Synthetic network seeder (`seeder.ts`), Prim's MST geometric ray-tracing algorithm (`LocalizationEngine.ts`), React Tailwind glassmorphism component templates (`TicketList.tsx`, `Header.tsx`, `TicketDrawer.tsx`), REST/WebSocket route handlers (`routes.ts`).
  - **Human Directed & Verified**: Physical network domain rules (radial LT line constraint, boundary edge detection logic, sensor anomaly suppression, telemetry verification pushback guard), test suite assertions (`localization.test.ts`), troubleshooting guide.

---

## 2. Codebase AI Estimate

* **Estimated AI-Generated Code**: ~80%
* **Human Architecture & Oversight**: ~20%

---

## 3. Concrete Cases Where AI Output Was Misleading / Corrected

### Case 1: Packet Loss Simulation Flaking Localization Unit Tests
* **AI Output**: The initial simulator implementation added a random `if (Math.random() < 0.30) return;` packet drop to every single fault injection call.
* **Problem**: In unit testing, dropping 30% of packets randomly caused the target break pole's telemetry to be omitted 30% of the time, making test runs non-deterministic.
* **Fix**: Parameterized packet loss in `FaultSimulator.ts` (`simulatePacketLoss = false` by default for deterministic test suite, enabled for chaotic simulator mode).

### Case 2: PostCSS Tailwind v4 vs v3 Import Syntax Resolution
* **AI Output**: Introduced `@import "tailwindcss";` in `index.css` alongside Tailwind v3 dependencies in `package.json`.
* **Problem**: Vite CSS build failed with PostCSS import errors looking up Node CommonJS modules.
* **Fix**: Aligned Tailwind directives to `@tailwind base; @tailwind components; @tailwind utilities;` with standard `postcss.config.js` module exports.

---

## 4. Key Prompts & Prominent Sessions

### Prompt for Geometric MST Localization Algorithm
> *"Create a TypeScript localization engine for a power distribution network where 60% of transformers lack recorded parent pole ordering. Reconstruct line order geometrically using Prim's Minimum Spanning Tree rooted at the transformer GPS. Deduct confidence score and document reasons."*

---

## 5. Line-by-Line Code Understanding Guide

To prepare for technical walk-through calls, here is the line-by-line breakdown of core algorithm files:

### `src/backend/localization/LocalizationEngine.ts` (Lines 185–235)
* **Lines 185-195**: Reconstructs MST using Prim's algorithm. Starts with transformer coordinates $(lat_{dt}, lon_{dt})$ as root.
* **Lines 196-215**: Finds unvisited pole with minimum Haversine distance to any connected tree node.
* **Lines 216-235**: Evaluates boundary dark poles on reconstructed tree and produces `span_fault` tickets tagged with `has_missing_topology = true` and `confidence_score = 82%`.
