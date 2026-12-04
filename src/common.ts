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


// Todo lo que llega de otros jugadores se trata como no confiable.
export function num(v: unknown, max: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(v, 0), max) : 0;
}

