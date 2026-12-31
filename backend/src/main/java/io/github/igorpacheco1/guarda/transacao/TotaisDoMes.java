package io.github.igorpacheco1.guarda.transacao;

/**
 * Uma linha da consulta {@link TransacaoRepository#somarPorMes}: os mesmos totais do período, mas de
 * um mês só (#398). Só vêm os meses com lançamento; os outros o service completa com zero.
 */
public interface TotaisDoMes extends TotaisDoPeriodo {

    /** O mês no formato AAAA-MM, como {@code "2026-11"}. */
    String getMes();
}
