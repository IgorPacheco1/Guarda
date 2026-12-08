package io.github.igorpacheco1.guarda.importacao;

import org.junit.jupiter.api.Test;

import static io.github.igorpacheco1.guarda.categoria.TipoCategoria.DESPESA;
import static io.github.igorpacheco1.guarda.categoria.TipoCategoria.RECEITA;
import static org.assertj.core.api.Assertions.assertThat;

/** As palavras da descrição que indicam a categoria (#327). Descrições inventadas, no formato dos extratos. */
class PalavrasChaveTests {

    private static String despesa(String descricao) {
        return PalavrasChave.categoria(Textos.chave(descricao), DESPESA).orElse(null);
    }

    private static String receita(String descricao) {
        return PalavrasChave.categoria(Textos.chave(descricao), RECEITA).orElse(null);
    }

    @Test
    void reconheceAsLojasMaisComunsSemDiferenciarMaiusculasNemAcentos() {
        assertThat(despesa("UBER *TRIP SAO PAULO BR")).isEqualTo("Transporte");
        assertThat(despesa("IFOOD *RESTAURANTE EXEMPLO")).isEqualTo("Alimentação fora");
        assertThat(despesa("Compra no débito - FARMÁCIA EXEMPLO")).isEqualTo("Saúde");
        assertThat(despesa("Drogaria Exemplo 123")).isEqualTo("Saúde");
        assertThat(despesa("SUPERMERCADO EXEMPLO LTDA")).isEqualTo("Mercado");
        assertThat(despesa("NETFLIX.COM")).isEqualTo("Assinaturas");
        assertThat(despesa("Spotify P1234ABCD")).isEqualTo("Assinaturas");
        assertThat(despesa("Pagamento de boleto efetuado - CEMIG")).isEqualTo("Contas da casa");
        assertThat(receita("SALÁRIO EMPRESA EXEMPLO")).isEqualTo("Salário");
    }

    @Test
    void soPalavraInteira() {
        assertThat(despesa("Bar do Exemplo")).isEqualTo("Alimentação fora");
        assertThat(despesa("Barbearia Exemplo")).isEqualTo("Cuidados pessoais");
        assertThat(despesa("Timbre Papelaria")).isNull(); // "tim" dentro de outra palavra não conta
    }

    @Test
    void aExpressaoMaisLongaGanha() {
        assertThat(despesa("Uber Eats *Pedido")).isEqualTo("Alimentação fora");
    }

    @Test
    void expressoesQueNaoSaoACategoriaNaoIndicamNada() {
        assertThat(despesa("Mercado Livre - compra")).isNull();
        assertThat(despesa("MERCADO PAGO *LOJA EXEMPLO")).isNull();
    }

    @Test
    void soCategoriasDoMesmoTipo() {
        // Quem dirige e recebe da Uber: é receita, e Transporte é de despesa.
        assertThat(receita("Pix recebido de Uber do Brasil")).isNull();
        assertThat(despesa("Salário adiantado")).isNull();
    }

    @Test
    void semPalavraConhecidaOuSemDescricao() {
        assertThat(despesa("Pix enviado para Maria Exemplo")).isNull();
        assertThat(PalavrasChave.categoria(null, DESPESA)).isEmpty();
    }
}
