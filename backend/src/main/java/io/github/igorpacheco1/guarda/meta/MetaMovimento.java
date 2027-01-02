package io.github.igorpacheco1.guarda.meta;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code meta_movimento} (V18, #442, ADR-0047): uma vez que a pessoa guardou ou
 * retirou. Um movimento não é editado: desfazer apaga.
 *
 * <p>Só para ler e apagar. Quem grava é o {@link MetaMovimentoRepository#inserirSeNaoExistir}, em SQL, para
 * um reenvio não guardar duas vezes.
 */
@Entity
@Table(name = "meta_movimento")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MetaMovimento {

    /** Vem do aparelho. */
    @Id
    private UUID id;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(name = "meta_id", nullable = false, updatable = false)
    private UUID metaId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10, updatable = false)
    private TipoDeMovimento tipo;

    /** Sempre positivo: quem diz se entrou ou saiu é o tipo. */
    @Column(nullable = false, precision = 19, scale = 2, updatable = false)
    private BigDecimal valor;

    @Column(nullable = false, updatable = false)
    private LocalDate data;
}
