package io.github.igorpacheco1.guarda.orcamento.dto;

import io.github.igorpacheco1.guarda.orcamento.SituacaoDoLimite;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * O orçamento de um mês (#439, ADR-0046). Todos os campos vêm sempre (obrigatórios no OpenAPI, #77).
 *
 * <p>Os totais somam só as categorias com limite: o gasto de uma categoria sem limite não entra.
 *
 * @param mes        o mês, no formato AAAA-MM
 * @param limite     soma dos limites
 * @param gasto      soma do gasto nas categorias com limite
 * @param resta      limite menos gasto; negativo quando passou
 * @param percentual quanto do limite já foi gasto
 * @param categorias só as com limite no mês, da mais comprometida para a menos; vazia se nenhuma tem
 */
public record OrcamentoResponse(
        @Schema(requiredMode = REQUIRED, description = "O mês, no formato AAAA-MM.", example = "2027-01") String mes,
        @Schema(requiredMode = REQUIRED, description = "A soma dos limites do mês.", example = "1350.00")
        BigDecimal limite,
        @Schema(requiredMode = REQUIRED, description = "O gasto do mês, só nas categorias com limite.",
                example = "933.00") BigDecimal gasto,
        @Schema(requiredMode = REQUIRED, description = "Limite menos gasto. Negativo quando passou.",
                example = "417.00") BigDecimal resta,
        @Schema(requiredMode = REQUIRED, description = "Quanto do limite já foi gasto, com uma casa decimal. Passa de "
                + "100 quando o gasto passa do limite. Sem nenhum limite, é zero.", example = "69.1")
        BigDecimal percentual,
        @Schema(requiredMode = REQUIRED, description = "As categorias com limite no mês, da mais comprometida para a "
                + "menos.") List<CategoriaNoOrcamento> categorias
) {

    /** Uma categoria com limite no mês. */
    public record CategoriaNoOrcamento(
            @Schema(requiredMode = REQUIRED, description = "O id da categoria.",
                    example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d") UUID id,
            @Schema(requiredMode = REQUIRED, example = "Mercado") String nome,
            @Schema(requiredMode = REQUIRED, description = "Nome do ícone da categoria (ADR-0031).",
                    example = "shopping-cart") String icone,
            @Schema(requiredMode = REQUIRED, description = "Nome da cor da categoria (ADR-0031).", example = "verde")
            String cor,
            @Schema(requiredMode = REQUIRED, example = "600.00") BigDecimal limite,
            @Schema(requiredMode = REQUIRED, description = "O mesmo total da categoria em `/api/v1/resumo`.",
                    example = "498.00") BigDecimal gasto,
            @Schema(requiredMode = REQUIRED, description = "Limite menos gasto. Negativo quando passou.",
                    example = "102.00") BigDecimal resta,
            @Schema(requiredMode = REQUIRED, description = "Quanto do limite já foi gasto, com uma casa decimal, sem "
                    + "arredondar para cima.", example = "83.0") BigDecimal percentual,
            @Schema(requiredMode = REQUIRED, description = "`PERTO_DO_LIMITE` de 80% até o valor exato do limite; "
                    + "`PASSOU` acima dele.", example = "PERTO_DO_LIMITE") SituacaoDoLimite situacao
    ) {
    }
}
