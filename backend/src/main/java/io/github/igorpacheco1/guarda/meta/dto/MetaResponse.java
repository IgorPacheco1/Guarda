package io.github.igorpacheco1.guarda.meta.dto;

import io.github.igorpacheco1.guarda.meta.Meta;
import io.github.igorpacheco1.guarda.meta.SituacaoDaMeta;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** O que a API devolve sobre uma meta (#443, ADR-0047). Todos os campos vêm sempre, alguns como {@code null}. */
public record MetaResponse(
        @Schema(requiredMode = REQUIRED, example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d") UUID id,
        @Schema(requiredMode = REQUIRED, example = "Viagem para a praia") String nome,
        @Schema(requiredMode = REQUIRED, description = "Quanto a pessoa quer juntar.", example = "3000.00")
        BigDecimal valor,
        @Schema(requiredMode = REQUIRED, description = "Nome do ícone (ADR-0031).", example = "plane") String icone,
        @Schema(requiredMode = REQUIRED, description = "Nome da cor (ADR-0031).", example = "azul") String cor,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "O mês do prazo (AAAA-MM), ou null.",
                example = "2027-07") String prazo,
        @Schema(requiredMode = REQUIRED, example = "false") boolean arquivada,
        @Schema(requiredMode = REQUIRED, description = "A soma do que foi guardado, menos o que foi retirado.",
                example = "1200.00") BigDecimal guardado,
        @Schema(requiredMode = REQUIRED, description = "Quanto falta. Zero se já chegou.", example = "1800.00")
        BigDecimal falta,
        @Schema(requiredMode = REQUIRED, description = "Quanto já foi guardado, com uma casa decimal, sem arredondar "
                + "para cima. Passa de 100 se a pessoa guardou mais do que queria.", example = "40.0")
        BigDecimal percentual,
        @Schema(requiredMode = REQUIRED, description = "Se já chegou no valor.", example = "false") boolean alcancada,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Quanto guardar por mês para chegar "
                + "no prazo, contando o mês atual, arredondado para cima. Null sem prazo, com o prazo vencido ou se já "
                + "chegou.", example = "257.15") BigDecimal porMes
) {

    public static MetaResponse de(Meta meta, BigDecimal guardado, SituacaoDaMeta situacao) {
        return new MetaResponse(meta.getId(), meta.getNome(), meta.getValor(), meta.getIcone(), meta.getCor(),
                meta.prazo() == null ? null : meta.prazo().toString(), meta.isArquivada(), guardado,
                situacao.falta(), situacao.percentual(), situacao.alcancada(), situacao.porMes());
    }
}
