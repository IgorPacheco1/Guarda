# ADR-0041: Consulta offline com os dados criptografados no aparelho

- **Status:** Aceita
- **Data:** 2026-12-10

## Contexto

Até o M9, sem internet o app só lança: os lançamentos vão para a fila e nada do histórico fica no
aparelho (ADR-0019). A consulta offline foi adiada desde o M4 porque guardaria dados financeiros no
navegador **sem login nem criptografia**. O login existe desde o M5 (ADR-0020, ADR-0027) e o M10 trata
a parte que faltava. Planejamento na #331, com os protótipos aprovados pelo autor.

Decisões do autor no planejamento:

- Sem internet dá para **ver** o Mês, a Busca e as Contas (lista e calendário). Pagar ou criar conta,
  editar e excluir lançamento continuam pedindo internet: alterar dados offline traz conflitos entre
  aparelhos e ficaria para um milestone próprio.
- Ficam no aparelho os **últimos 12 meses**.
- Sem PIN por enquanto: atrasaria o uso mais do que ajudaria.
- Os lançamentos aguardando envio aparecem no Mês, marcados, e fora do saldo.

## Decisão

### O que fica guardado

1. Uma **cópia** com os lançamentos dos últimos 12 meses (do 1º dia do mês, 11 meses atrás, até o fim
   do mês atual), as categorias e as contas com os vencimentos de 12 meses atrás até 3 meses à frente,
   já com a situação de cada um. Fora da cópia em texto puro só ficam a data da atualização e o período
   coberto, que não são dados financeiros.
2. A cópia vem de **uma rota só**, `GET /api/v1/eu/copia-offline`, com `Cache-Control: no-store`, nada
   do conteúdo no log e um limite de pedidos próprio, como a exportação (ADR-0035). Os vencimentos vêm
   **calculados pelo servidor**, para a regra de repetição (ADR-0039) não ser repetida no app.
3. A cópia vai para o banco `guarda` do IndexedDB (versão 3, stores `chave` e `copia`), **em partes**:
   uma por mês de lançamentos e uma para categorias e contas. Assim uma tela decifra só o que mostra.

### A criptografia

4. **AES-GCM de 256 bits pelo WebCrypto**, a criptografia que o próprio navegador oferece, sem
   dependência nova. Cada parte é cifrada com um `iv` (número usado uma vez) novo e aleatório.
5. **A chave nasce no aparelho e não é exportável** (`extractable: false`): o navegador guarda o objeto
   da chave no IndexedDB e deixa o app **usar** a chave, mas nem o código do app consegue ler o valor
   dela. Uma chave nova é criada a cada vez que a cópia começa do zero.
6. Se decifrar falhar (dado corrompido ou chave apagada), a cópia é apagada e o app segue como se não
   houvesse.

### Quando a cópia é usada e atualizada

7. O app **continua indo à API primeiro**. A cópia só é usada quando o pedido falha por falta de rede
   ou demora, o mesmo critério da fila (ADR-0019), sem `navigator.onLine`. Nesse caso o Mês, a Busca e
   as Contas são calculados no app a partir da cópia, com uma faixa "Sem internet · dados de hoje,
   13:50". Mês fora do período guardado mostra "Este mês não está no aparelho".
8. A cópia é baixada de novo ao abrir o app com internet, quando a conexão volta e depois de lançar,
   editar, excluir, importar ou pagar, no máximo uma vez a cada poucos minutos.
9. Os lançamentos da fila entram na lista do Mês como **"Aguardando envio"**, com e sem internet, e
   **não** entram no saldo, que continua sendo o confirmado pelo servidor (ADR-0019, item 7).

### Quando a cópia é apagada

10. A cópia e a chave são apagadas **juntas**:
    - ao sair, ao excluir a conta e ao entrar com outra conta (como já era com os dados do aparelho,
      ADR-0027);
    - quando o servidor responde `401` (sessão encerrada, por exemplo depois de trocar a senha em outro
      aparelho). A tela de entrar avisa que os dados do aparelho foram apagados;
    - ao desligar **"Ver sem internet"** e pelo botão **"Apagar dados deste aparelho"**, na tela nova
      Conta › Dados neste aparelho.
11. A **fila** de lançamentos não enviados **não** é apagada nesses casos (só ao sair, excluir a conta
    ou entrar com outra conta, como no ADR-0027): ela não depende da cópia e é o que a pessoa ainda
    não salvou no servidor.
