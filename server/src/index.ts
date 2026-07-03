import 'dotenv/config';
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = parseInt(process.env.PORT ?? '4000', 10);

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'TradePulse', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`TradePulse server listening on http://localhost:${PORT}`);
});
