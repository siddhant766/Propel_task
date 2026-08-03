# Deployment & Troubleshooting Guide — KSPDB System

## 1. Prerequisites

- **Docker Desktop**: v24.0+ (with Compose v2.0+)
- **Node.js** (Optional, for local non-Docker development): v20.0+ or v24.0+

---

## 2. One-Command Setup

```bash
git clone https://github.com/your-username/kspdb-outage-system.git
cd kspdb-outage-system
docker compose up --build
```

Access the system at **[http://localhost:3000](http://localhost:3000)**.

---

## 3. Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `PORT` | HTTP & WebSocket server port | No | `3000` |
| `NODE_ENV` | Environment mode (`production` or `development`) | No | `production` |
| `OPENAI_API_KEY` | Optional OpenAI key for AI Dispatch briefs | No | *Empty (Rule fallback active)* |

---

## 4. Verification Steps

1. Open `http://localhost:3000` in a private browser window.
2. Verify the pre-seeded network loads on the Leaflet map.
3. Open the **Interactive Fault Simulator** top bar and click **Inject Span Fault**.
4. Observe a pulsing red span appearing on the map and 1 single ticket created in the incident queue.
5. Click **Simulate Physical Line Repair** and confirm ticket status transitions to `verified` $\rightarrow$ `closed`.

---

## 5. Troubleshooting Section (Actual Failure Modes Hit)

### A. Port 3000 Conflict
* **Symptom**: `Error: listen EADDRINUSE: address already in use :::3000`
* **Fix**: Change port mapping in `docker-compose.yml`:
  ```yaml
  ports:
    - "8080:3000"
  ```
  Then access at `http://localhost:8080`.

### B. WebSocket Upgrade Failed Behind Reverse Proxy
* **Symptom**: Console error `WebSocket connection to 'ws://localhost:3000/ws' failed`.
* **Fix**: Ensure proxy headers pass WebSocket upgrades (`Upgrade: $http_upgrade`, `Connection: "Upgrade"`). In Vite dev mode, `ws: true` is configured in `vite.config.ts`.

### C. ARM64 (Apple Silicon M-series) vs x86 Docker Image Build
* **Symptom**: Native compilation errors during `better-sqlite3` build on ARM containers.
* **Fix**: The Dockerfile uses `node:22-alpine` with zero native compilation dependencies, ensuring 100% cross-platform compatibility across Mac M-chips, Windows, and Linux x86 hosts.

### D. Cold Start Timeout on Free Cloud Tiers (Render / Fly.io)
* **Symptom**: Initial page load takes 30-50 seconds when accessing live demo URL.
* **Fix**: Free tier containers sleep after 15 minutes of inactivity. Wait 45 seconds for initial container boot.

---

## 6. System Reset Command

To restore the system to a clean state:
* Click **Reset Network** in the top navigation header.
* Or issue HTTP POST request:
  ```bash
  curl -X POST http://localhost:3000/api/simulator/reset
  ```
