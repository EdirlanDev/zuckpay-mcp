/**
 * Rate limiter de janela fixa por chave, compartilhado pelo servidor HTTP e
 * pelo OAuth.
 */

export const MAX_RATE_LIMIT_KEYS = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;

/**
 * Rate limiter de janela fixa por chave. Sem dependências, O(1) por hit.
 *
 * O mapa tem TETO (`maxKeys`): sem ele, uma chave controlável pelo cliente
 * (ver `clientIp`) permite inflar a tabela até estourar a memória do processo.
 * Cheio, tenta um sweep oportunista e só então recusa — negar request é
 * degradação temporária, OOM derruba o serviço inteiro.
 */
export function createRateLimiter(
  limit: number,
  windowMs: number = RATE_LIMIT_WINDOW_MS,
  maxKeys: number = MAX_RATE_LIMIT_KEYS,
) {
  const hits = new Map<string, { count: number; windowStart: number }>();

  /** Remove janelas expiradas (chamado por timer, não no hot path). */
  function sweep(now: number = Date.now()): void {
    for (const [key, entry] of hits) {
      if (now - entry.windowStart >= windowMs) {
        hits.delete(key);
      }
    }
  }

  function check(key: string, now: number = Date.now()): { ok: boolean; retryAfterSec: number } {
    const entry = hits.get(key);

    if (entry !== undefined && now - entry.windowStart < windowMs) {
      entry.count += 1;
      if (entry.count > limit) {
        return {
          ok: false,
          retryAfterSec: Math.max(1, Math.ceil((entry.windowStart + windowMs - now) / 1000)),
        };
      }
      return { ok: true, retryAfterSec: 0 };
    }

    // Janela nova. Se a tabela está no teto, limpa o que expirou antes de crescer.
    if (entry === undefined && hits.size >= maxKeys) {
      sweep(now);
      if (hits.size >= maxKeys) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)) };
      }
    }

    hits.set(key, { count: 1, windowStart: now });
    return { ok: true, retryAfterSec: 0 };
  }

  return { check, sweep, size: () => hits.size };
}
