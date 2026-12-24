package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.email.ModeloDeEmail.Botao;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ModeloDeEmailTests {

    private static final Botao BOTAO = new Botao("Confirmar meu e-mail", "https://guaraapp.com.br/c?a=1&b=2");

    @Test
    void oTextoPuroTemTudoNaOrdem() {
        Email email = ModeloDeEmail.comBotao("ana@email.com", "Confirme seu e-mail", "Ana",
                List.of("Falta pouco."), BOTAO, List.of("O link vale por 24 horas."));

        assertThat(email.para()).isEqualTo("ana@email.com");
        assertThat(email.assunto()).isEqualTo("Confirme seu e-mail");
        assertThat(email.texto()).isEqualTo("""
                Olá, Ana!

                Falta pouco.

                Confirmar meu e-mail:
                https://guaraapp.com.br/c?a=1&b=2

                O link vale por 24 horas.

                --
                Guardá
                Este e-mail é automático e não recebe respostas.
                """);
    }

    @Test
    void oHtmlTemOBotaoEOEnderecoParaCopiar() {
        String html = ModeloDeEmail.comBotao("ana@email.com", "Confirme seu e-mail", "Ana",
                List.of("Falta pouco."), BOTAO, List.of("O link vale por 24 horas.")).html();

        assertThat(html)
                .contains("<title>Confirme seu e-mail</title>")
                .contains("Olá, Ana!", "Falta pouco.", ">Confirmar meu e-mail</a>", "O link vale por 24 horas.")
                .contains("href=\"https://guaraapp.com.br/c?a=1&amp;b=2\"")
                .contains("break-all\">https://guaraapp.com.br/c?a=1&amp;b=2</span>")
                .doesNotContain("<img", "{");
    }

    @Test
    void oNomeDaPessoaNaoViraHtml() {
        String html = ModeloDeEmail.aviso("ana@email.com", "Aviso", "<a href=\"https://golpe\">Clique</a>",
                List.of("Texto.")).html();

        assertThat(html).doesNotContain("<a ").contains("&lt;a href=&quot;https://golpe&quot;&gt;");
    }

    @Test
    void umNomeIgualAoDeUmaMarcacaoDoModeloFicaComoFoiEscrito() {
        String html = ModeloDeEmail.aviso("ana@email.com", "Aviso", "{rodape}", List.of("Texto.")).html();

        assertThat(html).contains("Olá, {rodape}!");
    }

    @Test
    void semNomeASaudacaoFicaSimples() {
        assertThat(ModeloDeEmail.aviso("ana@email.com", "Aviso", null, List.of("Texto.")).texto())
                .startsWith("Olá!\n\nTexto.\n\n");
        assertThat(ModeloDeEmail.aviso("ana@email.com", "Aviso", " ", List.of("Texto.")).html())
                .contains(">Olá!</p>");
    }

    @Test
    void oEmailNaoMostraOEnderecoNemOConteudoNoLog() {
        Email email = ModeloDeEmail.aviso("ana@email.com", "Aviso", "Ana", List.of("segredo"));

        assertThat(email.toString()).isEqualTo("Email[assunto=Aviso]");
    }
}
