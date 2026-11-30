import { describe, expect, it } from "vitest";
import { bloqueioCampanha, personalizarHtml, prepararImportacao, verificarSvix } from "./emailMarketing";

describe("email marketing", () => {
  it("bloqueia sem link, sem assunto ou com placeholders", () => {
    const ok = { assunto: "a", link_destino: "https://x.com", html: "<body>oi</body>" };
    expect(bloqueioCampanha(ok)).toBeNull();
    expect(bloqueioCampanha({ ...ok, link_destino: "" })).not.toBeNull();
    expect(bloqueioCampanha({ ...ok, assunto: " " })).not.toBeNull();
    expect(bloqueioCampanha({ ...ok, html: "<img src='{{HERO}}'>" })).not.toBeNull();
    expect(bloqueioCampanha({ ...ok, html: "{{LOGO}}" })).not.toBeNull();
  });
  it("personaliza link, descadastro, nome e pixel antes de </body>", () => {
    const h = personalizarHtml("<body>Olá {{NOME}} <a href='{{LINK}}'>x</a> <a href='{{UNSUB}}'>s</a></body>", "tk", "Maria Silva", "https://t");
    expect(h).toContain("Olá Maria ");
    expect(h).toContain("https://t?t=tk&a=c");
    expect(h).toContain("https://t?t=tk&a=u");
    expect(h).toMatch(/a=o" width="1"[^>]*><\/body>$/);
  });
  it("importação normaliza e-mail e ignora inválidos e duplicados", () => {
    const map = { email: "E", nome: "N", lista: "", grupo: "", cidade: "", uf: "", segmento: "" };
    const r = prepararImportacao([{ E: " Ana@X.com ", N: "Ana" }, { E: "ana@x.com" }, { E: "ruim" }], map);
    expect(r.validas.map((v) => v.email)).toEqual(["ana@x.com"]);
    expect(r.duplicados).toBe(1);
    expect(r.invalidos).toBe(1);
  });
  it("assinatura svix: aceita válida e recusa alterada", async () => {
    const secret = "whsec_" + btoa("segredo-de-teste-123");
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("segredo-de-teste-123"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("id1.1000.{}")));
    const sig = "v1," + btoa(String.fromCharCode(...mac));
    expect(await verificarSvix(secret, "id1", "1000", sig, "{}", 1000)).toBe(true);
    expect(await verificarSvix(secret, "id1", "1000", sig, "{ }", 1000)).toBe(false);
  });
});
