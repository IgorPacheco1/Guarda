package io.github.igorpacheco1.guarda.transacao.dto;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.transacao.CompraDoLancamento;
import io.github.igorpacheco1.guarda.transacao.Transacao;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * O que a API devolve sobre uma transação. Já traz a categoria resumida, para a tela do mês
 * mostrar nome, tipo, ícone e cor sem precisar de outra chamada (decisões da #18 e da #186).
 *
 * <p>Todos os campos vêm sempre (obrigatórios no OpenAPI, #77). A {@code descricao} também vem
 * sempre, mas pode ser {@code null}.
 */
public record TransacaoResponse(
        @Schema(requiredMode = REQUIRED, example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d") UUID id,
        @Schema(requiredMode = REQUIRED,
                description = "Sempre positivo; se é receita ou despesa, veja `categoria.tipo`.",
                example = "52.90") BigDecimal valor,
        @Schema(requiredMode = REQUIRED, example = "2026-11-03") LocalDate data,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Sempre vem; pode ser null.",
                example = "Feira") String descricao,
        @Schema(requiredMode = REQUIRED) CategoriaResumo categoria,
        @Schema(requiredMode = REQUIRED, nullable = true,
                description = "Só nas compras no cartão de crédito: o cartão, a parcela e a fatura; senão, null.")
        NoCartao cartao
) {

    /** Só o que a tela precisa da categoria. */
    public record CategoriaResumo(
            @Schema(requiredMode = REQUIRED, example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d") UUID id,
            @Schema(requiredMode = REQUIRED, example = "Mercado") String nome,
            @Schema(requiredMode = REQUIRED, example = "DESPESA") TipoCategoria tipo,
            @Schema(requiredMode = REQUIRED, description = "Nome do ícone da categoria (ADR-0031).",
                    example = "shopping-cart") String icone,
            @Schema(requiredMode = REQUIRED, description = "Nome da cor da categoria (ADR-0031).",
                    example = "verde") String cor
    ) {
    }

    /** O que a tela precisa para mostrar "Roxinho · 2 de 10" e abrir a compra inteira (#407, ADR-0045). */
    public record NoCartao(
            @Schema(requiredMode = REQUIRED, description = "O id do cartão.") UUID id,
            @Schema(requiredMode = REQUIRED, example = "Roxinho") String apelido,
            @Schema(requiredMode = REQUIRED, description = "Nome da cor do cartão.", example = "roxo") String cor,
            @Schema(requiredMode = REQUIRED, description = "O id da compra (`/cartoes/compras/{compraId}`).")
            UUID compraId,
            @Schema(requiredMode = REQUIRED, example = "2") int parcela,
            @Schema(requiredMode = REQUIRED, example = "10") int totalDeParcelas,
            @Schema(requiredMode = REQUIRED, description = "O mês do vencimento da fatura.", example = "2027-02")
            String fatura
    ) {
    }

    /** Um lançamento fora do cartão. */
    public static TransacaoResponse de(Transacao transacao) {
        return de(transacao, null);
    }

    /** @param compra a compra no cartão, ou {@code null} se o lançamento não é de um cartão */
    public static TransacaoResponse de(Transacao transacao, CompraDoLancamento compra) {
        Categoria categoria = transacao.getCategoria();
        return new TransacaoResponse(
                transacao.getId(),
                transacao.getValor(),
                transacao.getData(),
                transacao.getDescricao(),
                new CategoriaResumo(categoria.getId(), categoria.getNome(), categoria.getTipo(),
                        categoria.getIcone(), categoria.getCor()),
                compra == null ? null : new NoCartao(compra.getCartaoId(), compra.getApelido(), compra.getCor(),
                        compra.getCompraId(), compra.getParcela(), compra.getTotalDeParcelas(), compra.getFatura()));
    }
}
