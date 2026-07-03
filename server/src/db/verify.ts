import 'dotenv/config';
import { prisma } from './client';

async function main() {
  const tickerCount = await prisma.ticker.count();
  const userCount = await prisma.user.count();
  console.log(`DB reachable — tickers: ${tickerCount}, users: ${userCount}`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
