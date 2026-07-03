import { Router } from 'express';
import { OrderSide, OrderType } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';
import { cancelOrder, placeOrder } from '../services/orderService';
import { prisma } from '../db/client';

const router = Router();

router.use(authMiddleware);

router.post('/', async (req, res) => {
  try {
    const { symbol, side, type, price, quantity } = req.body as {
      symbol?: string;
      side?: OrderSide;
      type?: OrderType;
      price?: number;
      quantity?: number;
    };

    if (!symbol || !side || !type || !quantity) {
      res.status(400).json({ error: 'symbol, side, type, and quantity are required' });
      return;
    }

    const order = await placeOrder(req.user!.userId, { symbol, side, type, price, quantity });
    res.status(201).json({
      ...order,
      price: order.price !== null ? Number(order.price) : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Order failed';
    res.status(400).json({ error: message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const order = await cancelOrder(req.user!.userId, req.params.id);
    res.json({
      ...order,
      price: order.price !== null ? Number(order.price) : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cancel failed';
    res.status(400).json({ error: message });
  }
});

router.get('/', async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(
      orders.map((o) => ({
        ...o,
        price: o.price !== null ? Number(o.price) : null,
      })),
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

export default router;
