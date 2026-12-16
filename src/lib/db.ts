// Database access.
//
// Local / Node (dev, tests, any Node server): SQLite file through better-sqlite3.
// Deployed on Cloudflare (Freebuff Sites): Cloudflare D1, which is SQLite too.
// Both drivers speak the same SQL, so every query in the app is plain SQLite SQL.
//
// Set VIVA_DB_DRIVER=d1 to force D1. It is set in the Cloudflare wrangler config.

import { SCHEMA_STATEMENTS } from './schema';

// Node built-ins are loaded on demand (never at module load), so this module can
// also be bundled for Cloudflare Workers, where the D1 driver is used instead.

export interface RunResult {
  changes: number;
  lastRowId?: number;
}

export interface SqlDb {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<RunResult>;
}

type Param = string | number | null;

function cleanParams(params?: unknown[]): Param[] {
  return (params ?? []).map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number') return Number.isFinite(p) ? p : null;
    if (typeof p === 'string') return p;
    return JSON.stringify(p);
  });
}

export function newId(prefix: string): string {
  const uuid = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid.replace(/-/g, '').slice(0, 12)}`;
}

// ---------------------------------------------------------------------------
// Node driver: better-sqlite3
// ---------------------------------------------------------------------------

interface NodeStatement {
  all(...params: Param[]): unknown[];
  get(...params: Param[]): unknown;
  run(...params: Param[]): { changes: number; lastInsertRowid: number | bigint };
}
interface NodeDatabase {
  prepare(sql: string): NodeStatement;
  pragma(sql: string): unknown;
  exec(sql: string): unknown;
}

let nodeDb: NodeDatabase | null = null;

interface NodeBuiltins {
  fs: { mkdirSync(dir: string, opts: { recursive: boolean }): void };
  path: { join(...parts: string[]): string; dirname(p: string): string };
}

function builtin<T>(name: string): T {
  const proc = process as unknown as { getBuiltinModule?: (n: string) => unknown };
  if (proc.getBuiltinModule) return proc.getBuiltinModule(name) as T;
  // eslint-disable-next-line no-eval
  return (eval('require') as NodeRequire)(name) as T;
}

function loadBetterSqlite3(): new (filename: string) => NodeDatabase {
  const proc = process as unknown as { getBuiltinModule?: (name: string) => unknown };
  const mod = proc.getBuiltinModule?.('node:module') as { createRequire?: (p: string) => NodeRequire } | undefined;
  const req: NodeRequire = mod?.createRequire
    ? mod.createRequire(builtin<NodeBuiltins['path']>('node:path').join(process.cwd(), 'package.json'))
    : (eval('require') as NodeRequire);
  return req('better-sqlite3') as new (filename: string) => NodeDatabase;
}

function getNodeDb(): NodeDatabase {
  if (nodeDb) return nodeDb;
  const g = globalThis as unknown as { __vivaNodeDb?: NodeDatabase };
  if (g.__vivaNodeDb) {
    nodeDb = g.__vivaNodeDb;
    return nodeDb;
  }
  const fs = builtin<NodeBuiltins['fs']>('node:fs');
  const path = builtin<NodeBuiltins['path']>('node:path');
  const file = process.env.VIVA_DB_PATH || path.join(process.cwd(), 'data', 'viva.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const Database = loadBetterSqlite3();
  const d = new Database(file);
  try {
    d.pragma('journal_mode = WAL');
    d.pragma('foreign_keys = ON');
    d.pragma('busy_timeout = 5000');
  } catch {
    // pragmas are best-effort (e.g. in-memory databases)
  }
  g.__vivaNodeDb = d;
  nodeDb = d;
  return d;
}

const nodeDriver: SqlDb = {
  async all<T>(sql: string, params?: unknown[]): Promise<T[]> {
    return getNodeDb().prepare(sql).all(...cleanParams(params)) as T[];
  },
  async get<T>(sql: string, params?: unknown[]): Promise<T | undefined> {
    return getNodeDb().prepare(sql).get(...cleanParams(params)) as T | undefined;
  },
  async run(sql: string, params?: unknown[]): Promise<RunResult> {
    const r = getNodeDb().prepare(sql).run(...cleanParams(params));
    return { changes: r.changes, lastRowId: Number(r.lastInsertRowid) };
  },
};

// ---------------------------------------------------------------------------
// Cloudflare D1 driver
// ---------------------------------------------------------------------------

interface D1Prepared {
  bind(...values: Param[]): D1Prepared;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number; last_row_id?: number } }>;
}
interface D1Database {
  prepare(sql: string): D1Prepared;
}

async function getD1(): Promise<D1Database> {
  const mod = await import('@opennextjs/cloudflare');
  const ctx = await mod.getCloudflareContext({ async: true });
  const env = ctx.env as unknown as Record<string, unknown>;
  const d1 = (env.DB ?? (env as { db?: unknown }).db) as D1Database | undefined;
  if (!d1) throw new Error('Cloudflare D1 binding "DB" is not available.');
  return d1;
}

const d1Driver: SqlDb = {
  async all<T>(sql: string, params?: unknown[]): Promise<T[]> {
    const d1 = await getD1();
    const res = await d1.prepare(sql).bind(...cleanParams(params)).all<T>();
    return res.results ?? [];
  },
  async get<T>(sql: string, params?: unknown[]): Promise<T | undefined> {
    const d1 = await getD1();
    const row = await d1.prepare(sql).bind(...cleanParams(params)).first<T>();
    return row ?? undefined;
  },
  async run(sql: string, params?: unknown[]): Promise<RunResult> {
    const d1 = await getD1();
    const res = await d1.prepare(sql).bind(...cleanParams(params)).run();
    return { changes: res.meta?.changes ?? 0, lastRowId: res.meta?.last_row_id };
  },
};

// ---------------------------------------------------------------------------
// Driver selection + one-time schema + seed
// ---------------------------------------------------------------------------

export function useD1(): boolean {
  const mode = (process.env.VIVA_DB_DRIVER || '').toLowerCase();
  if (mode === 'd1') return true;
  if (mode === 'node' || mode === 'sqlite') return false;
  if (!mode) {
    // Running on Cloudflare Workers (deployed site): use D1 automatically.
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (ua === 'Cloudflare-Workers') return true;
  }
  return false;
}

export function getDriver(): SqlDb {
  return useD1() ? d1Driver : nodeDriver;
}

let readyPromise: Promise<void> | null = null;

async function migrate(d: SqlDb): Promise<void> {
  for (const stmt of SCHEMA_STATEMENTS) {
    await d.run(stmt);
  }
  // Lightweight column migrations for databases created by older builds.
  try {
    const cols = await d.all<{ name: string }>(`PRAGMA table_info(marks)`);
    const names = new Set(cols.map((c) => c.name));
    if (names.size > 0) {
      if (!names.has('moderated')) await d.run(`ALTER TABLE marks ADD COLUMN moderated INTEGER NOT NULL DEFAULT 0`);
      if (!names.has('original_score')) await d.run(`ALTER TABLE marks ADD COLUMN original_score REAL`);
    }
  } catch {
    // Fresh databases already have every column. Ignore if the driver refuses PRAGMA.
  }
}

/** Get a ready database handle (schema + seed applied on first use). */
export async function db(): Promise<SqlDb> {
  const d = getDriver();
  if (!readyPromise) {
    readyPromise = (async () => {
      await migrate(d);
      const { seedIfNeeded } = await import('./seed');
      await seedIfNeeded(d);
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
  return d;
}

/** For tests: reset the cached "ready" flag after switching databases. */
export function resetDbCache(): void {
  readyPromise = null;
  nodeDb = null;
  const g = globalThis as unknown as { __vivaNodeDb?: NodeDatabase };
  delete g.__vivaNodeDb;
}

export const iso = (): string => new Date().toISOString();
