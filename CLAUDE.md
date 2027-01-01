# CLAUDE.md

Instruções para assistentes de IA (Claude no Cowork, no Claude Code ou no chat) que trabalham
neste repositório. Vale também como resumo do projeto para qualquer pessoa.

## O projeto

**Guardá** (antes Easy Finance) é um sistema de controle financeiro pessoal para registrar receitas
e despesas em segundos, **com foco no celular** e uso também no computador. Está em produção desde a
v1.0.0, em <https://guaraapp.com.br>, com dados de pessoas de verdade.

- **Backend (core):** Java 21, Spring Boot, Maven, PostgreSQL, Flyway. Pasta `backend/` (M1).
- **Interface:** PWA em React + TypeScript (Vite). Pasta `web/` (M3).
- **Protótipo antigo:** `legacy/prototype-sqlite`, congelado. Não evoluir; serve só de referência.
- **Decisões:** `docs/adr/`. **Arquitetura:** `docs/architecture/overview.md`. **Roadmap:** `docs/roadmap.md`.

**Foco atual:** M13 (Planejar o dinheiro, v1.2.0), planejado na #436 (ADRs 0046 a 0048), issues #437 a #455, na ordem do
`docs/roadmap.md`. O servidor só é atualizado na v1.2.0, com tudo junto; correção urgente ou de segurança sai antes, numa
v1.1.x. **Guardar numa meta não é gasto** e fica fora dos lançamentos (ADR-0047). O financiamento é salvo na conta, e a
simulação fica só no aparelho (ADR-0048). **A compra é o gasto; pagar a fatura nunca cria lançamento** (ADR-0045), e o app não pede nem
guarda número, validade ou código de cartão. Publicar uma versão não
atualiza o servidor: isso é manual, com backup antes (`docs/guias/lancar-e-atualizar.md`). Os ADRs
antigos chamam a Produção de "M6" (ADRs 0019 a 0027) ou de "M7" (ADR-0033): leia como M11. **Nada de dados de
operação do servidor no repositório** (provedor da VPS, endereços, acessos, regras de firewall,
chaves): o repositório é público; só decisões e arquivos sem segredos.

## Sobre quem conduz o projeto

O autor é estudante de Análise e Desenvolvimento de Sistemas, está aprendendo Spring e banco de
dados relacional, e quer usar este projeto para aprender de verdade. Portanto:

- Explique **o porquê** das decisões, de forma curta, e não apenas o quê.
- Em issues de aprendizado (por exemplo a modelagem do domínio), **guie** com perguntas e
  alternativas antes de entregar a solução pronta.
- Prefira soluções simples e legíveis a soluções sofisticadas.

## Fluxo obrigatório (tudo rastreável)

Toda modificação precisa ficar registrada. O caminho é sempre:

