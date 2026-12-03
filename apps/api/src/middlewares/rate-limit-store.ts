import type { ClientRateLimitInfo, IncrementResponse, Options, Store } from 'express-rate-limit';
import type { PrismaClient } from '../generated/prisma/client.js';

interface HitRow {
  hits: number;
  resetAt: Date;
}

/**
 * Store de express-rate-limit sobre Postgres (tabla `rate_limit_hits`).
 * Todas las instancias de la API comparten los contadores, así un límite de "5 por hora"
 * vale para el sitio entero y no 5 por cada servidor.
 *
 * Cada límite usa su propio prefijo (`login-ip:`, `unlock-user:` …) para no mezclar contadores.
 * El incremento es UN solo `INSERT … ON CONFLICT`: atómico aunque lleguen pedidos simultáneos.
 */
export class PostgresRateLimitStore implements Store {
  /** Los contadores no viven en memoria: no hace falta avisar de reutilizaciones. */
  readonly localKeys = false;
  private windowMs = 60_000;

  constructor(
    private readonly prisma: PrismaClient,
    readonly prefix: string,
  ) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private key(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const rows = await this.prisma.$queryRaw<HitRow[]>`
      SELECT hits, reset_at AS "resetAt"
      FROM rate_limit_hits
      WHERE key = ${this.key(key)} AND reset_at > now()`;
    const row = rows[0];
    return row ? { totalHits: row.hits, resetTime: row.resetAt } : undefined;
  }

  async increment(key: string): Promise<IncrementResponse> {
    // Si la ventana venció, el contador vuelve a 1 con una ventana nueva.
    const rows = await this.prisma.$queryRaw<HitRow[]>`
      INSERT INTO rate_limit_hits (key, hits, reset_at)
      VALUES (${this.key(key)}, 1, now() + make_interval(secs => ${this.windowMs / 1000}))
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limit_hits.reset_at <= now() THEN 1
                    ELSE rate_limit_hits.hits + 1 END,
        reset_at = CASE WHEN rate_limit_hits.reset_at <= now() THEN EXCLUDED.reset_at
                        ELSE rate_limit_hits.reset_at END
      RETURNING hits, reset_at AS "resetAt"`;
    const row = rows[0];
    if (!row) throw new Error('El rate limit no devolvió el contador');
    return { totalHits: row.hits, resetTime: row.resetAt };
  }

  async decrement(key: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE rate_limit_hits SET hits = GREATEST(hits - 1, 0)
      WHERE key = ${this.key(key)} AND reset_at > now()`;
  }

  async resetKey(key: string): Promise<void> {
    await this.prisma.$executeRaw`DELETE FROM rate_limit_hits WHERE key = ${this.key(key)}`;
  }
}
