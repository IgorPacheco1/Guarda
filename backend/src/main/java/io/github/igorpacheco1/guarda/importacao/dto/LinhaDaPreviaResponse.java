package io.github.igorpacheco1.guarda.importacao.dto;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.categoria.dto.CategoriaResponse;
import io.github.igorpacheco1.guarda.importacao.SituacaoNaPrevia;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Um lançamento do extrato, como a tela de revisão mostra (#275). */
public record LinhaDaPreviaResponse(
        @Schema(requiredMode = REQUIRED, example = "2026-11-20") LocalDate data,
        @Schema(description = "O texto do banco; pode faltar.", example = "MERCADO SAO JOAO") String descricao,
        @Schema(requiredMode = REQUIRED, description = "Sempre positivo.", example = "187.35") BigDecimal valor,
        @Schema(requiredMode = REQUIRED, description = "Vem do sinal no extrato.", example = "DESPESA") TipoCategoria tipo,
        @Schema(requiredMode = REQUIRED, description = "Pelo histórico da pessoa (mesma descrição, depois a mesma loja) "
                + "e, sem histórico, por palavras da descrição; sem nada disso, a categoria padrão do tipo.")
        CategoriaResponse categoriaSugerida,
        @Schema(requiredMode = REQUIRED, example = "NOVO") SituacaoNaPrevia situacao,
        @Schema(description = "Hash que reconhece o lançamento numa reimportação; volta igual na confirmação. "
                + "Falta quando o extrato não identifica o lançamento.") String idExterno,
        @Schema(description = "Só em TALVEZ_JA_LANCADO: o lançamento parecido que já existe.")
        LancamentoParecidoResponse parecido
) {
}
