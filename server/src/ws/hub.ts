import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { PriceUpdate } from '../marketdata/priceFeed';
import { matchingEngine } from '../engine/matchingEngine';
import {
  ClientEvent,
  parseClientEvent,
  serializeServerEvent,
  ServerEvent,
} from './events';

interface ClientState {
  ws: WebSocket;
  subscriptions: Set<string>;
  userId?: string;
}

export class WsHub {
  private wss: WebSocketServer;
  private clients = new Set<ClientState>();

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => {
      const state: ClientState = { ws, subscriptions: new Set() };
      this.clients.add(state);

      ws.on('message', (data) => {
        const event = parseClientEvent(data.toString());
        if (event) this.handleClientEvent(state, event);
      });

      ws.on('close', () => this.clients.delete(state));
    });
  }

  setUserId(ws: WebSocket, userId: string): void {
    for (const client of this.clients) {
      if (client.ws === ws) client.userId = userId;
    }
  }

  private handleClientEvent(state: ClientState, event: ClientEvent): void {
    if (event.type === 'subscribe:tickers') {
      for (const symbol of event.payload) {
        state.subscriptions.add(symbol.toUpperCase());
        this.sendOrderBookUpdate(state, symbol.toUpperCase());
      }
    } else if (event.type === 'unsubscribe:tickers') {
      for (const symbol of event.payload) {
        state.subscriptions.delete(symbol.toUpperCase());
      }
    }
  }

  broadcastPriceUpdate(update: PriceUpdate): void {
    const event: ServerEvent = {
      type: 'price:update',
      payload: update,
    };
    const msg = serializeServerEvent(event);
    for (const client of this.clients) {
      if (client.subscriptions.has(update.symbol) && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(msg);
      }
    }
  }

  broadcastOrderBook(symbol: string): void {
    for (const client of this.clients) {
      if (client.subscriptions.has(symbol)) {
        this.sendOrderBookUpdate(client, symbol);
      }
    }
  }

  sendToUser(userId: string, event: ServerEvent): void {
    const msg = serializeServerEvent(event);
    for (const client of this.clients) {
      if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(msg);
      }
    }
  }

  private sendOrderBookUpdate(client: ClientState, symbol: string): void {
    const snapshot = matchingEngine.getOrderBookSnapshot(symbol);
    const event: ServerEvent = {
      type: 'orderbook:update',
      payload: {
        symbol,
        bestBid: snapshot.bestBid,
        bestAsk: snapshot.bestAsk,
        depth: { bids: snapshot.bids, asks: snapshot.asks },
      },
    };
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serializeServerEvent(event));
    }
  }
}

let hub: WsHub | null = null;

export function initWsHub(server: Server): WsHub {
  hub = new WsHub(server);
  return hub;
}

export function getWsHub(): WsHub {
  if (!hub) throw new Error('WebSocket hub not initialized');
  return hub;
}
