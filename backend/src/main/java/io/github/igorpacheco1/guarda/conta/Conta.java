package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code conta} (V12, #301, ADR-0039): uma conta a pagar ou a receber.
 *
 * <p>Como o lançamento, não tem {@code tipo}: pagar ou receber vem da categoria. Os vencimentos não
 * ficam aqui: saem da regra ({@link #primeiroVencimento}, {@link #repeticao} e
 * {@link #totalDeVencimentos()}). Só os pagamentos são gravados, em {@link ContaPagamento}.
 *
 * <p>Sem setters: tudo que muda passa por {@link #atualizar}, que também atualiza
 * {@code atualizadoEm}. As regras de valor (positivo, parcelas só na parcelada, meses só na de todo
 * mês) são conferidas pelo service e, de novo, pelo banco.
 */
@Entity
@Table(name = "conta")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED) // o Hibernate precisa; o resto do código usa o construtor abaixo
public class Conta {

    /** UUID v4 gerado pela aplicação ao salvar (ADR-0006). */
    @Id
    @UuidGenerator(style = UuidGenerator.Style.RANDOM)
    private UUID id;

    /** Dona da conta. Só o id, sem carregar o usuário. */
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    /** LAZY: a categoria só é lida quando alguém usa (o tipo da conta vem dela). */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "categoria_id", nullable = false)
    private Categoria categoria;

    @Column(nullable = false, length = 255)
    private String descricao;

    /** O valor previsto, sempre positivo, com 2 casas (ADR-0007). */
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal valor;

    @Column(name = "primeiro_vencimento", nullable = false)
    private LocalDate primeiroVencimento;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Repeticao repeticao;

    /** Só na parcelada; {@code null} nas outras. */
    private Integer parcelas;

    /** Só na de todo mês com data para acabar (V14, #400); {@code null} na sem fim e nas outras. */
    private Integer meses;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    public Conta(UUID usuarioId, Categoria categoria, String descricao, BigDecimal valor,
                 LocalDate primeiroVencimento, Repeticao repeticao, Integer parcelas, Integer meses) {
        this.usuarioId = usuarioId;
        this.criadoEm = Instant.now();
        atualizar(categoria, descricao, valor, primeiroVencimento, repeticao, parcelas, meses);
    }

    /**
     * Substitui os dados editáveis. Numa conta que se repete, muda os próximos vencimentos; os já
     * pagos continuam como estão, porque o lançamento deles já existe (ADR-0039).
     */
    public void atualizar(Categoria categoria, String descricao, BigDecimal valor,
                          LocalDate primeiroVencimento, Repeticao repeticao, Integer parcelas, Integer meses) {
        this.categoria = categoria;
        this.descricao = descricao;
        this.valor = valor;
        this.primeiroVencimento = primeiroVencimento;
        this.repeticao = repeticao;
        this.parcelas = parcelas;
        this.meses = meses;
        this.atualizadoEm = Instant.now();
    }

    /**
     * Quantos vencimentos a conta tem ao todo, na parcelada e na de todo mês com fim. {@code null} nas
     * que não têm um total: sem repetição, todo ano ou todo mês sem data para acabar.
     */
    public Integer totalDeVencimentos() {
        return repeticao == Repeticao.PARCELADA ? parcelas : meses;
    }
}
