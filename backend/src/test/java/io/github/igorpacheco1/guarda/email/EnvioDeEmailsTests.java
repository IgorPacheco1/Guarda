package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.limites.LimiteDeEmails;
import io.github.igorpacheco1.guarda.limites.LimitesProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.RejectedExecutionException;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
class EnvioDeEmailsTests {

    private static final int MAX_POR_ENDERECO = 2;

    private final EnviadorFalso caixa = new EnviadorFalso();

    @Test
    void entregaOEmail() {
        envio(caixa).enviar(para("ana@email.com"));

        assertThat(caixa.enviadosPara("ana@email.com")).containsExactly(para("ana@email.com"));
    }

    @Test
    void acimaDoLimiteDescartaSoDaqueleEndereco() {
        EnvioDeEmails envio = envio(caixa);

        envio.enviar(para("ana@email.com"));
        envio.enviar(para("ANA@email.com"));
        envio.enviar(para("ana@email.com"));
        envio.enviar(para("bia@email.com"));

        assertThat(caixa.enviadosPara("ana@email.com")).hasSize(MAX_POR_ENDERECO);
        assertThat(caixa.enviadosPara("bia@email.com")).hasSize(1);
    }

    @Test
    void avisaAntesSeOLimiteDoEnderecoJaAcabou() {
        EnvioDeEmails envio = envio(caixa);
        assertThat(envio.aceita("ana@email.com")).isTrue();
        while (envio.aceita("ana@email.com")) {
            envio.enviar(para("ana@email.com"));
        }

        int entregues = caixa.enviadosPara("ana@email.com").size();
        envio.enviar(para("ANA@email.com"));

        assertThat(caixa.enviadosPara("ana@email.com")).hasSize(entregues);
        assertThat(envio.aceita("bia@email.com")).isTrue();
    }

    @Test
    void aFalhaNaoChegaEmQuemChamouEOLogNaoTemDadoDaPessoa(CapturedOutput saida) {
        envio(email -> {
            throw new FalhaNoEnvioException("a Brevo respondeu 500");
        }).enviar(para("ana@email.com"));

        assertThat(saida).contains("E-mail \"Assunto\" não enviado: a Brevo respondeu 500.")
                .doesNotContain("ana@email.com", "link-secreto");
    }

    @Test
    void umErroInesperadoTambemNao(CapturedOutput saida) {
        envio(email -> {
            throw new IllegalArgumentException("erro com link-secreto");
        }).enviar(para("ana@email.com"));

        assertThat(saida).contains("não enviado: IllegalArgumentException.").doesNotContain("link-secreto");
    }

    @Test
    void naProducaoOEnvioFicaParaOutraThread() {
        List<Runnable> tarefas = new ArrayList<>();
        new EnvioDeEmails(caixa, limite(), tarefas::add).enviar(para("ana@email.com"));

        assertThat(caixa.enviadosPara("ana@email.com")).isEmpty();
        tarefas.getFirst().run();
        assertThat(caixa.enviadosPara("ana@email.com")).hasSize(1);
    }

    @Test
    void comAApiParandoNaoDaErro(CapturedOutput saida) {
        new EnvioDeEmails(caixa, limite(), tarefa -> {
            throw new RejectedExecutionException();
        }).enviar(para("ana@email.com"));

        assertThat(saida).contains("a API está parando");
    }

    @Test
    void oEnviadorFalsoGuardaSoOsUltimosEPodeSerEsvaziado() {
        for (int i = 0; i < 51; i++) {
            caixa.enviar(new Email("ana@email.com", "Assunto " + i, "texto", "html"));
        }

        assertThat(caixa.enviadosPara("ana@email.com")).hasSize(50)
                .first().extracting(Email::assunto).isEqualTo("Assunto 1");
        caixa.limpar();
        assertThat(caixa.enviadosPara("ana@email.com")).isEmpty();
    }

    private static EnvioDeEmails envio(EnviadorDeEmail enviador) {
        return new EnvioDeEmails(enviador, limite(), Runnable::run);
    }

    private static LimiteDeEmails limite() {
        Duration hora = Duration.ofHours(1);
        return new LimiteDeEmails(new LimitesProperties(120, Duration.ofMinutes(1), 3, hora, 10, hora, 30, hora,
                MAX_POR_ENDERECO, hora, 10, hora), Clock.systemUTC());
    }

    private static Email para(String endereco) {
        return new Email(endereco, "Assunto", "link-secreto", "<p>link-secreto</p>");
    }
}
