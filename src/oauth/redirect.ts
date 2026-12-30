/**
 * Política de redirect_uri do OAuth.
 *
 * Este é o ponto que decide se um link malicioso consegue desviar o código de
 * autorização: o atacante registra um cliente com o redirect_uri DELE e manda
 * a vítima para a tela de autorização. Por isso NÃO aceitamos qualquer
 * endereço: só clientes MCP conhecidos.
 *
 * - https em domínios de clientes MCP conhecidos (host exato ou subdomínio).
 * - http só em loopback (127.0.0.1, localhost, [::1]): o código vai para a
 *   máquina da própria vítima, que o atacante não alcança.
 * - Esquemas nativos de editores (cursor://, vscode://).
 * - Extras por MCP_OAUTH_REDIRECT_HOSTS (domínios separados por vírgula).
 *
 * Nunca aceitamos fragmento, credencial embutida nem javascript:/data:.
 */

const DEFAULT_HTTPS_HOSTS = [
  "claude.ai",
  "claude.com",
  "anthropic.com",
  "chatgpt.com",
  "openai.com",
  "cursor.com",
  "cursor.sh",
  "windsurf.com",
  "codeium.com",
];

const NATIVE_SCHEMES = new Set(["cursor:", "vscode:", "vscode-insiders:", "windsurf:"]);
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

export interface RedirectPolicy {
  /** true se o redirect_uri pode ser registrado/usado. */
  allows(redirectUri: string): boolean;
}

function hostMatches(host: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

export function createRedirectPolicy(extraHosts: readonly string[] = []): RedirectPolicy {
  const httpsHosts = [
    ...DEFAULT_HTTPS_HOSTS,
    ...extraHosts.map((h) => h.trim().toLowerCase()).filter((h) => h !== ""),
  ];
  return {
    allows(redirectUri) {
      if (redirectUri.length === 0 || redirectUri.length > 2048) {
        return false;
      }
      let url: URL;
      try {
        url = new URL(redirectUri);
      } catch {
        return false;
      }
      if (url.hash !== "" || url.username !== "" || url.password !== "") {
        return false;
      }
      if (url.protocol === "https:") {
        return hostMatches(url.hostname.toLowerCase(), httpsHosts);
      }
      if (url.protocol === "http:") {
        return LOOPBACK_HOSTS.has(url.hostname.toLowerCase());
      }
      return NATIVE_SCHEMES.has(url.protocol);
    },
  };
}

/** Host legível para mostrar na tela de autorização. */
export function describeRedirect(redirectUri: string): string {
  try {
    const url = new URL(redirectUri);
    return url.protocol === "https:" || url.protocol === "http:" ? url.host : url.protocol;
  } catch {
    return "endereço inválido";
  }
}
