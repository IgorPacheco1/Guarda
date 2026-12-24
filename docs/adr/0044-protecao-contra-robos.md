# ADR-0044: Proteção contra robôs com o Cloudflare Turnstile

- **Status:** Aceita
- **Data:** 2026-12-17

## Contexto

Com o app no ar (ADR-0042), o cadastro e o "esqueci a senha" passam a mandar e-mails (ADR-0043). Um
robô que cria contas ou pede trocas de senha em massa gasta o limite diário de e-mails, suja o banco e
pode usar o Guardá para mandar e-mails a terceiros. Os limites por IP (ADR-0035) ajudam, mas um robô
com muitos endereços passa por eles. A proteção contra robôs é um dos itens do bloco de segurança da
Produção (seção do M7 no roadmap). Planejamento na #355.

## Decisão

1. **Cloudflare Turnstile** no **cadastro** e no **"esqueci a senha"** (os dois que mandam e-mail).
   O login já tem o limite de tentativas (ADR-0022) e fica sem.
2. O widget roda no modo que, na maioria das vezes, **não pede nada** à pessoa. Quando pede, tem texto
   alternativo e funciona pelo teclado e pelo leitor de tela.
3. O app manda o token do Turnstile junto com o pedido; o **backend confere** o token no serviço do
   Cloudflare antes de cadastrar ou enviar o e-mail. Sem token válido: `400`, sem detalhes do motivo.
   A chave secreta chega por variável de ambiente.
4. No dev, nos testes e na demonstração (ADR-0030), o Turnstile usa as **chaves de teste** oficiais,
   que sempre passam, e nenhum serviço externo é chamado nos testes automáticos.
5. A CSP do Caddy (ADR-0042) libera só o endereço que o Turnstile usa.
6. O Cloudflare entra na política de privacidade (já é operador pelo ADR-0042).

## Alternativas consideradas

- **reCAPTCHA (Google):** mais conhecido, mas manda mais dados para um terceiro novo e costuma pedir
  imagens à pessoa.
- **hCaptcha:** parecido, também mais um provedor.
- **Só os limites por IP:** não seguram robôs com muitos endereços.
- **Pergunta própria ("quanto é 2 + 3") ou campo escondido (honeypot):** fáceis de contornar por um
  robô feito para o site.

## Consequências

- Positivas:
  - Grátis e no mesmo provedor do domínio, sem conta nova.
  - Para a maioria das pessoas, nenhum passo a mais.
- Negativas / custos assumidos:
  - Um script de fora roda nas telas de cadastro e de troca de senha.
  - Se o serviço do Turnstile cair, cadastrar e pedir troca de senha param até ele voltar (o login
    continua funcionando).

## Notas

- **2026-12-24 (#366):** detalhes decididos ao implementar.
  - No **dev e nos testes**, a verificação fica **desligada**, e não com as chaves de teste: assim o cadastro
    funciona sem internet. As chaves de teste entram no guia de testar a produção no computador, que usa o
    serviço de verdade. Muda o item 4.
  - A chave pública vem da API (`GET /auth/verificacao`), e não do build do app: a mesma imagem serve para o
    teste e para a produção, e trocar as chaves não exige uma versão nova.
  - A prova vai no cabeçalho `X-Turnstile-Token` e só é conferida depois da validação dos campos, porque
    cada uma vale uma vez.
  - Prova ruim: `400`. Turnstile fora do ar ou chave nossa errada: `503`, com o motivo no log. Nos dois
    casos o pedido **não segue**.
  - O IP da pessoa, opcional nessa conferência, não é enviado pela API.
