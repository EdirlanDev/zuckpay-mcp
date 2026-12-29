/**
 * A documentação acompanha o código?
 *
 * O README já ficou sem variáveis que o servidor lê, e a referência entregue às
 * IAs seguiu oferecendo um endpoint que a API tinha tirado do ar.
 */

import { readdir, readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "../src/client.js";
import { VERSION } from "../src/config.js";
import { registerPrompts } from "../src/prompts/index.js";
import { registerDocsResource } from "../src/resources/docs.js";
import { registerAllTools } from "../src/tools/index.js";

const RAIZ = new URL("../", import.meta.url);
// eslint-disable-next-line security/detect-non-literal-fs-filename -- só caminhos fixos deste repositório
const ler = (caminho: string): Promise<string> => readFile(new URL(caminho, RAIZ), "utf8");

const config = Object.freeze({
  clientId: "client_teste_123456",
  clientSecret: "secret_teste_ABCDEF",
  baseUrl: "https://api.exemplo.com.br/conta",
  enableWithdraw: false,
});

const server = new McpServer({ name: "teste", version: "0.0.0" });
registerAllTools(server, createClient(config), config);
registerDocsResource(server);
registerPrompts(server);
const client = new Client({ name: "teste", version: "0.0.0" });

beforeAll(async () => {
  const [ladoCliente, ladoServidor] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(ladoServidor), client.connect(ladoCliente)]);
});

afterAll(async () => {
  await client.close();
  await server.close();
});

async function referencia(): Promise<string> {
  const { contents } = await client.readResource({ uri: "zuckpay://docs/api" });
  return (contents[0] as { text: string }).text;
}

describe("README", () => {
  it("lista exatamente as tools que o servidor registra", async () => {
    const readme = await ler("README.md");
    const naTabela = [...readme.matchAll(/^\| `([a-z]+[A-Z]\w+)` +\|/gm)].map((m) => m[1]);
    const { tools } = await client.listTools();
    expect(naTabela.sort()).toEqual(tools.map((t) => t.name).sort());
  });

  it("documenta toda variável de ambiente que o código lê", async () => {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- pasta fixa deste repositório
    const arquivos = await readdir(new URL("src/", RAIZ), { recursive: true });
    const fontes = await Promise.all(
      arquivos.filter((a) => a.endsWith(".ts")).map((a) => ler(`src/${a}`)),
    );
    const lidas = new Set(fontes.join("\n").match(/\b(?:MCP|ZUCKPAY)_[A-Z][A-Z_]+\b/g));
    expect(lidas.size).toBeGreaterThanOrEqual(8);

    const readme = await ler("README.md");
    expect([...lidas].filter((nome) => !readme.includes(`\`${nome}\``))).toEqual([]);
  });
});

describe("referência zuckpay://docs/api", () => {
  it("traz os endpoints de cobrança e consulta", async () => {
    const texto = await referencia();
    for (const endpoint of [
      "/v3/pix/qrcode",
      "/v3/pix/status",
      "/v3/spei/cashin",
      "/v3/paypal/order",
      "/v3/paypal/capture",
      "/v3/transactions",
      "/v3/balance",
    ]) {
      expect(texto).toContain(`| \`${endpoint}\` |`);
    }
  });

  it("não oferece saque nem promete prazo único para o saldo bloqueado", async () => {
    const texto = await referencia();
    expect(texto).not.toMatch(/\/v3\/pix\/(withdraw|payment|cashout)/);
    expect(texto).toContain("Saque não está disponível neste MCP");
    expect(texto).not.toMatch(/D\+\d/);
  });
});

describe("prompt criar-cobranca-pix", () => {
  it("leva os dados informados e pede os que faltam", async () => {
    const { messages } = await client.getPrompt({
      name: "criar-cobranca-pix",
      arguments: { valor: "49.90" },
    });
    const texto = (messages[0]?.content as { text: string }).text;
    expect(texto).toContain("valor = 49.90");
    expect(texto).toContain("nome do pagador = (não informado)");
    expect(texto).toContain("external_id_client");
  });
});

describe("server.json (MCP Registry)", () => {
  it("tem a mesma versão do pacote, nos dois lugares", async () => {
    const dados = JSON.parse(await ler("server.json")) as {
      version: string;
      packages: { version: string }[];
    };
    expect([dados.version, ...dados.packages.map((p) => p.version)]).toEqual([VERSION, VERSION]);
  });
});
