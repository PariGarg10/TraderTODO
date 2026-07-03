import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import { prisma } from './db/client';
import { priceFeed } from './marketdata/priceSimulator';
import { initWsHub, getWsHub } from './ws/hub';
import { restoreOrderBooks } from './services/orderService';
import authRoutes from './routes/auth';
import tickerRoutes from './routes/tickers';
import orderRoutes from './routes/orders';
import portfolioRoutes from './routes/portfolio';

const app = express();
const PORT = parseInt(process.env.PORT ?? '4000', 10);

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'TradePulse', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/tickers', tickerRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/portfolio', portfolioRoutes);

async function bootstrap() {
  const tickers = await prisma.ticker.findMany();
  const initialPrices = new Map(tickers.map((t) => [t.symbol, Number(t.lastPrice)]));

  await restoreOrderBooks();

  const server = http.createServer(app);
  const hub = initWsHub(server);

  priceFeed.onPriceUpdate((update) => {
    hub.broadcastPriceUpdate(update);
  });

  await priceFeed.start(
    tickers.map((t) => t.symbol),
    initialPrices,
  );

  server.listen(PORT, () => {
    console.log(`TradePulse server listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    await priceFeed.stop();
    await prisma.$disconnect();
    server.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

export { getWsHub };
