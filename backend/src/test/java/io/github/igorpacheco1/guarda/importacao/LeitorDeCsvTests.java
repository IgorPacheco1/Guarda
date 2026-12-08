package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

/**
 * O leitor de CSV (#274, ADR-0038) com extratos inventados em
 * {@code src/test/resources/importacao/csv} e com pedaços de CSV escritos aqui.
 */
class LeitorDeCsvTests {

    private static final ColunasIndicadas DATA_HISTORICO_VALOR = new ColunasIndicadas(0, 1, 2, true);

    private final LeitorDeCsv leitor = new LeitorDeCsv();

    @Test
    void reconheceAContaDoNubankPeloCabecalho() throws IOException {
        ExtratoLido extrato = leitor.ler(arquivo("nubank-conta.csv"), null);

        assertThat(extrato.origem()).isEqualTo("Nubank, conta");
        assertThat(extrato.lancamentos())
                .extracting(LancamentoLido::data, LancamentoLido::valor, LancamentoLido::tipo, LancamentoLido::descricao)
                .containsExactly(
                        tuple(LocalDate.of(2026, 11, 3), new BigDecimal("12.50"), TipoCategoria.DESPESA,
                                "Compra no débito - Padaria Pão Dourado"),
                        tuple(LocalDate.of(2026, 11, 5), new BigDecimal("4500.00"), TipoCategoria.RECEITA,
                                "Transferência recebida pelo Pix - EMPRESA EXEMPLO LTDA"),
                        tuple(LocalDate.of(2026, 11, 20), new BigDecimal("187.35"), TipoCategoria.DESPESA,
                                "Pagamento de boleto efetuado - Mercado, São João"));
    }

    @Test
    void naContaDoNubankOIdentificadorVaiParaOIdExterno() throws IOException {
        LancamentoLido primeiro = leitor.ler(arquivo("nubank-conta.csv"), null).lancamentos().getFirst();

        assertThat(primeiro.identificacao()).isEqualTo(new LancamentoLido.Identificacao(
                "nubank-conta", List.of("6a0e1b2c-0000-4000-8000-000000000001")));
    }

    @Test
    void reconheceAFaturaDoNubankComOSinalAoContrario() throws IOException {
        ExtratoLido extrato = leitor.ler(arquivo("nubank-cartao.csv"), null);

        assertThat(extrato.origem()).isEqualTo("Nubank, cartão");
        assertThat(extrato.lancamentos())
                .extracting(LancamentoLido::data, LancamentoLido::valor, LancamentoLido::tipo, LancamentoLido::identificacao)
                .containsExactly(
                        tuple(LocalDate.of(2026, 11, 10), new BigDecimal("42.90"), TipoCategoria.DESPESA, null),
                        tuple(LocalDate.of(2026, 11, 12), new BigDecimal("18.40"), TipoCategoria.DESPESA, null),
                        tuple(LocalDate.of(2026, 11, 15), new BigDecimal("500.00"), TipoCategoria.RECEITA, null));
    }

    @Test
    void cabecalhoComparadoSemAcentoSemMaiusculaEComPontoEVirgula() {
        String csv = "DATA;VALOR;IDENTIFICADOR;DESCRICAO\n03/11/2026;-5,00;abc;Pão\n";

        ExtratoLido extrato = leitor.ler(csv.getBytes(StandardCharsets.UTF_8), null);

        assertThat(extrato.origem()).isEqualTo("Nubank, conta");
        assertThat(extrato.lancamentos().getFirst().valor()).isEqualByComparingTo("5.00");
    }

    @Test
    void csvDesconhecidoSemColunasDevolveAsPrimeirasLinhas() throws IOException {
        assertThatThrownBy(() -> leitor.ler(arquivo("outro-banco-1252.csv"), null))
                .isInstanceOfSatisfying(CsvNaoReconhecidoException.class, erro -> {
                    assertThat(erro.getStatusCode().value()).isEqualTo(422);
                    assertThat(erro.getPrimeirasLinhas()).first().isEqualTo(List.of("Data", "Histórico", "Valor"));
                    assertThat(erro.getPrimeirasLinhas()).hasSize(4);
                    assertThat(erro.getPrimeirasLinhas().get(3)).containsExactly("22/11/2026", "CAFÉ; PÃO", "-8,00");
                });
    }

