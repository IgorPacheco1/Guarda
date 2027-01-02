package io.github.igorpacheco1.guarda.meta;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code meta} (V18, #442, ADR-0047): o que a pessoa quer juntar.
 *
 * <p>Não tem o total guardado: ele é sempre a soma dos movimentos, calculada na consulta.
 *
 * <p>Sem setters: tudo que muda passa por {@link #atualizar} e {@link #arquivar}, que também atualizam
 * {@code atualizadoEm}.
 */
@Entity
@Table(name = "meta")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED) // o Hibernate precisa; o resto do código usa o construtor abaixo
public class Meta {

    /** UUID v4 gerado pela aplicação ao salvar (ADR-0006). */
    @Id
    @UuidGenerator(style = UuidGenerator.Style.RANDOM)
    private UUID id;

    /** Dona da meta. Só o id, sem carregar o usuário. */
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(nullable = false, length = 50)
    private String nome;

    /** Quanto a pessoa quer juntar. */
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal valor;

    /** Das mesmas listas das categorias (ADR-0031). */
    @Column(nullable = false, length = 30)
    private String icone;

    @Column(nullable = false, length = 20)
    private String cor;

    /** O mês em que ela quer chegar lá, sempre no dia 1. {@code null} = sem prazo. */
    @Column(name = "mes_do_prazo")
    private LocalDate mesDoPrazo;

    /** Fora da lista. Os movimentos continuam. */
    @Column(nullable = false)
    private boolean arquivada;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    public Meta(UUID usuarioId, String nome, BigDecimal valor, String icone, String cor, YearMonth prazo) {
        this.usuarioId = usuarioId;
        this.criadoEm = Instant.now();
        atualizar(nome, valor, icone, cor, prazo);
    }

    /** Substitui os dados editáveis. O que já foi guardado não muda. */
    public void atualizar(String nome, BigDecimal valor, String icone, String cor, YearMonth prazo) {
        this.nome = nome;
        this.valor = valor;
        this.icone = icone;
        this.cor = cor;
        this.mesDoPrazo = prazo == null ? null : prazo.atDay(1);
        this.atualizadoEm = Instant.now();
    }

    /** Tira a meta da lista ({@code true}) ou traz ela de volta ({@code false}). */
    public void arquivar(boolean arquivada) {
        this.arquivada = arquivada;
        this.atualizadoEm = Instant.now();
    }

    /** O mês do prazo, ou {@code null}. */
    public YearMonth prazo() {
        return mesDoPrazo == null ? null : YearMonth.from(mesDoPrazo);
    }
}
