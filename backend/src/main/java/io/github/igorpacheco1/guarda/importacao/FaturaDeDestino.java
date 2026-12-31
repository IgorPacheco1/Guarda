package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.cartao.CicloDaFatura;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** O cartão e a fatura que a pessoa escolheu para um arquivo (#410). */
record FaturaDeDestino(UUID cartaoId, CicloDaFatura ciclo, YearMonth fatura) {

    /**
     * O dia em que a parcela conta (ADR-0045: a parcela N cai N-1 meses depois da compra). Alguns bancos
     * repetem o dia da compra em todas as faturas, e outros já põem o dia da parcela. Vale o que combina
     * com a fatura escolhida.
     */
    LocalDate dataDaParcela(LocalDate noArquivo, int parcela) {
        YearMonth daData = ciclo.faturaDaCompra(noArquivo);
        long comoVeio = Math.abs(ChronoUnit.MONTHS.between(daData, fatura));
        long somandoAsParcelas = Math.abs(ChronoUnit.MONTHS.between(daData.plusMonths(parcela - 1L), fatura));
        return somandoAsParcelas < comoVeio ? noArquivo.plusMonths(parcela - 1L) : noArquivo;
    }
}
