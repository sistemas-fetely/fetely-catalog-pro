import { useEffect, useMemo, useRef, useState } from "react";
import { safeLocalStorage } from "@/lib/safeStorage";
import { Loader2, Search, X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { fetchCNPJ, formatCNPJ, isValidCNPJLength, onlyDigits } from "@/lib/cnpj";
import { formatCEP, formatCPF, fetchCEP, isValidCPF } from "@/lib/documento";
import { aplicarCepEntrega, aplicarCepPrincipal, cepProntoParaBusca } from "@/lib/clienteEndereco";
import { isPfLiberado } from "@/lib/format";
import {
  useClientes,
  isRepresentanteAtual,
  checkCnpjOwnership,
  checkCpfExistente,
  solicitarMigracaoCnpj,
  listVendedoresCarteira,
  type VendedorCarteira,
  type CnpjOwnership,
} from "@/store/clienteStore";
import { useAuth } from "@/store/authStore";
import { PremissasComercialTab } from "@/components/clientes/PremissasComercialTab";
import { diffPremissas } from "@/lib/premissas";
import {
  CANAL_LABEL,
  DOCUMENTO_TIPOS,
  PAISES_LIST,
  SEGMENTO_LABEL,
  TIPO_ENDERECO_LABEL,
  UF_LIST,
  type CanalCliente,
  type Cliente,
  type SegmentoCliente,
  type SituacaoCadastral,
  type TipoEndereco,
  type TipoPessoa,
} from "@/types/cliente";

function emptyCliente(vendedorId: string, vendedorNome: string): Cliente {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    criadoEm: now,
    atualizadoEm: now,
    cadastradoPorVendedorId: vendedorId,
    cadastradoPorVendedorNome: vendedorNome,
    tipoPessoa: "PJ",
    cpf: "",
    cpfFormatado: "",
    nomeCompletoPF: "",
    dataNascimento: "",
    pontoReferencia: "",
    tipoEndereco: "casa",
    observacaoEntrega: "",
    socialHandle: "",
    cnpj: "",
    cnpjFormatado: "",
    razaoSocial: "",
    nomeFantasia: "",
    inscricaoEstadual: "",
    isentoIE: false,
    situacaoCadastral: "desconhecida",
    logradouro: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    estado: "",
    cep: "",
    enderecoEntregaIgual: true,
    contatoNome: "",
    contatoEmail: "",
    contatoTelefone: "",
    contatoWhatsapp: "",
    telefonesInternacionais: false,
    financeiroNome: "",
    financeiroEmail: "",
    financeiroTelefone: "",
    segmento: "boutique_decoracao",
    canal: "indicacao",
    regiaoAtuacao: "",
    observacoes: "",
    tags: [],
    ativo: true,
    isInternacional: false,
    pais: "",
    documentoTipo: "Passport",
    documentoNumero: "",
  };
}

function mapSituacao(s: string): SituacaoCadastral {
  const v = s.toLowerCase();
  if (v.includes("ativ")) return "ativa";
  if (v.includes("susp")) return "suspensa";
  if (v.includes("inap")) return "inapta";
  if (v.includes("baix")) return "baixada";
  if (v.includes("nula")) return "nula";
  return "desconhecida";
}

export interface ClienteFormModalProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: Cliente | null;
  onSaved?: (c: Cliente) => void;
}

