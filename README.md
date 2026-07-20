# device-catalog-core

A reusable TypeScript library for scraping, normalizing, and persisting Medtronic cardiac-rhythm medical device product data. It is the core engine consumed by higher-level apps such as **data-catalog-api**.

---

## a) What this application does

`device-catalog-core` scrapes Medtronic’s public cardiac-rhythm product catalog, normalizes the results into a consistent device model, and optionally stores them in SQLite (or any custom repository you plug in).

**Pipeline:**

1. Fetch the Medtronic cardiac-rhythm listing page and extract the public Coveo search token (`TokenExtractor`).
2. Query Coveo (HIPAA Search API) for product groups: pacing systems, cardiac monitoring, CRT, and ICDs (`CoveoSearchClient`).
3. For each matching product, fetch the detail page, parse metadata and model numbers (`HtmlParser`), and map them to a `DeviceType` (`Pacer` | `ICD` | `Loop`) via `DeviceNormalizer`.
4. Persist devices (and model numbers) through `IDeviceRepository` — default backend is SQLite (`SqliteDeviceRepository`); an in-memory backend is also included for tests/demos.

**Two consumption modes:**

| Mode | Entry point | Persistence |
|------|-------------|-------------|
| Full service | `DeviceService` | Yes (SQLite by default) |
| Scraper only | `ScraperFacade` | No — returns `IDevice[]` in memory |

---

## b) Tech stack