1. **Issue** com contexto e critérios de aceite, vinculada a um milestone. **Sem issue, sem trabalho.**
   Se a mudança pedida não tem issue, proponha criar uma antes de escrever qualquer código.
   **Exceção:** correção pequena (`fix`) pode ir direto para um PR, sem issue, se o PR explicar
   o problema, a causa e como foi verificado; a branch fica `fix/descricao-curta`. Correção grande
   ou que mude o comportamento visível ao usuário continua precisando de issue
   (ver [CONTRIBUTING.md](CONTRIBUTING.md#fluxo-de-trabalho-github-flow)).
2. **Branch** a partir da `main` atualizada: `tipo/numero-descricao-curta` (ex.: `feat/12-crud-categorias`).
3. **Commits pequenos** em [Conventional Commits](https://www.conventionalcommits.org/pt-br/),
   em português, no imperativo, em minúsculas: `feat(transacao): validar valor positivo`.
4. **Pull Request** para a `main`, com o template preenchido e `Closes #N`. O título do PR também
   segue Conventional Commits (vira a mensagem do commit no squash merge).
5. **CI verde** (`build` e `pr-title`) e conversas resolvidas.
6. **Squash merge** e branch apagada.

Registro adicional:

- **Decisão de arquitetura** (tecnologia, padrão, trade-off) vira um ADR em `docs/adr/`, no mesmo PR.
- **Configuração feita fora do Git** (settings, ruleset, labels, project) é registrada em um
  **comentário na issue correspondente**, com os comandos executados e o resultado.
- **Mudança relevante para o usuário** entra no `CHANGELOG.md`.
- **Se algo der errado ou uma decisão for revertida**, registre na issue ou no PR; não apague o rastro.

## Trabalho com o assistente no Cowork

No Cowork, o assistente grava arquivos direto na pasta local do projeto, mas **não roda Git na
máquina do autor e não faz push**. Para que nenhuma mudança caia em cima da `main`, a ordem é sempre:

1. **O autor cria a branch da issue** e avisa o assistente:
   `git switch main && git pull && git switch -c tipo/N-descricao`
2. **O assistente confere a branch aberta** (deve ser a da issue, criada a partir da `main`
   atualizada) e só então grava os arquivos na pasta local.
3. **O autor revisa** as mudanças no IntelliJ, faz os commits (o assistente sugere commits pequenos,
   com as mensagens em Conventional Commits) e faz o push.
4. **O assistente escreve a descrição do PR** seguindo o template, com labels e milestone
   (ver [CONTRIBUTING.md](CONTRIBUTING.md#labels-milestone-e-board)).

**O assistente nunca grava arquivos com a `main` aberta.** Se a branch da issue não existir ainda,
ele pede ao autor que a crie antes. Se o assistente tiver uma cópia própria do repositório (por
exemplo na nuvem, para leitura), commits feitos nela são descartáveis e não substituem os do autor.

## Limites de autonomia: consulte antes

O autor quer ser consultado. **Pergunte e espere uma resposta clara antes de:**

- `git push`, criar/mergear/fechar PR, criar/fechar issue, criar tag ou release
- qualquer alteração de configuração do GitHub (settings, rulesets, secrets, Actions, project)
- apagar branches, tags ou arquivos (inclusive `git rm`, `git reset --hard`, `git clean`)
- adicionar ou trocar dependência, ferramenta ou framework
- mudar a arquitetura, o modelo de dados, a API pública ou o escopo de uma issue
- qualquer coisa fora do que a issue em andamento descreve

**Nunca, mesmo se pedido de passagem:**

- commit direto na `main`, `push --force`, reescrever histórico publicado
- desativar checks, ruleset ou proteções para "destravar" algo
- versionar segredos, senhas, tokens, dados pessoais ou arquivos de IDE
- pular hooks ou testes para o CI passar

Ao propor uma ação que precisa de consulta, mostre **o comando exato** e o efeito esperado.

## Convenções técnicas

- **Idioma:** issues, PRs, commits e documentação em português. Termos técnicos consagrados ficam
  em inglês. O domínio no código usa português (`Transacao`, `Categoria`), como já no protótipo.
- **Dinheiro:** `BigDecimal` no Java e `NUMERIC(19,2)` no banco. Nunca `double`.
- **Datas:** `LocalDate`/`DATE` para lançamentos; instantes em UTC.
- **Schema:** só muda por migration Flyway. Nunca por `ddl-auto`.
- **Erros da API:** `ProblemDetail` (RFC 9457). **API versionada:** `/api/v1/...`.
- **Camadas (backend):** Controller (HTTP e validação) → Service (regra de negócio) → Repository
  (persistência). Regra de negócio não fica no controller nem no front-end.
- **Testes:** todo comportamento novo ou alterado tem teste. Integração com Testcontainers, sem H2.
- **Segredos:** só por variável de ambiente; o repositório contém apenas `.env.example`.

## Definition of Done

Ver [`CONTRIBUTING.md`](CONTRIBUTING.md#definition-of-done). Resumo: critérios de aceite atendidos,
CI verde, testes, docs/ADR/CHANGELOG atualizados, nada sensível versionado, PR com squash merge.

## Comandos úteis

```bash
gh issue list --milestone "<nome do milestone atual>"  # backlog do milestone atual
gh pr checks --watch                            # acompanhar o CI de um PR
git log --oneline main..HEAD                    # commits da branch atual

docker compose up -d                            # PostgreSQL local (M1)
cd backend && ./mvnw -B verify                  # build e testes do backend (M1)
cd web && npm ci && npm run dev                 # PWA em desenvolvimento (M3)
```

## Estado atual

- **M0 (Fundação) concluído:** repositório organizado, CI, ruleset na `main` e backlog criado.
- **M1 (Esqueleto, v0.1.0) concluído:** Spring Boot em `backend/`, PostgreSQL via Docker Compose,
  perfis `dev` e `test` (sem perfil padrão; produção usa `SPRING_DATASOURCE_*`), health check,
  schema por Flyway (V1 tabelas, V2 categorias do sistema), testes com Testcontainers, CI com
  JaCoCo e Dependabot (Actions e Maven). Modelo de domínio em
  [`docs/architecture/domain-model.md`](docs/architecture/domain-model.md) (ADRs 0006 a 0008).
- **M2 (Núcleo, v0.2.0) concluído:** API de categorias (`/api/v1/categorias`), transações
  (`/api/v1/transacoes`, criação idempotente com `id` do cliente) e saldo por período
  (`/api/v1/saldo`); Bean Validation e regra de data no service; erros em ProblemDetail com
  mensagens em português (`shared/TratadorGlobalDeErros`); OpenAPI com springdoc só no perfil
  `dev` (ADR-0010); testes em três camadas (unidade, `@WebMvcTest` e Testcontainers).
- **M3 (PWA mínimo, v0.3.0) concluído:** app em `web/` (React 19, TypeScript 7,
  Vite 8; ADR-0011 e 0012) com telas Lançar, Mês e Categorias; cliente HTTP com tipos gerados do
  OpenAPI e MSW (ADR-0013, campos obrigatórios marcados no backend na #77); lançamento rápido com
  id do aparelho (ADR-0014); PWA instalável com cache só da casca do app e aviso de versão nova
  (ADR-0015); testes de tela com Testing Library e jsdom (ADR-0016). Guias em `docs/guias/`
  (preparar o computador, celular com HTTPS, instalar o app); como rodar no README.
- **M4 (Consultas e offline, v0.4.0) concluído:** listagem paginada (`Slice`, páginas a partir
  de 1, ADR-0017) com filtros por Specification (ADR-0018); resumo por categoria
  (`/api/v1/resumo`); categorias mais usadas (`?ordem=USO`, 90 dias); bloqueio de reenvio de
  transação excluída (V3 `transacao_excluida`, `410 Gone`); app com busca (`/buscar`), resumo no
  mês e rolagem infinita; lançamento offline com fila no IndexedDB, Background Sync e service
  worker próprio (`web/src/sw.ts`, `injectManifest`, ADR-0019). Revisão de segurança (#113):
  backend do perfil `dev` só em `127.0.0.1`, cabeçalhos `no-store`/`nosniff`, log sem dados
  financeiros. READMEs reorganizados, com imagens do app (#115).
- **M5 (Segurança e multiusuário, v0.5.0) concluído:** sessão no servidor com cookie e CSRF
  (Spring Security, Spring Session JDBC, ADR-0020), cadastro, entrar e sair, senhas com BCrypt,
  limite de tentativas por e-mail e IP com contador próprio (ADR-0022), trocar senha e excluir
  conta (ADR-0024), categorias e transações isoladas por usuário em todas as consultas, inclusive
  SQL direto e o `410` (ADR-0025 e 0026) e, no app, telas de entrar, criar conta e "Conta", rotas
  protegidas, fila offline com dono e dados do aparelho apagados ao sair (ADR-0027). O isolamento é
  provado por testes com duas sessões reais (`isolamento/`, #131), e os cabeçalhos
  `no-store`/`nosniff` também valem em 401, 403 e 429 (#132).
- **M5.5 (Acabamento, v0.6.0) concluído:** planejado na #149 a partir de uma revisão do projeto.
  Tipos do app conferidos no CI (ADR-0028); cobertura mínima de 95% das linhas e 85% dos branches
  no backend (`jacoco:check`, #168) e no app (#152); testes de acessibilidade com axe em todas as
  telas (#154); hook comum de paginação e saldo do Mês separado (#153); identidade visual (paleta
  Capital Cacau, Manrope e logo da carteira, ADR-0029) e design system em `docs/design-system.md`;
  telas redesenhadas; editar e excluir transação no app (#101); layout para o computador a partir de
  900px (#161); modo demonstração no GitHub Pages com MSW no navegador (ADR-0030, #162). Revisão de
  acessibilidade da release no navegador real (axe, teclado, zoom 200%, tema escuro) (#163).
- **M6 (Redesenho, v0.7.0) concluído:** planejado na #182 com protótipos aprovados aba por aba.
  Cores e ícones por categoria (ADR-0031; paleta vibrante só nas categorias, ícone + nome sempre);
  Lançar com o valor no topo e o teclado do próprio celular (#216), as mais usadas em grade e
  confirmação com o saldo antes e depois; Mês com olho, comparação, gasto por dia
  (`/api/v1/resumo/diario`) e rosca; Categorias novas com folha de ícone e cor; Conta como perfil
  (nome e avatar sem foto, ADR-0032, `/api/v1/eu/perfil` e `/api/v1/eu/estatisticas`), listas com
  ícones, "Instalar o app" (convite do navegador ou passos no iPhone) e "Seus dados e privacidade"
  em tela própria com excluir a conta (#217); preferências do aparelho (tema e esconder valores);
  movimento com "reduzir movimento"; README com cara de produto. Testes de tela no `StrictMode`,
  como o app (#223). Revisão da release no navegador real (axe, teclado, zoom 200%, 320px, temas)
  (#198).
- **M6.5 (Guardá, v0.8.0) concluído:** nova identidade antes da Produção (ADR-0033, #229). Nome
  Guardá (`guarda` no código), paleta Guará (#230), logo "espiando a moeda" com a cara do mascote,
  numa versão só, também no favicon (#231), o nome no app com o "á" em destaque (#232), no pacote
  Java e no ambiente local (#233), e no repositório `Guarda`, com a demonstração em `/Guarda/`
  (#234). Chaves do aparelho e banco local sem migração. Revisão da release com axe em todas as
  telas, nos dois temas, em 320px e no computador, e prints novos no README (#235).
- **M7 (Segurança antecipada, v0.9.0) concluído:** planejado na #246. Dois usuários do banco
  (`guarda_admin` para o Flyway e `guarda_app` para o app, só DML; V9, #248) e RLS em `categoria`,
  `transacao` e `transacao_excluida` (V10, #249), sem `FORCE`, com a pessoa logada informada em cada
  transação pelo `config/TransacaoComUsuarioNoBanco` (ADR-0034). Nos testes, `PessoaNoBanco` e
  `AdministradorDoBanco` para gravar como outra pessoa ou como dono; um teste exige RLS em toda tabela
  com `usuario_id` (#253). Limites em memória por IP (pacote `limites/`, ADR-0035, #250): 120
  requisições por minuto na API, antes do Spring Security, e 3 contas novas por hora; os testes zeram
  os contadores. CodeQL (Default setup, já com TypeScript, #251) e varredura de segredos com push
  protection (#252) conferidos e registrados nas issues. Revisão da release na #253.
- **M8 (Seus dados, v0.10.0) concluído:** planejado na #266 (ADRs 0036 a 0038). Exportar tudo em
  `.zip` com CSV no padrão brasileiro (`exportacao/`, `GET /api/v1/eu/exportacao`, #268/#269), PDF do
  mês com OpenPDF e a Manrope embutida (`relatorio/`, `GET /api/v1/relatorios/mes`, #270/#271) e
  importar extrato (`importacao/`, #272 a #278): `id_externo` com SHA-256 (V11), leitores próprios de
  OFX e CSV sem regex sobre o arquivo (ReDoS, CodeQL), prévia sem estado (`POST /importacoes/previa`,
  até 2 MB, 1.000 lançamentos e 10 prévias por hora por pessoa) e confirmação numa transação só
  (`POST /importacoes`). No app, Conta → Seus dados, botão do PDF no Mês e a importação em dois passos
  (escolher/indicar colunas e revisar). Nos testes do app, o foco é conferido com `esperarFoco` (um
  teste recusa o matcher direto) e a configuração espera os pedidos de cada teste terminarem; o CI
  roda no Node 26 (`web/.nvmrc`). Revisão da release na #279. Pendente: confirmar os cabeçalhos reais
  dos CSV do Nubank (a tela de indicar as colunas cobre a diferença).
- **M9 (Contas a pagar e a receber, v0.11.0) concluído:** planejado na #299 (ADRs 0039 e 0040).
  Tabelas `conta` e `conta_pagamento` (V12, RLS, FK composta com `usuario_id`); vencimentos calculados
  pela regra, só os pagamentos gravados (`conta/`, `/api/v1/contas`, `/vencimentos`, `/pagamentos`).
  Os beans do pacote `conta` têm nome explícito (`contasAPagarController`, `contasAPagarService`)
  porque `auth` já tem `ContaController` e `ContaService`. `.ics` escrito à mão (`ArquivoIcs`: CRLF,
  escape, dobra em 75 bytes, RRULE, VALARM) e "Adicionar ao calendário" num toque (compartilhar no
  Android, abrir no iPhone/Mac, baixar no computador). No app: tela Contas (lista e calendário),
  boleto lido no aparelho (`contas/boleto.ts`), Próximas contas no Mês e atalhos no ícone
  (`shortcuts`, Lançar lê `?tipo=`). Na revisão (#312) entraram duas correções pedidas pelo autor: o
  app abre na hora com o usuário do aparelho e confere a sessão por trás (#326, ADR-0027), e a
  importação sugere a categoria por histórico exato, histórico tolerante e palavras-chave (#327,
  ADR-0038). Lição do CSS: não juntar classes de dois módulos que mexem na mesma propriedade; no build
  a ordem dos arquivos muda (o subtítulo das contas era cortado).
- **M10 (Offline seguro, v0.12.0) concluído:** planejado na #331 (ADR-0041). Cópia dos últimos 12
  meses por uma rota só (`offline/`, `GET /api/v1/eu/copia-offline`, 30 por hora por pessoa), com os
  vencimentos calculados no servidor. No app (`src/offline/`): IndexedDB `guarda` v3 com as stores
  `chave` e `copia`, partes cifradas com AES-GCM e chave não exportável (`cifra.ts`, `copia.ts`); a
  API continua primeiro e, sem resposta (status 0), `comCopia.ts` responde com a cópia e liga a
  faixa (`estado.ts`, `FaixaSemInternet`). As contas do Mês e os filtros da Busca são refeitos em
  `calculos.ts`, em centavos inteiros e com o arredondamento do backend. `atualizacao.ts` decide
  quando baixar (sessão confirmada, conexão de volta, 2 s depois de mudar dados, nunca duas vezes em
  2 min); o `401` apaga a cópia e a tela de entrar avisa. Lançamentos da fila na lista do Mês
  (`usePendentesNaLista`, sem piscar nem duplicar); Contas só para ver; Conta › Dados neste aparelho
  ("Ver sem internet" é preferência do aparelho e não é apagada ao sair). Nos testes, o servidor
  falso não entrega cópia por padrão: quem testa o offline guarda a sua.
- **M11 (Produção, v1.0.0) concluído:** planejado na #355 (ADRs 0042 a 0044). VPS no Brasil com
  `compose.prod.yaml` (Caddy com o PWA, API e PostgreSQL 18 sem porta publicada), Cloudflare na frente e
  IP real por `CF-Connecting-IP`; CSP e demais cabeçalhos no `web/Caddyfile` (algo novo vindo de fora
  precisa entrar na CSP). A tag `v*` publica as imagens no GHCR (`publicar-imagens.yml`) e tem que bater
  com o `pom.xml` e o `package.json`. Backup diário com `age` e `rclone` no R2 (`docker/backup/`), com
  restauração testada. E-mails pela Brevo (`email/`), links de uso único com SHA-256 (`token_de_email`,
  V13), confirmação de e-mail e "esqueci a senha" (`auth/`), Turnstile (`robos/`, `web/src/robos/`),
  `/privacidade` e `/termos`. Sem `BREVO_API_KEY` e as duas chaves do Turnstile, a API não sobe. Revisão
  na #368: IPv6 contado por /64, contas não confirmadas apagadas em 7 dias e links de senha invalidados
  ao trocar a senha. **Mudou dado guardado ou quem recebe dados? A política de privacidade muda junto**
  (`web/src/paginas/PoliticaDePrivacidadePagina.tsx` e a data em `web/src/documentos/contato.ts`).
- **M12 (Cartão e visão geral, v1.1.0) concluído:** planejado na #395 (ADR-0045 e nota no ADR-0039). Cada parcela é um
  lançamento normal, e `cartao_lancamento` guarda o cartão, a compra, a parcela e o mês da fatura (V15), gravado na compra;
  `cartao_fatura_paga` só marca o pagamento (V16 guarda o total). Backend em `cartao/`; no app, `src/cartoes/`, Visão
  geral (`src/visaoGeral/`, `/resumo/mensal`) e importação para um cartão (`destino.ts`, situações `FORA_DO_CARTAO` e
  `PAGAMENTO_DA_FATURA`). Contas de todo mês com fim (V14). **"Hoje" no servidor é sempre `Brasilia.hoje(clock)`**, nunca
  `LocalDate.now(clock)`, que é UTC. **Função nova? Entra em "O que o Guardá faz" (`FuncoesPagina.tsx`) e, se valer
  contar, vira um passo da apresentação** (`src/apresentacao/`: some 1 na `EDICAO_ATUAL`), e quem já usa vê só o passo novo.
- **M13 (Planejar o dinheiro, v1.2.0) em andamento:** planejado na #436 (ADRs 0046 a 0048). Escopo e decisões em
  `docs/roadmap.md`.
- **Pendências registradas:** override do `glob` (15.0.20 desde a #413) no `web/package.json` até o `workbox-build` pedir
  uma versão corrigida (ADR-0015); alerta do `deepmerge` (só build, sem correção) dispensado com
  motivo; alertas do `picomatch` (ReDoS, só build e testes, sem versão corrigida publicada)
  registrados na #163, a revisar quando sair a correção.
  "Comunidade e sugestões" na Conta fica de fora até existir o canal (Discord).
