// Leitura de XLSX/CSV para importação de destinatários (navegador).
export async function lerPlanilha(file: File): Promise<{ colunas: string[]; linhas: Record<string, unknown>[] }> {
  if (/\.csv$/i.test(file.name) || file.type === "text/csv") return lerCsv(await file.text());
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return { colunas: [], linhas: [] };
  const valor = (v: unknown): unknown => {
    if (v && typeof v === "object") {
      const o = v as { text?: unknown; result?: unknown; hyperlink?: unknown; richText?: { text: string }[] };
      if (o.richText) return o.richText.map((r) => r.text).join("");
      if (o.text != null) return o.text;
      if (o.result != null) return o.result;
    }
    return v;
  };
  const colunas: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { colunas[i - 1] = String(valor(c.value) ?? "").trim() || `Coluna ${i}`; });
  const linhas: Record<string, unknown>[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const r: Record<string, unknown> = {};
    colunas.forEach((col, i) => { r[col] = valor(row.getCell(i + 1).value); });
    linhas.push(r);
  });
  return { colunas, linhas };
}

function lerCsv(texto: string) {
  const t = texto.replace(/^\uFEFF/, "");
  const primeira = t.split(/\r?\n/)[0] ?? "";
  const sep = (primeira.match(/;/g)?.length ?? 0) > (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let cur: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { cur.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      cur.push(campo); rows.push(cur); cur = []; campo = "";
    } else campo += ch;
  }
  if (campo || cur.length) { cur.push(campo); rows.push(cur); }
  const colunas = (rows[0] ?? []).map((c, i) => c.trim() || `Coluna ${i + 1}`);
  const linhas = rows.slice(1).filter((r) => r.some((v) => v.trim())).map((r) => Object.fromEntries(colunas.map((c, i) => [c, r[i] ?? ""])));
  return { colunas, linhas };
}
