# Roadmap

- [x] B2C expectativa do cliente: criação/edição com campo opcional e alteração apenas quando modificada, lista/detalhe/resumo/PDF, alertas e mensagens; 104 testes B2C passaram e build automático OK, sem publicação. Conferência visual não realizada: sessão disponível redireciona ao portal de cliente.

- [x] Cadastro de clientes: CEP preenche automaticamente endereço principal e de entrega, inclusive pessoa física, preservando número/complemento e descartando consultas antigas; 4 testes passaram e fluxo conferido na prévia sem salvar cliente.

- [x] Preço por canal: base `site` permitida, cálculo com preço do site e fallback para varejo na tela/Excel, seletor por canal e espelho ao SNCF confirmado (`canais: 2`); 133 testes passaram e build OK.
- [x] Preço por canal: ML Clássico/Premium conferidos com base `site`, 7%/12% e histórico `varejo → site` por Flavio; migração 0024 aplicada, sem publicar. Tela autenticada não conferida porque a sessão disponível caiu no catálogo em modo de visualização.

- [x] Reformulação Sugestão: kits completos, profundidade até 2×, sorteio ponderado, travas e alternativas; contratos/carrinho preservados, 45 testes passaram.
- [x] Reformulação Sugestão: painel concierge com Framer Motion, preferências móveis, cards editoriais e rodapé sem cortes em 360, 768 e 1440px.
- [x] Reformulação Sugestão: primeiro fluxo com consultas reais confirmou aplicação/retomada e cálculo máximo 14,2ms em 927 produtos; versão final conferida com resposta pública capturada, 75% dos kits livres mudaram, travado preservado, troca/substituição e teclado conferidos, sem publicação.
- [ ] Ranking público: consulta existente public_ranking_vendas passou a exceder o limite de tempo (57014) nas repetições; catálogo/faixas/afinidade respondem. RPCs preservadas conforme escopo; nova verificação ao vivo depende de a consulta responder novamente.

- [x] Sugestão de Pedido: agregados públicos seguros de vendas/afinidade/faixas e critérios no envio; migrações 0022/0023 aplicadas, sem leitura pública de pedidos ou clientes.
- [x] Sugestão de Pedido: montagem determinística, painel de preferências e edição, aplicação na lista e critérios em Reuniões; grade 0–9 indivisível tem precedência sobre o teto de dois SKUs por coleção ao espalhar.
- [x] Sugestão de Pedido: 33 testes de regras/segurança passam; fluxo público desktop/mobile, soma, troca, substituição, retomada e envio real PS0090 com leitura autenticada de critérios em Reuniões conferidos; pré-seleção e listas técnicas removidas, sem publicar.

- [x] Complemento de dimensões: dry_run valida sem gravação, catalogos_pdf acompanha a coleção na transação; resolução/cadastro preferem ativos, reativação mantém id e audita, destino inativo bloqueia. Migração 0020 aplicada, ambos os contratos RPC restritos à integração; 127 testes de catálogo passam (26 novos), build OK; testes em dados isolados, sem publicar.

- [x] Renomear dimensão: porta SNCF autenticada e RPCs atômicas com auditoria; migração 0019 aplicada e permissões conferidas, 101 testes Vitest passam (21 novos, transação PostgreSQL isolada com gate existente), porta da prévia rejeita token inválido com 401, build OK; sem renomear dados reais, alterar portas/gates/telas existentes ou publicar.

- [x] cor e cor_nome independentes: porta SNCF e importador manual param de derivar cor_nome de cor; 80 testes Vitest e 210 testes Bun passam, build OK; banco, migrations, gate, sincronizar-catalogo e telas intocados, sem publicação.

- [x] Travas de dimensões: chave canônica ordenada, grupo restrito à categoria no código e gate; migração 0018_scope_product_group_to_category aplicada e definição conferida; 78 testes Vitest passaram e build OK; fotos/telas/preços/fase/SKU intocados, sem publicação.

