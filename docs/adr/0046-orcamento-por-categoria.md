# ADR-0046: Orçamento por categoria

- **Status:** Aceita
- **Data:** 2027-01-01

## Contexto

O Mês e a Visão geral mostram para onde o dinheiro **já foi**. Quem quer gastar menos com uma categoria só
descobre que passou da conta no fim do mês, quando não dá mais para mudar. O M13 começa por aí: a pessoa diz
quanto quer gastar em cada categoria, e o app avisa enquanto ainda dá tempo (planejamento na #436, protótipos
aprovados pelo autor).

## Decisão

### O limite tem um mês de início

1. Um limite por **categoria de despesa**, em **`orcamento_limite`**: a categoria, o mês em que começa a valer e o
   valor. É único por pessoa, categoria e mês.
2. O limite de um mês é o **mais recente que começou até ele**. Ele vale todo mês até mudar, sem nenhuma linha
   nova a cada virada.
3. Mudar o limite grava uma linha com o mês da mudança. **Os meses passados não mudam**, e começar num mês
   passado é recusado. Mudar duas vezes no mesmo mês troca o valor daquele mês. Dá para
   começar num mês futuro, em até 12 meses.
4. **Tirar o limite** também é uma linha, sem valor: a partir daquele mês não há limite, e o que valia antes
   continua no histórico.
5. Excluir a categoria apaga os limites dela.

### O que conta como gasto

6. O gasto é a **mesma soma do resumo do Mês**: os lançamentos de despesa da categoria naquele mês. A parcela do
   cartão conta no mês dela (ADR-0045), e uma conta em aberto só conta depois de paga (ADR-0039).
7. **O que sobra não passa** para o mês seguinte, nem o que faltou.
8. O total do orçamento soma só as categorias com limite, tanto no limite quanto no gasto.

### Avisos

9. A situação é calculada: **dentro**, **perto do limite** (a partir de 80%) ou **passou** (acima de 100%). Gastar o
   valor exato do limite ainda é "perto do limite".
10. O aviso aparece em Planejar, no Mês, em Categorias e logo depois de lançar. **Nunca impede nem atrasa um
    lançamento.** Quem não definiu limite não vê nada diferente.
11. Não há notificação no celular neste milestone.

### Segurança e privacidade

12. A tabela tem `usuario_id` e **RLS** (ADR-0034). A chave composta das outras tabelas não serve aqui, porque as
    categorias do sistema não têm dono. Por isso a **política do RLS confere a categoria** ao gravar: só passa uma de
    despesa que a pessoa pode ver.
13. Os limites entram na exportação, na cópia do aparelho e na política de privacidade.

## Alternativas consideradas

- **Uma linha por mês e categoria:** a consulta fica direta, mas alguém teria de copiar os limites a cada virada de
  mês, e um mês sem cópia ficaria sem orçamento.
- **Uma coluna de limite na categoria:** o mais simples, mas mudar o limite hoje mudaria a história de todos os meses.
- **Passar a sobra para o mês seguinte** (orçamento por envelopes): útil para quem já planeja, mas o número da tela
  deixa de ser o que a pessoa digitou, e fica difícil de explicar.
- **Um limite só para o mês todo:** não diz onde cortar, que é a pergunta de quem quer economizar.

## Consequências

- Positivas:
  - Nenhuma conta de dinheiro que já existe muda: o orçamento só lê.
  - Os meses passados mostram o limite que valia neles.
- Negativas / custos assumidos:
  - A consulta precisa achar, para cada categoria, o limite em vigor no mês.
  - O estorno do cartão é uma receita (ADR-0045), então não diminui o gasto da categoria, como já é no Mês.
