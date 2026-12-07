package io.github.igorpacheco1.guarda.relatorio;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.junit.jupiter.api.Test;
import org.openpdf.text.pdf.PdfReader;
import org.openpdf.text.pdf.parser.PdfTextExtractor;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** O desenho do PDF do mês (#270, ADR-0037), sem banco: gera o arquivo e lê o texto de volta. */
class PdfDoMesTests {

    private static final PdfDoMes PDF = new PdfDoMes();
    private static final LocalDateTime GERADO_EM = LocalDateTime.of(2026, 12, 1, 9, 5);

    @Test
    void temOResumoAsCategoriasEOsLancamentosComAcentos() throws IOException {
        DadosDoMes dados = new DadosDoMes(YearMonth.of(2026, 11), GERADO_EM,
                new BigDecimal("4500.00"), new BigDecimal("1642.90"),
                List.of(
                        new DadosDoMes.Categoria("Moradia", TipoCategoria.DESPESA, new BigDecimal("1600.00")),
                        new DadosDoMes.Categoria("Alimentação fora", TipoCategoria.DESPESA, new BigDecimal("42.90")),
                        new DadosDoMes.Categoria("Salário", TipoCategoria.RECEITA, new BigDecimal("4500.00"))),
                List.of(
                        new DadosDoMes.Lancamento(LocalDate.of(2026, 11, 5), "Salário", TipoCategoria.RECEITA,
                                new BigDecimal("4500.00"), null),
                        new DadosDoMes.Lancamento(LocalDate.of(2026, 11, 10), "Moradia", TipoCategoria.DESPESA,
                                new BigDecimal("1600.00"), "Aluguel"),
                        new DadosDoMes.Lancamento(LocalDate.of(2026, 11, 24), "Alimentação fora",
                                TipoCategoria.DESPESA, new BigDecimal("42.90"), "Pão de queijo e café")));

        String texto = texto(PDF.gerar(dados), 1);

        assertThat(texto).contains(
                "Guardá",
                "Resumo de novembro de 2026",
                "Gerado em 01/12/2026 às 09:05",
                "+ R$ 4.500,00",
                "− R$ 1.642,90",
                "R$ 2.857,10",
                "Despesas por categoria",
                "Alimentação fora",
                "97,4%",
                "Receitas por categoria",
                "100,0%",
                "24/11/2026",
                "Pão de queijo e café",
                "− R$ 42,90");
    }

    @Test
    void mesSemLancamentosTemOResumoZeradoEUmaFrase() throws IOException {
        DadosDoMes vazio = new DadosDoMes(YearMonth.of(2026, 2), GERADO_EM,
                new BigDecimal("0.00"), new BigDecimal("0.00"), List.of(), List.of());

        String texto = texto(PDF.gerar(vazio), 1);

        assertThat(texto).contains("Resumo de fevereiro de 2026", "R$ 0,00", "Nenhum lançamento neste mês.");
        assertThat(texto).doesNotContain("Despesas por categoria", "Receitas por categoria");
    }

    @Test
    void saldoNegativoSaiComOSinalDeMenos() throws IOException {
        DadosDoMes negativo = new DadosDoMes(YearMonth.of(2026, 11), GERADO_EM,
                new BigDecimal("100.00"), new BigDecimal("250.50"), List.of(), List.of());

        assertThat(texto(PDF.gerar(negativo), 1)).contains("− R$ 150,50");
    }

    @Test
    void muitosLancamentosPassamParaAProximaPaginaComOCabecalhoDaTabela() throws IOException {
        List<DadosDoMes.Lancamento> lancamentos = new ArrayList<>();
        for (int dia = 1; dia <= 30; dia++) {
            for (int i = 0; i < 3; i++) {
                lancamentos.add(new DadosDoMes.Lancamento(LocalDate.of(2026, 11, dia), "Mercado",
                        TipoCategoria.DESPESA, new BigDecimal("10.00"), "Compra " + dia + "-" + i));
            }
        }
        DadosDoMes cheio = new DadosDoMes(YearMonth.of(2026, 11), GERADO_EM,
                new BigDecimal("0.00"), new BigDecimal("900.00"),
                List.of(new DadosDoMes.Categoria("Mercado", TipoCategoria.DESPESA, new BigDecimal("900.00"))),
                lancamentos);

        byte[] pdf = PDF.gerar(cheio);

        PdfReader leitor = new PdfReader(pdf);
        assertThat(leitor.getNumberOfPages()).isGreaterThan(1);
        assertThat(texto(pdf, 2)).contains("Descrição", "Valor");
    }

    @Test
    void formatosDoTexto() {
        assertThat(PdfDoMes.dinheiro(new BigDecimal("1234567.5"))).isEqualTo("R$ 1.234.567,50");
        assertThat(PdfDoMes.porcentagem(new BigDecimal("1"), new BigDecimal("3"))).isEqualTo("33,3%");
        assertThat(PdfDoMes.porcentagem(new BigDecimal("1"), new BigDecimal("0"))).isEqualTo("0,0%");
    }

    private static String texto(byte[] pdf, int pagina) throws IOException {
        assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
        return new PdfTextExtractor(new PdfReader(pdf)).getTextFromPage(pagina);
    }
}
