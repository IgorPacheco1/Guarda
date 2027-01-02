package io.github.igorpacheco1.guarda.orcamento;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code orcamento_limite} (V17, ADR-0046): "a partir deste mês, o limite desta
 * categoria é este".
 *
 * <p>Só para ler. Quem grava é o {@link OrcamentoLimiteRepository#definir}, em SQL, para mudar o limite
 * duas vezes ao mesmo tempo não dar erro.
 */
@Entity
@Table(name = "orcamento_limite")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class OrcamentoLimite {

    @Id
    private UUID id;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(name = "categoria_id", nullable = false, updatable = false)
    private UUID categoriaId;

    /** O primeiro mês em que vale, sempre no dia 1. */
    @Column(name = "mes_inicio", nullable = false, updatable = false)
    private LocalDate mesInicio;

    /** {@code null}: sem limite a partir deste mês. */
    @Column(precision = 19, scale = 2)
    private BigDecimal valor;
}