export function ClienteFormModal({
  open,
  onOpenChange,
  initial,
  onSaved,
}: ClienteFormModalProps) {
  const user = useAuth((s) => s.user);
  const profile = useAuth((s) => s.profile);
  const upsert = useClientes((s) => s.upsertCliente);
  const findByCnpj = useClientes((s) => s.findByCnpj);

  const [cliente, setCliente] = useState<Cliente>(() =>
    initial ?? emptyCliente(user?.id ?? "", profile?.nome_completo ?? profile?.email ?? ""),
  );
  const [tab, setTab] = useState("fiscal");
  const [cnpjLoading, setCnpjLoading] = useState(false);
  const [cnpjError, setCnpjError] = useState<string | null>(null);
  const [duplicateWarn, setDuplicateWarn] = useState<Cliente | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [salvando, setSalvando] = useState(false);
  const repAtual = isRepresentanteAtual();
  const [bloqueio, setBloqueio] = useState<
    (CnpjOwnership & { cnpjDigits: string }) | null
  >(null);
  const [justificativa, setJustificativa] = useState("");
  const [enviandoMigracao, setEnviandoMigracao] = useState(false);
  const [migracaoEnviada, setMigracaoEnviada] = useState(false);
  const [checandoCnpj, setChecandoCnpj] = useState(false);
  // Pessoa física
  const ehPF = (cliente.tipoPessoa ?? "PJ") === "PF";
  const [cpfErro, setCpfErro] = useState<string | null>(null);
  const [cpfDuplicado, setCpfDuplicado] = useState<Cliente | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepErro, setCepErro] = useState<string | null>(null);
  const [entregaCepLoading, setEntregaCepLoading] = useState(false);
  const [entregaCepErro, setEntregaCepErro] = useState<string | null>(null);
  const clienteRef = useRef(cliente);
  clienteRef.current = cliente;
  const cepSeq = useRef({ principal: 0, entrega: 0 });
  // Direcionamento de carteira (só admin/master/interno)
  const podeDirecionar = !repAtual;
  const [vendedores, setVendedores] = useState<VendedorCarteira[]>([]);

  // Rascunho: o que foi digitado sobrevive a fechar o modal, trocar de aba ou recarregar.
  const draftKey = `fetely_cliente_rascunho_v1:${user?.id ?? "anon"}:${initial?.id ?? "novo"}`;
  const [draftPronto, setDraftPronto] = useState(false);

  useEffect(() => {
    if (!open) {
      setDraftPronto(false);
      return;
    }
    if (draftPronto) return; // só reinicia ao abrir, nunca no meio do preenchimento
    const base =
      initial ??
      emptyCliente(user?.id ?? "", profile?.nome_completo ?? profile?.email ?? "");
    let restaurado: Cliente | null = null;
    try {
      const raw = safeLocalStorage.getItem(draftKey);
      if (raw) restaurado = { ...base, ...(JSON.parse(raw) as Cliente) };
    } catch {
      /* rascunho inválido */
    }
    setCliente(restaurado ?? base);
    if (restaurado) {
      toast.info("Recuperamos o que você já tinha preenchido.", {
        action: {
          label: "Começar do zero",
          onClick: () => {
            safeLocalStorage.removeItem(draftKey);
            setCliente(base);
          },
        },
      });
    }
    setDraftPronto(true);
    {
      setTab("fiscal");
      setCnpjError(null);
      setDuplicateWarn(null);
      setBloqueio(null);
      setJustificativa("");
      setMigracaoEnviada(false);
      setTagInput("");
      setCpfErro(null);
      setCpfDuplicado(null);
      setCepErro(null);
      setEntregaCepErro(null);
      setCepLoading(false);
      setEntregaCepLoading(false);
      cepSeq.current.principal += 1;
      cepSeq.current.entrega += 1;
    }
  }, [open, initial, user, profile, draftKey, draftPronto]);

  useEffect(() => {
    if (!open || !draftPronto) return;
    const t = setTimeout(() => {
      safeLocalStorage.setItem(draftKey, JSON.stringify(cliente));
    }, 300);
    return () => clearTimeout(t);
  }, [cliente, open, draftPronto, draftKey]);

  useEffect(() => {
    if (!open || !podeDirecionar || vendedores.length > 0) return;
    void listVendedoresCarteira().then(setVendedores);
  }, [open, podeDirecionar, vendedores.length]);


  const update = (patch: Partial<Cliente>) =>
    setCliente((c) => ({ ...c, ...patch }));

  // Checagem automática: assim que o CNPJ chega a 14 dígitos já avisamos se o
  // cliente existe na base (e de quem é a carteira), sem esperar o botão buscar.
  const cnpjDigitsAtual = onlyDigits(cliente.cnpjFormatado || cliente.cnpj);
  useEffect(() => {
    // Pessoa física não passa pela checagem de CNPJ/carteira.
    if (!open || cliente.isInternacional || ehPF) return;
    if (cnpjDigitsAtual.length !== 14) return;
    if (initial && onlyDigits(initial.cnpj) === cnpjDigitsAtual) return;
    let cancelado = false;
    setChecandoCnpj(true);
    const t = setTimeout(async () => {
      const own = await checkCnpjOwnership(cnpjDigitsAtual);
      if (cancelado) return;
      setChecandoCnpj(false);
      if (own.existe && own.clienteId !== cliente.id && !own.isMine) {
        setBloqueio({ ...own, cnpjDigits: cnpjDigitsAtual });
      }
    }, 450);
    return () => {
      cancelado = true;
      setChecandoCnpj(false);
      clearTimeout(t);
    };
  }, [open, cnpjDigitsAtual, cliente.isInternacional, cliente.id, initial, ehPF]);

  // Pessoa física: valida o dígito verificador do CPF e avisa se já existe cadastro.
  const cpfDigitsAtual = (cliente.cpf ?? "").replace(/\D/g, "");
  useEffect(() => {
    if (!open || !ehPF) return;
    setCpfDuplicado(null);
    if (cpfDigitsAtual.length === 0) {
      setCpfErro(null);
      return;
    }
    if (cpfDigitsAtual.length < 11) {
      setCpfErro(null);
      return;
    }
    if (!isValidCPF(cpfDigitsAtual)) {
      setCpfErro("CPF inválido — confira os números digitados.");
      return;
    }
    setCpfErro(null);
    let cancelado = false;
    const t = setTimeout(async () => {
      const achado = await checkCpfExistente(cpfDigitsAtual);
      if (cancelado) return;
      if (achado && achado.id !== cliente.id) setCpfDuplicado(achado);
    }, 400);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [open, ehPF, cpfDigitsAtual, cliente.id]);

  // Preenche ao completar o CEP e preserva número/complemento. Respostas de um
  // CEP que já foi substituído são descartadas para não sobrescrever a digitação.
  const buscarCep = async (cepValor: string, destino: "principal" | "entrega" = "principal") => {
    const cep = onlyDigits(cepValor);
    const seq = ++cepSeq.current[destino];
    const setLoading = destino === "principal" ? setCepLoading : setEntregaCepLoading;
    const setErro = destino === "principal" ? setCepErro : setEntregaCepErro;
    setErro(null);
    setLoading(true);
    try {
      const endereco = await fetchCEP(cep);
      const cepAtual =
        destino === "principal" ? clienteRef.current.cep : (clienteRef.current.entregaCep ?? "");
      if (seq !== cepSeq.current[destino] || onlyDigits(cepAtual) !== cep) return;
      setCliente((atual) =>
        destino === "principal"
          ? aplicarCepPrincipal(atual, endereco)
          : aplicarCepEntrega(atual, endereco),
      );
    } catch (err) {
      if (seq === cepSeq.current[destino]) {
        setErro(err instanceof Error ? err.message : "Não foi possível consultar o CEP.");
      }
    } finally {
      if (seq === cepSeq.current[destino]) setLoading(false);
    }
  };

  const handleCepChange = (valor: string, destino: "principal" | "entrega" = "principal") => {
    const cep = formatCEP(valor);
    update(destino === "principal" ? { cep } : { entregaCep: cep });
    const setLoading = destino === "principal" ? setCepLoading : setEntregaCepLoading;
    const setErro = destino === "principal" ? setCepErro : setEntregaCepErro;
    setErro(null);
    if (cepProntoParaBusca(cep)) {
      void buscarCep(cep, destino);
    } else {
      cepSeq.current[destino] += 1;
      setLoading(false);
    }
  };

  const handleCnpjLookup = async () => {
    const d = onlyDigits(cliente.cnpjFormatado || cliente.cnpj);
    if (!isValidCNPJLength(d)) {
      setCnpjError("CNPJ deve ter 14 dígitos.");
      return;
    }
    setCnpjLoading(true);
    setCnpjError(null);
    setBloqueio(null);
    try {
      const existing = findByCnpj(d);
      if (existing && existing.id !== cliente.id) {
        setDuplicateWarn(existing);
      }
      // Carteira: representante não pode cadastrar CNPJ de outro representante
      const own = await checkCnpjOwnership(d);
      if (own.existe && !own.isMine && own.clienteId !== cliente.id) {
        if (repAtual) {
          setBloqueio({ ...own, cnpjDigits: d });
          setCnpjLoading(false);
          return;
        }
        setDuplicateWarn({
          ...(existing ?? ({} as Cliente)),
          razaoSocial: own.razaoSocial ?? existing?.razaoSocial ?? "cliente existente",
        } as Cliente);
      }
      const r = await fetchCNPJ(d);
      update({
        cnpj: d,
        cnpjFormatado: r.cnpj,
        razaoSocial: r.razaoSocial,
        nomeFantasia: r.nomeFantasia || r.razaoSocial,
        situacaoCadastral: mapSituacao(r.situacao),
        logradouro: r.logradouro || cliente.logradouro,
        numero: r.numero || cliente.numero,
        complemento: r.complemento || cliente.complemento,
        bairro: r.bairro || cliente.bairro,
        cidade: r.municipio || cliente.cidade,
        estado: r.uf || cliente.estado,
        cep: r.cep || cliente.cep,
        contatoEmail: cliente.contatoEmail || r.email,
        contatoTelefone: cliente.contatoTelefone || r.telefone,
      });
    } catch (e) {
      setCnpjError(e instanceof Error ? e.message : "Erro ao consultar CNPJ");
    } finally {
      setCnpjLoading(false);
    }
  };

  const handleSolicitarMigracao = async () => {
    if (!bloqueio) return;
    setEnviandoMigracao(true);
    try {
      await solicitarMigracaoCnpj(bloqueio.cnpjDigits, justificativa);
      toast.success(
        "Solicitação enviada. Nossa equipe vai avaliar a migração deste CNPJ para a sua carteira.",
      );
      setMigracaoEnviada(true);
    } catch (err: any) {
      toast.error(err?.message ?? "Não foi possível enviar a solicitação.");
    } finally {
      setEnviandoMigracao(false);
    }
  };


  const podeSalvar = useMemo(() => {
    if (ehPF) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((cliente.contatoEmail ?? "").trim());
      return Boolean(
        (cliente.nomeCompletoPF ?? "").trim() &&
          isValidCPF(cliente.cpf ?? "") &&
          emailOk &&
          (cliente.contatoTelefone ?? "").trim() &&
          (cliente.cep ?? "").replace(/\D/g, "").length === 8 &&
          (cliente.logradouro ?? "").trim() &&
          (cliente.numero ?? "").trim() &&
          (cliente.cidade ?? "").trim() &&
          (cliente.estado ?? "").trim() &&
          cliente.tipoEndereco,
      );
    }
    const base =
      cliente.razaoSocial.trim().length > 0 &&
      cliente.contatoNome.trim().length > 0 &&
      cliente.contatoTelefone.trim().length > 0;
    if (!base) return false;
    // Inscrição Estadual é obrigatória: número OU isento (impacta o preço final)
    if (!cliente.isInternacional) {
      const ieOk =
        (cliente.isentoIE ?? false) || (cliente.inscricaoEstadual ?? "").trim().length > 0;
      if (!ieOk) return false;
    }
    if (cliente.isInternacional) {
      return Boolean(cliente.pais && cliente.documentoNumero?.trim());
    }
    return true;
  }, [cliente, ehPF]);

  const handleSave = async () => {
    if (!podeSalvar) {
      if (ehPF) {
        toast.error(
          !isValidCPF(cliente.cpf ?? "")
            ? "CPF inválido — confira os números digitados."
            : "Preencha nome completo, CPF, e-mail, telefone, CEP, número, cidade/UF e tipo de endereço.",
        );
        return;
      }
      const ieFaltando =
        !cliente.isInternacional &&
        !(cliente.isentoIE ?? false) &&
        (cliente.inscricaoEstadual ?? "").trim().length === 0;
      toast.error(
        ieFaltando
          ? "Informe a Inscrição Estadual ou marque como Isento — isso influencia a composição do preço final."
          : "Preencha Razão Social, Nome do contato e Telefone.",
      );
      return;
    }

    if (salvando) return;
    if (!user?.id) {
      toast.error("Sua sessão ainda está carregando. Atualize a página antes de continuar.");
      return;
    }

    // Nunca duplicar CNPJ já existente na base.
    if (!cliente.isInternacional && cliente.cnpj) {
      const own = bloqueio ?? (await checkCnpjOwnership(cliente.cnpj));
      const conflito = own.existe && own.clienteId !== cliente.id;
      if (conflito && repAtual && !own.isMine) {
        setBloqueio({ ...own, cnpjDigits: onlyDigits(cliente.cnpj) });
        toast.error("Este CNPJ está em outra carteira. Solicite a migração para continuar.");
        return;
      }
      if (conflito && !repAtual) {
        setBloqueio({ ...own, cnpjDigits: onlyDigits(cliente.cnpj) });
        toast.error(
          "Este CNPJ já está cadastrado. Edite o cliente existente e ajuste a carteira em vez de criar outro.",
        );
        return;
      }
    }


    let premissasComerciais = cliente.premissasComerciais;
    if (premissasComerciais) {
      const alterados = diffPremissas(initial?.premissasComerciais, premissasComerciais);
      if (alterados.length > 0) {
        const usuario = profile?.nome_completo ?? profile?.email ?? "—";
        premissasComerciais = {
          ...premissasComerciais,
          historico: [
            ...(premissasComerciais.historico ?? []),
            {
              timestamp: new Date().toISOString(),
              usuarioNome: usuario,
              descricao: initial?.premissasComerciais
                ? "Atualização de premissas"
                : "Criação de premissas",
              camposAlterados: alterados,
            },
          ],
        };
      }
    }
    // Pessoa física: CPF único na base.
    if (ehPF) {
      const achado = cpfDuplicado ?? (await checkCpfExistente(cliente.cpf ?? ""));
      if (achado && achado.id !== cliente.id) {
        setCpfDuplicado(achado);
        toast.error("Este CPF já está cadastrado. Use o cadastro existente.");
        return;
      }
    }

    const nomePF = (cliente.nomeCompletoPF ?? "").trim();
    const saved: Cliente = {
      ...cliente,
      ...(ehPF
        ? {
            cnpj: "",
            cnpjFormatado: "",
            razaoSocial: nomePF,
            nomeFantasia: nomePF,
            inscricaoEstadual: "ISENTO",
            isentoIE: true,
            contatoNome: (cliente.contatoNome ?? "").trim() || nomePF,
            situacaoCadastral: "desconhecida" as const,
          }
        : {}),
      premissasComerciais,
      atualizadoEm: new Date().toISOString(),
    };
    setSalvando(true);
    try {
      await upsert(saved);
      safeLocalStorage.removeItem(draftKey);
      toast.success("Cliente salvo.");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message ?? "Não foi possível salvar o cliente", {
        description: "Tente novamente. Se persistir, atualize a página.",
        duration: 6000,
      });
    } finally {
      setSalvando(false);
    }
  };

  const addTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    if ((cliente.tags ?? []).includes(t)) return;
    update({ tags: [...(cliente.tags ?? []), t] });
    setTagInput("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-surface border-border max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-text-primary">
            {initial ? "Editar cliente" : "Novo cliente"}
          </DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-5 bg-surface-2 h-auto">
            <TabsTrigger value="fiscal" className="text-xs">Fiscais</TabsTrigger>
            <TabsTrigger value="endereco" className="text-xs">Endereço</TabsTrigger>
            <TabsTrigger value="contatos" className="text-xs">Contatos</TabsTrigger>
            <TabsTrigger value="comercial" className="text-xs">Comercial</TabsTrigger>
            <TabsTrigger value="premissas" className="text-xs text-gold">✦ Premissas</TabsTrigger>
          </TabsList>

          {/* FISCAL */}
          <TabsContent value="fiscal" className="space-y-3 pt-2">
            {/* Tipo de pessoa — define quais campos fiscais aparecem */}
            {/* Seletor PJ/PF: visível só para master e contas autorizadas,
                ou quando o cadastro aberto já é pessoa física. */}
            {(isPfLiberado() || ehPF) && (
            <div className="rounded-md border border-border bg-surface-2 p-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-text-muted mb-2">
                Tipo de cadastro
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["PJ", "PF"] as TipoPessoa[]).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => {
                      if ((cliente.tipoPessoa ?? "PJ") === tp) return;
                      update({
                        tipoPessoa: tp,
                        ...(tp === "PF"
                          ? {
                              cnpj: "",
                              cnpjFormatado: "",
                              isInternacional: false,
                              situacaoCadastral: "desconhecida" as const,
                              inscricaoEstadual: "ISENTO",
                              isentoIE: true,
                              tipoEndereco: cliente.tipoEndereco ?? ("casa" as const),
                            }
                          : {
                              cpf: "",
                              cpfFormatado: "",
                              nomeCompletoPF: "",
                              inscricaoEstadual: "",
                              isentoIE: false,
                            }),
                      });
                      setCnpjError(null);
                      setDuplicateWarn(null);
                      setBloqueio(null);
                      setCpfErro(null);
                      setCpfDuplicado(null);
                    }}
                    className={`rounded-md px-3 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
                      (cliente.tipoPessoa ?? "PJ") === tp
                        ? "border-gold bg-gold/10 text-gold"
                        : "border-border bg-surface text-text-secondary hover:border-gold/50"
                    }`}
                  >
                    {tp === "PJ" ? "Pessoa Jurídica" : "Pessoa Física"}
                  </button>
                ))}
              </div>
            </div>
            )}

            {!ehPF && !cliente.isInternacional ? (
              <Field label="CNPJ">
                <div className="flex gap-2">
                  <input
                    className="input flex-1"
                    inputMode="numeric"
                    maxLength={18}
                    value={cliente.cnpjFormatado}
                    placeholder="00.000.000/0000-00"
                    onChange={(e) => {
                      const v = formatCNPJ(e.target.value);
                      update({ cnpjFormatado: v, cnpj: onlyDigits(v) });
                      setDuplicateWarn(null);
                      setBloqueio(null);
                      setCnpjError(null);
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleCnpjLookup}
                    disabled={cnpjLoading}
                    className="px-3 rounded-md bg-surface-2 border border-border text-gold hover:border-gold disabled:opacity-40"
                    aria-label="Buscar CNPJ"
                  >
                    {cnpjLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {cnpjError && (
                  <p className="mt-1 text-[11px] text-stock-out">{cnpjError}</p>
                )}
                {cliente.situacaoCadastral !== "desconhecida" && !cnpjError && (
                  <p className="mt-1 text-[10px] uppercase tracking-wider text-gold-muted">
                    Situação: {cliente.situacaoCadastral}
                  </p>
                )}
                {checandoCnpj && !bloqueio && (
                  <p className="mt-1 text-[11px] text-text-secondary">
                    Verificando se este CNPJ já está na base…
                  </p>
                )}
                {duplicateWarn && !bloqueio && (
                  <p className="mt-1 text-[11px] text-stock-out">
                    CNPJ já cadastrado como{" "}
                    <span className="font-medium">{duplicateWarn.razaoSocial}</span>.
                  </p>
                )}
                {bloqueio && (
                  <div className="mt-2 rounded-md border border-stock-out/50 bg-surface-2 p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-stock-out">
                      Cliente já cadastrado
                    </div>
                    <p className="text-xs text-text-secondary">
                      Este CNPJ{" "}
                      {bloqueio.razaoSocial ? (
                        <span className="text-text-primary">({bloqueio.razaoSocial})</span>
                      ) : null}{" "}
                      já está ativo na base.{" "}
                      {repAtual
                        ? "Para evitar sobreposição de atendimento e comissão, solicite a migração para a sua carteira — a equipe interna avalia e libera."
                        : "Use o campo “Carteira / responsável” na aba Comercial para direcionar este cliente a outro representante."}
                    </p>
                    {repAtual &&
                      (migracaoEnviada ? (
                        <p className="text-xs text-gold">
                          Solicitação enviada — você será avisado após a aprovação.
                        </p>
                      ) : (
                        <>
                          <textarea
                            className="input w-full text-xs"
                            rows={2}
                            placeholder="Justificativa (histórico de atendimento, contato, etc.)"
                            value={justificativa}
                            onChange={(e) => setJustificativa(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={handleSolicitarMigracao}
                            disabled={enviandoMigracao}
                            className="w-full px-3 py-2 rounded-md bg-gold text-background text-xs font-semibold uppercase tracking-wider hover:bg-gold-light disabled:opacity-40"
                          >
                            {enviandoMigracao
                              ? "Enviando..."
                              : "Solicitar migração para minha carteira"}
                          </button>
                        </>
                      ))}
                  </div>
                )}


              </Field>
            ) : null}

            {/* V15.1 — Toggle Cliente Internacional (só antes do CNPJ ser buscado/preenchido) */}
            {!ehPF && !cliente.cnpj && (
              <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cliente.isInternacional ?? false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    update({
                      isInternacional: checked,
                      ...(checked
                        ? { cnpj: "", cnpjFormatado: "", situacaoCadastral: "desconhecida" }
                        : { pais: "", documentoNumero: "" }),
                    });
                    setCnpjError(null);
                    setDuplicateWarn(null);
                  }}
                />
                🌐 Cliente internacional — isento de CNPJ
              </label>
            )}

            {!ehPF && cliente.isInternacional && (
              <div className="space-y-3 p-3 rounded-md border border-gold/30 bg-gold/5">
                <Field label="País *">
                  <select
                    className="input"
                    value={cliente.pais ?? ""}
                    onChange={(e) => update({ pais: e.target.value })}
                  >
                    <option value="">Selecione…</option>
                    {PAISES_LIST.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-[140px_1fr] gap-3">
                  <Field label="Documento">
                    <select
                      className="input"
                      value={cliente.documentoTipo ?? "Passport"}
                      onChange={(e) => update({ documentoTipo: e.target.value })}
                    >
                      {DOCUMENTO_TIPOS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Número do documento *">
                    <input
                      className="input"
                      value={cliente.documentoNumero ?? ""}
                      onChange={(e) => update({ documentoNumero: e.target.value })}
                    />
                  </Field>
                </div>
                <p className="text-[10px] uppercase tracking-wider text-gold-muted">
                  Razão social preenchida manualmente · sem busca na Receita Federal
                </p>
              </div>
            )}

            {!ehPF && (
              <>
                <Field label="Razão Social *">
                  <input
                    className="input"
                    value={cliente.razaoSocial}
                    onChange={(e) => update({ razaoSocial: e.target.value })}
                  />
                </Field>
                <Field label="Nome Fantasia">
                  <input
                    className="input"
                    value={cliente.nomeFantasia}
                    onChange={(e) => update({ nomeFantasia: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
                  <Field label="Inscrição Estadual *">
                    <input
                      className="input"
                      value={cliente.inscricaoEstadual ?? ""}
                      disabled={cliente.isentoIE}
                      onChange={(e) => update({ inscricaoEstadual: e.target.value })}
                    />
                  </Field>
                  <label className="flex items-center gap-2 text-xs text-text-secondary pb-2">
                    <input
                      type="checkbox"
                      checked={cliente.isentoIE ?? false}
                      onChange={(e) => update({ isentoIE: e.target.checked })}
                    />
                    Isento
                  </label>
                </div>
                <p className="text-[11px] text-text-muted">
                  Informe o número da Inscrição Estadual ou marque <strong>Isento</strong>.
                  Clientes isentos recebem acréscimo de 15% na composição do preço final do
                  pedido.
                </p>
              </>
            )}

            {ehPF && (
              <div className="space-y-3">
                <Field label="Nome completo (como consta no CPF) *">
                  <input
                    className="input"
                    value={cliente.nomeCompletoPF ?? ""}
                    onChange={(e) => update({ nomeCompletoPF: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="CPF *">
                    <input
                      className="input"
                      inputMode="numeric"
                      maxLength={14}
                      placeholder="000.000.000-00"
                      value={cliente.cpfFormatado ?? ""}
                      onChange={(e) => {
                        const v = formatCPF(e.target.value);
                        update({ cpfFormatado: v, cpf: v.replace(/\D/g, "") });
                      }}
                    />
                    {cpfErro && (
                      <p className="mt-1 text-[11px] text-stock-out">{cpfErro}</p>
                    )}
                  </Field>
                  <Field label="Data de nascimento">
                    <input
                      type="date"
                      className="input"
                      value={cliente.dataNascimento ?? ""}
                      onChange={(e) => update({ dataNascimento: e.target.value })}
                    />
                  </Field>
                </div>

                {cpfDuplicado && (
                  <div className="rounded-md border border-stock-out/50 bg-surface-2 p-3 space-y-2">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-stock-out">
                      CPF já cadastrado
                    </div>
                    <p className="text-xs text-text-secondary">
                      Já existe cadastro para{" "}
                      <span className="text-text-primary">
                        {cpfDuplicado.nomeCompletoPF || cpfDuplicado.razaoSocial}
                      </span>
                      . Use o cadastro existente em vez de criar outro.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCliente(cpfDuplicado);
                        setCpfDuplicado(null);
                        toast.success("Cadastro existente carregado para edição.");
                      }}
                      className="w-full px-3 py-2 rounded-md bg-gold text-background text-xs font-semibold uppercase tracking-wider hover:bg-gold-light"
                    >
                      Usar cadastro existente
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="E-mail (para NF) *">
                    <input
                      className="input"
                      type="email"
                      value={cliente.contatoEmail}
                      onChange={(e) => update({ contatoEmail: e.target.value })}
                    />
                  </Field>
                  <Field label="Telefone / WhatsApp com DDD *">
                    <input
                      className="input"
                      inputMode="tel"
                      placeholder="(11) 99999-0000"
                      value={cliente.contatoTelefone}
                      onChange={(e) =>
                        update({ contatoTelefone: e.target.value, contatoWhatsapp: e.target.value })
                      }
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-3">
                  <Field label="CEP *">
                    <div className="flex gap-2">
                      <input
                        className="input flex-1"
                        inputMode="numeric"
                        maxLength={9}
                        placeholder="00000-000"
                        value={formatCEP(cliente.cep ?? "")}
                        onChange={(e) => handleCepChange(e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label="Buscar CEP"
                        onClick={() => void buscarCep(cliente.cep ?? "")}
                        disabled={cepLoading}
                        className="px-3 rounded-md bg-surface-2 border border-border text-gold hover:border-gold disabled:opacity-40"
                      >
                        {cepLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Search className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {cepErro && (
                      <p className="mt-1 text-[11px] text-stock-out">
                        {cepErro} Preencha o endereço manualmente.
                      </p>
                    )}
                  </Field>
                  <Field label="Logradouro *">
                    <input
                      className="input"
                      value={cliente.logradouro}
                      onChange={(e) => update({ logradouro: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field label="Número *">
                    <input
                      className="input"
                      value={cliente.numero}
                      onChange={(e) => update({ numero: e.target.value })}
                    />
                  </Field>
                  <Field label="Complemento">
                    <input
                      className="input"
                      value={cliente.complemento ?? ""}
                      onChange={(e) => update({ complemento: e.target.value })}
                    />
                  </Field>
                  <Field label="Bairro">
                    <input
                      className="input"
                      value={cliente.bairro}
                      onChange={(e) => update({ bairro: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_100px] gap-3">
                  <Field label="Cidade *">
                    <input
                      className="input"
                      value={cliente.cidade}
                      onChange={(e) => update({ cidade: e.target.value })}
                    />
                  </Field>
                  <Field label="UF *">
                    <select
                      className="input"
                      value={cliente.estado}
                      onChange={(e) => update({ estado: e.target.value })}
                    >
                      <option value="">—</option>
                      {UF_LIST.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label="Ponto de referência">
                  <input
                    className="input"
                    value={cliente.pontoReferencia ?? ""}
                    onChange={(e) => update({ pontoReferencia: e.target.value })}
                  />
                </Field>

                <Field label="Tipo de endereço *">
                  <select
                    className="input"
                    value={cliente.tipoEndereco ?? "casa"}
                    onChange={(e) =>
                      update({ tipoEndereco: e.target.value as TipoEndereco })
                    }
                  >
                    {(Object.keys(TIPO_ENDERECO_LABEL) as TipoEndereco[]).map((t) => (
                      <option key={t} value={t}>
                        {TIPO_ENDERECO_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Observação de entrega">
                  <textarea
                    className="input w-full"
                    rows={2}
                    placeholder="Ex.: portaria recebe, melhor horário à tarde"
                    value={cliente.observacaoEntrega ?? ""}
                    onChange={(e) => update({ observacaoEntrega: e.target.value })}
                  />
                </Field>

                <Field label="@ do perfil / rede social">
                  <input
                    className="input"
                    placeholder="@perfil"
                    value={cliente.socialHandle ?? ""}
                    onChange={(e) => update({ socialHandle: e.target.value })}
                  />
                </Field>

                <p className="text-[11px] text-text-muted">
                  Inscrição Estadual gravada automaticamente como <strong>ISENTO</strong>. CNPJ,
                  Razão Social e Nome Fantasia não se aplicam a pessoa física.
                </p>
              </div>
            )}


          </TabsContent>

          {/* ENDERECO */}
          <TabsContent value="endereco" className="space-y-3 pt-2">
            <SectionTitle>Endereço principal (cobrança / fiscal)</SectionTitle>
            <Field label="CEP">
              <div className="flex gap-2">
                <input
                  className="input flex-1"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={9}
                  placeholder="00000-000"
                  value={formatCEP(cliente.cep)}
                  onChange={(e) => handleCepChange(e.target.value)}
                />
                <button
                  type="button"
                  aria-label="Buscar CEP do endereço principal"
                  title="Buscar endereço pelo CEP"
                  onClick={() => void buscarCep(cliente.cep)}
                  disabled={cepLoading}
                  className="px-3 rounded-md bg-surface-2 border border-border text-gold hover:border-gold disabled:opacity-40"
                >
                  {cepLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </button>
              </div>
              {cepErro && (
                <p className="mt-1 text-[11px] text-stock-out" role="alert">
                  {cepErro}
                </p>
              )}
            </Field>
            <Field label="Logradouro *">
              <input
                className="input"
                value={cliente.logradouro}
                onChange={(e) => update({ logradouro: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <Field label="Número *">
                <input
                  className="input"
                  value={cliente.numero}
                  onChange={(e) => update({ numero: e.target.value })}
                />
              </Field>
              <Field label="Complemento">
                <input
                  className="input"
                  value={cliente.complemento ?? ""}
                  onChange={(e) => update({ complemento: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid grid-cols-[1fr_1fr_100px] gap-3">
              <Field label="Bairro *">
                <input
                  className="input"
                  value={cliente.bairro}
                  onChange={(e) => update({ bairro: e.target.value })}
                />
              </Field>
              <Field label="Cidade *">
                <input
                  className="input"
                  value={cliente.cidade}
                  onChange={(e) => update({ cidade: e.target.value })}
                />
              </Field>
              <Field label="UF *">
                <select
                  className="input"
                  value={cliente.estado}
                  onChange={(e) => update({ estado: e.target.value })}
                >
                  <option value="">--</option>
                  {UF_LIST.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <SectionTitle>Endereço de entrega</SectionTitle>
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={cliente.enderecoEntregaIgual}
                onChange={(e) => update({ enderecoEntregaIgual: e.target.checked })}
              />
              Mesmo endereço de cobrança
            </label>
            {!cliente.enderecoEntregaIgual && (
              <div className="space-y-3 pt-2 border-t border-border/50">
                <Field label="CEP">
                  <div className="flex gap-2">
                    <input
                      className="input flex-1"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={9}
                      placeholder="00000-000"
                      value={formatCEP(cliente.entregaCep ?? "")}
                      onChange={(e) => handleCepChange(e.target.value, "entrega")}
                    />
                    <button
                      type="button"
                      aria-label="Buscar CEP do endereço de entrega"
                      title="Buscar endereço pelo CEP"
                      onClick={() => void buscarCep(cliente.entregaCep ?? "", "entrega")}
                      disabled={entregaCepLoading}
                      className="px-3 rounded-md bg-surface-2 border border-border text-gold hover:border-gold disabled:opacity-40"
                    >
                      {entregaCepLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {entregaCepErro && (
                    <p className="mt-1 text-[11px] text-stock-out" role="alert">
                      {entregaCepErro}
                    </p>
                  )}
                </Field>
                <Field label="Logradouro">
                  <input
                    className="input"
                    value={cliente.entregaLogradouro ?? ""}
                    onChange={(e) => update({ entregaLogradouro: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-[120px_1fr] gap-3">
                  <Field label="Número">
                    <input
                      className="input"
                      value={cliente.entregaNumero ?? ""}
                      onChange={(e) => update({ entregaNumero: e.target.value })}
                    />
                  </Field>
                  <Field label="Complemento">
                    <input
                      className="input"
                      value={cliente.entregaComplemento ?? ""}
                      onChange={(e) => update({ entregaComplemento: e.target.value })}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-[1fr_1fr_100px] gap-3">
                  <Field label="Bairro">
                    <input
                      className="input"
                      value={cliente.entregaBairro ?? ""}
                      onChange={(e) => update({ entregaBairro: e.target.value })}
                    />
                  </Field>
                  <Field label="Cidade">
                    <input
                      className="input"
                      value={cliente.entregaCidade ?? ""}
                      onChange={(e) => update({ entregaCidade: e.target.value })}
                    />
                  </Field>
                  <Field label="UF">
                    <select
                      className="input"
                      value={cliente.entregaEstado ?? ""}
                      onChange={(e) => update({ entregaEstado: e.target.value })}
                    >
                      <option value="">--</option>
                      {UF_LIST.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            )}
          </TabsContent>

          {/* CONTATOS */}
          <TabsContent value="contatos" className="space-y-3 pt-2">
            <SectionTitle>Contato principal</SectionTitle>
            <Field label="Nome do contato *">
              <input
                className="input"
                value={cliente.contatoNome}
                onChange={(e) => update({ contatoNome: e.target.value })}
              />
            </Field>
            <Field label="E-mail *">
              <input
                className="input"
                type="email"
                value={cliente.contatoEmail}
                onChange={(e) => update({ contatoEmail: e.target.value })}
              />
            </Field>
            <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none pb-1">
              <input
                type="checkbox"
                checked={cliente.telefonesInternacionais ?? false}
                onChange={(e) => update({ telefonesInternacionais: e.target.checked })}
              />
              🌐 Telefones internacionais (ex: +1 555-123-4567)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Telefone *">
                <div className="flex">
                  {cliente.telefonesInternacionais && (
                    <span className="inline-flex items-center px-2 rounded-l-md border border-r-0 border-border bg-surface-2 text-xs text-gold">
                      +
                    </span>
                  )}
                  <input
                    className={cn("input", cliente.telefonesInternacionais ? "rounded-l-none" : "")}
                    placeholder={cliente.telefonesInternacionais ? "1 555-123-4567" : "(11) 99999-9999"}
                    value={cliente.contatoTelefone}
                    onChange={(e) => update({ contatoTelefone: e.target.value })}
                  />
                </div>
              </Field>
              <Field label="WhatsApp">
                <div className="flex">
                  {cliente.telefonesInternacionais && (
                    <span className="inline-flex items-center px-2 rounded-l-md border border-r-0 border-border bg-surface-2 text-xs text-gold">
                      +
                    </span>
                  )}
                  <input
                    className={cn("input", cliente.telefonesInternacionais ? "rounded-l-none" : "")}
                    placeholder={cliente.telefonesInternacionais ? "1 555-123-4567" : "(11) 99999-9999"}
                    value={cliente.contatoWhatsapp ?? ""}
                    onChange={(e) => update({ contatoWhatsapp: e.target.value })}
                  />
                </div>
              </Field>
            </div>

            <SectionTitle>Contato financeiro (opcional)</SectionTitle>
            <Field label="Nome">
              <input
                className="input"
                value={cliente.financeiroNome ?? ""}
                onChange={(e) => update({ financeiroNome: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="E-mail">
                <input
                  className="input"
                  value={cliente.financeiroEmail ?? ""}
                  onChange={(e) => update({ financeiroEmail: e.target.value })}
                />
              </Field>
              <Field label="Telefone">
                <div className="flex">
                  {cliente.telefonesInternacionais && (
                    <span className="inline-flex items-center px-2 rounded-l-md border border-r-0 border-border bg-surface-2 text-xs text-gold">
                      +
                    </span>
                  )}
                  <input
                    className={cn("input", cliente.telefonesInternacionais ? "rounded-l-none" : "")}
                    placeholder={cliente.telefonesInternacionais ? "1 555-123-4567" : "(11) 99999-9999"}
                    value={cliente.financeiroTelefone ?? ""}
                    onChange={(e) => update({ financeiroTelefone: e.target.value })}
                  />
                </div>
              </Field>
            </div>
          </TabsContent>

          {/* COMERCIAL */}
          <TabsContent value="comercial" className="space-y-3 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Segmento *">
                <select
                  className="input"
                  value={cliente.segmento}
                  onChange={(e) =>
                    update({ segmento: e.target.value as SegmentoCliente })
                  }
                >
                  {Object.entries(SEGMENTO_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Canal de origem *">
                <select
                  className="input"
                  value={cliente.canal}
                  onChange={(e) => update({ canal: e.target.value as CanalCliente })}
                >
                  {Object.entries(CANAL_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {podeDirecionar && (
              <Field label="Carteira / responsável">
                <select
                  className="input"
                  value={cliente.cadastradoPorVendedorId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    const v = vendedores.find((x) => x.id === id);
                    update({
                      cadastradoPorVendedorId: id,
                      cadastradoPorVendedorNome:
                        v?.nome ?? cliente.cadastradoPorVendedorNome ?? "",
                    });
                  }}
                >
                  {!vendedores.some((v) => v.id === cliente.cadastradoPorVendedorId) && (
                    <option value={cliente.cadastradoPorVendedorId ?? ""}>
                      {cliente.cadastradoPorVendedorNome || "Selecione…"}
                    </option>
                  )}
                  {vendedores.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome}
                      {v.tipo === "representante" ? " · Representante" : v.tipo === "interno" ? " · Interno" : ""}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-gold-muted">
                  Direciona o cliente para a carteira do vendedor/representante escolhido
                </p>
              </Field>
            )}
            <Field label="Região de atuação">

              <input
                className="input"
                value={cliente.regiaoAtuacao ?? ""}
                placeholder='ex: "Grande SP", "Interior SP"'
                onChange={(e) => update({ regiaoAtuacao: e.target.value })}
              />
            </Field>
            <Field label="Tags">
              <div className="flex gap-2">
                <input
                  className="input flex-1"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="ex: feira, vip, reativação"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3 rounded-md bg-surface-2 border border-border text-gold hover:border-gold"
                  aria-label="Adicionar tag"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              {(cliente.tags ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(cliente.tags ?? []).map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/10 border border-gold/30 text-[10px] uppercase tracking-wider text-gold"
                    >
                      {t}
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            tags: (cliente.tags ?? []).filter((x) => x !== t),
                          })
                        }
                        className="hover:text-stock-out"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </Field>
            <Field label="Observações">
              <textarea
                className="input resize-none"
                rows={3}
                value={cliente.observacoes ?? ""}
                onChange={(e) => update({ observacoes: e.target.value })}
              />
            </Field>
          </TabsContent>

          {/* PREMISSAS COMERCIAIS (V13) */}
          <TabsContent value="premissas" className="pt-2">
            <PremissasComercialTab cliente={cliente} onChange={update} />
          </TabsContent>
        </Tabs>

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="px-4 py-2 text-xs uppercase tracking-wider text-text-secondary hover:text-text-primary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!podeSalvar || salvando}
            className="px-5 py-2 rounded-md bg-gold text-background text-xs font-semibold uppercase tracking-[0.15em] hover:bg-gold-light disabled:opacity-40"
          >
            {salvando ? "Salvando..." : "Salvar e selecionar →"}
          </button>
        </div>

        <style>{`
          .input {
            width: 100%;
            background: var(--surface-2);
            border: 1px solid var(--border);
            border-radius: 0.375rem;
            padding: 0.5rem 0.75rem;
            font-size: 0.875rem;
            color: var(--text-primary);
            outline: none;
            transition: border-color .15s;
          }
          .input:focus { border-color: var(--gold); }
          .input:disabled { opacity: 0.5; }
        `}</style>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[10px] uppercase tracking-[0.18em] text-text-muted mb-1.5">
        {label}
      </div>
      {children}
    </label>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] uppercase tracking-[0.25em] text-gold-muted pt-2">
      {children}
    </div>
  );
}
