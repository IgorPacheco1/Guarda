package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

/**
 * O leitor de OFX (#273, ADR-0038) com extratos inventados em
 * {@code src/test/resources/importacao/ofx} e com pedaços de OFX escritos aqui.
 */
class LeitorDeOfxTests {

    private final LeitorDeOfx leitor = new LeitorDeOfx();

    @Test
    void leOOfx1EmSgmlComAcentosEmWindows1252() throws IOException {
        ExtratoLido extrato = leitor.ler(arquivo("conta-sgml-1252.ofx"));

        assertThat(extrato.origem()).isEqualTo("OFX do banco 0999");
        assertThat(extrato.tipo()).isEqualTo(ExtratoLido.Tipo.CONTA);
        assertThat(extrato.lancamentos()).extracting(LancamentoLido::data, LancamentoLido::valor,
                        LancamentoLido::tipo, LancamentoLido::descricao)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(LocalDate.of(2026, 11, 3), new BigDecimal("12.50"),
                                TipoCategoria.DESPESA, "PAGAMENTO PADARIA PÃO DOURADO"),
                        org.assertj.core.groups.Tuple.tuple(LocalDate.of(2026, 11, 5), new BigDecimal("4500.00"),
                                TipoCategoria.RECEITA, "SALÁRIO EMPRESA EXEMPLO"),
                        org.assertj.core.groups.Tuple.tuple(LocalDate.of(2026, 11, 20), new BigDecimal("187.35"),
                                TipoCategoria.DESPESA, "MERCADO SÃO JOÃO"));
    }

    @Test
    void aIdentificacaoTemOBancoAContaEOFitid() throws IOException {
        LancamentoLido primeiro = leitor.ler(arquivo("conta-sgml-1252.ofx")).lancamentos().getFirst();

        assertThat(primeiro.identificacao())
                .isEqualTo(new LancamentoLido.Identificacao("ofx", List.of("0999", "12345-6", "20261103001")));
        UUID pessoa = UUID.randomUUID();
        assertThat(primeiro.idExterno(pessoa)).isEqualTo(
                IdExterno.calcular(pessoa, "ofx", "0999", "12345-6", "20261103001"));
    }

    @Test
    void leOOfx2EmXmlDoCartao() throws IOException {
        ExtratoLido extrato = leitor.ler(arquivo("cartao-xml-utf8.ofx"));

        assertThat(extrato.origem()).isEqualTo("OFX");
        assertThat(extrato.tipo()).isEqualTo(ExtratoLido.Tipo.CARTAO);
        assertThat(extrato.lancamentos()).hasSize(2);
        LancamentoLido ifood = extrato.lancamentos().get(0);
        assertThat(ifood.descricao()).isEqualTo("IFOOD *RESTAURANTE & CIA");
        assertThat(ifood.valor()).isEqualByComparingTo("42.90");
        assertThat(ifood.tipo()).isEqualTo(TipoCategoria.DESPESA);
        assertThat(ifood.identificacao().partes()).containsExactly("sem-banco", "9999-0000", "cc-001");
        LancamentoLido estorno = extrato.lancamentos().get(1);
        assertThat(estorno.tipo()).isEqualTo(TipoCategoria.RECEITA);
        assertThat(estorno.descricao()).isEqualTo("Estorno café");
    }

    @Test
    void semFitidOLancamentoFicaSemIdentificacao() {
        LancamentoLido lido = lerUm("<DTPOSTED>20261103<TRNAMT>-5.00<MEMO>Sem id");

        assertThat(lido.identificacao()).isNull();
        assertThat(lido.idExterno(UUID.randomUUID())).isNull();
    }

    @Test
    void semMemoUsaONameESemNenhumFicaSemDescricao() {
        assertThat(lerUm("<DTPOSTED>20261103<TRNAMT>-5.00<NAME>Só o name").descricao()).isEqualTo("Só o name");
        assertThat(lerUm("<DTPOSTED>20261103<TRNAMT>-5.00").descricao()).isNull();
    }

    @Test
    void descricaoLongaECortadaNoTamanhoDaColuna() {
        String longa = "A".repeat(300);

        assertThat(lerUm("<DTPOSTED>20261103<TRNAMT>-5.00<MEMO>" + longa).descricao()).hasSize(255);
    }

    @Test
    void cabecalhoEmMinusculasECrlfTambemFuncionam() {
        String ofx = "ofxheader:100\r\n\r\n<ofx><stmttrn>\r\n<dtposted>20261103\r\n<trnamt>-5.00\r\n<memo>Café\r\n</ofx>";

        LancamentoLido lido = leitor.ler(ofx.getBytes(StandardCharsets.UTF_8)).lancamentos().getFirst();

        assertThat(lido.descricao()).isEqualTo("Café");
        assertThat(lido.valor()).isEqualByComparingTo("5.00");
    }

    @Test
    void recusaArquivoQueNaoEOfx() {
        assertThatThrownBy(() -> leitor.ler("Data;Valor\n03/11/2026;-5,00".getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(ExtratoInvalidoException.class)
                .hasMessageContaining("não é um extrato OFX");
        // Um PDF com a extensão trocada para .ofx.
        assertThatThrownBy(() -> leitor.ler("%PDF-1.4 <OFX>".getBytes(StandardCharsets.US_ASCII)))
                .isInstanceOf(ExtratoInvalidoException.class);
        // Um XML que não é OFX.
        assertThatThrownBy(() -> leitor.ler("<?xml version=\"1.0\"?><nota/>".getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(ExtratoInvalidoException.class);
    }

    @Test
    void recusaExtratoSemLancamentos() {
        assertThatThrownBy(() -> leitor.ler(ofx("")))
                .isInstanceOf(ExtratoInvalidoException.class)
                .hasMessageContaining("não tem lançamentos");
        // Só uma linha de saldo, com valor zero.
        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>20261103<TRNAMT>0.00")))
                .isInstanceOf(ExtratoInvalidoException.class)
                .hasMessageContaining("não tem lançamentos");
    }

    @Test
    void dizQualLancamentoTemProblema() {
        String bom = "<STMTTRN><DTPOSTED>20261103<TRNAMT>-5.00";

        assertThatThrownBy(() -> leitor.ler(ofx(bom + "<STMTTRN><TRNAMT>-5.00")))
                .hasMessageContaining("Lançamento 2: sem data.");
        assertThatThrownBy(() -> leitor.ler(ofx(bom + "<STMTTRN><DTPOSTED>20261103")))
                .hasMessageContaining("Lançamento 2: sem valor.");
        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>20261345<TRNAMT>-5.00")))
                .hasMessageContaining("Lançamento 1: data inválida (20261345).");
        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>ontem<TRNAMT>-5.00")))
                .hasMessageContaining("Lançamento 1: data inválida (ontem).");
        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>20261103<TRNAMT>R$ 5")))
                .hasMessageContaining("Lançamento 1: valor inválido (R$ 5).");
        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>20261103<TRNAMT>-5.001")))
                .hasMessageContaining("Lançamento 1: valor com mais de 2 casas (-5.001).");
    }

    @Test
    void campoEnormeNaoVoltaInteiroNaMensagem() {
        String enorme = "x".repeat(5000);

        assertThatThrownBy(() -> leitor.ler(ofx("<STMTTRN><DTPOSTED>20261103<TRNAMT>" + enorme)))
                .isInstanceOf(ExtratoInvalidoException.class)
                .hasMessageContaining("Lançamento 1: valor inválido (" + "x".repeat(40) + "…).")
                .hasMessageNotContaining("x".repeat(41));
    }

    @Test
    void valorComZerosAMaisNoFimEAceito() {
        assertThat(lerUm("<DTPOSTED>20261103<TRNAMT>-5.5000").valor()).isEqualByComparingTo("5.50");
    }

    @Test
    void semCharsetNoCabecalhoUsaWindows1252QuandoNaoEUtf8() {
        byte[] arquivo = ofx("<STMTTRN><DTPOSTED>20261103<TRNAMT>-5.00<MEMO>Pão", "windows-1252");

        assertThat(leitor.ler(arquivo).lancamentos().getFirst().descricao()).isEqualTo("Pão");
    }

    private LancamentoLido lerUm(String campos) {
        return leitor.ler(ofx("<STMTTRN>" + campos)).lancamentos().getFirst();
    }

    private static byte[] ofx(String lancamentos) {
        return ofx(lancamentos, "UTF-8");
    }

    private static byte[] ofx(String lancamentos, String codificacao) {
        String texto = "OFXHEADER:100\nDATA:OFXSGML\n\n<OFX><BANKTRANLIST>\n" + lancamentos
                + "\n</BANKTRANLIST></OFX>";
        return texto.getBytes(java.nio.charset.Charset.forName(codificacao));
    }

    private static byte[] arquivo(String nome) throws IOException {
        try (InputStream entrada = LeitorDeOfxTests.class.getResourceAsStream("/importacao/ofx/" + nome)) {
            assertThat(entrada).as(nome).isNotNull();
            return entrada.readAllBytes();
        }
    }

    @Test
    void arquivoMontadoParaTravarALeituraNaoTrava() {
        // Tags abertas sem fechar, repetidas até perto dos 2 MB: com expressões regulares sobre o
        // arquivo inteiro, a leitura demoraria muito mais que o tamanho do arquivo (ReDoS).
        for (String repetido : new String[]{"<BANKACCTFROM>", "<STMTTRN>", "<STMTTRN><DTPOSTED>2"}) {
            byte[] arquivo = ("OFXHEADER:100\n<OFX>" + repetido.repeat(100_000)).getBytes(StandardCharsets.US_ASCII);

            assertTimeoutPreemptively(Duration.ofSeconds(2), () -> {
                try {
                    leitor.ler(arquivo);
                } catch (ExtratoInvalidoException esperado) {
                    // o arquivo é inválido mesmo; o que importa é responder rápido
                }
            });
        }
    }
}
