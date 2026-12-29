# ADR-0039: Contas a pagar e a receber, com a repetição calculada

- **Status:** Aceita
- **Data:** 2026-12-07

## Contexto

O Guardá registra o que já aconteceu (os lançamentos), mas não lembra o que vai vencer: o aluguel do
dia 5, a internet todo mês, o IPVA uma vez por ano, as 10 parcelas do carro, o salário que entra no
dia 10. O M9 traz as **contas a pagar e a receber** (planejamento na #299, protótipos aprovados pelo
autor). Uma conta pode se repetir, e pagar ou receber precisa virar um lançamento, sem a pessoa digitar
tudo de novo. São as primeiras tabelas novas com dados da pessoa depois do RLS (ADR-0034).

## Decisão

### Uma tabela própria, separada dos lançamentos

1. **`conta`** guarda o que a pessoa combinou: descrição, valor previsto, categoria, primeiro
   vencimento e a repetição. **O tipo (pagar ou receber) vem da categoria**, como nos lançamentos.
2. O saldo do Mês, a Busca, o PDF e a exportação continuam olhando só para os **lançamentos**: uma conta
   em aberto não mexe no saldo. Ela vira lançamento quando é paga ou recebida.

### A repetição é uma regra, e os vencimentos são calculados

3. Repetições: **não repete**, **todo mês**, **todo ano** e **parcelada** (de 2 a 120 vezes).
4. **Os vencimentos não são gravados um a um.** São calculados a partir da regra, numa classe própria,
   sem banco (fácil de testar). Dia 31 cai no último dia dos meses mais curtos; 29/02 cai em 28/02 nos
   anos que não são bissextos.
5. **Só o pagamento é gravado**, em **`conta_pagamento`**: a conta, o vencimento pago e o lançamento que
   ele gerou (`transacao_id` único). Um vencimento é pago uma vez só (único por conta e vencimento).
6. **Editar** uma conta que se repete muda os próximos vencimentos; os já pagos ficam como estão, porque
   o lançamento deles já existe.

### Pagar, receber e desfazer

7. Pagar ou receber cria, **numa transação só**, o lançamento (com o valor e a data que a pessoa
   confirmou, que podem ser diferentes do previsto) e o pagamento.
8. **Desfazer** apaga o pagamento e o lançamento, também juntos. **Excluir o lançamento** pela tela dele
   libera o vencimento (o pagamento some junto).
9. **Excluir a conta** apaga a regra e os pagamentos, mas **não** os lançamentos que ela já gerou: o que
   aconteceu continua registrado.

### Segurança

10. As duas tabelas têm `usuario_id` e **RLS**, como as outras (ADR-0034); o teste que exige RLS em toda
    tabela com `usuario_id` cobre as duas. Toda consulta também filtra pela pessoa logada.
11. A consulta dos vencimentos tem um **período máximo**, para a resposta não crescer sem fim com as
    contas que se repetem para sempre.
12. Criar e pagar contas **pedem internet** neste milestone; o offline fica para o M10.

## Alternativas consideradas

- **Lançamento com a marca "previsto":** sem tabela nova, mas misturaria o que aconteceu com o que vai
  acontecer no saldo, na Busca, no PDF e na exportação, e cada consulta teria de lembrar do filtro.
- **Gravar cada vencimento como uma linha** (gerar os próximos 12 meses, por exemplo): consultas mais
  simples, mas editar uma conta exigiria apagar e recriar linhas, e uma conta "para sempre" precisaria
  de um processo para ir gerando as próximas.
- **Regra de repetição livre (RRULE completa):** cobre semanal e "a cada N dias", mas deixa a tela e os
  testes bem mais complexos para casos raros. Fica para quando alguém pedir.

## Consequências

- Positivas: o saldo continua sendo só o que aconteceu; editar a regra é mudar uma linha; o histórico de
  pagamentos aponta para o lançamento de verdade.
- Negativas / custos assumidos:
  - Os vencimentos são calculados a cada consulta. Com poucas contas por pessoa é barato, e o período
    máximo segura o pior caso.
  - Mudar o valor previsto de uma conta que se repete não muda os lançamentos já gerados (é o esperado,
    mas precisa estar claro na tela).
  - Sem internet, não dá para criar nem pagar contas até o M10.

## Notas

- **2026-12-29 (#395):** a conta de **todo mês** passa a aceitar um **fim opcional**, em número de meses (de 2 a 120),
  a partir da #400. Continua diferente da parcelada: a parcelada divide uma compra ("parcela 3 de 10"), e a de todo
  mês é um compromisso que acaba (12 meses de academia). Sem o fim, tudo funciona como antes.
- **2026-12-29 (#395):** a fatura do cartão aparece junto com as próximas contas, mas **não é uma `conta`**: pagar
  uma conta cria um lançamento, e pagar a fatura não pode criar (ADR-0045).
