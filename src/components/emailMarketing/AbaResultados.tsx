import { useMemo, useState } from "react";
import { ArrowUpDown, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ENVIADOS, STATUS_DEST, dataHora, pct, type Campanha, type Destinatario } from "./data";

const FILTROS = {
  todos: { label: "Todos", f: () => true },
  abriu: { label: "Abriu", f: (d: Destinatario) => d.aberturas > 0 },
  nao_abriu: { label: "Não abriu", f: (d: Destinatario) => ENVIADOS.has(d.status) && d.aberturas === 0 },
  clicou: { label: "Clicou", f: (d: Destinatario) => d.cliques > 0 },
  bounce: { label: "Bounce", f: (d: Destinatario) => d.status === "bounce" },
  descadastrou: { label: "Descadastrou", f: (d: Destinatario) => d.status === "descadastrado" },
} as const;
type FiltroK = keyof typeof FILTROS;

const COLS: { k: keyof Destinatario; label: string }[] = [
  { k: "nome", label: "Nome" }, { k: "email", label: "E-mail" }, { k: "lista", label: "Lista" }, { k: "grupo", label: "Grupo" },
  { k: "status", label: "Status" }, { k: "enviado_em", label: "Enviado em" }, { k: "primeira_abertura_em", label: "Abriu em" },
  { k: "aberturas", label: "Aberturas" }, { k: "primeiro_clique_em", label: "Clicou em" }, { k: "cliques", label: "Cliques" },
];

function funil(rows: Destinatario[]) {
  const env = rows.filter((d) => ENVIADOS.has(d.status)).length;
  return {
    total: rows.length, env,
    ent: rows.filter((d) => d.entregue_em || d.status === "entregue").length,
    abr: rows.filter((d) => d.aberturas > 0).length,
    cli: rows.filter((d) => d.cliques > 0).length,
    bou: rows.filter((d) => d.status === "bounce").length,
    des: rows.filter((d) => d.status === "descadastrado").length,
  };
}

