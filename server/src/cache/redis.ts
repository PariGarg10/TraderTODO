import Redis from 'ioredis';

let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  }
  return redis;
}

export async function setPrice(symbol: string, price: number, timestamp: number): Promise<void> {
  const r = getRedis();
  await r.hset(`price:${symbol}`, { price: price.toString(), timestamp: timestamp.toString() });
}

export async function getPrice(symbol: string): Promise<{ price: number; timestamp: number } | null> {
  const r = getRedis();
  const data = await r.hgetall(`price:${symbol}`);
  if (!data.price) return null;
  return { price: parseFloat(data.price), timestamp: parseInt(data.timestamp, 10) };
}

export async function getAllPrices(symbols: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  await Promise.all(
    symbols.map(async (symbol) => {
      const p = await getPrice(symbol);
      if (p) result.set(symbol, p.price);
    }),
  );
  return result;
}

export async function disconnectRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
