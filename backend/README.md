# Guardá: backend (API)

API REST do Guardá, em **Java 21 + Spring Boot**, com **PostgreSQL** e **Flyway**. É o
"core" do projeto: todas as regras de negócio ficam aqui, e o app em [`web/`](../web) só consome
esta API. Decisões em [ADR-0002](../docs/adr/0002-stack-backend.md) (stack) e nos demais
[ADRs](../docs/adr).

## Pré-requisitos

- **JDK 21** e **Docker Desktop** (o banco local e os testes usam PostgreSQL em container).
- O arquivo `.env` na raiz do repositório (modelo em [`.env.example`](../.env.example)).

Passo a passo da primeira vez: [Preparar o computador](../docs/guias/preparar-o-computador.md).

## Comandos

Todos rodam dentro desta pasta (`cd backend`). No Windows, use `.\mvnw` no lugar de `./mvnw`.

| Comando | O que faz |
|---|---|
| `SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run` | Sobe a API em <http://localhost:8080> com o perfil `dev` (PowerShell: `$env:SPRING_PROFILES_ACTIVE="dev"; ./mvnw spring-boot:run`) |
| `./mvnw -B verify` | Compila e roda **todos** os testes (precisa do Docker aberto) |
| `./mvnw test -Dtest=TransacaoServiceTests` | Roda só uma classe de teste |

O banco local sobe com `docker compose up -d`, na raiz. Passo a passo completo, portas e solução
de problemas em [Rodar o projeto](../docs/guias/rodar-o-projeto.md).

## Perfis