12. "Ver sem internet" vem **ligado** e é uma preferência do aparelho: num computador que não é seu, dá
    para usar o app sem deixar nada guardado.
13. No modo demonstração (ADR-0030) não há cópia.

## O que a criptografia protege, e o que não protege

- **Protege** contra quem copia os arquivos do navegador ou um backup do aparelho: sem a chave, que
  não sai do navegador, a cópia não é legível.
- **Protege** contra outro site: o IndexedDB é isolado por origem.
- **Não protege** contra quem pega o aparelho desbloqueado e abre o app: o app decifra a cópia para
  mostrar, como já mostra os dados com internet. Para isso a resposta é um bloqueio do app (PIN ou
  biometria), deixado para depois.
- **Não protege** contra um código malicioso rodando dentro do próprio app (XSS): ele poderia usar a
  chave. A defesa contra isso continua sendo a CSP e o cuidado com o que o app mostra (bloco de
  segurança do M7).

## Alternativas consideradas

- **Sem criptografia:** o mais simples, mas deixaria 12 meses de dados financeiros legíveis em
  qualquer cópia dos arquivos do navegador. Foi o motivo de a consulta offline esperar desde o M4.
- **PIN do app (chave derivada do PIN):** protegeria também o aparelho desbloqueado, mas pede o PIN a
  cada abertura, "esqueci o PIN" e limite de tentativas. O autor preferiu deixar para depois.
- **Chave derivada da senha da conta:** pediria a senha toda vez que o app abrisse sem internet, e a
  senha teria de passar pelo JavaScript de novo.
- **Chave guardada no servidor:** sem internet o app não conseguiria buscar a chave, que é justamente
  o caso de uso.
- **Guardar as respostas da API no cache do service worker:** pouco código, mas o cache não é
  criptografado, não dá para escolher o período e a Busca com filtros não funcionaria.
- **Montar a cópia com as rotas que já existem** (página por página): muitos pedidos e a regra dos
  vencimentos repetida no app.
- **Sincronização incremental** (só o que mudou): menos dados a cada atualização, mas pede marcação de
  apagados no banco. Para 12 meses de uma pessoa, a cópia inteira é pequena; fica para se fizer falta.

## Consequências

- Positivas: o Mês, a Busca e as Contas funcionam no metrô e no mercado; os dados guardados são
  ilegíveis fora do app; a pessoa vê e controla o que fica no aparelho.
- Negativas / custos assumidos:
  - Os totais do Mês e os filtros da Busca são calculados também no app, para o caso offline; os
    testes conferem que dão o mesmo resultado da API.
  - Os dados offline podem estar desatualizados; a faixa mostra de quando são.
  - Uma rota nova que entrega muitos dados de uma vez, protegida por limite de pedidos e `no-store`.
  - O banco do aparelho vai para a versão 3, sem perder a fila e a sessão.

## Verificação

- Testes da cifra (nada em texto puro no IndexedDB, chave não exportável, falha ao decifrar), de cada
  caso de apagar e das telas offline com MSW simulando falta de rede.
- Na revisão do M10 (#341): conferir o IndexedDB pelas ferramentas do navegador e o roteiro em modo
  avião no Android e no iPhone (abrir, ver Mês, Busca e Contas, lançar, voltar a conexão, sair e
  conferir que nada sobra).

## Atualização (2026-12-31, #411)

A cópia ganha os **cartões** e as **faturas com compras**, de 12 meses atrás a 3 meses à frente, numa parte cifrada
própria (`cartoes`). As telas Cartões e Fatura, o bloco do Mês e as faturas entre as contas passam a funcionar sem
internet, só para ver; lançar vai para a fila (ADR-0019), e marcar como paga pede conexão.

- **As faturas vêm prontas do servidor**, em vez de montadas com os lançamentos da cópia: esses param no fim do mês, e
  uma fatura tem parcelas do mês seguinte. A situação é refeita no aparelho com o dia de hoje, porque a fatura pode ter
  fechado ou vencido desde a cópia.
- **Uma cópia feita antes desta versão** não tem a parte dos cartões e continua valendo para o resto, até a próxima
  atualização.
- Os cartões são apagados junto com a cópia, nos mesmos casos. Com "Ver sem internet" desligado, o app não conhece os
  cartões sem conexão, e o Lançar fica só com "Dinheiro, Pix ou débito".
