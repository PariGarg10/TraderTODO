# TradePulse (TraderTODO)

A real-time stock trading simulator built as a monorepo. TradePulse demonstrates a production-style architecture: heap-based order matching, WebSocket price feeds, Redis caching, PostgreSQL persistence, and a React dashboard with live candlestick charts.

## Architecture

```
┌─────────────┐     REST / WS      ┌──────────────────────────────────────┐
│  React UI   │ ◄────────────────► │  Express Server (port 4000)          │
│  (Vite)     │                    │  ┌────────────┐  ┌─────────────────┐ │
│  port 5173  │                    │  │ Matching   │  │ Price Feed      │ │
└─────────────┘                    │  │ Engine     │  │ (Simulated)     │ │
                                   │  └────────────┘  └────────┬────────┘ │
                                   │         │                    │        │
                                   │         ▼                    ▼        │
                                   │  ┌────────────┐       ┌───────────┐   │
                                   │  │ PostgreSQL │       │   Redis   │   │
                                   │  │ (Prisma)   │       │  (prices) │   │
                                   │  └────────────┘       └───────────┘   │
                                   └──────────────────────────────────────┘
```

### Directory layout

```
/server/src
  engine/       Order book + binary heaps (pure TypeScript, unit-tested)
  marketdata/   PriceFeed interface + SimulatedPriceFeed
  ws/           WebSocket hub + event contracts
  routes/       REST API (auth, orders, portfolio, tickers)
  db/           Prisma client
  cache/        Redis helpers
/client/src
  components/   Watchlist, OrderBook, OrderTicket, Portfolio, Chart
  hooks/        useWebSocket, usePrices, usePortfolio
  pages/        Auth + Dashboard
```

## Quick start

### Prerequisites

- Node.js 20+
- Docker (for PostgreSQL and Redis)

### 1. Start infrastructure

```bash
docker compose up -d
```

Postgres runs on **port 5433** (mapped from 5432 inside the container) to avoid conflicts with local Postgres installations.

### 2. Configure environment

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3. Install and migrate

```bash
npm install
cd server && npx prisma migrate dev && npm run db:seed
```

### 4. Run the app

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API health: http://localhost:4000/health

### Demo account

| Email | Password |
|-------|----------|
| demo@tradertodo.com | demo1234 |

Starting cash: **$100,000** virtual USD.

## How the matching engine works

Each ticker symbol has its own `OrderBook` with two **custom binary heaps**:

| Side | Heap type | Priority |
|------|-----------|----------|
| Bids (buys) | Max-heap | Highest price first; earliest timestamp wins ties |
| Asks (sells) | Min-heap | Lowest price first; earliest timestamp wins ties |

This is classic **price-time priority** — the same rule used by real exchanges.

### Core operations

- **`insert(order)`** — O(log n) add to the appropriate heap
- **`extractTop()`** — O(log n) remove the best resting order
- **`remove(orderId)`** — O(log n) cancel via an id→index map (no linear scan)

### Matching flow

1. An incoming **BUY** walks the sell heap while `bestAsk ≤ limitPrice` (always for market buys).
2. An incoming **SELL** walks the buy heap while `bestBid ≥ limitPrice` (always for market sells).
3. Each match fills `min(buyRemaining, sellRemaining)` at the **resting order's price**.
4. Unfilled **limit** orders rest in the book; unfilled **market** remainder is cancelled.

The engine lives in `/server/src/engine/` with zero I/O dependencies — run tests with:

```bash
npm test -w server
```

### Swapping in a real price feed

Implement the `PriceFeed` interface in `/server/src/marketdata/priceFeed.ts`. The simulator in `priceSimulator.ts` is a drop-in `SimulatedPriceFeed`; replace the exported `priceFeed` singleton with an Alpha Vantage or Yahoo Finance adapter without touching the matching engine or WebSocket layer.

## API overview

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/auth/register | — | Create account |
| POST | /api/auth/login | — | JWT login |
| GET | /api/tickers | — | All symbols + live prices |
| POST | /api/orders | JWT | Place order |
| DELETE | /api/orders/:id | JWT | Cancel resting order |
| GET | /api/orders | JWT | Order history |
| GET | /api/portfolio | JWT | Holdings, cash, P&L |

### WebSocket events (`/ws`)

**Server → client:** `price:update`, `orderbook:update`, `order:filled`, `portfolio:update`

**Client → server:** `subscribe:tickers`, `unsubscribe:tickers`

Clients only receive price ticks for symbols they subscribe to.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start server + client concurrently |
| `npm run build` | Build both workspaces |
| `npm test -w server` | Run matching engine unit tests |
| `npm run db:seed -w server` | Seed tickers + demo user |

## Tech stack

- **Backend:** Node.js, TypeScript, Express, `ws`, Prisma, PostgreSQL, Redis (`ioredis`)
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, `lightweight-charts`

---

Built incrementally as **TraderTODO / TradePulse** — designed to showcase exchange-grade order matching for portfolio and interview discussions.
