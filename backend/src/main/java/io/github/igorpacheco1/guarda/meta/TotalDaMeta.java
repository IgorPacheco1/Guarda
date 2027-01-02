package io.github.igorpacheco1.guarda.meta;

import java.math.BigDecimal;
import java.util.UUID;

/** Uma linha da consulta {@link MetaMovimentoRepository#somarPorMeta}: quanto há guardado numa meta. */
public interface TotalDaMeta {

    /** O id da meta. */
    UUID getId();

    BigDecimal getTotal();
}
