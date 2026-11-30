# 🗺️ deadline-map

> A dependency-aware infrastructure deadline and blast-radius monitor engineered to track expiring certificates, domains, runtimes, tokens, and trials—and map each deadline to the services that break when it lapses.

![Python](https://img.shields.io/badge/Python-3.12+-blue.svg?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688.svg?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB.svg?style=flat-square&logo=react&logoColor=black)
![DuckDB](https://img.shields.io/badge/Database-DuckDB-FFF000.svg?style=flat-square&logo=duckdb&logoColor=black)
![Pytest](https://img.shields.io/badge/Tests-Pytest-0A9EDC.svg?style=flat-square&logo=pytest&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI-GitHub_Actions-2088FF.svg?style=flat-square&logo=github-actions&logoColor=white)

---

## 🎯 Overview

**deadline-map** solves a common operational blind spot in small-team and solo infrastructure: tracking expiration dates in isolation without knowing what actually breaks when they pass. Instead of checking scattered dashboards or guessing impact, `deadline-map` models resources (`tls_cert`, `domain`, `runtime`, `token`, `trial`) and the services that depend on them in a single `deadlines.yml` inventory.

It validates definitions up front with Pydantic v2, evaluates automated and manual deadlines, computes priority and blast radius within a configurable lookahead window, records snapshots in DuckDB, exports Prometheus gauge metrics, dispatches **rich color-coded Discord embeds** (plus Slack, Microsoft Teams, Telegram, and SMTP email alerts), and serves a dark-mode React dashboard with one-click test alert dispatching via FastAPI.

---

## 💻 Development Environment

This project was natively engineered and tested in the following environment:

- **Operating System:** Arch Linux (Wayland / Hyprland)
- **Terminal Environment:** `sunraku` (ZSH / Foot)
- **Core Languages:** Python 3.14, Node.js
- **Package Management:** `pip` / `venv` (Backend), `npm` (Frontend)

---

## 🚀 Installation & Execution

`deadline-map` includes a Python CLI, a FastAPI backend with Prometheus/JSON/Alert endpoints, a `systemd` timer for Linux, and a React + Vite web dashboard.

### 1. Backend & CLI Setup

1. **Create and activate a virtual environment, then install in editable mode:**
```bash
python -m venv .venv
source .venv/bin/activate  # On Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -e "backend[dev]"

```

2. **Run the automated test suite (`pytest` — 14 tests covering probes, blast radius, DuckDB, API, and Discord embeds):**

```bash
pytest -v

```

3. **Run a CLI status check (with optional DuckDB history, Prometheus metrics, and alert dispatch):**

```bash
deadline-map status --file examples/deadlines.yml --offline
deadline-map status --file examples/deadlines.yml --offline --db snapshots.duckdb --metrics-out metrics.prom

```

### 2. Alert Channel Configuration (`.env`)

Create a `.env` file in the project root (`~/Projects/deadline-map/.env`) to enable automated or on-demand notifications:

```env
# Discord Webhook (renders color-coded embeds with severity, owner, priority, and action block)
DISCORD_WEBHOOK_URL=[https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN](https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN)

# Optional additional channels
SLACK_WEBHOOK_URL=
TEAMS_WEBHOOK_URL=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
ALERT_EMAIL_RECIPIENT=
SMTP_HOST=localhost
ALERT_DAYS=30,14,7,1

```

> **Security Note:** Keep `.env` untracked in Git (`.gitignore`) so webhook URLs and bot tokens never leak into version control.

### 3. FastAPI Server & Web Dashboard Setup

1. **Build the production frontend bundle and start FastAPI (serves both API and UI on port `8000`):**

```bash
cd frontend && npm install && npm run build && cd ..
deadline-map serve --file examples/deadlines.yml

```

2. **Or run Vite in development mode with live `/api` proxying in a separate terminal:**

```bash
cd frontend
npm run dev

```

3. **Access the application:**

* **Unified App (FastAPI serving built UI + API):** `http://127.0.0.1:8000`
* **Vite Dev Server (with `/api` proxy to `:8000`):** `http://localhost:5173`
* **Backend API & Swagger Docs:** `http://127.0.0.1:8000/docs`
* **Prometheus Metrics Endpoint:** `http://127.0.0.1:8000/metrics`

---

## 🏗️ System Architecture

```text
[ deadlines.yml Inventory ] ───────┐
                                   ▼
                     [ Pydantic v2 Schema Validator ]
                                   │
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
     [ Automated Probes ]                [ Manual Deadlines ]
  (TLS ssl, RDAP, endoflife.date)        (Tokens, Trials, Rotation)
                 │                                   │
                 └─────────────────┬─────────────────┘
                                   ▼
                 [ Blast-Radius & Priority Graph Engine ]
                 /                 │                 \
                ▼                  ▼                  ▼
   [ DuckDB Snapshots ]   [ Rich Discord Embeds ]  [ FastAPI + React UI ]
   [ Prometheus /metrics ]  [ Slack/Teams/TG/SMTP ] [ /api/status & /api/alerts/dispatch ]

```

---

## 🛠️ Tech Stack

* **Backend API Framework:** `FastAPI` + `Uvicorn` (`/health`, `/api/status`, `/api/history`, `/api/alerts/dispatch`, `/metrics`)
* **CLI Framework:** `Typer` (`deadline-map status`, `deadline-map serve`, `deadline-map version`)
* **Schema & Validation:** `Pydantic` v2 + `PyYAML`
* **Probes & HTTP Client:** Python `ssl`/`socket`, `httpx` (`rdap.org`, `endoflife.date`, and webhook delivery)
* **Alerting & Integrations:** Rich Discord Embeds (`embeds` payload with color-coded severity borders), Slack, Microsoft Teams, Telegram Bot API, and SMTP Email
* **History & Metrics:** `DuckDB` snapshots + Prometheus textfile/HTTP gauges
* **Testing:** `Pytest` + FastAPI `TestClient` (14 deterministic offline tests)
* **Frontend UI:** `React` + `Vite` (8-tab dashboard + interactive `AlertDispatchButton` with structured card parsing)
* **Automation & CI/CD:** `systemd` service/timer + `GitHub Actions` (`ubuntu-latest` + `windows-latest` matrix)

---

## 📂 Project Structure

```text
deadline-map/
├── backend/
│   ├── app/
│   │   ├── alerts/
│   │   │   ├── config.py        # .env loader & alert threshold/channel configuration
│   │   │   └── notifier.py      # 30/14/7/1d rules + Discord embeds, Slack, Teams, TG & SMTP
│   │   ├── graph/
│   │   │   └── blast_radius.py  # Dependency mapping, criticality weights, priority scoring
│   │   ├── history/
│   │   │   └── store.py         # DuckDB snapshot persistence
│   │   ├── inventory/
│   │   │   ├── loader.py        # YAML inventory loader helpers
│   │   │   └── models.py        # Pydantic models & cross-reference validation
│   │   ├── probes/
│   │   │   ├── domain_rdap.py   # RDAP domain expiration probe
│   │   │   ├── models.py        # ProbeResult & threshold classification
│   │   │   ├── runtime_eol.py   # endoflife.date runtime lifecycle probe
│   │   │   └── tls_cert.py      # TLS certificate expiration probe
│   │   ├── cli.py               # Typer CLI entry point
│   │   ├── main.py              # FastAPI application factory & routes
│   │   └── metrics.py           # Prometheus gauge exporter
│   ├── tests/                   # 14 Pytest unit, alert embed, and API tests
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── AlertDispatchButton.jsx  # One-click test alert button & structured card parser
│   │   ├── App.jsx              # 8-tab blast-radius dashboard & dependency graph UI
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js           # Vite config with /api proxy to FastAPI (:8000)
├── examples/
│   └── deadlines.yml            # Sample resource + service dependency inventory
├── systemd/
│   ├── deadline-map.service     # Oneshot systemd unit
│   └── deadline-map.timer       # Daily scheduled timer
├── .github/workflows/ci.yml     # Cross-platform Python (Linux/Windows) + Vite build CI
├── .env                         # Local webhook & SMTP credentials (gitignored)
├── .gitignore
└── README.md

```

---

## 🚀 Key Features

* **Dependency-First Blast Radius:** Connects each expiring resource to specific dependent services, criticality levels (`low`, `medium`, `high`), outage impacts, and renewal hints.
* **Rich Discord Embeds & Multi-Channel Alerts:** Formats outgoing Discord webhooks as structured embed cards with color-coded left borders (red for `CRITICAL`/`EXPIRED`, amber for `WARNING`), inline metadata fields (`Timing`, `Priority`, `Owner`), impacted service lists, and syntax-highlighted remediation actions.
* **Interactive UI Alert Dispatcher:** Trigger `POST /api/alerts/dispatch` directly from the top header bar or the **Alerts** tab (`AlertDispatchButton.jsx`) and inspect parsed alert cards in real time.
* **Strict Inventory Validation:** Catches duplicate IDs, missing kind-specific fields, invalid threshold ranges, and references to undefined resources before checks run.
* **Offline-Testable Probes & Alerts:** Supports injectable fetchers and senders so all 14 unit and API tests run deterministically offline while live runs query TLS, RDAP, `endoflife.date`, and configured alert channels.
* **DuckDB History & Prometheus Metrics:** Stores periodic snapshots in DuckDB and exposes `deadline_map_services_at_risk`, `deadline_map_deadlines_in_window`, `deadline_map_days_remaining`, and `deadline_map_priority_score`.

---

## ⚙️ Custom Tweaks & Architecture Decisions

* **Single DuckDB Store:** Uses DuckDB directly for snapshot persistence and analytical queries rather than maintaining separate operational and analytics databases.
* **Injectable External Boundaries:** TLS, RDAP, `endoflife.date`, and webhook/email senders accept callables so tests verify threshold edge cases and Discord embed structures without network calls.
* **Vite Dev Proxy + Static Serving:** Configures `/api` proxying in `vite.config.js` for seamless hot-reload development on `:5173`, while `deadline-map serve` serves the compiled `frontend/dist` bundle directly on `:8000`.

---

## 🛠️ System Tweaks & Troubleshooting

* **Port `8000` Already in Use:** If `deadline-map serve` reports `address already in use`, stop any background service holding port `8000` (for example `systemctl --user stop chaos-api.service` or `pkill -f "uvicorn"`) before starting `deadline-map serve`.
* **`.env` Formatting:** Ensure each variable in `.env` starts on its own line (`DISCORD_WEBHOOK_URL=https://...`) so `alert_config_from_env()` parses it cleanly.
* **Editable Install Without Build Isolation:** If running `pip install --no-build-isolation` inside a fresh `.venv` fails on `setuptools`, run `pip install -e "backend[dev]"` with build isolation enabled.
* **Offline vs. Live Probes:** Pass `--offline` (or keep **Offline mode** checked in the **Settings** tab) during local/CI runs when skipping live external TLS/RDAP/`endoflife.date` lookups.

---

**Author:** [Braveen R](https://braveenr.linklee.in/)

*Targeting entry-level Cloud Computing, DevOps, and Site Reliability Engineering roles.*

---

## ✌️ Wrapping Up

`deadline-map` focuses on the real cause of many preventable outages: an expiring dependency whose blast radius nobody mapped in advance. Run the checks, watch the risk window, and catch expirations before they hit production! 🚀

See you in the terminal!

