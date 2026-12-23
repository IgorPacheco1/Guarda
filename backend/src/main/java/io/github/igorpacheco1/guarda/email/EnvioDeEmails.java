package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.limites.LimiteDeEmails;
import lombok.extern.slf4j.Slf4j;

import java.util.Locale;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;

/**
 * Por onde o app manda e-mails (ADR-0043). Nunca lança erro para quem chama: um e-mail que não saiu não
 * derruba o cadastro nem o pedido de senha nova, e a pessoa pode pedir outro.
 *
 * <ul>
 *   <li><b>Limite por endereço</b> (ADR-0035): passou do máximo, o e-mail é descartado em silêncio.
 *       Quem chama não fica sabendo de propósito, para a resposta ser sempre a mesma e ninguém
 *       descobrir por ela se um e-mail tem conta.</li>
 *   <li><b>Em segundo plano</b> na produção: a resposta não espera a Brevo. Além de mais rápida, ela
 *       demora o mesmo tenha o e-mail conta ou não.</li>
 * </ul>
 *
 * <p>Chamar depois que os dados estiverem gravados, fora da transação: senão, a pessoa poderia receber
 * um link que ainda não existe no banco.
 */
@Slf4j
public class EnvioDeEmails {

    private final EnviadorDeEmail enviador;
    private final LimiteDeEmails limite;
    private final Executor executor;

    EnvioDeEmails(EnviadorDeEmail enviador, LimiteDeEmails limite, Executor executor) {
        this.enviador = enviador;
        this.limite = limite;
        this.executor = executor;
    }

    /**
     * Se um e-mail para este endereço sairia agora ou seria descartado pelo limite. Para conferir antes
     * de criar um link novo, que invalidaria o anterior.
     */
    public boolean aceita(String para) {
        return limite.esperaSeCheio(chave(para)).isEmpty();
    }

    public void enviar(Email email) {
        if (limite.contar(chave(email.para())).isPresent()) {
            log.warn("E-mail \"{}\" descartado: muitos para o mesmo endereço.", email.assunto());
            return;
        }
        try {
            executor.execute(() -> entregar(email));
        } catch (RejectedExecutionException ex) {
            log.error("E-mail \"{}\" não enviado: a API está parando.", email.assunto());
        }
    }

    private static String chave(String endereco) {
        return endereco.toLowerCase(Locale.ROOT);
    }

    private void entregar(Email email) {
        try {
            enviador.enviar(email);
        } catch (FalhaNoEnvioException ex) {
            log.error("E-mail \"{}\" não enviado: {}.", email.assunto(), ex.getMessage());
        } catch (RuntimeException ex) {
            // Só o tipo do erro: a mensagem poderia trazer parte do e-mail.
            log.error("E-mail \"{}\" não enviado: {}.", email.assunto(), ex.getClass().getSimpleName());
        }
    }
}