    @Test
    void aAmostraDoCsvDesconhecidoTemColunasECelulasLimitadas() {
        String linhaLarga = String.join(";", java.util.Collections.nCopies(100, "c".repeat(500)));
        byte[] csv = ("Cabecalho;Qualquer\n" + linhaLarga + "\n").getBytes(StandardCharsets.UTF_8);

        assertThatThrownBy(() -> leitor.ler(csv, null))
                .isInstanceOfSatisfying(CsvNaoReconhecidoException.class, erro -> {
                    List<String> larga = erro.getPrimeirasLinhas().get(1);
                    assertThat(larga).hasSize(LeitorDeCsv.COLUNAS_DE_AMOSTRA);
                    assertThat(larga).allSatisfy(celula -> assertThat(celula)
                            .isEqualTo("c".repeat(LeitorDeCsv.TAMANHO_DA_CELULA_DE_AMOSTRA) + "…"));
                });
    }

    @Test
    void csvDesconhecidoComColunasIndicadasEmWindows1252() throws IOException {
        ExtratoLido extrato = leitor.ler(arquivo("outro-banco-1252.csv"), DATA_HISTORICO_VALOR);

        assertThat(extrato.origem()).isEqualTo("CSV");
        assertThat(extrato.lancamentos())
                .extracting(LancamentoLido::valor, LancamentoLido::tipo, LancamentoLido::descricao)
                .containsExactly(
                        tuple(new BigDecimal("12.50"), TipoCategoria.DESPESA, "PADARIA CENTRAL"),
                        tuple(new BigDecimal("4500.00"), TipoCategoria.RECEITA, "SALÁRIO"),
                        tuple(new BigDecimal("8.00"), TipoCategoria.DESPESA, "CAFÉ; PÃO"));
    }

    @Test
    void comDespesaPositivaOSinalInverte() {
        String csv = "2026-11-10,Compra,42.90\n2026-11-11,Estorno,-10.00\n";

        List<LancamentoLido> lidos = leitor.ler(csv.getBytes(StandardCharsets.UTF_8),
                new ColunasIndicadas(0, 1, 2, false)).lancamentos();

        assertThat(lidos).extracting(LancamentoLido::tipo)
                .containsExactly(TipoCategoria.DESPESA, TipoCategoria.RECEITA);
    }

    @Test
    void semCabecalhoAPrimeiraLinhaTambemEntra() {
        String csv = "03/11/2026;Padaria;-5,00\n04/11/2026;Feira;-7,00\n";

        assertThat(leitor.ler(csv.getBytes(StandardCharsets.UTF_8), DATA_HISTORICO_VALOR).lancamentos()).hasSize(2);
    }

    @Test
    void valoresComoOsBancosEscrevem() {
        assertThat(LeitorDeCsv.valor("-12.50", 1)).isEqualByComparingTo("-12.50");
        assertThat(LeitorDeCsv.valor("-12,50", 1)).isEqualByComparingTo("-12.50");
        assertThat(LeitorDeCsv.valor("1.234,56", 1)).isEqualByComparingTo("1234.56");
        assertThat(LeitorDeCsv.valor("1,234.56", 1)).isEqualByComparingTo("1234.56");
        assertThat(LeitorDeCsv.valor("R$ 1.234,56", 1)).isEqualByComparingTo("1234.56");
        assertThat(LeitorDeCsv.valor("(12,50)", 1)).isEqualByComparingTo("-12.50");
        assertThat(LeitorDeCsv.valor("+7", 1)).isEqualByComparingTo("7.00");
        assertThat(LeitorDeCsv.valor("5,500", 1)).isEqualByComparingTo("5.50");
    }

