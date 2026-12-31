package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.FaturaDoPeriodo;
import io.github.igorpacheco1.guarda.cartao.dto.FaturaResponse;
import io.github.igorpacheco1.guarda.cartao.dto.PagarFaturaRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Endpoints HTTP das faturas (#405, ADR-0045). As regras ficam no {@link FaturaService}. */
@Tag(name = "Faturas", description = "A fatura é identificada pelo mês do vencimento. Marcar como paga não cria "
        + "lançamento: a compra já é o gasto.")
@RestController
@RequestMapping("/api/v1/cartoes")
@RequiredArgsConstructor
public class FaturaController {

    private static final String DE_UM_MES = "/{id}/faturas/{mes}";
    private static final String MES = "O mês do vencimento, no formato AAAA-MM.";

    private final FaturaService service;

    @Operation(summary = "Faturas que vencem no período",
            description = "Para aparecerem junto das contas: as faturas com algo a pagar que vencem entre `de` e `ate` "
                    + "(até 2 anos), em ordem de data, de todos os cartões com `nasProximasContas`. Também vêm as "
                    + "atrasadas de antes de `de`, de até 1 ano atrás de hoje: quem mostra só o período filtra pela "
                    + "data.")
    @ApiResponse(responseCode = "200", description = "As faturas, sem as compras.")
    @ApiResponse(responseCode = "400", description = "Período inválido: faltando uma das datas, `de` depois de "
            + "`ate`, mais de 2 anos ou data em formato inválido.")
    @GetMapping("/faturas")
    public List<FaturaDoPeriodo> faturasDoPeriodo(
            @Parameter(description = "Primeiro dia do período.", example = "2027-01-01")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2027-01-31")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.doPeriodo(de, ate);
    }

    @Operation(summary = "Busca uma fatura, com as compras",
            description = "A situação é calculada com o dia de hoje em Brasília: `FUTURA`, `ABERTA`, `FECHADA`, "
                    + "`ATRASADA` ou `PAGA`. Um mês sem compras vem com o total zero.")
    @ApiResponse(responseCode = "200", description = "A fatura.")
    @ApiResponse(responseCode = "400", description = "Mês fora do formato AAAA-MM ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @GetMapping(DE_UM_MES)
    public FaturaResponse buscarFatura(@PathVariable UUID id,
                                       @Parameter(description = MES, example = "2027-01") @PathVariable String mes) {
        return service.buscar(id, mes);
    }

    @Operation(summary = "Marca a fatura como paga",
            description = "Não cria lançamento e não muda nenhum saldo. Marcar de novo troca o dia e confirma o total de "
                    + "agora, para uma fatura que mudou depois de paga.")
    @ApiResponse(responseCode = "200", description = "A fatura, paga.")
    @ApiResponse(responseCode = "400", description = "Dia no futuro (`pagaEm`), fatura sem compras ou mês inválido "
            + "(`mes`).")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @PutMapping(DE_UM_MES + "/pagamento")
    public FaturaResponse pagarFatura(@PathVariable UUID id,
                                      @Parameter(description = MES, example = "2027-01") @PathVariable String mes,
                                      @Valid @RequestBody PagarFaturaRequest request) {
        return service.marcarComoPaga(id, mes, request.pagaEm());
    }

    @Operation(summary = "Desfaz o pagamento da fatura", description = "Só tira a marca. Nenhum saldo muda.")
    @ApiResponse(responseCode = "204", description = "Desfeito.")
    @ApiResponse(responseCode = "400", description = "Mês fora do formato AAAA-MM ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado, ou a fatura não está paga.")
    @DeleteMapping(DE_UM_MES + "/pagamento")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desfazerPagamentoDaFatura(
            @PathVariable UUID id,
            @Parameter(description = MES, example = "2027-01") @PathVariable String mes) {
        service.desfazerPagamento(id, mes);
    }
}
