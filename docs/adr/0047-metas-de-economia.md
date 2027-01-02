# ADR-0047: Metas de economia

- **Status:** Aceita
- **Data:** 2027-01-01

## Contexto

Juntar dinheiro para uma viagem ou para uma reserva é o outro lado de gastar menos. Hoje, quem quer acompanhar isso
no Guardá precisa lançar o que guardou como despesa, e aí o mês parece ter gasto um dinheiro que continua com a
pessoa. Planejamento na #436.

## Decisão

### Guardar não é gasto

1. Guardar e retirar ficam em tabelas próprias, **fora de `transacao`**. O saldo, as receitas, as despesas, a Busca
   e o PDF não mudam.
2. O Mês mostra **à parte** quanto foi guardado (o que entrou nas metas menos o que saiu, naquele mês), só para quem
   tem meta.
3. **O app só anota.** Ele não movimenta dinheiro nem se liga ao banco, e a tela diz isso. Também não calcula
   rendimento.

### Duas tabelas

4. **`meta`**: nome, valor, ícone, cor, prazo opcional e se está arquivada. Só o nome e o valor são pedidos. O prazo é
   um **mês**, e não um dia: a conta é de quanto guardar por mês.
5. **`meta_movimento`**: guardar ou retirar, com o valor (sempre positivo) e a data, que não pode ser futura.
6. O guardado é **a soma dos movimentos**, sem um total gravado que possa ficar diferente dela.
7. O id do movimento vem do aparelho, para um reenvio não duplicar nada (como na #19).
8. **Não dá para retirar mais do que existe.** O servidor trava a linha da meta ao gravar um movimento, para dois
   pedidos ao mesmo tempo não passarem os dois. Desfazer um "guardar" segue a mesma regra.
9. Passar do valor da meta é permitido: a meta está alcançada, e a pessoa pode continuar guardando.
10. **Com prazo**, o app mostra quanto guardar por mês: o que falta dividido pelos meses até o prazo, contando o
    atual, arredondado para cima. Com o prazo vencido, mostra só quanto falta.
11. Arquivar tira a meta da lista e mantém os movimentos. Excluir apaga os dois, com confirmação.

### Segurança e privacidade

12. As duas tabelas têm `usuario_id`, **RLS** (ADR-0034) e chave composta: um movimento só se liga a uma meta da mesma
    pessoa. Entram na exportação, na cópia do aparelho e na política de privacidade.

## Alternativas consideradas

- **Guardar como uma despesa** numa categoria "Poupança": não pede tabela nova, mas aumenta o gasto do mês com um
  dinheiro que não foi gasto, e retirar viraria uma receita que também não existe.
- **Lançamento com um tipo novo** ("guardado"): toda consulta que soma dinheiro teria de lembrar de ignorar o tipo.
  Um esquecimento erraria o saldo.
- **Um total gravado na meta:** a leitura fica mais rápida, mas o total pode ficar diferente da soma. Com poucos
  movimentos por meta, somar é barato.
- **Descontar do saldo do mês o que foi guardado:** mostra o que "sobra para gastar", mas o saldo passaria a ter dois
  sentidos.

## Consequências

- Positivas:
  - O mês continua mostrando só o que entrou e o que saiu de verdade.
  - Um erro nas metas não tem como mexer nas contas que já existem.
- Negativas / custos assumidos:
  - O saldo do Mês inclui o dinheiro que foi guardado. A tela mostra os dois números lado a lado e explica.
  - O valor guardado é o que a pessoa anotou, e pode ser diferente do que está no banco.