- [x] Cadastro completo em todo Novo pedido B2C: pendências específicas com foco, complemento inline de cadastro existente, endereço único por modalidade e payload completo; edição/B2B preservados. 197 testes passam, build OK. Prévia desktop/celular, claro/escuro: novos/existentes, CPF ausente, foco dos contatos e seis campos de endereço, retirada/SEDEX/PAC/Frete Fetely/Show Room/Evento e banner SNCF conferidos com respostas simuladas, sem pedido real/publicação. Persistência real continua dependendo de conferência no SNCF.

- [x] Saldo XPM SC na tela B2C: `disponivel_sc` no produto, selo verde "SP: X disp." / azul "Sem saldo em SP — SC cobre (Y)" / amarelo "Sem saldo em SP e SC" só no Site SP, Show Room/Evento intactos, saldo preservado na troca de CD e nenhuma venda bloqueada por saldo; 190 testes, build OK e conferido na prévia (desktop e celular, claro e escuro, com pedido liberado mesmo sem saldo), sem edge/banco/publicação.

- [x] Saída XPM SC no Novo pedido B2C: mesma ponte SNCF, transportadora exclusiva, endereço obrigatório, seleção recomendada/alternativa e benefício/totais SNCF. Conferência ampliada em claro/escuro, desktop 1280 e celular 390: cada transportadora, endereço/payload, erro/bloqueio, benefício, retorno Site SP/Evento e resultado simulado. Sessão real com papel de apresentação e todas as chamadas B2C simulados; zero pedidos reais e sem erros de execução.
- [ ] Cotação real XPM SC — snapshot SNCF 3fc1a931 não expõe `balcao_cotar_transportadora` em `recebe-pedido/index.ts`; precisa chamar `fn_vd_cotar_transportadora(p_cep,p_itens,p_valor)` e encaminhar `transportadora_id`/modo exclusivo em `balcao_calcular` (hoje usa Correios e omite o ID). Nenhuma edge FOP/SNCF alterada; acesso comercial hospedado não verificado na conta Sistemas.

- [x] Endereço fiscal obrigatório na criação B2C em balcão: campos para novo/existente, ViaCEP automático com preenchimento manual em falha, bloqueio de confirmação e payload cliente de balcao_criar com endereco_complemento; 66 testes passaram e build automático OK, sem alterar outros modos/banco/edge/publicação.
- [x] Conferir endereço do balcão na tela: clientes novos e existentes sem endereço, CEP automático/manual, número/complemento preservados, confirmação bloqueada/liberada e resultado simulado; desktop 1280 e celular 390 nos temas claro/escuro, sem erros de execução. Sessão real com papel de apresentação simulado, sem alterar permissões hospedadas nem gravar dados.
- [ ] Conferir persistência real do endereço no SNCF — sessão Sistemas sem acesso comercial; payload conferido em ponte simulada, nenhum cliente ou pedido real gravado.

- [x] PIX Safra no B2C: inventário do contrato SNCF; fonte única de meios; novo/edição/resumo/listas/links/WhatsApp/e-mail; PIX QR preservado e declaração Safra ausente. 166 testes passaram, build automático OK; preview autenticado com ponte simulada até criação/troca/listas/erro/retry e celular 390/360/320; sem vendas reais, banco/edge/B2B/catálogo/publicação.
- [ ] Integração real PIX Safra B2C — no SNCF 2072f93, `recebe-pedido/index.ts:227,243` só gera/devolve link na criação de cartão; `:306–317` só remonta link de cartão; `:273–283` distingue PIX por forma_solicitada, sem regra, devolvendo QR/link local para Safra. SNCF precisa incluir pix_safra/precisa_novo_link_pix e usar fn_vd_meio_atual ou regra_pagamento_id; aceitação e leituras das fn_balcao_* não constam no snapshot e precisam ser conferidas lá. Nenhum fallback/contorno aplicado.

- [x] Carrinho → Venda B2C: projeção read-only de SKU/quantidade, consumo único via state/sessionStorage após login e resolução SNCF no CD padrão; 77 testes e build automático OK. Preview autenticado com respostas B2C simuladas confirmou varejo, saldo insuficiente mantido, aviso por SKU, carrinho intacto, fallback e refresh sem repopular; zero escritas. Lint completo executado: falha por 10.400 erros do projeto (majoritariamente formatação existente); helpers novos sem erros e telas sem erros com a regra de formatação desativada, sete avisos preexistentes. Não publicado.

