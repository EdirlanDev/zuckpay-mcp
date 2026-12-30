/**
 * HTML da tela de autorização. Tudo que vem de fora (nome do cliente, host)
 * passa por escapeHtml: o nome do app é texto escolhido por quem registrou o
 * cliente, ou seja, não confiável.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface AuthorizePageInput {
  readonly appName: string;
  readonly redirectHost: string;
  readonly formToken: string;
  readonly error?: string;
}

const STYLE = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#0b0b0f;color:#f2f2f5;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
.card{width:100%;max-width:440px;background:#15151c;border:1px solid #2a2a35;border-radius:18px;padding:28px}
h1{font-size:20px;margin:0 0 6px}p{font-size:14px;line-height:1.6;color:#b9b9c6;margin:8px 0}
.app{display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:12px;background:#1d1d27;border:1px solid #2a2a35;margin:16px 0;font-size:14px}
.app b{color:#fff}.app span{color:#9a9aab;font-size:12px}
label{display:block;font-size:13px;font-weight:600;margin:14px 0 6px}
input{width:100%;height:44px;border-radius:10px;border:1px solid #34344a;background:#0f0f15;color:#fff;padding:0 12px;font-size:14px}
input:focus{outline:2px solid #e11d2e;border-color:#e11d2e}
button{width:100%;height:46px;margin-top:20px;border:0;border-radius:10px;background:#e11d2e;color:#fff;font-size:15px;font-weight:700;cursor:pointer}
.err{margin:14px 0 0;padding:10px 12px;border-radius:10px;background:#3a1217;border:1px solid #7a1f2a;color:#ffb4bc;font-size:13px}
.hint{font-size:12px;color:#8a8a9b;margin-top:14px}a{color:#ff8a94}
`;

export function renderAuthorizePage(input: AuthorizePageInput): string {
  const error =
    input.error === undefined
      ? ""
      : `<div class="err" role="alert">${escapeHtml(input.error)}</div>`;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Conectar à ZuckPay</title><style>${STYLE}</style></head>
<body><main class="card">
<h1>Conectar à sua conta ZuckPay</h1>
<p>O aplicativo abaixo quer usar a sua conta para criar cobranças, ver vendas e saldo.</p>
<div class="app"><div><b>${escapeHtml(input.appName)}</b><br><span>Voltará para: ${escapeHtml(input.redirectHost)}</span></div></div>
${error}
<form method="post" action="/authorize" autocomplete="off">
<input type="hidden" name="form" value="${escapeHtml(input.formToken)}">
<label for="cid">Client ID</label>
<input id="cid" name="client_id" required maxlength="256" autocomplete="off" spellcheck="false">
<label for="sec">Client Secret</label>
<input id="sec" name="client_secret" type="password" required maxlength="256" autocomplete="off" spellcheck="false">
<button type="submit">Autorizar acesso</button>
</form>
<p class="hint">Pegue as duas chaves no painel, em Desenvolvedores &rsaquo; Credenciais API. O acesso vale até você trocar as credenciais no painel. Se não foi você que abriu este pedido, feche esta página.</p>
</main></body></html>`;
}

export function renderErrorPage(message: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>ZuckPay</title><style>${STYLE}</style></head>
<body><main class="card"><h1>Não foi possível continuar</h1><p>${escapeHtml(message)}</p>
<p class="hint">Volte ao aplicativo e tente conectar de novo.</p></main></body></html>`;
}
