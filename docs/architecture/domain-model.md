# Modelo de domínio

> **Status:** definido na issue #10 (M1) e implementado nas migrations Flyway
> [`V1__criar_tabelas_iniciais.sql`](../../backend/src/main/resources/db/migration/V1__criar_tabelas_iniciais.sql)
> e [`V2__inserir_categorias_do_sistema.sql`](../../backend/src/main/resources/db/migration/V2__inserir_categorias_do_sistema.sql) (#13).
> Entidades JPA: `Categoria` (#17) e `Transacao` (#18), no M2.

Este documento define as entidades do Guardá, como elas se relacionam e **por que** cada
coluna e cada restrição existe. As decisões maiores estão registradas em ADR:

- [ADR-0006](../adr/0006-identificador-uuid.md): identificador UUID
- [ADR-0007](../adr/0007-representacao-de-dinheiro.md): dinheiro em `NUMERIC(19,2)` / `BigDecimal`
- [ADR-0008](../adr/0008-categorias-com-tipo-e-modelo-hibrido.md): categorias com tipo e modelo híbrido (sistema + personalizadas)

## Entidades (M1 a M4)

- **Categoria:** classifica um lançamento ("Mercado", "Salário"). Tem um **tipo** fixo: `RECEITA`
  ou `DESPESA`. Existem categorias do **sistema** (já vêm prontas) e, a partir do M5, categorias
  **personalizadas** de cada usuário.
- **Transação:** um lançamento de dinheiro que entrou ou saiu, numa data, com valor e descrição
  opcional. Pertence a **exatamente uma** categoria.
- **Conta** (M9, V12 / #301): uma conta a pagar ou a receber, com ou sem repetição. Não mexe no
  saldo: vira lançamento quando é paga ou recebida (ADR-0039).
- **Pagamento de conta** (M9, V12 / #301): um vencimento pago e o lançamento que ele gerou.
- **Cartão** (M12, V15 / #402): um cartão de crédito, sem número, validade nem código (ADR-0045).
- **Lançamento no cartão** (M12, V15 / #402): de que cartão, compra, parcela e fatura é um lançamento.
- **Fatura paga** (M12, V15 / #402): a marca de que uma fatura foi paga. Não cria lançamento.
- **Limite do orçamento** (M13, V17 / #438): quanto a pessoa quer gastar numa categoria, de um mês em diante
  (ADR-0046).
- **Meta** (M13, V18 / #442): quanto a pessoa quer juntar e, se quiser, até quando (ADR-0047).
- **Movimento da meta** (M13, V18 / #442): cada vez que ela guardou ou retirou. Não é um lançamento: guardar não é
  gasto.
- **Transação excluída** (M4, #98): só o `id` de uma transação que foi apagada e o instante da
  exclusão. Existe para um reenvio atrasado não "ressuscitar" o lançamento (ver abaixo).

## Diagrama ER

O diagrama abaixo (Mermaid) aparece direto no GitHub. Para uma versão visual e editável, o schema
completo, com tipos, defaults, índices e `CHECK`, está em [`schema.dbml`](schema.dbml): é só colar
o conteúdo em [dbdiagram.io](https://dbdiagram.io). **Ao mudar o schema (nova migration), atualize
o `schema.dbml` no mesmo PR.** Quem manda no banco real são as migrations Flyway; o DBML é a
documentação visual delas.

```mermaid
erDiagram
    CATEGORIA ||--o{ TRANSACAO : "classifica"
    CATEGORIA ||--o{ CONTA : "classifica"
    CONTA ||--o{ CONTA_PAGAMENTO : "tem os vencimentos pagos"
    TRANSACAO ||--o| CONTA_PAGAMENTO : "nasceu do pagamento"
    TRANSACAO ||--o| CARTAO_LANCAMENTO : "é a parcela"
    CARTAO ||--o{ CARTAO_LANCAMENTO : "tem as compras"
    CARTAO ||--o{ CARTAO_FATURA_PAGA : "tem as faturas pagas"
    CATEGORIA ||--o{ ORCAMENTO_LIMITE : "tem os limites"
    META ||--o{ META_MOVIMENTO : "guardou ou retirou"

    CATEGORIA {
        uuid id PK
        varchar(50) nome "NOT NULL"
        varchar(10) tipo "NOT NULL, RECEITA ou DESPESA"
        boolean sistema "NOT NULL, default false"
        varchar(30) icone "NOT NULL, default circle-ellipsis"
        varchar(20) cor "NOT NULL, default cinza"
        timestamptz criado_em "NOT NULL"
    }

    TRANSACAO {
        uuid id PK
        uuid categoria_id FK "NOT NULL"
        numeric valor "NOT NULL, (19,2), maior que 0"
        date data "NOT NULL"
        varchar(255) descricao "NULL"
        timestamptz criado_em "NOT NULL"
        timestamptz atualizado_em "NOT NULL"
    }

    CONTA {
        uuid id PK
        uuid categoria_id FK "NOT NULL"
        varchar(255) descricao "NOT NULL"
        numeric valor "NOT NULL, (19,2), maior que 0"
        date primeiro_vencimento "NOT NULL"
        varchar(10) repeticao "NOT NULL"
        integer parcelas "NULL, só na parcelada"
        integer meses "NULL, só na de todo mês com fim"
    }

    CONTA_PAGAMENTO {
        uuid id PK
        uuid conta_id FK "NOT NULL"
        date vencimento "NOT NULL"
        uuid transacao_id FK "NOT NULL, único"
    }

    CARTAO {
        uuid id PK
        varchar(50) apelido "NOT NULL, sem número de cartão"
        varchar(20) cor "NOT NULL"
        integer dia_fechamento "NOT NULL, 1 a 31"
        integer dia_vencimento "NOT NULL, 1 a 31"
        numeric limite "NULL, (19,2), maior que 0"
        boolean nas_proximas_contas "NOT NULL, default true"
        boolean arquivado "NOT NULL, default false"
    }

    CARTAO_LANCAMENTO {
        uuid id PK
        uuid transacao_id FK "NOT NULL, único"
        uuid cartao_id FK "NOT NULL"
        uuid compra_id "NOT NULL, igual em todas as parcelas"
        integer parcela "NOT NULL"
        integer total_parcelas "NOT NULL, 1 a 24"
        date mes_da_fatura "NOT NULL, sempre dia 1"
    }

    CARTAO_FATURA_PAGA {
        uuid id PK
        uuid cartao_id FK "NOT NULL"
        date mes_da_fatura "NOT NULL, único por cartão"
        date paga_em "NOT NULL"
        numeric total "NOT NULL, (19,2), quando foi paga"
    }

    ORCAMENTO_LIMITE {
        uuid id PK
        uuid categoria_id FK "NOT NULL"
        date mes_inicio "NOT NULL, sempre dia 1, único por pessoa e categoria"
        numeric valor "NULL = sem limite, (19,2), maior que 0"
    }

    META {
        uuid id PK
        varchar(50) nome "NOT NULL"
        numeric valor "NOT NULL, (19,2), maior que 0"
        varchar(30) icone "NOT NULL"
        varchar(20) cor "NOT NULL"
        date mes_do_prazo "NULL = sem prazo, sempre dia 1"
        boolean arquivada "NOT NULL, default false"
    }

    META_MOVIMENTO {
        uuid id PK "vem do aparelho"
        uuid meta_id FK "NOT NULL"
        varchar(10) tipo "NOT NULL, GUARDAR ou RETIRAR"
        numeric valor "NOT NULL, (19,2), maior que 0"
        date data "NOT NULL"
    }

    TRANSACAO_EXCLUIDA {
        uuid id PK "id da transação apagada"
        timestamptz excluido_em "NOT NULL"
    }
```

Leitura: uma categoria classifica **zero ou muitas** transações; uma transação tem **exatamente
uma** categoria. `TRANSACAO_EXCLUIDA` fica solta de propósito: a transação a que o id se referia
já não existe.

## Tabela `categoria`

| Coluna | Tipo | Nulo? | Por quê |
|---|---|---|---|
| `id` | `UUID` | não (PK) | Não é sequencial, então não dá para adivinhar ids alheios. Ver ADR-0006. |
| `nome` | `VARCHAR(50)` | não | Uma categoria sem nome não tem significado. 50 caracteres cabem bem na tela do celular. |
| `tipo` | `VARCHAR(10)` | não | `RECEITA` ou `DESPESA`. Fica na categoria para o app sugerir só as categorias certas em cada lançamento. Ver ADR-0008. |
| `sistema` | `BOOLEAN` | não | `true` para as categorias padrão, que o usuário não pode editar nem apagar. |
| `icone` | `VARCHAR(30)` | não | Nome de um ícone de uma lista fechada (V7, #185, ADR-0031). Padrão `circle-ellipsis`. A lista é conferida no Java, não num `CHECK`, para um ícone novo não exigir migration. |
| `cor` | `VARCHAR(20)` | não | Nome de uma das 12 cores (`verde`, `coral`...), nunca o código da cor: o tom de cada uma é decisão do app e pode mudar sem migrar dados. Padrão `cinza`. |
| `criado_em` | `TIMESTAMPTZ` | não | Auditoria básica. Instante em UTC. |

Restrições:

- `CHECK (tipo IN ('RECEITA', 'DESPESA'))`: o banco recusa qualquer outro valor, mesmo que um bug
  na API tente gravar.
- `CHECK (char_length(trim(nome)) > 0)`: impede nome vazio ou só com espaços.
- Nome único sem diferenciar maiúsculas, evitando "Mercado" e "mercado" duplicados. Desde a V4
  (M5) vale **por dono**: um índice para as categorias do sistema (`uk_categoria_nome_sistema`) e
  outro para as de cada usuário (`uk_categoria_nome_usuario`). Ver "Como o usuário entra no modelo".
  Além disso, a API (#128, [ADR-0025](../adr/0025-categorias-por-usuario.md)) não deixa criar nem
  renomear uma categoria com o nome de uma que a pessoa já enxerga (do sistema ou dela), para a lista
  não mostrar dois "Mercado". Quem decide é o service; o banco só garante a unicidade por dono.
- `CHECK` do dono (`ck_categoria_dono`): categoria do sistema não tem `usuario_id`; personalizada
  sempre tem.

Regra de negócio (Service): **o tipo de uma categoria não muda depois de criada.** Se mudasse,
todas as transações antigas dela trocariam de receita para despesa (ou o contrário) e o saldo
histórico mudaria sem ninguém perceber.

## Tabela `transacao`

| Coluna | Tipo | Nulo? | Por quê |
|---|---|---|---|
| `id` | `UUID` | não (PK) | Ver ADR-0006. Também permite criação idempotente na #19 (M2). |
| `categoria_id` | `UUID` | não (FK) | Toda transação tem categoria, então o usuário sempre sabe onde foi o dinheiro. |
| `valor` | `NUMERIC(19,2)` | não | Sempre **positivo**. Se é entrada ou saída, quem diz é o tipo da categoria. Ver ADR-0007. |
| `data` | `DATE` | não | O dia do lançamento, sem hora: "gastei no dia 10". Evita problemas de fuso horário. |
| `descricao` | `VARCHAR(255)` | sim | Opcional, para lançar rápido no celular ("Mercado" já basta). |
| `criado_em` | `TIMESTAMPTZ` | não | Quando o registro foi criado (UTC). É diferente de `data`. |
| `atualizado_em` | `TIMESTAMPTZ` | não | Quando foi alterado por último. Ajuda a investigar problemas. |
| `id_externo` | `VARCHAR(64)` | sim | Só nos lançamentos importados de um extrato (V11, #272, ADR-0038): o hash SHA-256 do que identifica o lançamento no banco. Reconhece o mesmo lançamento numa reimportação. |

Restrições:

- `CHECK (valor > 0)`: valor zero ou negativo não tem significado. Sem isso, uma "despesa de -50"
  viraria uma receita disfarçada.
- `FOREIGN KEY (categoria_id) REFERENCES categoria (id) ON DELETE RESTRICT`: não dá para apagar
  uma categoria que ainda tem transações. Sem isso o histórico perderia a classificação.
- `CHECK (id_externo ~ '^[0-9a-f]{64}$')`: só aceita o formato do hash. O identificador do banco
  inclui o número da conta, que nunca pode ficar gravado; se um bug tentasse gravar o texto puro, o
  banco recusaria. A pessoa também entra no hash (`importacao/IdExterno`), então o mesmo extrato
  importado por duas pessoas dá valores diferentes.

Regras de negócio (API):

- `valor` com no máximo 2 casas decimais. O `NUMERIC(19,2)` arredondaria `10.555` para `10.56`
  sem avisar, então a API recusa antes de chegar ao banco.
- `data` entre 1 ano antes e 1 ano depois de hoje, para pegar erros de digitação ("2062" no
  lugar de "2026"). Na edição, a data só é conferida se mudar: um lançamento antigo continua
  podendo ter a descrição ou a categoria corrigida (#20).

### Por que a transação não tem coluna `tipo`

O tipo (receita ou despesa) **fica só na categoria**. Se ficasse nas duas tabelas, as duas
poderiam discordar: uma transação marcada como `RECEITA` dentro da categoria "Mercado", que é
`DESPESA`. Guardando a informação em **um lugar só**, essa inconsistência não tem como acontecer.

O saldo de um período fica assim:

```sql
SELECT COALESCE(SUM(CASE WHEN c.tipo = 'RECEITA' THEN t.valor ELSE -t.valor END), 0) AS saldo
FROM transacao t
JOIN categoria c ON c.id = t.categoria_id
WHERE t.data BETWEEN :inicio AND :fim;
```

Alternativa considerada: manter `tipo` também na transação e garantir no banco que os dois são
iguais, com uma FK composta `(categoria_id, tipo) → categoria (id, tipo)`. Funciona e evita o
`JOIN` no saldo, mas é mais complexo de entender e manter. Fica registrada caso o desempenho exija.

## Tabela `transacao_excluida` (M4, #98)

A criação de transação é idempotente pelo `id` que o app envia (#19). Quando uma transação é
excluída, o `id` some do banco, e um reenvio atrasado do mesmo lançamento (por exemplo, da fila
offline do celular) seria aceito como novo. Esta tabela guarda os ids excluídos para impedir isso.

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `UUID` | PK. O mesmo id que a transação tinha. |
| `excluido_em` | `TIMESTAMPTZ` | `NOT NULL`, padrão `now()`. Instante da exclusão, em UTC. |

- Sem `FOREIGN KEY`: a transação já não existe.
- Ao excluir, o id entra aqui **na mesma transação do banco** que apaga a transação.
- `POST /api/v1/transacoes` com um id daqui responde **410 Gone** e não grava nada. O app pergunta
  ao usuário se descarta o lançamento ou se lança de novo, com um id novo. `GET`, `PUT` e `DELETE`
  de um id excluído continuam respondendo 404: só o `POST` é usado para reenviar.
- Só o id e a data ficam guardados: nenhum valor ou descrição sobrevive à exclusão.
- Os ids ficam para sempre por enquanto (poucos bytes cada). Desde a V4 (M5) a tabela tem
  `usuario_id` (obrigatório, `ON DELETE CASCADE`) e pode ganhar uma regra de limpeza.

## Tabelas `conta` e `conta_pagamento` (M9, V12 / #301)

Contas a pagar e a receber (ADR-0039). A conta guarda a **regra**; os vencimentos são calculados pelo
backend e não ficam gravados. Só o pagamento de um vencimento é gravado, ligado ao lançamento que ele
gerou.

| Coluna (`conta`) | Tipo | Regra |
|---|---|---|
| `categoria_id` | `UUID` | `NOT NULL`, FK `ON DELETE RESTRICT`. Pagar ou receber vem do tipo da categoria. |
| `descricao` | `VARCHAR(255)` | `NOT NULL`, não vazia. Ao contrário do lançamento, é obrigatória: identifica a conta. |
| `valor` | `NUMERIC(19,2)` | `NOT NULL`, maior que zero. O valor previsto; o pago fica no lançamento. |
| `primeiro_vencimento` | `DATE` | `NOT NULL`. |
| `repeticao` | `VARCHAR(10)` | `NAO_REPETE`, `MENSAL`, `ANUAL` ou `PARCELADA`. |
| `parcelas` | `INTEGER` | Só na parcelada, de 2 a 120; nula nas outras. |
| `meses` | `INTEGER` | Só na de todo mês com data para acabar, de 2 a 120 (V14, #400); nula na sem fim e nas outras. |

| Coluna (`conta_pagamento`) | Tipo | Regra |
|---|---|---|
| `conta_id` | `UUID` | FK composta `(conta_id, usuario_id)` → `conta (id, usuario_id)`, `ON DELETE CASCADE`. |
| `vencimento` | `DATE` | O vencimento pago, como a regra calcula. Único por conta. |
| `transacao_id` | `UUID` | Único. FK `ON DELETE CASCADE`. |

- **A FK composta** garante que o pagamento aponta para uma conta da **mesma** pessoa. A verificação de
  uma chave estrangeira não passa pelo RLS, então só o RLS não bastaria.
- **Excluir a conta** apaga os pagamentos, mas **não** os lançamentos: o que aconteceu continua no Mês.
- **Excluir o lançamento** pela tela dele libera o vencimento: o pagamento some junto.
- No `CHECK` das parcelas, o `parcelas IS NOT NULL` é necessário: uma comparação com nulo não reprova a
  linha (dá "desconhecido"), e uma parcelada sem parcelas passaria.
- As duas tabelas têm `usuario_id` (`ON DELETE CASCADE`) e RLS, como a `transacao` (ADR-0034).

## Tabelas do cartão de crédito (M12, V15 / #402)

O desenho e o porquê estão no [ADR-0045](../adr/0045-cartao-de-credito.md). Cada parcela é uma linha normal da
`transacao`; estas tabelas guardam só o que é do cartão, e nenhuma soma de dinheiro que já existia muda.

| Coluna (`cartao`) | Tipo | Regra |
|---|---|---|
| `apelido` | `VARCHAR(50)` | `NOT NULL`, não vazio e com menos de 13 dígitos. |
| `cor` | `VARCHAR(20)` | Uma das cores das categorias, conferida no Java. |
| `dia_fechamento`, `dia_vencimento` | `INTEGER` | De 1 a 31. Num mês mais curto, vale o último dia. |
| `limite` | `NUMERIC(19,2)` | Opcional, maior que zero. Só informa. |
| `nas_proximas_contas` | `BOOLEAN` | Se a fatura aparece junto das próximas contas. |
| `arquivado` | `BOOLEAN` | Some das escolhas; as compras antigas continuam. |

| Coluna (`cartao_lancamento`) | Tipo | Regra |
|---|---|---|
| `transacao_id` | `UUID` | Único. FK composta com `usuario_id`, `ON DELETE CASCADE`. |
| `cartao_id` | `UUID` | FK composta com `usuario_id`, `ON DELETE RESTRICT`. |
| `compra_id` | `UUID` | O mesmo em todas as parcelas. Vem do aparelho, para um reenvio não duplicar. |
| `parcela`, `total_parcelas` | `INTEGER` | De 1 a 24, e a parcela não passa do total. |
| `mes_da_fatura` | `DATE` | O mês do **vencimento** da fatura, sempre no dia 1. Gravado na hora da compra. |

| Coluna (`cartao_fatura_paga`) | Tipo | Regra |
|---|---|---|
| `cartao_id` | `UUID` | FK composta com `usuario_id`, `ON DELETE CASCADE`. |
| `mes_da_fatura` | `DATE` | Único por cartão, sempre no dia 1. |
| `paga_em` | `DATE` | O dia em que a pessoa pagou. |
| `total` | `NUMERIC(19,2)` | O total da fatura naquela hora (V16). |

- **Não existe coluna para número, validade ou código do cartão**, e um teste falha se aparecer uma coluna nova. O
  `CHECK` do apelido é a última barreira: um número de cartão tem 13 dígitos ou mais.
- **As FKs compostas** garantem que o lançamento e o cartão são da **mesma** pessoa. Para isso, a `transacao` ganhou o
  `UNIQUE (id, usuario_id)`.
- **A parcela é única por pessoa** (`usuario_id`, `compra_id`, `parcela`): o id da compra vem do aparelho, e o de uma
  pessoa não pode atrapalhar nem revelar o de outra.
- **O lançamento da primeira parcela tem o id da compra** (#404). Assim, excluir esse lançamento por qualquer tela também
  registra a compra em `transacao_excluida`, e um reenvio atrasado da fila não a traz de volta.
- **Excluir o lançamento**, por qualquer tela, tira ele da fatura. **Excluir o cartão** só funciona sem compras; com
  compras, ele é arquivado.
- O total e a situação da fatura são **calculados**: não há um total gravado que possa ficar diferente da soma. O `total`
  da fatura paga é outro dado, quanto a pessoa pagou: se a soma de agora é diferente, o app avisa que ela mudou.
- As três têm `usuario_id` (`ON DELETE CASCADE`) e RLS (ADR-0034).

## Tabela `orcamento_limite` (M13, V17 / #438)

O desenho e o porquê estão no [ADR-0046](../adr/0046-orcamento-por-categoria.md). Cada linha diz "a partir deste mês, o
limite desta categoria é este". O limite de um mês é o **mais recente que começou até ele**.

| Coluna | Tipo | Regra |
|---|---|---|
| `categoria_id` | `UUID` | FK, `ON DELETE CASCADE`. Só categoria de despesa, do sistema ou da própria pessoa. |
| `mes_inicio` | `DATE` | O primeiro mês em que vale, sempre no dia 1. Único por pessoa e categoria. |
| `valor` | `NUMERIC(19,2)` | Maior que zero. **Nulo** quer dizer sem limite a partir deste mês. |

- **Mudar ou tirar o limite não altera os meses passados:** entra uma linha nova, e a antiga continua.
- **O gasto não fica gravado aqui:** é a mesma soma dos lançamentos do resumo do Mês.
- **Excluir a categoria leva os limites dela** (nos lançamentos é o contrário: a categoria em uso não sai).
- Tem `usuario_id` (`ON DELETE CASCADE`) e RLS (ADR-0034). A chave composta das outras tabelas não serve aqui, porque as
  categorias do sistema não têm dono. Quem confere a categoria ao gravar é a **política do RLS**: ela procura a categoria
  entre as que a pessoa pode ver, e a de outra pessoa não aparece.

## Tabelas `meta` e `meta_movimento` (M13, V18 / #442)

O desenho e o porquê estão no [ADR-0047](../adr/0047-metas-de-economia.md). Os movimentos ficam **fora da
`transacao`**, porque guardar não é gasto: nenhuma soma que já existe precisa lembrar de ignorá-los.

| Coluna (`meta`) | Tipo | Regra |
|---|---|---|
| `nome` | `VARCHAR(50)` | `NOT NULL`, não vazio. Duas metas podem ter o mesmo nome. |
| `valor` | `NUMERIC(19,2)` | Quanto a pessoa quer juntar. Maior que zero. |
| `icone`, `cor` | `VARCHAR` | Das mesmas listas das categorias, conferidas no Java. |
| `mes_do_prazo` | `DATE` | O mês em que ela quer chegar lá, sempre no dia 1. Nulo = sem prazo. |
| `arquivada` | `BOOLEAN` | Sai da lista; os movimentos continuam. |

| Coluna (`meta_movimento`) | Tipo | Regra |
|---|---|---|
| `id` | `UUID` | Vem do aparelho: reenviar o mesmo movimento não guarda duas vezes. |
| `meta_id` | `UUID` | FK composta com `usuario_id`, `ON DELETE CASCADE`. |
| `tipo` | `VARCHAR(10)` | `GUARDAR` ou `RETIRAR`. |
| `valor` | `NUMERIC(19,2)` | Maior que zero; quem diz se entrou ou saiu é o `tipo`. |
| `data` | `DATE` | O dia. A API recusa data futura. |

- **O total guardado é a soma dos movimentos**, e não uma coluna que possa ficar diferente dela.
- **Retirar mais do que existe** é recusado pela API, com a linha da meta travada. Um `CHECK` não serve: ele só olha
  uma linha, e a regra depende da soma de todas.
- As duas têm `usuario_id` (`ON DELETE CASCADE`) e RLS (ADR-0034).

## Tabela `tentativa_login` (M5, V6 / #126)

Contador de falhas de login, fora do modelo de negócio (ADR-0022). Cada login errado grava duas
linhas: uma para o e-mail e outra para o IP, com `tipo`, `chave_hash` (SHA-256, nunca o valor puro) e
`criada_em`. **Não tem chave estrangeira para `usuario`:** vale também para e-mails sem conta, para o
bloqueio não revelar quais contas existem. Linhas mais velhas que a janela (15 minutos) são apagadas
a cada nova falha, então a tabela fica pequena. Índice em `(tipo, chave_hash, criada_em)` para a
contagem e em `criada_em` para a limpeza. As tabelas da sessão (`spring_session*`, V5) são do
Spring Session e não fazem parte do domínio.

## Tabela `token_de_email` (M11, V13 / #364)

Os links de uso único mandados por e-mail ([ADR-0043](../adr/0043-emails-transacionais.md)): `usuario_id`,
`tipo` (`CONFIRMAR_EMAIL` ou `TROCAR_SENHA`, #365), `token_hash`, `criado_em`, `expira_em` e `usado_em`.

- **Só o hash** (SHA-256) do token é guardado: quem lê o banco não consegue montar o link.
- **Um por pessoa e por tipo:** pedir outro link substitui a linha, e o anterior deixa de valer.
- O link usado continua na tabela, para o app dizer "já confirmado" em vez de "inválido".
- Tem RLS, mas quem abre o link não está logado. A função `achar_token_de_email` (`SECURITY DEFINER`) acha
  a linha pelo hash e é a única passagem; o resto segue o filtro por pessoa (ADR-0034).

## Índices

| Índice | Por quê |
|---|---|
| PKs (`id`) | Criados automaticamente. |
| `transacao (usuario_id, data)` | A tela principal é "o mês de um usuário": quase toda consulta filtra pelo dono e por período. Desde a V4 substitui o índice só por data. |
| `transacao (categoria_id)` | O PostgreSQL **não** cria índice para FK automaticamente. Sem ele, o resumo por categoria e o `ON DELETE RESTRICT` precisam ler a tabela inteira. |
| `categoria (lower(nome))` único, só do sistema; `categoria (usuario_id, lower(nome))` único, só dos usuários | Garantem a unicidade do nome por dono (ver acima). |
| `transacao_excluida (usuario_id)` | O PostgreSQL não indexa FK sozinho; sem ele, excluir uma conta leria a tabela inteira. |
| `transacao (usuario_id, id_externo)` único, só onde `id_externo` não é nulo | A mesma pessoa não importa o mesmo lançamento duas vezes (V11). Índice parcial: os lançamentos feitos à mão nem entram nele. |
| `conta (usuario_id)`, `conta (categoria_id)`, `conta_pagamento (usuario_id)` | As listas são por pessoa, e o PostgreSQL não indexa FK sozinho (V12). |
| `conta_pagamento (conta_id, vencimento)` e `(transacao_id)` únicos | Um vencimento é pago uma vez, e um lançamento paga um vencimento só. Também servem de índice para as FKs (V12). |
| `cartao_lancamento (cartao_id, mes_da_fatura)` | A fatura soma as compras de um cartão num mês (V15). |
| `cartao_lancamento (usuario_id, compra_id, parcela)` e `(transacao_id)` únicos | Cada parcela entra uma vez, e um lançamento é de uma compra só. Também servem de índice para as FKs (V15). |
| `cartao (usuario_id)`, `cartao_fatura_paga (usuario_id)` | As listas são por pessoa, e o PostgreSQL não indexa FK sozinho (V15). |
| `transacao (id, usuario_id)` único | Alvo da FK composta do cartão (V15). |
| `orcamento_limite (usuario_id, categoria_id, mes_inicio)` único | Um limite por mês, e a busca do limite em vigor. Também serve à FK da pessoa (V17). |
| `meta (usuario_id)` | A lista é por pessoa, e o PostgreSQL não indexa FK sozinho (V18). |
| `meta_movimento (meta_id, data)` | Os movimentos de uma meta, por data. Também serve à FK (V18). |
| `meta_movimento (usuario_id, data)` | Quanto a pessoa guardou no mês, em todas as metas (V18). |
| `orcamento_limite (categoria_id)` | O PostgreSQL não indexa FK sozinho; sem ele, excluir uma categoria leria a tabela inteira (V17). |

Índices têm custo (espaço e escrita mais lenta), por isso só entram os que têm uma consulta
prevista.

## Categorias do sistema

Carregadas por migration Flyway (dados, não só schema), com `sistema = true`. A lista se baseia na
[POF 2017-2018 do IBGE](https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/2013-agencia-de-noticias/releases/25598-pof-2017-2018),
em que os maiores gastos das famílias brasileiras são habitação (36,6% do consumo), transporte
(18,1%), alimentação (17,5%), saúde (8,0%) e educação (4,7%).

**Despesas**

| Nome | Exemplos |
|---|---|
| Moradia | aluguel, condomínio, IPTU, manutenção |
| Contas da casa | luz, água, gás, internet, celular |
| Mercado | supermercado, feira, padaria |
| Alimentação fora | restaurante, lanche, delivery |
| Transporte | combustível, ônibus, aplicativo, estacionamento |
| Saúde | plano de saúde, farmácia, consultas |
| Educação | faculdade, cursos, livros, material |
| Vestuário | roupas, calçados, acessórios |
| Cuidados pessoais | higiene, cabeleireiro, academia |
| Lazer | cinema, viagens, passeios, jogos |
| Assinaturas | streaming, aplicativos, clubes |
| Dívidas e empréstimos | parcelas de empréstimo, financiamento, juros |
| Impostos e taxas | tarifas bancárias, IPVA, multas |
| Outras despesas | o que não se encaixa nas demais |

**Receitas**

| Nome | Exemplos |
|---|---|
| Salário | salário mensal, adiantamento |
| Renda extra | freelance, bicos, vendas |
| Benefícios | 13º, férias, auxílios, vale-alimentação |
| Rendimentos | juros de poupança, dividendos |
| Outras receitas | presentes, reembolsos, o que não se encaixa |

"Outras despesas" e "Outras receitas" existem porque a categoria é obrigatória: o usuário nunca
fica sem ter onde lançar.

## Como o usuário entra no modelo (M5, V4 / #123)

```mermaid
erDiagram
    USUARIO ||--o{ CATEGORIA : "cria (personalizadas)"
    USUARIO ||--o{ TRANSACAO : "registra"
    CATEGORIA ||--o{ TRANSACAO : "classifica"
```

- Nova tabela `usuario` (id UUID, e-mail único e sempre em minúsculas, hash da senha, datas).
  Feita na V4, junto com `transacao.usuario_id` e `categoria.usuario_id`.
- Na V8 (M6, #193), `usuario` ganhou `nome` (até 60 caracteres; `NULL` nas contas de antes, até a
  pessoa preencher) e `avatar` (`iniciais:<cor>`, com as 12 cores das categorias; sem foto,
  [ADR-0032](../adr/0032-nome-e-avatar-do-usuario.md)).
- Na V13 (M11, #364), `usuario` ganhou `email_confirmado_em`: `NULL` até a pessoa abrir o link, e até lá a
  conta não entra. As contas que já existiam foram marcadas como confirmadas.
- `transacao.usuario_id UUID NOT NULL`: toda transação tem dono. **Toda consulta filtra por ele**
  (o filtro entra nas issues de categorias e transações por usuário; até lá, ver ADR-0021).
- `transacao_excluida.usuario_id UUID NOT NULL`, como a transação.
- As três chaves para `usuario` são `ON DELETE CASCADE`: apagar a conta apaga tudo que é dela.
- A V4 **apaga** os dados sem dono do banco local (planejamento do M5); ficam as categorias do sistema.
- `categoria.usuario_id UUID NULL`: `NULL` = categoria do sistema (visível para todos);
  preenchido = categoria personalizada (visível só para o dono). A coluna `sistema` pode passar a
  ser derivada disso.
- A unicidade do nome passa a ser por usuário. Um usuário não pode criar uma personalizada com o
  mesmo nome de uma do sistema (validação no Service).
- Regra de isolamento: uma transação só pode usar categoria **do sistema ou do próprio usuário**.
- Mudanças no schema são sempre migration nova. As anteriores **nunca** são editadas.

## Perguntas em aberto (para issues futuras)

- Usuário poderá **ocultar** uma categoria do sistema que não usa? (M5)
- Transferência entre contas próprias conta como receita/despesa? Hoje não há contas; fica fora
  do escopo até um ADR dizer o contrário.
