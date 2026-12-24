package io.github.igorpacheco1.guarda.robos;

import java.util.Optional;

/**
 * Confere se quem manda um formulário público é uma pessoa (ADR-0044, #366). Usada no cadastro e no
 * "esqueci a senha", os dois que mandam e-mail para o endereço digitado.
 */
public interface VerificacaoDeRobos {

    /** Cabeçalho em que o app manda a prova que o widget entregou. */
    String CABECALHO = "X-Turnstile-Token";

    /** A chave pública que o app usa para desenhar o widget. Vazio: a verificação está desligada. */
    Optional<String> chaveDoSite();

    /**
     * Só volta se a prova vale. Cada prova vale uma vez.
     *
     * @param prova o que veio em {@value #CABECALHO}, ou {@code null}
     * @throws VerificacaoRecusadaException      400, prova ausente, inválida, vencida ou já usada
     * @throws VerificacaoIndisponivelException  503, não deu para conferir
     */
    void exigirPessoa(String prova);
}
