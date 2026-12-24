package io.github.igorpacheco1.guarda;

import io.github.igorpacheco1.guarda.email.Email;
import io.github.igorpacheco1.guarda.email.EnviadorFalso;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Só nos testes: abre o último e-mail que a pessoa recebeu e pega o token do link, como ela faria. */
public final class LinkDoEmail {

    private static final Pattern LINK_DE_CONFIRMACAO = Pattern.compile("/confirmar-email#([A-Za-z0-9_-]+)");

    private LinkDoEmail() {
    }

    /** O token do último e-mail mandado para este endereço, que precisa ser o de confirmação. */
    public static String tokenDeConfirmacao(EnviadorFalso caixa, String email) {
        List<Email> recebidos = caixa.enviadosPara(email);
        if (recebidos.isEmpty()) {
            throw new AssertionError("Nenhum e-mail para " + email);
        }
        Matcher link = LINK_DE_CONFIRMACAO.matcher(recebidos.getLast().texto());
        if (!link.find()) {
            throw new AssertionError("O último e-mail para " + email + " não tem o link de confirmação");
        }
        return link.group(1);
    }
}
