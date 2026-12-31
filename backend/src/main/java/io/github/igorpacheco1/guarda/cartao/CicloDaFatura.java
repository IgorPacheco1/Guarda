package io.github.igorpacheco1.guarda.cartao;

import java.time.LocalDate;
import java.time.YearMonth;

/**
 * Quando cada fatura fecha e vence, a partir dos dois dias do cartão (ADR-0045).
 *
 * <p>Sem Spring e sem banco, para as regras de data serem testadas sozinhas. A fatura é identificada
 * pelo mês do <b>vencimento</b>. Num mês que não tem o dia (31 em abril, 30 em fevereiro), vale o
 * último dia do mês.
 */
public record CicloDaFatura(int diaFechamento, int diaVencimento) {

    /** O dia em que a fatura do mês vence. */
    public LocalDate vencimento(YearMonth fatura) {
        return noMes(fatura, diaVencimento);
    }

    /**
     * O dia em que a fatura do mês fecha: no próprio mês, quando o fechamento vem antes do
     * vencimento (fecha 10, vence 17), ou no mês anterior (fecha 28, vence 5).
     */
    public LocalDate fechamento(YearMonth fatura) {
        return noMes(diaFechamento < diaVencimento ? fatura : fatura.minusMonths(1), diaFechamento);
    }

    /**
     * A fatura em que entra uma compra feita em {@code data}: a primeira que ainda vai fechar. A
     * compra feita no próprio dia do fechamento já vai para a próxima.
     */
    public YearMonth faturaDaCompra(LocalDate data) {
        YearMonth mes = YearMonth.from(data);
        YearMonth mesDoFechamento = data.isBefore(noMes(mes, diaFechamento)) ? mes : mes.plusMonths(1);
        return diaFechamento < diaVencimento ? mesDoFechamento : mesDoFechamento.plusMonths(1);
    }

    private static LocalDate noMes(YearMonth mes, int dia) {
        return mes.atDay(Math.min(dia, mes.lengthOfMonth()));
    }
}
