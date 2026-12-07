package io.github.igorpacheco1.guarda.relatorio;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

/**
 * Tudo o que vai no PDF do mês (#270), já calculado pelo service. O {@link PdfDoMes} só desenha:
 * assim dá para testar o desenho sem banco, e o cálculo sem abrir o PDF.
 */
record DadosDoMes(
        YearMonth mes,
        LocalDateTime geradoEm,
        BigDecimal receitas,
        BigDecimal despesas,
        List<Categoria> categorias,
        List<Lancamento> lancamentos) {

    BigDecimal saldo() {
        return receitas.subtract(despesas);
    }

    /** O total de uma categoria no mês. */
    record Categoria(String nome, TipoCategoria tipo, BigDecimal total) {
    }

    /** Um lançamento do mês, com o nome da categoria. */
    record Lancamento(LocalDate data, String categoria, TipoCategoria tipo, BigDecimal valor, String descricao) {
    }
}
