package io.github.igorpacheco1.guarda.orcamento;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Uma linha da consulta {@link OrcamentoLimiteRepository#emVigor}: a categoria e o limite que vale num
 * mês. O Spring Data preenche cada método com a coluna de mesmo nome do SQL.
 */
public interface LimiteEmVigor {

    /** O id da categoria. */
    UUID getId();

    String getNome();

    String getIcone();

    String getCor();

    BigDecimal getLimite();
}
