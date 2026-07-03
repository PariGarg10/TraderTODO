import { Router } from 'express';
import { prisma } from '../db/client';
import { getPrice } from '../cache/redis';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const tickers = await prisma.ticker.findMany({ orderBy: { symbol: 'asc' } });
    const enriched = await Promise.all(
      tickers.map(async (t) => {
        const cached = await getPrice(t.symbol);
        const price = cached?.price ?? Number(t.lastPrice);
        return {
          symbol: t.symbol,
          name: t.name,
          lastPrice: price,
          timestamp: cached?.timestamp ?? Date.now(),
        };
      }),
    );
    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tickers' });
  }
});

export default router;
