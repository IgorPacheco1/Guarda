package io.github.igorpacheco1.guarda.cartao;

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
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code cartao} (V15, #402, ADR-0045): um cartão de crédito da pessoa.
 *
 * <p>Só o apelido e as datas. O número, a validade e o código do cartão <b>não</b> são pedidos nem
 * guardados: não existe coluna para eles.
 *
 * <p>Sem setters: tudo que muda passa por {@link #atualizar} e {@link #arquivar}, que também atualizam
 * {@code atualizadoEm}. As regras são conferidas antes, no DTO e no service, e de novo pelo banco.
 */
@Entity
@Table(name = "cartao")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED) // o Hibernate precisa; o resto do código usa o construtor abaixo
public class Cartao {

    /** UUID v4 gerado pela aplicação ao salvar (ADR-0006). */
    @Id
    @UuidGenerator(style = UuidGenerator.Style.RANDOM)
    private UUID id;

    /** Dona do cartão. Só o id, sem carregar o usuário. */
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    /** Como a pessoa chama o cartão ("Roxinho"). */
    @Column(nullable = false, length = 50)
    private String apelido;

    /** Uma das 12 cores das categorias, pelo nome (ADR-0031). */
    @Column(nullable = false, length = 20)
    private String cor;

    /** De 1 a 31. O dia de verdade em cada mês sai do {@link CicloDaFatura}. */
    @Column(name = "dia_fechamento", nullable = false)
    private int diaFechamento;

    @Column(name = "dia_vencimento", nullable = false)
    private int diaVencimento;

    /** Opcional ({@code null} = não informado) e só informativo. */
    @Column(precision = 19, scale = 2)
    private BigDecimal limite;

    /** Se a fatura aparece junto das próximas contas do Mês. */
    @Column(name = "nas_proximas_contas", nullable = false)
    private boolean nasProximasContas;

    /** Fora de uso: some das escolhas, e as compras antigas continuam no histórico. */
    @Column(nullable = false)
    private boolean arquivado;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    public Cartao(UUID usuarioId, String apelido, String cor, int diaFechamento, int diaVencimento,
                  BigDecimal limite, boolean nasProximasContas) {
        this.usuarioId = usuarioId;
        this.criadoEm = Instant.now();
        atualizar(apelido, cor, diaFechamento, diaVencimento, limite, nasProximasContas);
    }

    /**
     * Substitui os dados editáveis. Os dias novos só valem para as compras novas: a fatura de cada
     * compra é gravada na hora em que ela é lançada (ADR-0045).
     */
    public void atualizar(String apelido, String cor, int diaFechamento, int diaVencimento,
                          BigDecimal limite, boolean nasProximasContas) {
        this.apelido = apelido;
        this.cor = cor;
        this.diaFechamento = diaFechamento;
        this.diaVencimento = diaVencimento;
        this.limite = limite;
        this.nasProximasContas = nasProximasContas;
        this.atualizadoEm = Instant.now();
    }

    /** Tira o cartão de uso ({@code true}) ou traz ele de volta ({@code false}). */
    public void arquivar(boolean arquivado) {
        this.arquivado = arquivado;
        this.atualizadoEm = Instant.now();
    }

    /** As datas das faturas deste cartão. */
    public CicloDaFatura ciclo() {
        return new CicloDaFatura(diaFechamento, diaVencimento);
    }
}
