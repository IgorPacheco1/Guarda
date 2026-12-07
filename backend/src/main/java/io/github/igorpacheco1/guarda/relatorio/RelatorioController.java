package io.github.igorpacheco1.guarda.relatorio;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Relatórios para baixar (ADR-0037). Por enquanto, o PDF do mês (#270).
 *
 * <p>O PDF de um mês é pequeno: é montado inteiro na memória e só então enviado. Assim, um mês
 * inválido ainda responde um erro comum (ProblemDetail), e não um arquivo pela metade.
 */
@Tag(name = "Seus dados", description = "Levar os dados para fora do app.")
@RestController
@RequestMapping("/api/v1/relatorios")
@RequiredArgsConstructor
public class RelatorioController {

    private final RelatorioDoMesService service;

    @Operation(summary = "PDF do mês",
            description = "Resumo (receitas, despesas e saldo), gastos e receitas por categoria e os lançamentos "
                    + "do mês, em tabelas. Gerado na hora e não guardado no servidor.")
    @ApiResponse(responseCode = "200", description = "O arquivo PDF.",
            content = @Content(mediaType = MediaType.APPLICATION_PDF_VALUE,
                    schema = @Schema(type = "string", format = "binary")))
    @ApiResponse(responseCode = "400", description = "Mês fora do formato AAAA-MM.")
    @ApiResponse(responseCode = "401", description = "Sem login (ou sessão expirada).")
    @GetMapping("/mes")
    public ResponseEntity<byte[]> pdfDoMes(
            @Parameter(description = "O mês, no formato AAAA-MM.", example = "2026-11")
            @RequestParam String mes) {
        byte[] pdf = service.gerar(mes);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("guarda-" + mes + ".pdf")
                        .build()
                        .toString())
                .body(pdf);
    }
}
