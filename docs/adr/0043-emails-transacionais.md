# ADR-0043: E-mails transacionais, confirmação de e-mail e "esqueci a senha"

- **Status:** Aceita
- **Data:** 2026-12-17

## Contexto

Até o M10, qualquer e-mail cria uma conta, mesmo que não seja da pessoa, e quem esquece a senha perde
a conta e os dados: o app não manda e-mail nenhum. As duas coisas ficaram para a Produção porque
dependem de um servidor que envie e-mail (o plano grátis do Render bloqueava SMTP).

Com a hospedagem na VPS (ADR-0042), o M11 traz a confirmação de e-mail no cadastro e a recuperação de
senha. Planejamento na #355.

## Decisão

### Envio

1. **Brevo pela API HTTP** (não por SMTP), no plano grátis (300 e-mails por dia). O domínio é
   autenticado na Brevo (SPF, DKIM e DMARC no DNS) e o remetente é `nao-responda@guaraapp.com.br`.
2. Uma interface `EnviadorDeEmail` com a implementação da Brevo (cliente HTTP do Spring, tempo limite
   curto). A chave da API chega por variável de ambiente e fica presa ao endereço do servidor na Brevo.
3. No dev e nos testes, um **enviador falso** guarda os e-mails na memória (no dev, o link aparece no
   log). A produção não sobe sem a chave da Brevo.
4. Modelos em pt-BR, com versão em texto e em HTML simples, sem imagens externas.
5. Falha no envio não derruba o cadastro nem o pedido de troca: fica no log, **sem** o conteúdo do
   e-mail nem o token. A pessoa pode pedir de novo.
6. Limite de envios por e-mail e por hora (ADR-0035), para ninguém usar o Guardá para mandar e-mails a
   terceiros. A proteção contra robôs fica no ADR-0044.

### Tokens

7. Os links levam um **token aleatório** (256 bits, `SecureRandom`). O banco guarda só o **hash**
   (SHA-256) do token, com o tipo, o usuário e o vencimento: quem lê o banco não consegue usar os
   links. Cada token vale **uma vez**. Pedir um novo invalida os anteriores do mesmo tipo.
8. A tabela de tokens tem `usuario_id` e por isso nasce com **RLS** e políticas (ADR-0034); o teste da
   #253 cobra isso. As rotas públicas (confirmar e trocar pelo link) acham o token pelo hash antes de
   saber quem é a pessoa. Essa busca passa por uma função do banco que só devolve o token daquele
   hash; o resto do acesso à tabela segue o filtro por pessoa. O detalhe fica na #364.

### Confirmação de e-mail

9. Ao cadastrar, o app manda o link de confirmação (válido por **24 horas**). **A conta só entra no app
   depois de confirmada:** entrar com uma conta não confirmada responde com um erro próprio, e o app
   mostra a tela "Confira seu e-mail", com a opção de reenviar o link (com limite).
10. As mensagens não revelam se um e-mail tem conta: reenviar o link responde igual exista ou não.
11. Como ainda não há contas na produção, não há migração de contas antigas: na demonstração (ADR-0030)
    nada muda.

### Esqueci a senha

12. Pedir a troca **sempre dá a mesma resposta**, tenha o e-mail conta ou não, com limite por e-mail e
    por IP.
13. O link vale **30 minutos**. A nova senha segue as mesmas regras do cadastro.
14. Trocar a senha pelo link **encerra todas as sessões** da conta (ADR-0020) e apaga os tokens; um
    e-mail avisa que a senha foi trocada. Os aparelhos que estavam logados recebem `401` e apagam os
    dados guardados (ADR-0041).
15. Trocar a senha pelo link conta também como confirmação do e-mail (a pessoa provou que recebe nele).

## Alternativas consideradas

- **SMTP em vez da API HTTP:** muitas hospedagens bloqueiam as portas de SMTP, e a API dá respostas de
  erro mais claras. Descartado.
- **Resend:** API mais moderna, mas o plano grátis é de 100 e-mails por dia; a Brevo dá 300.
- **Entrar no app sem confirmar, só com um aviso:** menos atrito, mas deixa contas com e-mail que não é
  da pessoa e o "esqueci a senha" mandaria o link para um desconhecido.
- **Token em JWT, sem guardar no banco:** não dá para invalidar um link usado ou pedido de novo.
- **Código de 6 dígitos em vez de link:** mais fácil de digitar no celular, mas mais fácil de adivinhar
  e pede limites mais duros. Pode voltar se as pessoas tiverem dificuldade com o link.

## Consequências

- Positivas:
  - O e-mail da conta passa a ser da pessoa, e a conta pode ser recuperada.
  - Vazamento do banco não entrega links válidos.
- Negativas / custos assumidos:
  - O cadastro ganha um passo (abrir o e-mail).
  - Depende da Brevo: se ela cair, ninguém confirma nem recupera a conta até voltar.
  - Com mais de 300 e-mails por dia, é preciso o plano pago.
  - A Brevo passa a tratar o e-mail das pessoas: entra na política de privacidade como operador.

## Notas

- **2026-12-23 (#364, confirmação de e-mail):** detalhes decididos ao implementar.
  - O **cadastro também deixa de revelar** quem tem conta: responde `204` sempre e gasta a cota da rede do
    mesmo jeito. Se o e-mail já tem conta confirmada, nada muda nela e o dono recebe um aviso.
  - Cadastrar de novo um e-mail **ainda não confirmado** troca a senha e o nome: vale o último cadastro.
    Assim, quem usa o e-mail de outra pessoa não deixa a própria senha na conta dela.
  - Confirmar **não abre a sessão**: a pessoa entra com a senha.
  - A tela do link pede **um toque** para confirmar, porque alguns programas de e-mail abrem os links
    sozinhos. O token vai depois do `#`, parte do endereço que o navegador não manda ao servidor.
  - Acima do limite de e-mails, pedir outro link não faz nada, para o último que chegou continuar valendo.
  - Os e-mails de confirmação não levam o nome digitado no cadastro, que poderia virar um recado para um
    desconhecido.
- **2026-12-24 (#365, esqueci a senha):** detalhes decididos ao implementar.
  - Os links que ainda valiam são **marcados como usados** na troca, em vez de apagados: quem abrir o de
    confirmação depois vê "e-mail já confirmado", e não "link inválido".
  - Trocar pelo link **não abre a sessão** e zera as falhas de login do e-mail: quem foi bloqueado por errar
    a senha entra logo com a nova.
- **2026-12-24 (#368, revisão do M11):**
  - As contas que ninguém confirmou em **7 dias** são apagadas, no próximo cadastro que chegar (LGPD: sem
    finalidade, não se guarda).
  - Trocar a senha pela tela Conta também invalida um link de "esqueci a senha" que ainda valia.
  - Risco aceito: pedir a senha de um e-mail com conta leva alguns milissegundos a mais, porque grava o
    token. Medir isso pela internet é difícil, e o limite de pedidos por IP atrapalha quem tentar.