- [x] Solicitar publicação da versão atual; URL publicada respondeu HTTP 200. Nova verificação: 17 achados informativos, nenhum crítico. Pré-seleção: INSERT direto anônimo/autenticado bloqueado (42501), leitura anônima vazia e validação da função pública rejeita dados incompletos. Fotos: bucket privado sem arquivos, listagem anônima vazia, upload anônimo e pasta sem lead autenticada bloqueados. 12 testes de Estoque/ponte passaram; nenhum pedido criado.
- [ ] Concluir envio válido de pré-seleção e leitura/upload de foto da gôndola por gestão/proprietário versus outro representante — conta Sistemas disponível é cliente e bucket não tem fotos; requer sessão comercial autorizada e foto de teste.
- [ ] Conferir tela e saldo Site SP nesta publicação com sessão comercial — conta Sistemas foi redirecionada ao portal e balcao_cds/balcao_estoque retornaram "Acesso restrito a usuários internos"; bloqueio de cliente confirmado, acesso comercial não verificado.

- [x] Adicionar modo Balcão conforme as opções SNCF: entrega imediata, e-mail obrigatório, NSU e confirmação de PIX; preservar outros CDs, sem banco/edge/publicação
- [x] Conferir venda de evento e resultado com ponte totalmente simulada: maquininha vendido, PIX QR/erro/repetição/vendido, cartão aguardando Safra, próxima venda mantém CD, outro código de evento, retorno ao Site SP; desktop 1280 e celulares 390/360/320 sem rolagem horizontal no evento. Nenhuma criação ou declaração real; topo móvel ajustado só no modo evento.

- [x] Reformular Novo pedido B2C conforme a referência SNCF: cards, resumo lateral, barra no celular, validações básicas e resultado; ponte/edição/outras abas preservadas, 23 testes passaram, sem banco/edge/publicação
- [x] Conferir o formulário B2C no preview: CDs/produtos/fotos/cotação reais, formulário/edição/resultado com dados locais simulados, zero chamadas de criação ou alteração; desktop 1280 e celulares 390/320 conferidos. Diferenças: resumo abaixo do cabeçalho fixo; barra acima da navegação FOP; expedição em observacao; sem imprimir (não existia). O cabeçalho compartilhado transborda em 320px, fora do escopo; o formulário cabe.

- [x] Aba Estoque na Venda B2C: consulta por CD, filtros combinados, indicadores, ordenação e cards no celular; 17 testes e estados simulados desktop/celular conferidos; somente frontend, sem banco/edge/publicação
- [ ] Conferir saldo real na aba Estoque — a ponte retornou `tipo 'balcao_estoque' desconhecido.` na sessão comercial real; a aba mostra a mensagem e permite repetir, mas depende de o serviço reconhecer a consulta

- [x] Porta SNCF `/api/public/catalogo-dimensao-cadastrar` para grupo/coleção/cor, reutilizando a criação do importador, com idempotência, auditoria e testes; 114 testes, tipagem/build e 401 real conferidos; não publicado

- [x] Porta SNCF de cadastro idempotente de coleções, com autenticação Vault, auditoria e cinco testes; rota real sem token retorna 401, sem criar coleções reais nem publicar

- [x] Mapa v2: revisão diária retirada; porta SNCF de gravação e alias público, regras/persistência compartilhadas, testes unitários/401; peso 01497/01513 alterado/restaurado pela rota real, quatro auditorias conferidas; não publicado

- [x] Atualização do dia: grade por produto, rótulos do modelo, filtros, seleção por produto com ações por célula, detalhes recolhidos e paginação; 30 testes e leitura simulada de 3400 células/1200 produtos, sem aplicar nem publicar

- [x] CATALOGO-SHAREPOINT-DIARIO F2: seção Atualização do dia, ponte autenticada `/api/catalogo-planilha-fop`, conflitos, aplicação/descarte; 37 testes e simulações de sucesso/falha sem escrita real; rota `/admin/products` aba Planilha; não publicar

