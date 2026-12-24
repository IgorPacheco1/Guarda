package io.github.igorpacheco1.guarda.email;

import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.List;

/**
 * Não envia nada: guarda os últimos e-mails na memória e mostra o texto no log, para dar para abrir o
 * link no desenvolvimento e conferir nos testes. Nunca é usado na produção, onde o log não pode ter o
 * conteúdo de um e-mail.
 */
@Slf4j
public class EnviadorFalso implements EnviadorDeEmail {

    private static final int MAX_GUARDADOS = 50;

    private final List<Email> enviados = new ArrayList<>();

    @Override
    public synchronized void enviar(Email email) {
        if (enviados.size() == MAX_GUARDADOS) {
            enviados.removeFirst();
        }
        enviados.add(email);
        log.info("E-mail de mentira para {}: {}\n{}", email.para(), email.assunto(), email.texto());
    }

    /** Os e-mails enviados para este endereço, do mais antigo para o mais novo. */
    public synchronized List<Email> enviadosPara(String endereco) {
        return enviados.stream().filter(email -> email.para().equalsIgnoreCase(endereco)).toList();
    }

    /** Esquece tudo. Usado pelos testes, para cada um começar do zero. */
    public synchronized void limpar() {
        enviados.clear();
    }
}