    @Test
    void valorInvalidoDizALinha() {
        assertThatThrownBy(() -> LeitorDeCsv.valor("doze", 3))
                .hasMessageContaining("Linha 3: valor inválido (doze).");
        assertThatThrownBy(() -> LeitorDeCsv.valor("1,234", 4))
                .hasMessageContaining("Linha 4: valor com mais de 2 casas (1,234).");
    }

    @Test
    void erroDeDataOuDeColunasDizALinhaDoArquivo() {
        String dataRuim = "Data,Valor,Identificador,Descrição\n03/11/2026,-1.00,a,x\n31/02/2026,-1.00,b,y\n";
        String faltaColuna = "Data,Valor,Identificador,Descrição\n03/11/2026,-1.00\n";

        assertThatThrownBy(() -> leitor.ler(dataRuim.getBytes(StandardCharsets.UTF_8), null))
                .hasMessageContaining("Linha 3: data inválida (31/02/2026).");
        assertThatThrownBy(() -> leitor.ler(faltaColuna.getBytes(StandardCharsets.UTF_8), null))
                .hasMessageContaining("Linha 2: faltam colunas (esperava 4, veio 2).");
    }

    @Test
    void quebraDeLinhaDentroDeAspasNaoConfundeONumeroDaLinha() {
        String csv = "Data;Histórico;Valor\n01/11/2026;\"duas\nlinhas\";-1,00\n02/11/2026;ok;xx\n";

        assertThatThrownBy(() -> leitor.ler(csv.getBytes(StandardCharsets.UTF_8), DATA_HISTORICO_VALOR))
                .hasMessageContaining("Linha 4: valor inválido (xx).");
    }

    @Test
    void ignoraLinhasDeValorZeroERecusaExtratoSemLancamentos() {
        String soZero = "Data,Valor,Identificador,Descrição\n03/11/2026,0.00,a,Saldo\n";

        assertThatThrownBy(() -> leitor.ler(soZero.getBytes(StandardCharsets.UTF_8), null))
                .isInstanceOf(ExtratoInvalidoException.class)
                .hasMessageContaining("não tem lançamentos");
        assertThatThrownBy(() -> leitor.ler("date,title,amount\n".getBytes(StandardCharsets.UTF_8), null))
                .hasMessageContaining("não tem lançamentos");
    }

    @Test
    void recusaArquivoVazioOuBinario() {
        assertThatThrownBy(() -> leitor.ler("\n\n".getBytes(StandardCharsets.UTF_8), null))
                .hasMessageContaining("O arquivo está vazio.");
        assertThatThrownBy(() -> leitor.ler(new byte[]{'P', 'K', 3, 4, 0, 0}, null))
                .hasMessageContaining("não é um CSV");
    }

    @Test
    void colunasIndicadasPrecisamSerValidasEDiferentes() {
        assertThatThrownBy(() -> new ColunasIndicadas(-1, 1, 2, true)).isInstanceOf(ExtratoInvalidoException.class);
        assertThatThrownBy(() -> new ColunasIndicadas(0, 0, 2, true)).isInstanceOf(ExtratoInvalidoException.class);
        assertThatThrownBy(() -> new ColunasIndicadas(0, 1, 0, true)).isInstanceOf(ExtratoInvalidoException.class);
        assertThatThrownBy(() -> new ColunasIndicadas(0, 1, 1, true)).isInstanceOf(ExtratoInvalidoException.class);
    }

    @Test
    void separadorTabTambemFunciona() {
        String csv = "03/11/2026\tPadaria\t-5,00\n";

        assertThat(leitor.ler(csv.getBytes(StandardCharsets.UTF_8), DATA_HISTORICO_VALOR).lancamentos()).hasSize(1);
    }

    private static byte[] arquivo(String nome) throws IOException {
        try (InputStream entrada = LeitorDeCsvTests.class.getResourceAsStream("/importacao/csv/" + nome)) {
            assertThat(entrada).as(nome).isNotNull();
            return entrada.readAllBytes();
        }
    }
}
