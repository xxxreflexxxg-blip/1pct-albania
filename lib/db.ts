import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';

type Row = Record<string, any>;
type Client = { query: (text: string, params?: unknown[]) => Promise<Row[]>; exec: (text: string) => Promise<void> };

const g = globalThis as unknown as { __db?: Promise<Client> };

async function connect(): Promise<Client> {
  const url = process.env.DATABASE_URL || (process.env.VERCEL ? '' : 'pglite:./.data/db');
  if (!url) throw new Error('DATABASE_URL mungon. Vendose te Vercel → Environment Variables dhe bëj Redeploy.');
  if (url.startsWith('pglite:')) {
    // Databazë lokale (PostgreSQL në WASM) — për zhvillim dhe testim, pa server.
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = url.slice('pglite:'.length);
    fs.mkdirSync(path.dirname(path.resolve(dir)), { recursive: true });
    const db = new PGlite(dir);
    return {
      query: async (text, params = []) => (await db.query(text, params as any[])).rows as Row[],
      exec: async (text) => { await db.exec(text); },
    };
  }
  // PostgreSQL i vërtetë (Supabase, Neon, Railway…)
  const postgres = (await import('postgres')).default;
  const sql = postgres(url, { ssl: url.includes('localhost') ? false : 'require', max: 5, prepare: false });
  return {
    query: async (text, params = []) => (await sql.unsafe(text, params as any[])) as unknown as Row[],
    exec: async (text) => { await sql.unsafe(text); },
  };
}

async function init(): Promise<Client> {
  const c = await connect();
  await c.exec(SCHEMA_SQL);
  return c;
}

export function db(): Promise<Client> {
  if (!g.__db) g.__db = init().catch((e) => { g.__db = undefined; throw e; });
  return g.__db;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await (await db()).query(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const r = await q<T>(text, params);
  return r[0] ?? null;
}
