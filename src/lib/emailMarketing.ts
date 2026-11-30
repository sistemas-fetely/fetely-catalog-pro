// E-mail Marketing — regras puras (sem dependências de servidor).

export const TRACK_BASE_URL = "https://fetely-catalog-pro.lovable.app/api/public/email-track";
export const WEBHOOK_URL = "https://fetely-catalog-pro.lovable.app/api/public/resend-webhook";

export type StatusDestinatario =
  | "pendente" | "enviando" | "enviado" | "entregue" | "falhou" | "bounce" | "spam" | "descadastrado" | "suprimido";

/** Erro de bloqueio do disparo, ou null quando a campanha pode ser enviada. */
export function bloqueioCampanha(c: { assunto?: string | null; link_destino?: string | null; html?: string | null }): string | null {
  if (!c.assunto?.trim()) return "Campanha sem assunto.";
  if (!c.link_destino?.trim()) return "Campanha sem link de destino.";
  if (!/^https?:\/\//i.test(c.link_destino.trim())) return "O link de destino precisa começar com http:// ou https://.";
  if (!c.html?.trim()) return "Campanha sem HTML.";
  if (c.html.includes("{{HERO}}") || c.html.includes("{{LOGO}}"))
    return "O HTML ainda contém {{HERO}} ou {{LOGO}}: troque pelas URLs das imagens.";
  return null;
}

export function primeiroNome(nome: string | null | undefined): string {
  return (nome ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Personaliza o HTML para um destinatário: link rastreado, descadastro, nome e pixel. */
export function personalizarHtml(html: string, token: string, nome: string | null | undefined, base = TRACK_BASE_URL): string {
  const b = `${base}?t=${token}`;
  let out = html
    .split("{{LINK}}").join(`${b}&a=c`)
    .split("{{UNSUB}}").join(`${b}&a=u`)
    .split("{{NOME}}").join(primeiroNome(nome));
  const pixel = `<img src="${b}&a=o" width="1" height="1" alt="" style="display:none">`;
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${pixel}</body>`) : out + pixel;
  return out;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function normalizarEmail(v: unknown): string | null {
  const e = String(v ?? "").trim().toLowerCase();
  return EMAIL_RE.test(e) ? e : null;
}

export interface LinhaImportada {
  email: string; nome: string | null; lista: string | null; grupo: string | null;
  cidade: string | null; uf: string | null; segmento: string | null;
}

/** Normaliza linhas importadas: e-mail minúsculo, ignora inválidos e duplicados. */
export function prepararImportacao(rows: Record<string, unknown>[], map: Record<keyof LinhaImportada, string>) {
  const vistos = new Set<string>();
  const validas: LinhaImportada[] = [];
  let invalidos = 0, duplicados = 0;
  const txt = (r: Record<string, unknown>, k: string) => {
    if (!k) return null;
    const v = String(r[k] ?? "").trim();
    return v || null;
  };
  for (const r of rows) {
    const email = normalizarEmail(r[map.email]);
    if (!email) { invalidos++; continue; }
    if (vistos.has(email)) { duplicados++; continue; }
    vistos.add(email);
    validas.push({
      email, nome: txt(r, map.nome), lista: txt(r, map.lista), grupo: txt(r, map.grupo),
      cidade: txt(r, map.cidade), uf: txt(r, map.uf)?.toUpperCase() ?? null, segmento: txt(r, map.segmento),
    });
  }
  return { validas, invalidos, duplicados };
}

/** Verifica assinatura Svix (Resend). Comparação em tempo constante. */
export async function verificarSvix(secret: string, id: string, ts: string, sigHeader: string, body: string, agoraSeg = Date.now() / 1000) {
  if (!id || !ts || !sigHeader) return false;
  if (!Number.isFinite(Number(ts)) || Math.abs(agoraSeg - Number(ts)) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  let bin = ""; mac.forEach((b) => (bin += String.fromCharCode(b)));
  const esperado = btoa(bin);
  return sigHeader.split(" ").some((p) => {
    const s = p.split(",")[1] ?? "";
    if (s.length !== esperado.length) return false;
    let diff = 0;
    for (let i = 0; i < s.length; i++) diff |= s.charCodeAt(i) ^ esperado.charCodeAt(i);
    return diff === 0;
  });
}
