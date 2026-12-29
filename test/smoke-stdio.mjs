/**
 * Abre o servidor já montado (dist/index.js) e pede a lista de tools, como um
 * cliente MCP faz. JavaScript puro e sem dependências, para rodar também na
 * versão mínima de Node, onde o vitest não roda. Não chama a API da ZuckPay.
 *
 * Uso: ZUCKPAY_CLIENT_ID=x ZUCKPAY_CLIENT_SECRET=y node test/smoke-stdio.mjs
 */

import { spawn } from "node:child_process";
import process from "node:process";
import { clearTimeout, setTimeout } from "node:timers";
import { fileURLToPath, URL } from "node:url";

const LIMITE_MS = 20_000;
const entrada = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const servidor = spawn(process.execPath, [entrada], { stdio: ["pipe", "pipe", "pipe"] });

let erros = "";
let saida = "";
let terminou = false;

function encerrar(codigo, mensagem) {
  if (terminou) return;
  terminou = true;
  clearTimeout(relogio);
  servidor.kill();
  process.stderr.write(`Node ${process.version}: ${mensagem}\n`);
  process.exitCode = codigo;
}

const relogio = setTimeout(
  () => encerrar(1, `sem resposta em ${LIMITE_MS} ms\n${erros}`),
  LIMITE_MS,
);

servidor.on("error", (err) => encerrar(1, `não abriu (${err.message})`));
servidor.on("exit", (codigo) =>
  encerrar(1, `saiu antes de responder (código ${codigo})\n${erros}`),
);
servidor.stderr.on("data", (parte) => (erros += parte));
servidor.stdout.on("data", (parte) => {
  saida += parte;
  const linhas = saida.split("\n");
  saida = linhas.pop() ?? "";
  for (const linha of linhas) {
    if (linha.trim() === "") continue;
    const mensagem = JSON.parse(linha);
    if (mensagem.id !== 2) continue;
    const total = mensagem.result?.tools?.length ?? 0;
    encerrar(total > 0 ? 0 : 1, total > 0 ? `OK, ${total} tools` : "não listou nenhuma tool");
  }
});

const enviar = (mensagem) =>
  servidor.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...mensagem })}\n`);

enviar({
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "smoke", version: "1.0.0" },
  },
});
enviar({ method: "notifications/initialized" });
enviar({ id: 2, method: "tools/list" });
