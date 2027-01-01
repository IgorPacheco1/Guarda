# ADR-0048: Financiamento salvo na conta, com simulador no aparelho

- **Status:** Aceita
- **Data:** 2027-01-01

## Contexto

Quem financia uma casa ou um carro paga a parcela por anos sem saber quanto dela diminui a dívida. Pagar um valor a
mais corta juros, mas o efeito é difícil de enxergar. O M13 traz duas coisas: **acompanhar** o financiamento mês a mês
e **simular** pagar a mais (planejamento na #436, protótipos aprovados pelo autor).

A primeira ideia era fazer tudo no aparelho, sem guardar nada no servidor. Ela mudou quando o acompanhamento entrou:
um financiamento dura anos, e o celular não.

## Decisão

### O que é salvo e o que não é

1. O financiamento fica **salvo na conta**, em **`financiamento`**, e a história dele em **`financiamento_movimento`**.
2. A **simulação não é salva nem enviada**: roda no aparelho, a partir do financiamento, e funciona sem internet.

### Os dados pedidos

3. **Obrigatórios:** o que foi financiado, o nome, o tipo de parcela, a taxa de juros, o saldo devedor, as parcelas que
   faltam e o próximo vencimento. O tipo aparece como "Sempre iguais" (Price) e "Vão diminuindo" (SAC).
4. **Opcionais, para ficar mais preciso:** o valor do último boleto, os seguros e taxas por mês, a correção do saldo (não
   tem, TR ou IPCA), o valor financiado e o total de parcelas.
5. Com o valor do boleto, o app compara: o que passar da parcela calculada vira a **sugestão de seguros e taxas**. Se o
   boleto for menor que a parcela, algum dado não bate, e a tela avisa.
6. A taxa pedida é a **efetiva**, e não o CET, que já soma seguros e taxas.
7. O app **não pede** número do contrato, nem documento.

### As contas

Com `S` = saldo devedor, `n` = parcelas que faltam e `i` = taxa ao mês:

| | Price | SAC |
|---|---|---|
| Diminui a dívida | parcela − juros | `S / n`, sempre igual |
| Juros do mês | `S × i` | `S × i` |
| Parcela | `S × i / (1 − (1 + i)^−n)`, sempre igual | `S / n` + juros |

8. Taxa ao ano vira ao mês por juros compostos: `(1 + a)^(1/12) − 1`. Com taxa zero, a parcela é `S / n` nos dois tipos.
9. Os valores são arredondados em centavos a cada parcela, e a **última parcela acerta a diferença**. No servidor, tudo
   em `BigDecimal`.
10. O valor base (a parcela na Price, a parte que diminui a dívida na SAC) é **calculado uma vez e gravado**. Assim, quem
    paga a mais para terminar antes continua com a mesma parcela. Ele só é refeito ao escolher parcela menor, ao
    atualizar o saldo ou ao editar os dados do contrato.
11. **Seguros e taxas não diminuem a dívida:** são somados à parcela e ficam fora da conta dos juros.
12. **TR e IPCA:** o app não busca índices nem tenta adivinhar os próximos. A pessoa atualiza o saldo pelo valor do banco,
    e as contas seguem dele.
13. O servidor calcula a próxima parcela e os pagamentos; o aparelho calcula a simulação. Os **mesmos exemplos** são
    testados dos dois lados, para os números não ficarem diferentes.

### Pagar, pagar a mais e desfazer

14. **Pagar a parcela** grava o movimento, diminui o saldo e lança **uma despesa**, numa transação só no banco. A pessoa
    confirma o valor e a data, como nas contas (ADR-0039). O que passar da parcela calculada conta como seguros e taxas.
15. **Pagar um valor a mais** também lança uma despesa, porque o dinheiro saiu. Todo o valor diminui a dívida, e a pessoa
    escolhe entre **terminar antes** e **parcela menor**.
16. Cada parcela é paga uma vez só, e um envio repetido não cria nada de novo.
17. Cada movimento guarda como o financiamento estava antes dele. **Desfazer** vale só para o último e apaga a despesa
    junto.
18. Excluir a despesa pela tela dela **não mexe na dívida**: o movimento continua, sem a ligação. Para voltar o pagamento,
    a pessoa usa Desfazer.
19. Excluir o financiamento apaga os movimentos, mas não as despesas: o que aconteceu continua registrado.
20. Quem já cadastrou a mesma parcela em Contas recebe um aviso no cadastro, para não lançar duas vezes.

### Segurança e privacidade

21. As duas tabelas têm `usuario_id`, **RLS** (ADR-0034) e chaves compostas. Entram na exportação, na cópia criptografada
    do aparelho (ADR-0041) e na política de privacidade.

### O limite da conta

22. O resultado é uma **estimativa**, e a tela diz que o valor do banco é o que vale. O app não recomenda empréstimo nem
    investimento, e não diz se pagar a mais é melhor do que aplicar o dinheiro.

## Alternativas consideradas

- **Tudo só no aparelho:** nenhum dado a mais no servidor, mas trocar de celular ou limpar o navegador apagaria anos de
  acompanhamento, e o computador não veria o que foi anotado no celular.
- **Gravar a tabela inteira de parcelas:** até 420 linhas por financiamento, que teriam de ser refeitas a cada valor a
  mais ou atualização do saldo.
- **Usar uma conta parcelada (ADR-0039):** já lança a despesa, mas não sabe nada de saldo devedor nem de juros.
- **Buscar a TR e o IPCA no Banco Central:** deixaria o saldo mais perto do banco, mas traz uma dependência de fora, e
  cada contrato aplica o índice de um jeito. Atualizar pelo app do banco é mais simples e dá o valor certo.
- **Simular no servidor:** um lugar só para as fórmulas, mas cada toque num valor viraria um pedido, e a simulação não
  funcionaria sem internet.

## Consequências

- Positivas:
  - A pessoa vê, a cada mês, quanto da parcela diminui a dívida e quanto é juro.
  - O gasto entra no Mês, no orçamento e na exportação sem lançar de novo.
- Negativas / custos assumidos:
  - O servidor passa a guardar mais um dado financeiro da pessoa.
  - As fórmulas existem em dois lugares, em Java e em TypeScript.
  - Com TR ou IPCA, o saldo do app se afasta do banco até a pessoa atualizar.
  - Juros de atraso, carência, uso do FGTS e outras regras de cada banco ficam de fora.
