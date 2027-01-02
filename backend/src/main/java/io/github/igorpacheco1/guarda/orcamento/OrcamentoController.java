package io.github.igorpacheco1.guarda.orcamento;

import io.github.igorpacheco1.guarda.orcamento.dto.DefinirLimiteRequest;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Endpoints HTTP do orçamento (#439, ADR-0046). As regras ficam no {@link OrcamentoService}. */
@Tag(name = "Orçamento", description = "O limite de gasto por categoria. Ele vale do mês escolhido em diante, até "
        + "mudar, e nunca altera os meses passados.")
@RestController
@RequestMapping("/api/v1/orcamento/{mes}")
@RequiredArgsConstructor
public class OrcamentoController {

    private static final String DA_CATEGORIA = "/categorias/{categoriaId}";
    private static final String MES = "O mês, no formato AAAA-MM.";
    private static final String MES_DE_INICIO = "O mês em que passa a valer, no formato AAAA-MM: do atual até 12 meses "
            + "à frente.";

    private final OrcamentoService service;

    @Operation(summary = "Orçamento do mês",
            description = "As categorias com limite no mês: quanto foi gasto, quanto resta e a situação (`DENTRO`, "
                    + "`PERTO_DO_LIMITE` ou `PASSOU`). O gasto é o mesmo de `/api/v1/resumo`. Os totais somam só as "
                    + "categorias com limite. Sem nenhum limite, a lista vem vazia.")
    @ApiResponse(responseCode = "200", description = "O orçamento do mês.")
    @ApiResponse(responseCode = "400", description = "Mês fora do formato AAAA-MM.")
    @GetMapping
    public OrcamentoResponse buscarOrcamento(
            @Parameter(description = MES, example = "2027-01") @PathVariable String mes) {
        return service.buscar(mes);
    }

    @Operation(summary = "Define o limite de uma categoria",
            description = "Vale do mês escolhido em diante, até o próximo limite definido. Definir de novo no mesmo mês "
                    + "troca o valor. Devolve o orçamento do mês já atualizado.")
    @ApiResponse(responseCode = "200", description = "O orçamento do mês, com o limite novo.")
    @ApiResponse(responseCode = "400", description = "Valor inválido (`valor`), categoria de receita (`categoriaId`) ou "
            + "mês inválido, que já passou ou longe demais (`mes`).")
    @ApiResponse(responseCode = "404", description = "Categoria não encontrada.")
    @PutMapping(DA_CATEGORIA)
    public OrcamentoResponse definirLimite(
            @Parameter(description = MES_DE_INICIO, example = "2027-01") @PathVariable String mes,
            @PathVariable UUID categoriaId, @Valid @RequestBody DefinirLimiteRequest request) {
        return service.definir(mes, categoriaId, request.valor());
    }

    @Operation(summary = "Tira o limite de uma categoria",
            description = "Do mês escolhido em diante, até o próximo limite definido. Os meses passados continuam com o "
                    + "limite que tinham.")
    @ApiResponse(responseCode = "204", description = "Sem limite a partir do mês.")
    @ApiResponse(responseCode = "400", description = "Mês inválido, que já passou ou longe demais (`mes`).")
    @ApiResponse(responseCode = "404", description = "Categoria não encontrada, ou sem limite no mês.")
    @DeleteMapping(DA_CATEGORIA)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void tirarLimite(
            @Parameter(description = MES_DE_INICIO, example = "2027-01") @PathVariable String mes,
            @PathVariable UUID categoriaId) {
        service.tirar(mes, categoriaId);
    }
}