| Layer | Technology |
|-------|------------|
| Language | TypeScript (ES2020, CommonJS) |
| Runtime | Node.js 20+ (uses native `fetch`) |
| HTML parsing | [cheerio](https://cheerio.js.org/) |
| Persistence | [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) |
| Search source | Medtronic Coveo Search API (HIPAA endpoint) |
| Testing | Jest + ts-jest |
| Build | `tsc` |

---

## c) How to run it locally

### Prerequisites

- Node.js **20+**
- npm
- Build tools for native modules (`better-sqlite3`) — Xcode CLT on macOS, or the usual build-essential / Python toolchain on Linux

### Step-by-step

```bash
# 1. Clone the repo
git clone https://github.com/varunnagineni/device-catalog-core.git
cd device-catalog-core

# 2. Install dependencies (also runs `prepare` → `npm run build`)
npm install

# 3. Build TypeScript → dist/
npm run build

# 4. Run the test suite
npm test

# Optional: watch mode / coverage
npm run test:watch
npm run test:coverage
```

### Quick local usage (scrape + store)

Create a small script (e.g. `scratch.ts`) in the project root:

```typescript
import { DeviceService } from './src/service/DeviceService';

async function main() {
  const svc = new DeviceService({ dbPath: './data/devices.db' });

  // Auto-scrapes if the DB is empty, then returns all devices
  const devices = await svc.getAllDevices();
  console.log(`Loaded ${devices.length} devices`);
  console.log(devices.slice(0, 2));
}

main().catch(console.error);
```

Run it:

```bash
npx tsx scratch.ts
```

> Network access is required for a live scrape (Medtronic + Coveo). Tests mock HTTP and do not need the network.

---

## d) Available APIs

This package is a **library**, not an HTTP server. Its public API is the set of methods on `DeviceService` (and optionally `ScraperFacade`). An HTTP layer such as **data-catalog-api** typically wraps these methods behind REST routes.

### `DeviceService` (primary API)

| Method | Description |
|--------|-------------|
| `getAllDevices()` | Returns all stored devices. Auto-scrapes if the DB is empty. |
| `getFilteredDevices(filter)` | Returns devices matching optional `type`, `name`, and/or `modelNumber`. Auto-scrapes if the DB is empty. |
| `getById(id)` | Returns one device by numeric ID. Throws with `statusCode: 404` if missing. |
| `triggerScrape()` | Forces a full scrape and upserts into the repository. Returns a `ScrapeSummary`. |

### `ScraperFacade` (scraper-only)

| Method | Description |
|--------|-------------|
| `run()` | Scrapes Medtronic and returns `IDevice[]` with **no** persistence. |

### Filter & result shapes

```typescript
// DeviceFilter (all fields optional)
{ type?: 'Pacer' | 'ICD' | 'Loop'; name?: string; modelNumber?: string }

// IDevice
{
  id?: number;
  name: string;
  url: string;
  description: string;
  type: 'Pacer' | 'ICD' | 'Loop';
  models: { modelNumber: string; connectors?: number }[];
  scrapedAt?: Date;
}

// ScrapeSummary
{ inserted: number; updated: number; scrapedAt: Date }
```

### Typical HTTP mapping (when used via data-catalog-api)

If your API app exposes these over HTTP (e.g. on port `3001`), the usual mapping is:

| HTTP | Maps to |
|------|---------|
| `GET /api/devices` | `getAllDevices()` |
| `GET /api/devices?type=ICD&name=...&modelNumber=...` | `getFilteredDevices(filter)` |
| `GET /api/devices/:id` | `getById(id)` |
| `POST /api/scrape` | `triggerScrape()` |

Exact paths and ports live in **data-catalog-api**, not in this repo.

---

## e) Sample API requests

### Library usage (this package)

```typescript
import { DeviceService, DeviceType, ScraperFacade } from 'device-catalog-core';

const svc = new DeviceService({ dbPath: './data/devices.db' });

// All devices (auto-scrape if empty)
const all = await svc.getAllDevices();

// Filter by type
const icds = await svc.getFilteredDevices({ type: DeviceType.ICD });

// Filter by name substring / model number
const filtered = await svc.getFilteredDevices({
  name: 'Micra',
  modelNumber: 'MC2VR01',
});

// Single device
const one = await svc.getById(1);

// Force a fresh scrape
const summary = await svc.triggerScrape();
// → { inserted: 40, updated: 42, scrapedAt: 2026-07-20T... }

// Scraper only (no DB)
const scraped = await new ScraperFacade().run();
```

### Sample HTTP requests (via data-catalog-api)

Adjust host/port to match your API app (example uses `localhost:3001`):

```bash
# List all devices
curl -s http://localhost:3001/api/devices | jq .

# Filter by type
curl -s 'http://localhost:3001/api/devices?type=ICD' | jq .

# Filter by name and model number
curl -s 'http://localhost:3001/api/devices?name=Micra&modelNumber=MC2VR01' | jq .

# Get one device by id
curl -s http://localhost:3001/api/devices/1 | jq .

# Trigger an on-demand scrape
curl -s -X POST http://localhost:3001/api/scrape | jq .
```

**Example scrape response:**

```json
{
  "inserted": 40,
  "updated": 42,
  "scrapedAt": "2026-07-20T12:00:00.000Z"
}
```

**Example device response:**

```json
{
  "id": 1,
  "name": "Micra VR2 leadless pacemaker",
  "url": "https://www.medtronic.com/en-ca/healthcare-professionals/products/cardiac-rhythm/pacing-systems/pacemakers/micra-vr2-leadless-pacemaker.html",
  "description": "Micra VR2 provides an unmatched leadless pacing experience for patients with bradycardia.",
  "type": "Pacer",
  "models": [{ "modelNumber": "MC2VR01" }],
  "scrapedAt": "2026-07-20T12:00:00.000Z"
}
```

---

## Project layout

```
src/
  service/       DeviceService — primary public API
  scraper/       MedtronicScraper + ScraperFacade
  http/          HttpClient, TokenExtractor, CoveoSearchClient
  parser/        HtmlParser (detail-page models + meta)
  normalizer/    DeviceNormalizer + TerminologyMap
  db/            SQLite + in-memory repositories
  models/        IDevice, DeviceFilter, DeviceType, …
  interfaces/    IDeviceRepository, IScraperModule
  errors/        NetworkError, ParseError, NotFoundError
```

