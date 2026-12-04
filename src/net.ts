import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import type { Lang } from "./texts";

export const AVATARS = ["🐱", "🐶", "🦊", "🐼", "🐸", "🦄", "🐙", "🦉", "🐯", "🐵", "🐧", "🦖"];

export interface Player {
  id: string;
  name: string;
  avatar: string;
  joinedAt: number;
}

export interface Progress {
  id: string;
  pos: number;
  total: number;
  wpm: number;
  accuracy: number;
  errors: number;
  elapsedMs: number;
  finished: boolean;
}

export interface StartMsg {
  from: string;
  text: string;
  lang: Lang;
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeCode(len = 5): string {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
  realtime: { params: { eventsPerSecond: 20 } },
});

// Todo lo que llega de otros jugadores se trata como no confiable.
function num(v: unknown, max: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(v, 0), max) : 0;
}

export class Room {
  players: Player[] = [];
  onPlayers: () => void = () => {};
  onStart: (m: StartMsg) => void = () => {};
  onProgress: (p: Progress) => void = () => {};
  onReset: () => void = () => {};

  private constructor(
    readonly code: string,
    readonly me: Player,
    private channel: RealtimeChannel,
  ) {}

  /** El host es el jugador que entró primero; si se va, pasa al siguiente. */
  get hostId(): string | undefined {
    return this.players[0]?.id;
  }

  get isHost(): boolean {
    return this.hostId === this.me.id;
  }

  static join(code: string, me: Player): Promise<Room> {
    return new Promise((resolve, reject) => {
      const channel = client.channel(`teclazo:${code}`, {
        config: { presence: { key: me.id }, broadcast: { self: true } },
      });
      const room = new Room(code, me, channel);
      let ready = false;
      const timeout = setTimeout(() => {
        if (!ready) {
          room.leave();
          reject(new Error("No se pudo conectar con el servidor."));
        }
      }, 10000);

      channel
        .on("presence", { event: "sync" }, () => {
          room.syncPlayers();
          if (!ready) {
            if (room.players.some((p) => p.id === me.id)) {
              ready = true;
              clearTimeout(timeout);
              resolve(room);
            }
          } else {
            room.onPlayers();
          }
        })
        .on("broadcast", { event: "start" }, ({ payload }) => room.handleStart(payload))
        .on("broadcast", { event: "progress" }, ({ payload }) => room.handleProgress(payload))
        .on("broadcast", { event: "reset" }, ({ payload }) => {
          if (payload?.from === room.hostId) room.onReset();
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await channel.track(me);
          } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !ready) {
            clearTimeout(timeout);
            reject(new Error("No se pudo conectar con el servidor."));
          }
        });
    });
  }

  private syncPlayers(): void {
    const state = this.channel.presenceState<Player>();
    const list: Player[] = [];
    for (const metas of Object.values(state)) {
      const m = metas[0];
      if (!m || typeof m.id !== "string") continue;
      list.push({
        id: m.id,
        name: String(m.name ?? "").slice(0, 16) || "Jugador",
        avatar: AVATARS.includes(m.avatar) ? m.avatar : AVATARS[0],
        joinedAt: num(m.joinedAt, 1e15),
      });
    }
    list.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    this.players = list;
  }

  private handleStart(p: any): void {
    if (!p || p.from !== this.hostId) return;
    if (p.lang !== "es" && p.lang !== "en") return;
    if (typeof p.text !== "string" || p.text.length < 1 || p.text.length > 1000) return;
    this.onStart({ from: p.from, text: p.text, lang: p.lang });
  }

  private handleProgress(p: any): void {
    if (!p || typeof p.id !== "string" || p.id === this.me.id) return;
    this.onProgress({
      id: p.id,
      pos: num(p.pos, 1000),
      total: num(p.total, 1000),
      wpm: num(p.wpm, 1000),
      accuracy: num(p.accuracy, 100),
      errors: num(p.errors, 100000),
      elapsedMs: num(p.elapsedMs, 3.6e6),
      finished: p.finished === true,
    });
  }

  sendProgress(p: Progress): void {
    void this.channel.send({ type: "broadcast", event: "progress", payload: p });
  }

  start(text: string, lang: Lang): void {
    void this.channel.send({ type: "broadcast", event: "start", payload: { from: this.me.id, text, lang } });
  }

  reset(): void {
    void this.channel.send({ type: "broadcast", event: "reset", payload: { from: this.me.id } });
  }

  leave(): void {
    void this.channel.untrack();
    void client.removeChannel(this.channel);
  }
}