| Perfil | Quando usar | Banco | O que muda |
|---|---|---|---|
| `dev` | No seu computador | Docker Compose, credenciais do `.env` | Swagger UI e detalhes do health ligados; a API só aceita conexões do próprio computador (`127.0.0.1`); os e-mails só aparecem no log |
| `test` | Testes automatizados | Testcontainers (PostgreSQL descartável) | Menos log; os e-mails ficam na memória |
| nenhum | Produção | `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | Precisa também da `BREVO_API_KEY`. Padrões mais seguros: sem Swagger, health sem detalhes |

Não existe perfil padrão de propósito: sem perfil e sem variáveis, a aplicação não sobe, em vez de
tentar se conectar a um banco errado.

## Endpoints

Base: `/api/v1`. Com o perfil `dev`, todos podem ser testados no navegador pelo **Swagger UI**:
<http://localhost:8080/swagger-ui.html> (especificação em `/v3/api-docs`).

**Todos exigem login**, menos os quatro de `auth/` marcados como públicos. A API é fechada por
padrão: uma rota nova esquecida nasce fechada ([ADR-0020](../docs/adr/0020-autenticacao-com-sessao.md)).
A sessão fica num cookie `HttpOnly`, e os pedidos que mudam dados levam o token CSRF no cabeçalho
`X-XSRF-TOKEN`. Cada pessoa só vê e mexe nos próprios dados; o de outra pessoa responde `404`.

| Método e caminho | O que faz |
|---|---|
| `GET /auth/csrf` | Token CSRF da sessão (público) |
| `GET /auth/verificacao` | Se há proteção contra robôs e com qual chave pública (público) |
| `POST /auth/cadastro` | Cria a conta e manda o link de confirmação; responde igual se o e-mail já tem conta (público) |
| `POST /auth/confirmar-email` | Confirma o e-mail com o token do link: `404` inválido, `409` já usado, `410` vencido (público) |
| `POST /auth/reenviar-confirmacao` | Manda outro link; responde igual com ou sem conta (público) |
| `POST /auth/esqueci-a-senha` | Manda o link para criar uma senha nova; responde igual com ou sem conta, com limite por IP (público) |
| `POST /auth/nova-senha` | Troca a senha com o token do link e encerra todas as sessões: `404`, `409` e `410` como na confirmação (público) |
| `POST /auth/entrar` | Entra na conta, com limite de tentativas por e-mail e por IP: `429` com `Retry-After`; `403` se falta confirmar o e-mail (público) |
| `POST /auth/sair` | Sai da conta (público) |
| `GET /eu` | Quem está logado: e-mail, nome e avatar |
| `PATCH /eu/perfil` | Muda o nome e o avatar |
| `GET /eu/estatisticas?fuso=` | Desde quando usa o app, dias seguidos lançando e totais |
| `PUT /eu/senha` | Troca a senha (pede a atual) |
| `DELETE /eu` | Exclui a conta e todos os dados dela (pede a senha) |
| `GET /categorias` | Lista as categorias. `?tipo=RECEITA\|DESPESA`; `?ordem=USO` traz as mais usadas nos últimos 90 dias primeiro |
| `GET /categorias/{id}` | Busca uma categoria |
| `POST /categorias` | Cria uma categoria personalizada, com ícone e cor de uma lista fechada |
| `PUT /categorias/{id}` | Edita nome, ícone e cor de uma categoria personalizada |
| `DELETE /categorias/{id}` | Exclui uma categoria personalizada sem lançamentos |
| `GET /transacoes` | Lista paginada (`pagina` a partir de 1, `tamanho` até 100) com filtros: `de`/`ate`, `categoriaId`, `tipo`, `descricao`, `valorMinimo`/`valorMaximo` |
| `GET /transacoes/{id}` | Busca uma transação |
| `POST /transacoes` | Cria uma transação, de forma **idempotente** pelo `id` enviado pelo app (201 criada, 200 reenvio igual, 409 mesmo id com outros dados, 410 id de transação excluída) |
| `PUT /transacoes/{id}` | Edita uma transação |
| `DELETE /transacoes/{id}` | Exclui uma transação (o id fica bloqueado para reenvios) |
| `GET /saldo?de=&ate=` | Receitas, despesas e saldo do período |
| `GET /resumo?de=&ate=` | Total, quantidade e percentual de cada categoria no período |
| `GET /resumo/diario?de=&ate=` | Gasto de cada dia do período (até 31 dias) |
| `GET /resumo/mensal?de=&ate=` | Receitas, despesas e saldo de cada mês (até 120 meses); sem `de`, começa no primeiro lançamento |
| `GET /actuator/health` | Saúde da aplicação (`UP`/`DOWN`), fora do `/api/v1` (público) |

Os erros seguem o formato **ProblemDetail** (RFC 9457), com mensagens em português e, nos dados
inválidos, a lista `erros` com o campo e a mensagem.

## Imagem Docker

A produção roda a API numa imagem Docker ([`Dockerfile`](Dockerfile), [ADR-0042](../docs/adr/0042-hospedagem-em-vps.md)):
o build compila o `.jar` sem rodar os testes (eles rodam no CI) e a imagem final tem só o JRE 21,
roda sem root, na porta 8080, e se declara saudável pelo `/actuator/health`. As imagens publicadas
saem do CI a cada versão; localmente, dá para conferir assim (na raiz do repositório, com o banco do
`docker compose` no ar):

```powershell
docker build -t guarda-api ./backend
docker run --rm --name guarda-api -m 1g --cpus 1 -p 127.0.0.1:8080:8080 `
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:<POSTGRES_PORT>/<POSTGRES_DB> `
  -e SPRING_DATASOURCE_USERNAME=guarda_app -e SPRING_DATASOURCE_PASSWORD=<GUARDA_APP_PASSWORD> `
  -e SPRING_FLYWAY_USER=<POSTGRES_USER> -e SPRING_FLYWAY_PASSWORD=<POSTGRES_PASSWORD> `
  -e GUARDA_EMAIL_ENVIADOR=falso guarda-api
```

Troque os `<...>` pelos valores do seu `.env`. Sem perfil, a API usa os padrões da produção (sem
Swagger, health só com "UP" ou "DOWN"). Em outra janela, `docker ps` mostra a saúde do container
(`starting`, depois `healthy`) e `curl http://localhost:8080/actuator/health` responde `{"status":"UP"}`.

## Proteção contra robôs

O cadastro e o "esqueci a senha" pedem uma prova do **Cloudflare Turnstile**
([ADR-0044](../docs/adr/0044-protecao-contra-robos.md)), que o app manda no cabeçalho `X-Turnstile-Token` e a
API confere (pacote `robos/`). No desenvolvimento e nos testes ela fica desligada
(`guarda.robos.verificacao: desligada`). Para vê-la funcionando no computador, use o guia
[Testar a produção no computador](../docs/guias/testar-a-imagem-de-producao.md), que liga as chaves de teste.

