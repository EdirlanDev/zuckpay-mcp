/**
 * Selagem de payloads do OAuth (AES-256-GCM), sem guardar nada em banco.
 *
 * O servidor é stateless: client_id registrado, código de autorização, access
 * token e refresh token são blobs autenticados e cifrados que SÓ este serviço
 * consegue abrir. O token carrega a credencial da API do tenant, então a
 * cifragem não é enfeite: sem ela, qualquer um que visse um token leria o
 * Client Secret.
 *
 * - Uma chave por finalidade (HKDF sobre o segredo do serviço): um blob de um
 *   tipo nunca abre como outro, mesmo que o atacante troque o campo `typ`.
 * - `typ` entra também como AAD do GCM, pelo mesmo motivo.
 * - Formato: base64url( versão(1) | iv(12) | tag(16) | cifrado ).
 * - Expiração dentro do payload (`exp`, segundos epoch), conferida na abertura.
 */

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";

export type SealType = "client" | "code" | "access" | "refresh" | "form";

const VERSION_BYTE = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_SECRET_LENGTH = 32;

export class SealError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SealError";
  }
}

export interface Sealer {
  seal(type: SealType, payload: Readonly<Record<string, unknown>>, ttlSeconds: number): string;
  /** Devolve o payload ou undefined (adulterado, tipo errado, expirado, malformado). */
  open(type: SealType, token: string, nowSeconds?: number): Record<string, unknown> | undefined;
}

export function createSealer(secret: string): Sealer {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new SealError(`Segredo do OAuth curto demais (mínimo ${MIN_SECRET_LENGTH} caracteres).`);
  }
  const keys = new Map<SealType, Buffer>();
  function keyFor(type: SealType): Buffer {
    let key = keys.get(type);
    if (key === undefined) {
      key = Buffer.from(
        hkdfSync(
          "sha256",
          Buffer.from(secret, "utf8"),
          Buffer.from("zuckpay-mcp-oauth-v1", "utf8"),
          Buffer.from(`seal:${type}`, "utf8"),
          32,
        ),
      );
      keys.set(type, key);
    }
    return key;
  }

  return {
    seal(type, payload, ttlSeconds) {
      const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
      const plain = Buffer.from(JSON.stringify({ ...payload, exp }), "utf8");
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", keyFor(type), iv);
      cipher.setAAD(Buffer.from(type, "utf8"));
      const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
      const tag = cipher.getAuthTag();
      return Buffer.concat([Buffer.from([VERSION_BYTE]), iv, tag, encrypted]).toString("base64url");
    },

    open(type, token, nowSeconds = Math.floor(Date.now() / 1000)) {
      if (token.length < 40 || token.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(token)) {
        return undefined;
      }
      let raw: Buffer;
      try {
        raw = Buffer.from(token, "base64url");
      } catch {
        return undefined;
      }
      if (raw.length < 1 + IV_BYTES + TAG_BYTES + 2 || raw[0] !== VERSION_BYTE) {
        return undefined;
      }
      const iv = raw.subarray(1, 1 + IV_BYTES);
      const tag = raw.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
      const encrypted = raw.subarray(1 + IV_BYTES + TAG_BYTES);
      try {
        const decipher = createDecipheriv("aes-256-gcm", keyFor(type), iv);
        decipher.setAAD(Buffer.from(type, "utf8"));
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]);
        const parsed: unknown = JSON.parse(plain.toString("utf8"));
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          return undefined;
        }
        const record = parsed as Record<string, unknown>;
        if (typeof record.exp !== "number" || record.exp <= nowSeconds) {
          return undefined;
        }
        return record;
      } catch {
        return undefined;
      }
    },
  };
}
