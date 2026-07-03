import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const TICKERS: { symbol: string; name: string; lastPrice: number }[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', lastPrice: 178.5 },
  { symbol: 'MSFT', name: 'Microsoft Corporation', lastPrice: 415.2 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', lastPrice: 141.8 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', lastPrice: 178.9 },
  { symbol: 'TSLA', name: 'Tesla Inc.', lastPrice: 248.3 },
  { symbol: 'META', name: 'Meta Platforms Inc.', lastPrice: 505.6 },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', lastPrice: 875.4 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', lastPrice: 198.7 },
  { symbol: 'V', name: 'Visa Inc.', lastPrice: 279.3 },
  { symbol: 'JNJ', name: 'Johnson & Johnson', lastPrice: 156.2 },
  { symbol: 'WMT', name: 'Walmart Inc.', lastPrice: 165.8 },
  { symbol: 'PG', name: 'Procter & Gamble Co.', lastPrice: 162.4 },
  { symbol: 'MA', name: 'Mastercard Inc.', lastPrice: 478.9 },
  { symbol: 'UNH', name: 'UnitedHealth Group Inc.', lastPrice: 527.1 },
  { symbol: 'HD', name: 'The Home Depot Inc.', lastPrice: 385.6 },
  { symbol: 'DIS', name: 'The Walt Disney Company', lastPrice: 112.3 },
  { symbol: 'BAC', name: 'Bank of America Corp.', lastPrice: 35.8 },
  { symbol: 'XOM', name: 'Exxon Mobil Corporation', lastPrice: 108.4 },
  { symbol: 'NFLX', name: 'Netflix Inc.', lastPrice: 628.5 },
  { symbol: 'ADBE', name: 'Adobe Inc.', lastPrice: 525.7 },
  { symbol: 'CRM', name: 'Salesforce Inc.', lastPrice: 298.2 },
  { symbol: 'INTC', name: 'Intel Corporation', lastPrice: 43.6 },
  { symbol: 'AMD', name: 'Advanced Micro Devices Inc.', lastPrice: 168.9 },
  { symbol: 'INFY', name: 'Infosys Limited', lastPrice: 18.45 },
  { symbol: 'RELIANCE', name: 'Reliance Industries Limited', lastPrice: 1456.75 },
  { symbol: 'TCS', name: 'Tata Consultancy Services', lastPrice: 3890.5 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', lastPrice: 1678.25 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Limited', lastPrice: 1124.6 },
  { symbol: 'SBIN', name: 'State Bank of India', lastPrice: 625.4 },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Limited', lastPrice: 1189.3 },
];

async function main() {
  console.log('Seeding database...');

  const passwordHash = await bcrypt.hash('demo1234', 10);

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@tradertodo.com' },
    update: {},
    create: {
      email: 'demo@tradertodo.com',
      passwordHash,
      cashBalance: 100000,
    },
  });

  console.log(`Demo user: ${demoUser.email} (id: ${demoUser.id})`);

  for (const ticker of TICKERS) {
    await prisma.ticker.upsert({
      where: { symbol: ticker.symbol },
      update: { lastPrice: ticker.lastPrice },
      create: ticker,
    });
  }

  const tickerCount = await prisma.ticker.count();
  const userCount = await prisma.user.count();

  // Demo holdings so sell/match flows work out of the box
  const aapl = TICKERS.find((t) => t.symbol === 'AAPL')!;
  await prisma.holding.upsert({
    where: { userId_symbol: { userId: demoUser.id, symbol: 'AAPL' } },
    update: {},
    create: {
      userId: demoUser.id,
      symbol: 'AAPL',
      quantity: 100,
      avgPrice: aapl.lastPrice,
    },
  });

  console.log(`Seeded ${tickerCount} tickers and ${userCount} user(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