## E-mails

A API manda e-mails pela **Brevo** ([ADR-0043](../docs/adr/0043-emails-transacionais.md)), só na produção. No
desenvolvimento, o e-mail aparece inteiro no log: para abrir um link de confirmação, copie de lá.

Para mandar um de verdade e conferir a chave e a aparência (PowerShell, nesta pasta):

```powershell
$env:BREVO_API_KEY = Read-Host "Chave da Brevo"
$env:GUARDA_EMAIL_DE_TESTE = "seu-email@exemplo.com"
./mvnw -B test "-Dtest=EnvioDeVerdadeTests"
Remove-Item Env:BREVO_API_KEY, Env:GUARDA_EMAIL_DE_TESTE
```

## Organização do código

Um pacote por assunto do domínio, cada um com as suas camadas: **Controller** (HTTP e validação)
→ **Service** (regras de negócio) → **Repository** (banco).

```
src/main/java/io/github/igorpacheco1/guarda/
├── auth/          entrar, cadastrar, sair, limite de tentativas, trocar senha e excluir conta
├── usuario/       a pessoa logada: nome, avatar e quem é o usuário atual
├── estatisticas/  números do perfil (desde quando, dias seguidos, totais)
├── categoria/     categorias: entidade, regras (nome único, sistema × personalizada, ícone e cor), API
│   └── dto/       o que entra e sai pela API
├── transacao/     transações, saldo, resumo e gasto por dia: regras de data e idempotência,
│   └── dto/       filtros (Specification), paginação e bloqueio de ids excluídos
├── shared/        tratamento de erros (ProblemDetail), página de resultados
└── config/        segurança (sessão, CSRF, senhas), OpenAPI, relógio, cabeçalhos de segurança

src/main/resources/
├── application.yaml        configuração base (vale para todos os ambientes)
├── application-dev.yaml    perfil de desenvolvimento
└── db/migration/           migrations Flyway (V1, V2, V3...): a única forma de mudar o schema
```

O modelo de dados está em [`docs/architecture/domain-model.md`](../docs/architecture/domain-model.md),
com o diagrama editável em [`schema.dbml`](../docs/architecture/schema.dbml) (dbdiagram.io).

## Convenções

- **Dinheiro:** `BigDecimal` no Java e `NUMERIC(19,2)` no banco; nunca `double`
  ([ADR-0007](../docs/adr/0007-representacao-de-dinheiro.md)).
- **Identificadores:** UUID v4 ([ADR-0006](../docs/adr/0006-identificador-uuid.md)).
- **Datas:** `LocalDate` para lançamentos; instantes em UTC; "hoje" vem de um `Clock` injetado,
  para os testes controlarem o relógio.
- **Schema:** só muda por migration nova; uma migration aplicada nunca é editada.
- **Domínio em português** (`Transacao`, `Categoria`); termos técnicos em inglês.

## Testes

São três camadas, todas rodando no `./mvnw -B verify` e no CI:

| Camada | Exemplo | O que confere | Banco |
|---|---|---|---|
| Unidade | `TransacaoServiceTests` | Regras de negócio, com o repository simulado (Mockito) e relógio fixo | Nenhum |
| Controller | `TransacaoControllerTests` (`@WebMvcTest`) | HTTP: status, JSON, leitura de parâmetros, erros | Nenhum |
| Integração | `TransacaoApiTests` (`@SpringBootTest`) | O fluxo inteiro, da requisição ao PostgreSQL | PostgreSQL real (Testcontainers) |

Não há H2 nem banco "parecido": os testes de integração usam a mesma versão do PostgreSQL do
ambiente local, e as migrations são aplicadas do zero. O relatório de cobertura (JaCoCo) fica em
`target/site/jacoco/index.html`. O `verify` falha se a cobertura do projeto cair abaixo de **95% das
linhas** ou **85% dos branches** (#168); o relatório continua sendo gerado e mostra o que ficou sem teste.
