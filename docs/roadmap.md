# Roadmap

Cada milestone entrega algo verificável e corresponde a uma versão. As issues estão nos
[milestones do GitHub](https://github.com/IgorPacheco1/Guarda/milestones); este documento
mostra a visão geral e o objetivo de cada etapa.

> **Numeração:** a Produção mudou de número duas vezes. Com o Redesenho (#182), passou de M6 para M7;
> com o adiamento da hospedagem (#246), passou para **M11 (v1.0.0)**. Os ADRs 0004 a 0030 e as seções
> antigas deste arquivo a chamam de "M6", e o ADR-0033 e a seção do M6.5, de "M7": leia como M11.
> Os ADRs não são editados, porque são o registro de quando cada decisão foi tomada.

## Base do projeto (M0 a M3, concluída)

Os quatro primeiros milestones formaram a base: repositório organizado, backend funcionando, API
completa e um **PWA mínimo que já dá para usar localmente** (v0.3.0).

| Milestone | Versão | Objetivo | Entrega verificável |
|---|---|---|---|
| **M0: Fundação** | (nenhuma) | Repositório organizado como projeto profissional | Repo limpo, README honesto, CI ativo, ruleset na `main`, backlog criado |
| **M1: Esqueleto** | v0.1.0 | Base técnica do backend | Spring Boot sobe com Postgres (Docker Compose), Flyway aplica o schema, teste com Testcontainers passa no CI |
| **M2: Núcleo** | v0.2.0 | API de categorias e transações | API documentada (OpenAPI), com validação, erros padronizados, criação idempotente, saldo por período e testes |
| **M3: PWA mínimo** | v0.3.0 | Primeira interface usável | PWA instalável no celular: lançar gasto rápido, ver o mês e o saldo, gerenciar categorias (rodando localmente) |

## M4: Consultas e offline (v0.4.0, concluído)

**Objetivo:** encontrar e entender os lançamentos (filtros, busca e resumo por categoria) e
lançar mesmo sem internet.

**Entregue em 2026-11-09:** no celular, buscar lançamentos com filtros e rolagem infinita, ver no mês
o total por categoria e lançar sem conexão, com o envio automático quando a conexão voltar.

| Parte | O que entra |
|---|---|
| API | Paginação na listagem de transações; filtros por categoria, tipo, texto da descrição e faixa de valor; resumo por categoria no período; categorias ordenadas pelas mais usadas; `410 Gone` para o reenvio de uma transação já excluída |
| App | Tela de busca com filtros e rolagem infinita; resumo por categoria na tela do Mês; lançamento offline com fila e reenvio |
| Decisões | ADR da paginação (formato da resposta) e ADR do lançamento offline (spike) |

**Decisões do planejamento:**

- **Paginação por página** (`pagina` e `tamanho`) com rolagem infinita no app. É raro alguém
  lançar enquanto rola a lista; se acontecer, o app ignora o item repetido. A paginação por cursor
  fica como alternativa, registrada no ADR.
- **Offline só para lançar.** No aparelho ficam apenas as categorias e a fila de lançamentos ainda
  não enviados; cada lançamento sai do aparelho assim que o servidor confirma. Consultar dados
  offline guardaria o histórico financeiro no navegador sem login nem criptografia, por isso fica
  para depois do M5 (ver abaixo).
- **Reenvio de uma transação excluída:** o servidor guarda os ids excluídos e responde
  `410 Gone`; o app pergunta ao usuário se descarta o lançamento ou se lança de novo, com um id
  novo.
- **Editar e excluir transação no app** fica fora do M4, em issue própria.

## M5: Segurança e multiusuário (v0.5.0, concluído)

**Objetivo:** cada pessoa cria a própria conta, entra com e-mail e senha e só vê os próprios dados.
Escopo combinado no planejamento (#121), a partir da revisão de segurança de 2026-11-09.

**Entregue em 2026-11-15:** cadastro, entrar, sair, trocar a senha e excluir a conta; categorias e
transações isoladas por usuário; no app, telas de entrar, criar conta e "Conta", com a fila offline
ligada ao dono e apagada ao sair. O isolamento é provado por testes com duas sessões reais.

### Decisões do planejamento

- **Login por sessão no servidor com cookie** (`HttpOnly`, `Secure`, `SameSite`) e proteção CSRF,
  com Spring Security. JWT foi descartado: o token ficaria acessível ao JavaScript (risco com XSS),
  revogar é difícil e o service worker não teria o token para reenviar a fila offline. Os detalhes
  saem no ADR do spike.
- **Sessões guardadas no PostgreSQL** (Spring Session JDBC): reiniciar o backend não desloga
  ninguém, e trocar a senha consegue encerrar as sessões dos outros aparelhos.
- **Senhas só com hash BCrypt.** **Limite de tentativas de login** com um contador próprio, sem
  biblioteca nova.
- **Gestão de conta:** trocar a senha e excluir a conta com todos os dados (LGPD).
- **Dados de teste sem dono** no banco local são apagados pela migration do usuário (V4).

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Spike: autenticação | ADR com sessão, cookie, CSRF, duração da sessão e reenvio da fila logado |
| 2 | Usuário e dono dos dados | V4: tabela `usuario`, `usuario_id` em todas as tabelas, índices por usuário |
| 3 | Cadastro | `POST /auth/cadastro`, BCrypt, e-mail único |
| 4 | Entrar, sair e sessão | Spring Security, Spring Session JDBC, `401` em ProblemDetail, `GET /eu` |
| 5 | Limite de tentativas | Bloqueio temporário por e-mail e por IP, `429` |
| 6 | Trocar senha e excluir conta | `PUT /eu/senha`, `DELETE /eu` e tela "Minha conta" |
| 7 | Categorias por usuário | Do sistema **ou** minhas, inclusive as mais usadas (SQL direto) |
| 8 | Transações por usuário | Listagem, filtros, saldo, resumo, `409` e `410` sem revelar dado de outra conta |
| 9 | App: entrar, criar conta e sair | Rotas protegidas, `401` leva ao login, sair apaga os dados do aparelho |
| 10 | Teste de isolamento | Usuário A tenta acessar os dados de B em **todos** os endpoints |
| 11 | Revisão de segurança e v0.5.0 | Checklist, documentação e release |

O modelo de dados vem antes do login porque o login precisa da tabela de usuário, e o isolamento
precisa da coluna `usuario_id`. O teste de isolamento é uma issue própria porque é o critério que
diz se o M5 está pronto.

### Fora do M5

- **"Esqueci a senha" e confirmar o e-mail:** precisam de um servidor de envio de e-mail, que é
  infraestrutura. Vão para o M6.
- **Limite de tentativas com mais de um servidor** e IP real atrás de proxy: no M6, com o deploy.
- **Consultar os dados offline:** fica para depois da Produção.

## M5.5: Acabamento (v0.6.0, concluído)

**Objetivo:** antes de ir para produção, fechar as pendências técnicas e dar ao app a cara dele:
identidade visual com logo definitiva, design system, telas redesenhadas, layout para o computador
e um modo demonstração para mostrar o projeto. Escopo combinado no planejamento (#149).

Milestone extra entre o M5 e o M6: a Produção continua sendo o M6 (v1.0.0), como os ADRs 0020 a
0027 já registram.

### Decisões do planejamento

- **Revisão do projeto antes de planejar**, com foco em dívida técnica, estratégia de testes,
  acessibilidade (WCAG 2.1 AA) e design system. Os achados viraram issues:
  - Os tipos da API no app (`esquema.d.ts`) foram editados à mão na #130 e nada confere se batem
    com o backend: o CI passa a conferir isso.
  - No tema claro, a borda dos campos tem contraste de 1,2:1 e a cor de destaque, 2,2:1 (o mínimo
    para componentes é 3:1). O tema escuro passa em todos os pares.
  - O CSS tem cerca de 266 medidas escritas direto e 11 tamanhos de fonte; o tema só define cores.
  - O app não mede cobertura de testes nem verifica acessibilidade automaticamente.
- **Dependências novas, só de desenvolvimento:** `@vitest/coverage-v8` (cobertura do app) e o
  `axe-core` (testes de acessibilidade, com um ajudante próprio). Para o app, a fonte
  `@fontsource-variable/manrope` (#157).
- **Identidade visual decidida num spike**, antes da logo e do design system: paleta (com
  contraste conferido), tipografia, conceito da logo e tela inicial (revisa a decisão provisória da #26).
- **Logo definitiva** em issue própria: a atual foi feita só para testar o PWA.
- **Redesenho em três issues**, por grupo de telas, para manter os PRs pequenos. Cada tela só fica
  pronta com o checklist de acessibilidade e os textos revisados.
- **Modo demonstração por último**, para sair com a cara final.
- **Fica para depois da Produção:** testar o app com pessoas e consultar os dados offline.
- **Teste ponta a ponta (E2E)** dos fluxos principais fica no M6, como verificação depois do deploy.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M5.5 (#149) | Este planejamento, issues e milestone |
| 2 | Versão 0.6.0-snapshot | `pom.xml` e `package.json` na próxima versão |
| 3 | Tipos do app conferidos no CI | Teste do backend gera o OpenAPI; o CI falha se os tipos do app estiverem diferentes (ADR) |
| 4 | Cobertura mínima no backend | `jacoco:check` (#168; a #69, que pedia isso no M1, já estava fechada) |
| 5 | Cobertura do app (#152) | `@vitest/coverage-v8`, resumo no CI e piso mínimo |
| 6 | Paginação comum e saldo separado (#153) | Um hook de páginas para a Busca e o Mês; no Mês, o saldo carrega separado da lista, com erro próprio |
| 7 | Testes de acessibilidade | axe em todas as telas e checklist manual no CONTRIBUTING |
| 8 | Spike: identidade visual | ADR com paleta, tipografia, conceito da logo e tela inicial |
| 9 | Logo e ícones | Logo em SVG, ícones do PWA, cor do tema e logo no app e no README |
| 10 | Design system | Tokens (cores, tipografia, espaço, movimento), componentes base, contraste corrigido, sem `style` inline |
| 11 a 13 | Redesenho das telas | Lançar e Mês; Buscar e Categorias; Entrar, Criar conta e Conta |
| 14 | Editar e excluir transação (#101) | No app; a API já tem `PUT` e `DELETE` |
| 15 | Layout para o computador | Navegação lateral e listas mais largas, mesmo código |
| 16 | Modo demonstração | App no GitHub Pages com dados de exemplo e API falsa, link no README |
| 17 | Revisão e v0.6.0 (#163) | Revisão de acessibilidade, docs e release |

**Resultado:** tudo entregue na v0.6.0. A revisão de acessibilidade da release, no navegador real
(axe nas 8 telas, celular e computador, tema escuro, zoom de 200% e teclado), achou dois pontos,
corrigidos na própria #163: o item focado podia ficar atrás da barra inferior (WCAG 2.4.11) e a
faixa da demonstração estava fora das regiões da página. A demonstração está em
<https://igorpacheco1.github.io/Guarda/>.

## M6: Redesenho (v0.7.0, concluído)

**Objetivo:** antes da Produção, deixar o app com cara de produto e mais vivo, para a primeira
impressão de quem usar a v1.0.0 ser a de um app diferente. As quatro abas ganham uma versão nova,
desenhada e aprovada aba por aba em protótipos, e o repositório passa a apresentar o produto.
Escopo combinado no planejamento (#182).

### Decisões do planejamento

- **Redesenho antes da Produção:** a primeira impressão das pessoas próximas e da divulgação deve
  ser a do app novo. A Produção vira o **M7 (v1.0.0)**.
- **Cores por categoria:** paleta vibrante só para as categorias; a interface continua com a
  identidade Capital Cacau (ADR-0029). No tema claro, tons mais escuros com contraste de 3:1. A
  categoria é sempre identificada por **ícone + nome**, nunca só pela cor.
- **Ícone e cor guardados na categoria** (colunas novas), de uma **lista fechada** validada no
  backend. Ícones do `lucide-react` (ADR-0012).
- **Lançar como calculadora:** teclado numérico próprio, as 6 categorias mais usadas em grade e uma
  confirmação com o saldo do mês antes e depois. O teclado físico continua funcionando no computador.
  Depois do teste no celular, o teclado da tela deu lugar ao teclado do próprio celular (#216): o
  valor fica sempre à vista no topo.
- **Mês:** olho para esconder os valores, comparação com o mês anterior, gasto por dia, rosca por
  categoria e lançamentos agrupados por dia.
- **Conta vira perfil:** nome e avatar (iniciais e cor, **sem foto**: privacidade e sem
  armazenamento de arquivos), sequência de dias lançando e totais calculados. Tema e "esconder
  valores ao abrir" ficam **no aparelho**.
- **API nova ou alterada (aprovada):** ícone e cor nas categorias; nome e avatar no perfil
  (`/api/v1/eu/perfil`); quantidade de lançamentos no resumo; gasto por dia
  (`/api/v1/resumo/diario`); estatísticas da conta (`/api/v1/eu/estatisticas`). Perfil e
  estatísticas ficaram em `/api/v1/eu`, ao lado das outras rotas da pessoa logada (#193).
- **Movimento com limite:** animações curtas e sempre respeitando "reduzir movimento".
- **Repositório público mostra só o necessário:** README com cara de produto; este roadmap e o
  `CLAUDE.md` mostram o que foi entregue e o milestone em andamento.
- **Não pode piorar:** acessibilidade (WCAG 2.1 AA), cobertura mínima, velocidade de lançar,
  lançamento offline, layout do computador e modo demonstração.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M6 (#182) | Este planejamento, milestones M6 e M7, issues |
| 2 | Versão 0.7.0-snapshot | `pom.xml` e `package.json` na próxima versão |
| 3 | Paleta e ícones das categorias | Cores nos dois temas com contraste testado, lista de ícones, ADR |
| 4 | Ícone e cor da categoria no backend | Migration, validação, API, testes, ADR |
| 5 | Ícone e cor em todo o app | Telas mostram ícone e cor; demonstração atualizada |
| 6 | Lançar como calculadora | Teclado próprio, mais usadas, confirmação animada, desfazer |
| 7 | Mês: saldo, olho e comparação | Cartão novo, esconder valores, números que contam, comparação com o mês anterior |
| 8 | Gasto por dia | Endpoint diário e gráfico de barras |
| 9 | Rosca e lançamentos por dia | Rosca, maior gasto, lista agrupada; quantidade no resumo |
| 10 | Categorias redesenhadas | Lista nova, grade "sem movimento", abrir os lançamentos da categoria |
| 11 | Nova categoria e editar ícone e cor | Folha com prévia, ícones e cores |
| 12 | Nome e avatar no backend | Migration, cadastro com nome, perfil, ADR |
| 13 | Perfil e estatísticas na Conta | Cartão do perfil, sequência de dias, totais, trocar senha em tela própria |
| 14 | Preferências do aparelho | Tema manual e esconder valores ao abrir |
| 15 | Movimento e telas vazias | Transições, telas vazias, revisão do "reduzir movimento" |
| 16 | README com cara de produto | Apresentação do app, imagens, demonstração |
| 17 | Revisão e v0.7.0 | Revisão de acessibilidade no navegador real, docs e release |

### Ajustes depois de usar o app

Entraram no M6 antes da revisão, a partir do uso no celular e da comparação com os protótipos:

| Issue | O que entrega |
|---|---|
| Folhas fecham sozinhas (#215) | Folhas de categoria e perfil voltam a abrir no `npm run dev` (`StrictMode`) |
| Lançar com o teclado do celular (#216) | Valor no topo, teclado do sistema, dica para tocar no iPhone |
| Layout da Conta (#217) | Perfil centralizado, listas com ícones, instalar o app, privacidade em tela própria |
| Testes no `StrictMode` (#223) | Os testes de tela rodam como o app |

## M6.5: Guardá (v0.8.0, concluído)

**Objetivo:** antes da Produção, dar ao projeto uma identidade própria. "Easy Finance" é um nome
genérico, difícil de achar e de registrar; o app passa a se chamar **Guardá**, inspirado no
lobo-guará, que já é o mascote. Trocar agora custa pouco; depois da Produção envolveria links
divulgados, domínio, e-mails e o app instalado nos celulares. Escopo combinado no planejamento de
2026-11-22, com protótipos no canvas.

### Decisões do planejamento

- **Nome:** Guardá. No código e nos endereços, sem acento: `guarda`.
- **Paleta Guará:** grafite, chumbo, areia e creme com o laranja do guará como destaque. Botões em
  Guará escuro (texto branco) no tema claro e Guará claro (texto grafite) no escuro, por contraste.
  A Manrope e as cores das categorias (ADR-0031) continuam.
- **Logo "espiando a moeda"** com a cara do mascote, numa versão só (também no favicon).
  Fica a versão simples até haver uma melhor.
- **Tudo com o nome novo:** pacote Java, artefato, `compose.yaml`, chaves do aparelho e o
  repositório (`Guarda`). A demonstração muda para `/Guarda/`, porque o Pages não redireciona.
- **Sem migração dos dados do aparelho e do banco local:** ainda não há usuários reais. O tema
  escolhido, a fila offline e o banco local de desenvolvimento começam do zero; o CHANGELOG avisa.
- **Histórico não muda:** ADRs antigos, entradas antigas do CHANGELOG, `legacy/` e `m0-pacote/`
  continuam com "Easy Finance".
- **Domínio:** a compra fica para o M7.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M6.5 | Este planejamento, milestone e issues |
| 2 | Identidade Guardá | ADR-0033 (substitui o ADR-0029), design system, pesquisa no INPI |
| 3 | Paleta Guará | Cores nos dois temas com contraste conferido |
| 4 | Logo e ícones | Logo nova, ícones do PWA e favicon |
| 5 | Nome no app | "Guardá" nas telas, manifest, chaves do aparelho e demonstração |
| 6 | Pacote e artefato do backend | `guarda` no pacote Java, pom, compose e banco local |
| 7 | Repositório e documentação | Repositório `Guarda`, demonstração, links, docs e imagens |
| 8 | Revisão e v0.8.0 | Revisão no navegador real, docs e release |

### Como terminou

- A logo ficou numa versão só, também no favicon: a versão simplificada foi dispensada (#231,
  registrado no ADR-0033).
- No nome da logo, o "á" vem na cor de destaque, como no protótipo (#232).
- O domínio provisório (`guaraapp.com.br`) entra no ADR quando o app for hospedado, no M7.

## M7: Segurança antecipada (v0.9.0, concluído)

**Objetivo:** adiantar a parte do bloco de segurança da Produção que não depende de servidor, antes das
funções novas, para toda tabela nova já nascer protegida. Planejamento na #246.

### Decisões do planejamento

- **RLS no PostgreSQL** (ADR-0034): segunda camada de isolamento, dentro do banco, em `categoria`,
  `transacao` e `transacao_excluida`. Quem está logado chega ao banco por transação, num ponto
  central (`set_config(..., true)`), e sem pessoa logada o banco não mostra nenhuma linha.
  `usuario`, `tentativa_login` e as tabelas de sessão ficam sem RLS (são usadas antes do login).
- **Dois usuários do banco** (ADR-0034): `guarda_admin` (dono das tabelas, só para o Flyway) e
  `guarda_app` (só lê e grava dados; não escapa do RLS). O banco local precisa ser recriado.
- **Limites em memória** (ADR-0035): 120 requisições por minuto por IP na API e 3 contas novas por IP
  a cada hora, com `429` e `Retry-After`. Valores ajustáveis em `guarda.limites.*`. O IP real atrás do
  proxy só é ligado na Produção.
- **CodeQL também para TypeScript** e a **varredura de segredos** conferida no GitHub.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M7 (#246) | Este planejamento, renumeração dos milestones, ADR-0034 e ADR-0035 |
| 2 | Versão 0.9.0-snapshot | Abre a próxima versão no backend e no app |
| 3 | Usuários separados no banco | `guarda_admin` e `guarda_app` no compose, nos testes e na configuração |
| 4 | RLS nas tabelas de dados | Migration com as políticas, ponto central da pessoa logada, testes com o RLS ligado |
| 5 | Limites de requisições e de cadastro | Contagem em memória, `429` com `Retry-After` e testes |
| 6 | CodeQL para TypeScript | Análise do código do `web/` no CI |
| 7 | Varredura de segredos | Varredura e bloqueio de push com segredo conferidos e registrados |
| 8 | Revisão e v0.9.0 | Revisão de segurança do M7 e release |

### Como terminou

- O RLS ficou **sem `FORCE`**: ele valeria também para o dono das tabelas e filtraria em silêncio uma
  migration de dados em produção. Como o app nunca conecta como dono, não perde proteção (ADR-0034).
- O ponto central da pessoa logada é o gerenciador de transações do JPA (`TransacaoComUsuarioNoBanco`).
- Os limites usam janela fixa e o filtro roda antes do Spring Security (ADR-0035).
- O CodeQL já analisava o TypeScript (Default setup): a #251 só conferiu e registrou.
- A revisão (#253) acrescentou um teste que exige RLS em toda tabela com `usuario_id`, para as
  tabelas novas dos próximos milestones.

## M8: Seus dados (v0.10.0, concluído)

**Objetivo:** a pessoa leva os dados para fora (portabilidade da LGPD) e traz o extrato do banco para
dentro, sem senha do banco e com revisão antes de salvar. É o primeiro upload do app. Planejamento na
#266, com os protótipos das telas aprovados pelo autor.

### Decisões do planejamento

- **Exportar tudo** (ADR-0036): um `.zip` com `transacoes.csv`, `categorias.csv` e `LEIAME.txt`, gerado
  no backend com o `java.util.zip` (sem dependência nova). CSV no padrão brasileiro (UTF-8 com BOM, `;`,
  vírgula decimal, `dd/MM/aaaa`) e proteção contra CSV injection.
- **PDF do mês** (ADR-0037): gerado no backend com o **OpenPDF 3.0.x** (dependência nova, aprovada),
  com a Manrope embutida; resumo, categorias e lançamentos em tabelas. Na demonstração, um PDF de exemplo.
- **Importar extrato** (ADR-0038): OFX (1.0.2 e 2.x), CSV do Nubank (conta e fatura) e qualquer outro CSV
  com as colunas indicadas pela pessoa, lidos por código próprio (sem parser XML). Prévia sem estado no
  servidor e confirmação numa transação só, sem tabela de rascunho.
- **Limites do upload** (ADR-0038): até 2 MB e 1.000 lançamentos, tipo conferido pelo conteúdo, cerca
  de 10 prévias por hora por pessoa, nada em disco nem no log.
- **Duplicados** (ADR-0038): coluna `id_externo` na `transacao` com o hash do identificador do banco (o
  número da conta não é gravado); sem identificador, "talvez já lançado" por data e valor. Categoria
  sugerida pelo histórico da própria pessoa.
- **Telas:** grupo "Seus dados" na Conta (importar e exportar), botão do PDF no Mês e a importação em
  dois passos (escolher o arquivo e revisar). Seguem o design system, nos dois temas.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M8 (#266) | Este planejamento, protótipos e ADRs 0036 a 0038 |
| 2 | Versão 0.10.0-snapshot (#267) | Abre a próxima versão no backend e no app |
| 3 | Exportar no backend (#268) | `GET /api/v1/eu/exportacao` com o `.zip` de CSV |
| 4 | Exportar no app (#269) | Grupo "Seus dados" na Conta e a tela de exportar |
| 5 | PDF no backend (#270) | `GET /api/v1/relatorios/mes` com OpenPDF |
| 6 | PDF no app (#271) | Botão do PDF no Mês |
| 7 | Identificador externo (#272) | Migration `V11` com o `id_externo` e o índice por pessoa |
| 8 | Leitor de OFX (#273) | OFX 1.0.2 e 2.x lidos como texto, com amostras inventadas |
| 9 | Leitor de CSV (#274) | CSV do Nubank e CSV com colunas indicadas |
| 10 | Prévia da importação (#275) | Upload com os limites, duplicados e categoria sugerida |
| 11 | Confirmar a importação (#276) | Salva a lista revisada numa transação só |
| 12 | Importar no app, passo 1 (#277) | Escolher o arquivo e indicar as colunas |
| 13 | Importar no app, passo 2 (#278) | Revisão, troca de categoria e conclusão |
| 14 | Revisão e v0.10.0 (#279) | Revisão do upload e da release |

### Como terminou

- Os leitores de OFX e CSV começaram com expressões regulares sobre o arquivo; o CodeQL apontou risco
  de ReDoS e eles foram reescritos com `indexOf` e laços simples (#275).
- O upload foi revisado na #279: as mensagens de erro e a amostra do CSV não reconhecido repetem só um
  trecho limitado do arquivo.
- Os testes do app ficaram mais estáveis no CI: o foco é esperado (`esperarFoco`) e cada teste espera
  os próprios pedidos terminarem antes do seguinte. O envio de arquivo nos testes é montado como no
  navegador, porque o `File` do jsdom não funciona com o `fetch` do Node 26.
- Os cabeçalhos dos CSV do Nubank seguem a documentação pública; falta conferir com arquivos reais.
  Se mudarem, a tela de indicar as colunas cobre até o ajuste.

### Fora do M8

- Outros layouts de CSV além do Nubank: um por vez, depois.
- Gráfico no PDF e escolher um período na exportação.

## M9: Contas a pagar e a receber (v0.11.0, concluído)

**Objetivo:** lembrar o que vai vencer e o que vai entrar, e virar lançamento sem digitar de novo.
Planejamento na #299, com os protótipos das telas aprovados pelo autor.

### Decisões do planejamento

- **Contas** (ADR-0039): tabela própria, separada dos lançamentos, para pagar **e** receber (o tipo vem
  da categoria). O saldo do Mês só muda quando a conta é paga ou recebida.
- **Repetição** (ADR-0039): não repete, todo mês, todo ano e parcelada (2 a 120 vezes). Os vencimentos
  são calculados pela regra; só os pagamentos são gravados (`conta_pagamento`, ligado ao lançamento).
  Dia 31 cai no último dia dos meses curtos.
- **Pagar ou receber:** confirmação com valor e data editáveis, que gera o lançamento. "Desfazer" apaga
  o lançamento e a conta volta a ficar em aberto. Excluir a conta não apaga os lançamentos já gerados.
- **Telas:** cartão "Próximas contas" no Mês e a tela Contas, com as visões Lista e Calendário. A
  navegação continua com 4 itens.
- **Calendário do aparelho** (ADR-0040): `.ics` gerado no backend e personalizado (quais contas, valor no
  título, categoria e parcela, nome do calendário), com aviso 1 dia antes às 9h, e "Adicionar ao
  calendário" num toque. A assinatura por link, que atualiza sozinha, fica para depois da Produção.
- **Boleto:** em Nova conta, colar a linha digitável preenche o valor e o vencimento (lido no app, sem
  dependência). Consultar os boletos do CPF (DDA) foi descartado: só por APIs pagas para empresas, e
  iria contra o "não liga na sua conta do banco".
- **Atalhos no ícone do app:** "Lançar despesa", "Lançar receita" e "Contas".
- **Sem internet:** criar e pagar contas pedem conexão; o offline é o M10.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M9 (#299) | Este planejamento, protótipos e ADRs 0039 e 0040 |
| 2 | Versão 0.11.0-snapshot (#300) | Abre a próxima versão no backend e no app |
| 3 | Contas no banco (#301) | Migration `V12` com `conta` e `conta_pagamento`, com RLS |
| 4 | Cadastro e vencimentos (#302) | `/api/v1/contas` e os vencimentos calculados do período |
| 5 | Pagar e desfazer no backend (#303) | O pagamento gera e o desfazer apaga o lançamento |
| 6 | Calendário `.ics` (#304) | `GET /api/v1/contas/calendario.ics` personalizado |
| 7 | Tela Contas (#305) | Lista, nova conta, editar e excluir |
| 8 | Código do boleto (#306) | Preencher valor e vencimento pela linha digitável |
| 9 | Pagar e desfazer no app (#307) | Folha de pagar ou receber e o "Desfazer" |
| 10 | Próximas contas no Mês (#308) | Cartão com as atrasadas e as próximas |
| 11 | Calendário no app (#309) | Visão Calendário na tela Contas |
| 12 | Adicionar ao calendário (#310) | Um toque leva as contas para o calendário do aparelho |
| 13 | Atalhos no ícone (#311) | Manifesto do PWA e Lançar no tipo pedido |
| 14 | Revisão e v0.11.0 (#312) | Revisão de segurança e da release |

### Como terminou

- Os testes à mão do primeiro uso trouxeram duas correções, feitas em issues próprias antes da release:
  o app abre na hora para quem já entrou no aparelho (#326) e a importação de extrato sugere a
  categoria por palavras-chave e pela mesma loja no histórico (#327).
- O `.ics` foi escrito à mão, sem dependência, e conferido contra a RFC 5545 nos testes (`LeitorDeIcs`).
- Os beans do pacote `conta` ganharam nome explícito: o Spring usa o nome da classe, e `auth` já tinha
  `ContaController` e `ContaService`.
- A revisão (#312) achou o subtítulo das contas cortado no app publicado: dois módulos de CSS mexiam no
  mesmo `white-space`, e no build a ordem dos arquivos muda. O subtítulo ganhou estilo próprio.
- Falta conferir à mão, num iPhone e num Android, o "Adicionar ao calendário" e os atalhos do ícone.

### Fora do M9

- Repetição semanal ou "a cada N dias", e ler o boleto pela câmera.
- Assinatura do calendário por link (`webcal://`): depois da Produção.
- Notificações do próprio app: dependem do servidor no ar.

## M10: Offline seguro (v0.12.0, concluído)

**Objetivo:** ver o Mês, a Busca e as Contas sem internet, com os dados criptografados no aparelho.
Planejamento na #331, com os protótipos das telas aprovados pelo autor.

### Decisões do planejamento

- **O que funciona sem internet:** ver o Mês, a Busca e as Contas (lista e calendário). Pagar ou
  criar conta, editar e excluir lançamento continuam pedindo internet.
- **Cópia no aparelho** (ADR-0041): os últimos 12 meses de lançamentos, as categorias e as contas com
  os vencimentos já calculados, vindos de uma rota só (`GET /api/v1/eu/copia-offline`).
- **Criptografia** (ADR-0041): AES-GCM pelo WebCrypto, com uma chave criada no aparelho e não
  exportável. Sem PIN por enquanto.
- **Quando apaga:** ao sair, excluir a conta, entrar com outra conta, quando o servidor encerra a
  sessão (`401`), ao desligar "Ver sem internet" e pelo botão "Apagar dados deste aparelho". A fila de
  não enviados continua como no ADR-0027.
- **Aguardando envio:** os lançamentos da fila aparecem na lista do Mês, marcados, fora do saldo.
- **Telas:** faixa "Sem internet · dados de…" no Mês, na Busca e nas Contas; "Este mês não está no
  aparelho" fora do período; tela nova Conta › Dados neste aparelho.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M10 (#331) | Este planejamento, protótipos e ADR-0041 |
| 2 | Versão 0.12.0-snapshot (#332) | Abre a próxima versão no backend e no app |
| 3 | Cópia no backend (#333) | `GET /api/v1/eu/copia-offline` com os últimos 12 meses |
| 4 | Cópia criptografada (#334) | Chave não exportável, cifra por partes e banco do aparelho na versão 3 |
| 5 | Atualizar e apagar (#335) | Quando a cópia é baixada e cada caso de apagar, com o aviso no login |
| 6 | Mês sem internet (#336) | Saldo, resumo, lista e próximas contas pela cópia |
| 7 | Aguardando envio (#337) | Lançamentos da fila na lista do Mês, fora do saldo |
| 8 | Busca sem internet (#338) | Os mesmos filtros sobre a cópia |
| 9 | Contas sem internet (#339) | Lista e calendário pela cópia, sem criar nem pagar |
| 10 | Dados neste aparelho (#340) | "Ver sem internet", última atualização e "Apagar dados deste aparelho" |
| 11 | Revisão e v0.12.0 (#341) | Revisão de segurança, roteiro em modo avião e release |

### Como terminou

- A cópia veio de uma rota só, com os vencimentos calculados no servidor; as contas do Mês e os
  filtros da Busca são refeitos no app em centavos inteiros, e os testes conferem que dão o mesmo
  resultado da API (inclusive o percentual arredondado como o Java).
- A `fake-indexeddb` guardou a chave do WebCrypto sem problema: os testes usam a chave de verdade.
- Nos testes, o servidor falso deixou de entregar cópia por padrão: sem isso, testes antigos que
  simulam falha de rede passavam a cair na cópia.
- Para o lançamento confirmado não sumir e voltar na lista do Mês, recarregar a mesma lista passou a
  manter a antiga na tela até a nova chegar (vale também para a Busca). O teste que confere isso
  falha sem a proteção.
- "Ver sem internet" é preferência do aparelho e não é apagada ao sair, ao contrário do tema: num
  computador compartilhado, quem desligou não quer que a próxima pessoa deixe a cópia guardada.
- Revisão na #341: nada da cópia em texto puro no IndexedDB, a chave não exportável, cada caso de
  apagar e a rota da cópia (isolamento, limite, `no-store`). Falta conferir à mão, num Android e num
  iPhone, o roteiro em modo avião.

### Fora do M10

- Bloqueio do app com PIN ou biometria.
- Pagar conta, editar e excluir lançamento sem internet.
- Sincronização incremental (só o que mudou).

## M11: Produção (v1.0.0, concluído)

**Objetivo:** colocar o Guardá no ar em `guaraapp.com.br`, com o resto do bloco de segurança, e-mail
para confirmar a conta e recuperar a senha, e a política de privacidade. Planejamento na #355.

### Decisões do planejamento

- **Hospedagem** (ADR-0042): VPS no Brasil, sempre ligada, com Docker Compose: Caddy (HTTPS,
  cabeçalhos e o PWA), a API e o PostgreSQL 18, que nunca fica exposto. Substitui o plano do Cloud Run
  com o Neon (seção "Depois do M7"): sem esperar o Spring acordar, custo fixo e o mesmo servidor para o
  Telegram do M12.
- **Mesma origem:** o PWA e a API no mesmo domínio, sem CORS; o cookie continua `SameSite=Strict`.
- **Cloudflare grátis na frente** (ADR-0042): DNS, proxy e certificado. O Caddy só aceita o Cloudflare
  e a API lê o IP real (ADR-0035).
- **Deploy manual a cada release:** a tag `v*` publica as imagens no GHCR (públicas, sem segredos); o
  servidor só baixa e recria.
- **Backup:** `pg_dump` diário, criptografado antes de sair do servidor, no Cloudflare R2, com teste
  de restauração antes da v1.0.0.
- **E-mail pela Brevo** (ADR-0043): a conta só entra depois de confirmar o e-mail; "esqueci a senha"
  com link de 30 minutos que encerra todas as sessões.
- **Robôs** (ADR-0044): Cloudflare Turnstile no cadastro e no "esqueci a senha".
- **Fora do repositório:** os detalhes de operação do servidor (provedor, endereços, acessos, regras
  de firewall, chaves). Aqui ficam só as decisões e os arquivos sem segredos.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M11 (#355) | Este planejamento e os ADRs 0042 a 0044 |
| 2 | Versão 1.0.0-snapshot (#356) | Abre a próxima versão no backend e no app |
| 3 | Imagem da API (#357) | Dockerfile para o servidor sempre ligado, com healthcheck |
| 4 | Imagem do app com Caddy (#358) | PWA, repasse da API, HTTPS, cabeçalhos de segurança e cache |
| 5 | Compose de produção (#359) | Banco, API e Caddy, com o banco fechado e sem segredos no repositório |
| 6 | IP real (#360) | Limites contando o IP da pessoa atrás do proxy |
| 7 | Imagens no GHCR (#361) | Workflow que publica as imagens a cada tag e guia do deploy |
| 8 | Backup (#362) | Backup diário criptografado e guia de restauração |
| 9 | Envio de e-mail (#363) | Brevo pela API HTTP, com enviador falso no dev e nos testes |
| 10 | Confirmar o e-mail (#364) | Link de 24 horas; a conta só entra depois de confirmar |
| 11 | Esqueci a senha (#365) | Link de 30 minutos que encerra todas as sessões |
| 12 | Turnstile (#366) | Proteção contra robôs no cadastro e no "esqueci a senha" |
| 13 | Privacidade e termos (#367) | Política de privacidade e termos de uso no app |
| 14 | Revisão e v1.0.0 (#368) | Revisão de segurança do app e do servidor, release e deploy |

### Como terminou

- O app está no ar em [guaraapp.com.br](https://guaraapp.com.br) desde 27/12/2026, com o banco, a API e o
  Caddy num servidor só, como planejado.
- Antes da v1.0.0, as mesmas imagens foram ensaiadas no servidor como `1.0.0-snapshot`: cadastro com o
  Turnstile e a confirmação de e-mail de verdade, lançamentos no computador e no celular, "esqueci a senha"
  e backup.
- **Teste de restauração aprovado:** um backup tirado pelo servidor foi aberto com a chave guardada fora dele
  e restaurado num banco vazio, com os mesmos números do app. Repetir todo mês.
- De fora, o banco e a API não respondem, e os cabeçalhos de segurança tiraram A+ no securityheaders.com.
- O ensaio achou um erro no guia de backup: as ferramentas do Ubuntu 24.04 são antigas demais. Foi corrigido
  nesta versão.
- A revisão de segurança (#368) corrigiu três pontos antes de abrir para as pessoas: limite por rede no IPv6,
  links antigos de "esqueci a senha" e contas nunca confirmadas.

### Fora do M11

- Mais de um servidor, banco gerenciado ou réplica.
- Deploy automático a cada merge.
- Testar o app com 3 a 5 pessoas: logo depois da v1.0.0 no ar.

## M12: Cartão e visão geral (v1.1.0, concluído)

**Objetivo:** resolver o que fez falta nos primeiros dias de uso de verdade: controlar o cartão de crédito e ver
todos os meses de uma vez. Planejamento na #395. O Telegram, que era o M12, saiu dos planos.

### Decisões do planejamento

- **Uma atualização só:** tudo entra na `main` issue por issue, e o servidor é atualizado na v1.1.0. Correção
  urgente ou de segurança sai antes, numa v1.0.x.
- **A compra é o gasto; pagar a fatura não é** (ADR-0045). Pagar só marca, sem criar lançamento.
- **Parcelas como lançamentos** (ADR-0045): cada uma conta no seu mês, e o saldo, a Busca, o PDF e a exportação não
  mudam de conta.
- **Nada do cartão em si:** o app nunca pede número, validade ou código. Só apelido, cor, fechamento, vencimento e,
  se a pessoa quiser, o limite.
- **Lançar continua rápido:** "Como você pagou?" só aparece para quem tem cartão cadastrado.
- **Navegação com 4 itens:** Cartões e Visão geral abrem pelo Mês.
- **Visão geral** até o mês atual, para as parcelas futuras não entrarem na soma.
- **Conta de todo mês com fim** opcional (nota no ADR-0039).
- **Extratos:** o CSV reconhecido sozinho continua sendo o do Nubank. Para os outros bancos, OFX, com um tutorial
  conferido na ajuda oficial de cada um.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M12 (#395) | Este planejamento e o ADR-0045 |
| 2 | Versão 1.1.0-snapshot (#396) | Abre a próxima versão no backend e no app |
| 3 | Gráfico com toque (#397) | O dia e o valor de cada barra, a média e o link para os lançamentos |
| 4 | Soma por mês (#398) | `GET /api/v1/resumo/mensal` |
| 5 | Visão geral (#399) | 6 meses, o ano ou tudo: totais, mês a mês e categorias |
| 6 | Conta com fim (#400) | "Todo mês" por um número de meses |
| 7 | Tutorial do extrato (#401) | Como baixar o OFX em cada banco |
| 8 | Tabelas do cartão (#402) | Cartões, compras e faturas pagas, com RLS |
| 9 | Cadastrar cartões (#403) | API para criar, editar, arquivar e excluir |
| 10 | Compras no cartão (#404) | À vista, parceladas e estorno |
| 11 | Faturas (#405) | Total, situação, limite usado e marcar como paga |
| 12 | Telas Cartões e Novo cartão (#406) | Lista e cadastro no app |
| 13 | Lançar no cartão (#407) | "Como você pagou?" e parcelas |
| 14 | Tela da fatura (#408) | Compras de cada fatura e marcar como paga |
| 15 | Faturas no Mês (#409) | Bloco de cartões, próximas contas e calendário |
| 16 | Importar a fatura (#410) | A fatura entra num cartão, sem contar duas vezes |
| 17 | Cartão sem internet (#411) | Lançar pela fila e ver pela cópia |
| 18 | Exportação e privacidade (#412) | Cartão na exportação, no PDF e na política |
| 19 | Apresentação das funções (#433) | Cinco passos na primeira vez e "O que o Guardá faz", na Conta |
| 20 | Revisão e v1.1.0 (#413) | Revisão de segurança, ensaio das migrations e release |

### Como terminou

- **As somas foram conferidas num cenário só** (`CenarioDoCartaoApiTests`): compra à vista, em 3x, estorno, fatura importada
  e paga, e o extrato da conta com o pagamento dela. O saldo, a Visão geral, as faturas, o limite e a exportação dão o
  mesmo número, e nada conta duas vezes.
- **As migrations V14 a V16 só criam** (três tabelas e uma coluna opcional). O guia de backup ganhou o ensaio delas numa
  cópia do banco da produção, antes de atualizar o servidor.
- **O dia é o de Brasília em todo o servidor** (`shared/Brasilia`). Antes, as Contas usavam o dia em UTC, e a que vencia
  hoje aparecia como atrasada depois das 21h.
- **Acessibilidade:** 24 telas no navegador, com o axe e a CSP da produção, nos dois temas, no celular, em 320px, com zoom de
  200% e no computador, sem nenhuma falha.
- **Entrou no caminho:** a apresentação das funções (#433), para quem chega e para quem já usa saber o que existe.

### Fora do M12

- Juros, pagamento parcial e parcelamento da fatura.
- Ligação com o banco ou com a operadora do cartão.
- CSV de outros bancos reconhecido sozinho.

## M13: Planejar o dinheiro (v1.2.0, em andamento)

**Objetivo:** ajudar a pessoa a decidir para onde o dinheiro vai, e não só ver para onde ele foi: orçamento por
categoria, metas de economia e financiamento. Planejamento na #436.

### Decisões do planejamento

- **Uma atualização só:** tudo entra na `main` issue por issue, e o servidor é atualizado na v1.2.0. Correção
  urgente ou de segurança sai antes, numa v1.1.x.
- **Tela Planejar**, aberta por um botão no Mês, ao lado da Visão geral. A navegação continua com 4 itens.
- **Orçamento** (ADR-0046): um limite por categoria, que vale todo mês até mudar. Mudar não altera os meses passados, e
  o que sobra não passa para o mês seguinte. Avisos em 80% e ao passar, sem nunca impedir um lançamento.
- **Guardar não é gasto** (ADR-0047): as metas ficam fora dos lançamentos, e o saldo do mês não muda. O app só anota.
- **Financiamento salvo na conta** (ADR-0048), para acompanhar por anos e em qualquer aparelho. Pagar a parcela lança a
  despesa uma vez só.
- **Simulador no aparelho** (ADR-0048): a simulação não é salva nem enviada, e o resultado é uma estimativa.
- **Sem recomendar** empréstimo nem investimento.

### Escopo, na ordem

| # | Issue | O que entrega |
|---|---|---|
| 1 | Detalhar o M13 (#436) | Este planejamento e os ADRs 0046 a 0048 |
| 2 | Versão 1.2.0-snapshot (#437) | Abre a próxima versão no backend e no app |
| 3 | Tabela do orçamento (#438) | Limite por categoria, com o mês em que começa, com RLS |
| 4 | Orçamento por categoria (#439) | API para definir o limite e ver quanto resta no mês |
| 5 | Tela Planejar (#440) | O orçamento do mês, categoria por categoria |
| 6 | Avisos do orçamento (#441) | Ao lançar, no Mês e em Categorias |
| 7 | Tabelas das metas (#442) | Metas e movimentos, com RLS |
| 8 | Metas de economia (#443) | API para criar, guardar, retirar e desfazer |
| 9 | Criar e acompanhar metas (#444) | Progresso, prazo e quanto guardar por mês |
| 10 | Guardar e retirar (#445) | Pela tela da meta, com o total guardado no Mês |
| 11 | Tabelas do financiamento (#446) | O contrato e os movimentos, com RLS |
| 12 | Financiamento e parcelas (#447) | API para pagar, pagar a mais, atualizar o saldo e desfazer |
| 13 | Cadastrar o financiamento (#448) | Três passos, conferindo com o boleto |
| 14 | Acompanhar mês a mês (#449) | Situação atual, próxima parcela e histórico |
| 15 | Cálculos do simulador (#450) | Price e SAC no aparelho |
| 16 | Simulador visual (#451) | O que muda ao pagar a mais, parcela por parcela |
| 17 | Planejamento sem internet (#452) | Orçamento, metas e financiamento pela cópia |
| 18 | Exportação e privacidade (#453) | Os dados novos no .zip e na política |
| 19 | Apresentar as novidades (#454) | Passos novos e "O que o Guardá faz" |
| 20 | Revisão e v1.2.0 (#455) | Revisão de segurança, ensaio das migrations e release |

### Fora do M13

- Notificações no celular.
- Passar a sobra do orçamento para o mês seguinte.
- Rendimento das metas.
- Buscar a TR e o IPCA, juros de atraso e regras próprias de cada banco no financiamento.

## Depois do M7

A hospedagem foi adiada por custo. O spike #224 mediu a imagem Docker do backend: com 0,1 de CPU (como no
plano grátis do Render) o Spring leva 91 s para subir, e com 1 CPU, 7,7 s. Até a Produção, o app fica na
demonstração do GitHub Pages, e cada milestone vira uma release:

| Milestone | Versão | O que entrega |
|---|---|---|
| M8: Seus dados | v0.10.0 | Exportar em CSV/planilha, PDF do mês e importar extrato (CSV e OFX) com revisão |
| M9: Contas a pagar | v0.11.0 | Contas a pagar e a receber com repetição, calendário no app e no aparelho, atalhos no ícone do app |
| M10: Offline seguro | v0.12.0 | Mês e Busca sem internet, com os dados criptografados no aparelho |
| M11: Produção | v1.0.0 | VPS no Brasil, o resto do bloco de segurança, e-mail, domínio e política de privacidade |
| M12: Cartão e visão geral | v1.1.0 | Cartão de crédito completo, todos os meses somados, gráfico com toque, contas com fim e tutorial do extrato |
| M13: Planejar o dinheiro | v1.2.0 | Orçamento por categoria com avisos, metas de economia e financiamento com simulador |

Cada um é detalhado com o autor numa issue de planejamento quando chegar a vez (do M9 ao M13, estão acima). Os limites aceitos que a
Produção precisa tratar estão nos ADRs 0019 a 0027.

## Ordem e dependências

```mermaid
flowchart LR
    M0 --> M1 --> M2 --> M3 --> M4 --> M5 --> M55["M5.5"] --> M6 --> M65["M6.5"] --> M7
    M7 --> M8 --> M9 --> M10 --> M11["M11 Produção"] --> M12["M12 Cartão"] --> M13["M13 Planejar"]
```

Os milestones são sequenciais de propósito: cada um depende do anterior estar sólido.

## Como o roadmap é mantido

- Escopo de um milestone só muda por PR neste arquivo, com justificativa.
- Ao fechar um milestone: atualizar o [CHANGELOG](../CHANGELOG.md), criar a tag e a release.