export function AbaResultados({ campanha, dests, loading }: { campanha: Campanha; dests: Destinatario[]; loading: boolean }) {
  const [filtro, setFiltro] = useState<FiltroK>("todos");
  const [busca, setBusca] = useState("");
  const [ord, setOrd] = useState<{ k: keyof Destinatario; asc: boolean }>({ k: "enviado_em", asc: false });
  const f = funil(dests);
  const cards = [
    ["Destinatários", f.total, null], ["Enviados", f.env, null], ["Entregues", f.ent, f.ent], ["Abertos", f.abr, f.abr],
    ["Clicaram", f.cli, f.cli], ["Bounces", f.bou, f.bou], ["Descadastros", f.des, f.des],
  ] as const;

  const quebra = (k: "lista" | "grupo") => {
    const m = new Map<string, Destinatario[]>();
    dests.forEach((d) => { const n = d[k] ?? "(sem)"; m.set(n, [...(m.get(n) ?? []), d]); });
    return [...m.entries()].map(([n, r]) => [n, funil(r)] as const).sort((a, b) => b[1].env - a[1].env);
  };

  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const r = dests.filter(FILTROS[filtro].f).filter((d) => !q || [d.email, d.nome, d.lista, d.grupo].some((v) => v?.toLowerCase().includes(q)));
    return [...r].sort((a, b) => {
      const va = a[ord.k] ?? "", vb = b[ord.k] ?? "";
      const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return ord.asc ? c : -c;
    });
  }, [dests, filtro, busca, ord]);

  async function exportar() {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Resultados");
    ws.addRow(COLS.map((c) => c.label));
    ws.getRow(1).font = { bold: true };
    linhas.forEach((d) => ws.addRow(COLS.map((c) => {
      const v = d[c.k];
      if (c.k === "status") return STATUS_DEST[String(v)] ?? v;
      if (String(c.k).endsWith("_em")) return v ? new Date(String(v)).toLocaleString("pt-BR") : "";
      return v ?? "";
    })));
    ws.columns.forEach((col) => { col.width = 20; });
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url; a.download = `Resultados-${campanha.nome.replace(/[^\w-]+/g, "_")}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="text-text-secondary">Carregando…</div>;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
        {cards.map(([label, n, p]) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4">
            <div className="text-xs uppercase tracking-wide text-text-secondary">{label}</div>
            <div className="font-display text-2xl tabular-nums">{n}</div>
            {p !== null && <div className="text-xs text-text-secondary tabular-nums">{pct(p, f.env)} dos enviados</div>}
          </div>
        ))}
      </div>
      <p className="text-xs text-text-secondary">Abertura é estimativa: alguns leitores de e-mail carregam imagens automaticamente ou bloqueiam o pixel. Clique é o dado mais confiável.</p>

      <div className="grid gap-4 lg:grid-cols-2">
        {(["lista", "grupo"] as const).map((k) => (
          <div key={k} className="rounded-lg border border-border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-text-secondary">
                <tr><th className="px-3 py-2">{k === "lista" ? "Lista" : "Grupo"}</th><th className="px-3 py-2 text-right">Enviados</th><th className="px-3 py-2 text-right">Abertura</th><th className="px-3 py-2 text-right">Clique</th><th className="px-3 py-2 text-right">Bounce</th></tr>
              </thead>
              <tbody>
                {quebra(k).map(([n, q]) => (
                  <tr key={n} className="border-t border-border"><td className="px-3 py-2">{n}</td><td className="px-3 py-2 text-right tabular-nums">{q.env}</td><td className="px-3 py-2 text-right tabular-nums">{pct(q.abr, q.env)}</td><td className="px-3 py-2 text-right tabular-nums">{pct(q.cli, q.env)}</td><td className="px-3 py-2 text-right tabular-nums">{q.bou}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(FILTROS) as FiltroK[]).map((k) => (
          <Button key={k} size="sm" variant={filtro === k ? "default" : "outline"} onClick={() => setFiltro(k)}>{FILTROS[k].label}</Button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" className="pl-9" aria-label="Buscar nos resultados" />
        </div>
        <Button size="sm" variant="outline" onClick={exportar}><Download className="h-4 w-4" /> Exportar Excel</Button>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-text-secondary">
            <tr>{COLS.map((c) => (
              <th key={c.k} className="px-3 py-2 whitespace-nowrap">
                <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setOrd((o) => ({ k: c.k, asc: o.k === c.k ? !o.asc : true }))}>
                  {c.label} <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {linhas.slice(0, 1000).map((d) => (
              <tr key={d.id} className="border-t border-border">
                <td className="px-3 py-2">{d.nome ?? "—"}</td><td className="px-3 py-2">{d.email}</td><td className="px-3 py-2">{d.lista ?? "—"}</td><td className="px-3 py-2">{d.grupo ?? "—"}</td>
                <td className="px-3 py-2" title={d.erro ?? undefined}>{STATUS_DEST[d.status] ?? d.status}</td>
                <td className="px-3 py-2 whitespace-nowrap">{dataHora(d.enviado_em)}</td><td className="px-3 py-2 whitespace-nowrap">{dataHora(d.primeira_abertura_em)}</td>
                <td className="px-3 py-2 tabular-nums text-right">{d.aberturas}</td><td className="px-3 py-2 whitespace-nowrap">{dataHora(d.primeiro_clique_em)}</td>
                <td className="px-3 py-2 tabular-nums text-right">{d.cliques}</td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={COLS.length} className="px-3 py-6 text-center text-text-secondary">Nenhum destinatário.</td></tr>}
          </tbody>
        </table>
        {linhas.length > 1000 && <div className="px-3 py-2 text-xs text-text-secondary">Mostrando 1000 de {linhas.length}. O Excel leva todos.</div>}
      </div>
    </div>
  );
}
