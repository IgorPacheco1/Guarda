# ADR-0045: Cartão de crédito, com as parcelas como lançamentos

- **Status:** Aceita
- **Data:** 2026-12-29

## Contexto

Quem paga quase tudo no cartão tem dois jeitos ruins de usar o Guardá hoje. Ou lança cada compra e não
sabe quanto vai vir na fatura, ou lança a fatura inteira como um gasto só e perde para onde foi o
dinheiro. Se fizer os dois (ou importar a fatura e o extrato da conta), o mesmo gasto conta duas vezes.

O M12 traz o cartão completo: fechamento, vencimento, faturas, parcelas e limite (planejamento na #395,
protótipos aprovados pelo autor). A regra que guia tudo: **a compra é o gasto; pagar a fatura não é**.

## Decisão

### Cada parcela é um lançamento normal

1. Uma compra no cartão vira **um lançamento por parcela** na tabela `transacao`, cada um no seu mês. À
   vista é uma compra de uma parcela só, na data da compra. Por isso o saldo, os resumos, a Busca, o PDF
   e a exportação **continuam com as mesmas contas**: o cartão não cria um segundo lugar onde o dinheiro
   é somado.
2. A parcela N cai N-1 meses depois da compra (dia 31 no último dia dos meses curtos). De 1 a 24 parcelas.
   A divisão é em centavos, e o que sobra vai na primeira: R$ 100,00 em 3x dá 33,34 + 33,33 + 33,33.
3. **`cartao_lancamento`** fica ao lado do lançamento e diz o que só o cartão precisa: o cartão, a compra (o
   mesmo id em todas as parcelas), o número da parcela, o total de parcelas e o mês da fatura. É o mesmo
   desenho do `conta_pagamento` (ADR-0039): a `transacao` não ganha colunas que ficariam vazias na maioria
   das linhas.
4. Lançar a compra é **uma transação só** no banco: ou entram todas as parcelas, ou nenhuma. O id da compra
   vem do aparelho, para um reenvio não duplicar nada (como na #19).

### A fatura de cada compra é gravada

5. A fatura é identificada pelo **mês do vencimento**. O dia de fechamento do cartão define a fatura **na hora da
   compra**, e ela fica gravada. Mudar o dia de fechamento depois só vale para as compras novas.
6. A compra feita no dia do fechamento vai para a próxima fatura. Os bancos variam nesse ponto (e um feriado
   muda a data), então a pessoa pode **passar uma compra para a fatura anterior ou para a próxima**.
7. O total e a situação da fatura (futura, aberta, fechada, atrasada ou paga) são **calculados**, com "hoje"
   no dia de Brasília. Não existe um total gravado que possa ficar diferente da soma das compras.
8. **Estorno** é uma receita no cartão, à vista, que abate do total da fatura.

### Pagar só marca

9. Marcar a fatura como paga grava uma linha em **`cartao_fatura_paga`** e **não cria lançamento**. Desfazer
   apaga a linha. Nenhum saldo muda nos dois casos.
10. Ao importar o extrato da conta, o pagamento da fatura chega **desmarcado**, com o motivo, para quem tem
    cartão cadastrado.
11. O limite é opcional e só informa: o usado é a soma do que ainda não foi pago, com as parcelas futuras.

### Segurança e privacidade

12. **O Guardá não pede nem guarda número, validade ou código do cartão**: não existe coluna para isso, e o
    apelido recusa uma sequência que pareça um número de cartão. O app não precisa disso, e o que não é
    guardado não vaza.
13. As três tabelas têm `usuario_id`, **RLS** (ADR-0034) e chaves compostas: um lançamento só se liga a um
    cartão da mesma pessoa.
14. Os dados do cartão entram na exportação, na cópia criptografada do aparelho (ADR-0041) e na política de
    privacidade.

### Sem internet

15. A compra no cartão entra na fila offline, como os outros lançamentos (ADR-0019). Cartões e faturas podem
    ser vistos pela cópia do aparelho. Cadastrar cartão e marcar como paga pedem internet.

## Alternativas consideradas

- **Contar o gasto quando a fatura é paga:** mostra a saída de dinheiro da conta, mas junta tudo num mês e num
  valor só. Some a resposta de "para onde foi o dinheiro", que é o motivo do app.
- **O total da compra parcelada no mês em que ela foi feita:** mais simples, mas um celular em 12x estragaria a
  comparação daquele mês e deixaria os outros 11 parecendo mais baratos do que são.
- **Gravar só a compra e calcular as parcelas**, como os vencimentos das contas (ADR-0039): uma linha em vez de
  12, mas toda consulta que soma dinheiro teria de juntar duas fontes. Nas contas funciona porque uma conta em
  aberto não entra no saldo; aqui cada parcela entra.
- **Calcular a fatura pela data da compra a cada consulta:** nada a gravar, mas mudar o dia de fechamento mexeria
  em faturas já pagas, e não daria para corrigir uma compra que o banco pôs em outra fatura.
- **O cartão como mais uma "conta"** com saldo próprio e transferências: o modelo dos programas de contabilidade.
  Mais completo e bem mais difícil de entender para quem só quer lançar em segundos.

## Consequências

- Positivas:
  - Nenhuma conta de dinheiro que já existe muda.
  - Os meses futuros já mostram o que está comprometido em parcelas.
  - Um vazamento não expõe nenhum dado que sirva para comprar.
- Negativas / custos assumidos:
  - Passam a existir lançamentos em meses futuros além do limite de 1 ano dos outros (até 23 meses). As telas de
    "tudo somado" param no mês atual, para não contar o que ainda não aconteceu.
  - Mudar ou excluir uma compra parcelada mexe em várias linhas: a tela pergunta se é só aquela parcela ou a
    compra inteira.
  - O saldo do Mês mostra o que foi **gasto**, e não o que saiu da conta do banco. A tela precisa deixar claro.
  - Juros, pagamento parcial e parcelamento da fatura ficam de fora: a pessoa lança os juros como uma despesa.