- [x] Corrigir desconto master de Thomer/Joseph no cálculo e serialização de pedido/cotação e conversão; testes de 50%/100% e tetos normais passam
- [ ] Conferir desconto em pedido real enviado ao SNCF — não foi criado pedido comercial para teste; cálculo e serialização estão testados

- [x] Importador de planilha em Admin › Produtos: download, validação, prévia, confirmação, salvamento auditado e resultado
- [x] Testar planilha com dois produtos não ativos em sessão administrativa real: 01497/01513, dois campos atualizados, auditoria conferida e valores originais restaurados pelo importador; sem publicar

- [x] Tratar falhas de consulta SNCF em Pedidos, Farol e Canal sem derrubar a página nem apresentar ausência falsa de pedidos/mensagens
- [ ] Corrigir consulta farol_b2c no SNCF — retorno real aponta coluna vw_gestao_b2c.estagio_derivado inexistente; alteração pertence ao SNCF

- [x] Liberar todos os itens do site, incluindo Jingle Pop, para pedido firme sem restrição de saldo; 22 testes passaram; prévia conferida com 21 itens Jingle Pop liberados e 24 unidades no carrinho como pedido firme, sem criar pedido real nem alterar estoque físico
- [x] Retornar Jingle Pop à autoridade de estoque: zero com Prev vai para provisão, zero sem Prev bloqueia e saldo parcial separa o excedente; 110 testes e carrinho real da prévia conferidos sem salvar provisão

- [x] Ajustar pedidos B2B enviados pela ponte SNCF: permissões, carrinho separado de criação, frete total, pagamento, motivo; edge publicada e 401 sem login; 24 testes passaram
- [ ] Validar ajuste B2B real e prévia comercial — sessão disponível tem papel cliente; simulação visual não concluída
- [ ] Atualizar itens completos do pedido a partir do SNCF após ajuste — contrato fornecido não inclui leitura de itens B2B; Farol fornece total e permissões fornecem frete/condição, mas itens ainda dependem da cópia local

- [x] Garantir pagamento sem_pagamento em bonificação na gravação e ponte; manter contrato Balcão que já grava sem_pagamento no SNCF; testes e apresentação de Carrinho/Balcão com perfil simulado
- [ ] Validar criação/edição/conversão real de bonificação — sessão disponível é cliente, sem acesso comercial; não foi criado pedido real

- [x] Abrir e editar próprios pedidos B2C pela ponte SNCF, conforme permissões retornadas
- [x] Testar alterações parciais, meio de pagamento e motivo (6 testes); pré-preenchimento, sequência, CD, total atualizado e leitura bloqueada em desktop/celular com SNCF simulado
- [ ] Validar edição real com usuário comercial — depende da publicação dos quatro tipos no SNCF e de sessão comercial autorizada

- [x] Centralizar regra de estoque e testes de venda firme/provisão/bloqueio
- [x] Aplicar bloqueio em catálogo, duplicação, cotação, carrinho e checkout
- [x] Derivar status no banco e normalizar produtos existentes
- [x] Verificar 01887 no catálogo, venda firme/provisão, bloqueio dos caminhos alternativos e carrinho antigo
- [ ] Conferência visual do 01887 em Gestão de Produtos: sessão disponível é cliente e não acessa o admin

- [x] Destravar campos no diálogo Editar produto (só SKU/cod_cadastro/ean/dun travados, legenda "emitido pelo cartório")
- [x] Adicionar campo "Preço site (B2C)" na aba Preços (products.preco_site)
- [x] preco_site em productToRow/rowToProduct e tipo Product
- [x] Typecheck + build OK

- [x] Botão "Cancelar pedido" no resumo da Venda B2C (só criação), com confirmação e foco na busca do cliente
- [x] Edição comercial B2C: ações de link na lista e no detalhe deixam de exigir `eh_dono` (aparecem para qualquer vendedor com pedido não pago/cancelado) e o cabeçalho avisa "Pedido de {vendedor_nome} — você pode editar até o pagamento"; 89+35+127+45 testes passam, typecheck limpo, build OK, sem publicação.
