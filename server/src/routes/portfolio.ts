import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import { getPortfolio } from '../services/orderService';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const portfolio = await getPortfolio(req.user!.userId);
    res.json(portfolio);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch portfolio' });
  }
});

export default router;
