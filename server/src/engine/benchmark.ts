/**
 * Matching engine throughput benchmark.
 *
 * Measures matchOrder / cancelOrder against a warm book with realistic order
 * flow. Pure in-memory: no database, Redis, or network in the timed section.
 *
 * Run with: npx tsx src/engine/benchmark.ts
 */
import { OrderBook } from './orderBook';
import { BookOrder } from './types';

const WARMUP_ORDERS = 50_000;
const MEASURED_ORDERS = 300_000;
const BASE_PRICE = 100;
const PRICE_BAND = 2;

let seq = 0;

/**
 * Deterministic PRNG so runs are comparable across invocations.
 * (mulberry32)
 */
function makeRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeOrder(rand: () => number, marketRatio: number): BookOrder {
  seq += 1;
  const side = rand() < 0.5 ? 'BUY' : 'SELL';
  const isMarket = rand() < marketRatio;
  // Prices cluster around BASE_PRICE so incoming orders frequently cross,
  // exercising the multi-fill path rather than only resting.
  const price = BASE_PRICE + (rand() - 0.5) * 2 * PRICE_BAND;
  return {
    id: `o${seq}`,
    userId: 'bench',
    symbol: 'BENCH',
    side,
    type: isMarket ? 'MARKET' : 'LIMIT',
    price: isMarket ? null : Math.round(price * 100) / 100,
    quantity: 1 + Math.floor(rand() * 100),
    filledQuantity: 0,
    status: 'OPEN',
    createdAt: seq,
  };
}

function formatNum(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function benchmarkMatching(marketRatio: number, label: string): void {
  const rand = makeRandom(12345);
  const book = new OrderBook('BENCH');

  // Warm the book (and let the JIT settle) before timing.
  for (let i = 0; i < WARMUP_ORDERS; i++) {
    book.matchOrder(makeOrder(rand, marketRatio));
  }

  const orders: BookOrder[] = [];
  for (let i = 0; i < MEASURED_ORDERS; i++) {
    orders.push(makeOrder(rand, marketRatio));
  }

  let totalTrades = 0;
  const start = process.hrtime.bigint();
  for (let i = 0; i < MEASURED_ORDERS; i++) {
    totalTrades += book.matchOrder(orders[i]).trades.length;
  }
  const elapsedNs = process.hrtime.bigint() - start;

  const elapsedSec = Number(elapsedNs) / 1e9;
  const perSec = MEASURED_ORDERS / elapsedSec;
  const usPerOrder = (Number(elapsedNs) / 1000) / MEASURED_ORDERS;

  console.log(`\n${label}`);
  console.log(`  orders processed : ${formatNum(MEASURED_ORDERS)}`);
  console.log(`  trades generated : ${formatNum(totalTrades)}`);
  console.log(`  elapsed          : ${elapsedSec.toFixed(3)} s`);
  console.log(`  throughput       : ${formatNum(perSec)} orders/sec`);
  console.log(`  latency          : ${usPerOrder.toFixed(2)} µs/order (mean)`);
}

function benchmarkCancellation(): void {
  const rand = makeRandom(999);
  const book = new OrderBook('BENCH');
  const restingIds: string[] = [];

  // Build a deep book of non-crossing orders so nothing matches away:
  // bids far below and asks far above the mid.
  const COUNT = 200_000;
  for (let i = 0; i < COUNT; i++) {
    seq += 1;
    const isBuy = i % 2 === 0;
    const order: BookOrder = {
      id: `c${seq}`,
      userId: 'bench',
      symbol: 'BENCH',
      side: isBuy ? 'BUY' : 'SELL',
      type: 'LIMIT',
      price: isBuy ? 50 - rand() * 10 : 150 + rand() * 10,
      quantity: 10,
      filledQuantity: 0,
      status: 'OPEN',
      createdAt: seq,
    };
    book.matchOrder(order);
    restingIds.push(order.id);
  }

  // Cancel in shuffled order to hit arbitrary heap positions, not just the top.
  for (let i = restingIds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [restingIds[i], restingIds[j]] = [restingIds[j], restingIds[i]];
  }

  let cancelled = 0;
  const start = process.hrtime.bigint();
  for (const id of restingIds) {
    if (book.cancelOrder(id)) cancelled += 1;
  }
  const elapsedNs = process.hrtime.bigint() - start;

  const elapsedSec = Number(elapsedNs) / 1e9;
  console.log(`\nCancellation (remove-by-id from a ${formatNum(COUNT)}-order book)`);
  console.log(`  cancels executed : ${formatNum(cancelled)}`);
  console.log(`  elapsed          : ${elapsedSec.toFixed(3)} s`);
  console.log(`  throughput       : ${formatNum(cancelled / elapsedSec)} cancels/sec`);
  console.log(`  latency          : ${((Number(elapsedNs) / 1000) / cancelled).toFixed(2)} µs/cancel (mean)`);
}

function main(): void {
  console.log('TradePulse matching engine benchmark');
  console.log(`node ${process.version} | ${process.platform} ${process.arch}`);

  benchmarkMatching(0.0, 'Limit orders only (mixed crossing / resting)');
  benchmarkMatching(0.1, 'Mixed flow (90% limit, 10% market)');
  benchmarkCancellation();
  console.log('');
}

main();
