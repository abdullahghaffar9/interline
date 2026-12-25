import { DurableObject } from 'cloudflare:workers';
import type { Env } from './index.js';

interface Seat {
  id: string;
  name: string;
  lang: string;
  joinedAt: number;
  /** Message budget, refilled over time. */
  tokens: number;
  at: number;
}

const MAX_PEOPLE = 2;
const MAX_MESSAGE = 32_000; // A connection offer with video is around 6 KB.
const PER_SECOND = 20;
const BURST = 120;

/**
 * Introduces two browsers to each other, then mostly stays out of the way: sound and picture go directly between
 * them. If a direct connection is impossible, caption text can still pass through here. Nothing is stored.
 * Sockets hibernate, so an idle room costs nothing.
 */
export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override async fetch(request: Request): Promise<Response> {
    const query = new URL(request.url).searchParams;
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const id = (query.get('id') ?? '').slice(0, 40) || crypto.randomUUID();

    // Someone reconnecting after a dropped connection takes their own seat back.
    for (const old of this.ctx.getWebSockets(id)) old.close(4001, 'replaced');
    const others = this.others(id);
    if (others.length >= MAX_PEOPLE) {
      server.accept();
      server.close(4003, 'full');
      return new Response(null, { status: 101, webSocket: client });
    }

    const now = Date.now();
    const seat: Seat = {
      id,
      name: (query.get('name') ?? '').trim().slice(0, 40) || 'Guest',
      lang: (query.get('lang') ?? 'en').slice(0, 5),
      joinedAt: now,
      tokens: BURST,
      at: now,
    };
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment(seat);

    const other = others[0];
    const peer = other && this.seat(other);
    // The newcomer makes the first offer and gives way if both offer at once.
    server.send(JSON.stringify({ type: 'welcome', peer: peer && person(peer), polite: true }));
    other?.send(JSON.stringify({ type: 'joined', peer: person(seat), polite: false }));
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const seat = this.seat(ws);
    if (!seat || typeof message !== 'string' || message.length > MAX_MESSAGE) return ws.close(1009, 'bad message');
    const now = Date.now();
    seat.tokens = Math.min(BURST, seat.tokens + ((now - seat.at) / 1000) * PER_SECOND) - 1;
    seat.at = now;
    if (seat.tokens < 0) return ws.close(4008, 'too many messages');
    ws.serializeAttachment(seat);
    for (const other of this.others(seat.id)) other.send(message);
  }

  override webSocketClose(ws: WebSocket, _code: number, reason: string): void {
    const seat = this.seat(ws);
    if (seat && reason !== 'replaced') this.leave(seat.id);
  }

  override webSocketError(ws: WebSocket): void {
    const seat = this.seat(ws);
    if (seat) this.leave(seat.id);
  }

  private leave(id: string): void {
    // A replaced socket can close after the new one opened. That person has not left.
    if (this.ctx.getWebSockets(id).some((s) => s.readyState === WebSocket.OPEN)) return;
    for (const other of this.others(id)) other.send(JSON.stringify({ type: 'left' }));
  }

  private others(id: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((s) => s.readyState === WebSocket.OPEN && this.seat(s)?.id !== id);
  }

  private seat(ws: WebSocket): Seat | undefined {
    return (ws.deserializeAttachment() as Seat | null) ?? undefined;
  }
}

const person = (s: Seat) => ({ id: s.id, name: s.name, lang: s.lang });
