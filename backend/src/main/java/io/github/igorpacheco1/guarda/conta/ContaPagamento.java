package io.github.igorpacheco1.guarda.conta;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UuidGenerator;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code conta_pagamento} (V12, #301, ADR-0039): um vencimento de uma conta
 * que foi pago (ou recebido) e o lançamento que ele gerou.
 *
 * <p>Guarda só os ids da conta e do lançamento, sem carregar as entidades: quem precisa delas busca
 * pelo id. Não muda depois de criado: desfazer o pagamento apaga a linha (e o lançamento).
 */
@Entity
@Table(name = "conta_pagamento")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ContaPagamento {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.RANDOM)
    private UUID id;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(name = "conta_id", nullable = false, updatable = false)
    private UUID contaId;

    /** O vencimento pago, como a regra calcula. A data em que foi pago fica no lançamento. */
    @Column(nullable = false, updatable = false)
    private LocalDate vencimento;

    @Column(name = "transacao_id", nullable = false, updatable = false)
    private UUID transacaoId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    public ContaPagamento(UUID usuarioId, UUID contaId, LocalDate vencimento, UUID transacaoId) {
        this.usuarioId = usuarioId;
        this.contaId = contaId;
        this.vencimento = vencimento;
        this.transacaoId = transacaoId;
        this.criadoEm = Instant.now();
    }
}
