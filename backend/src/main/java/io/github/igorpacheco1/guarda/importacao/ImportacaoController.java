package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.importacao.dto.ConfirmarImportacaoRequest;
import io.github.igorpacheco1.guarda.importacao.dto.ImportacaoConcluidaResponse;
import io.github.igorpacheco1.guarda.importacao.dto.PreviaDaImportacaoResponse;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

/** Importar o extrato do banco (ADR-0038): a prévia (#275) e, depois, a confirmação (#276). */
@Tag(name = "Seus dados", description = "Levar os dados para fora do app e trazer o extrato do banco.")
@RestController
@RequestMapping("/api/v1/importacoes")
@RequiredArgsConstructor
public class ImportacaoController {

    private final ImportacaoService service;

    @Operation(summary = "Prévia da importação de um extrato",
            description = "Lê o extrato (OFX, CSV do Nubank ou CSV com as colunas indicadas) e devolve os "
                    + "lançamentos com a categoria sugerida e os que parecem já estar no app. Nada é gravado, e o "
                    + "arquivo não fica guardado. Até 2 MB e 1.000 lançamentos. Com `cartaoId` e `fatura`, o arquivo é "
                    + "a fatura de um cartão: as parcelas são reconhecidas, e cada linha é comparada com as compras "
                    + "dele.")
    @ApiResponse(responseCode = "200", description = "A prévia, para a pessoa revisar.")
    @ApiResponse(responseCode = "400", description = "Extrato com problema (a mensagem diz o lançamento ou a linha).")
    @ApiResponse(responseCode = "401", description = "Sem login (ou sessão expirada).")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @ApiResponse(responseCode = "413", description = "Arquivo maior que 2 MB.")
    @ApiResponse(responseCode = "415", description = "O arquivo não é um extrato em texto (PDF, imagem...).")
    @ApiResponse(responseCode = "422", description = "CSV não reconhecido: indique as colunas. Leva primeirasLinhas.")
    @ApiResponse(responseCode = "429", description = "Prévias demais em pouco tempo.")
    @PostMapping(path = "/previa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PreviaDaImportacaoResponse previa(
            @RequestPart("arquivo") MultipartFile arquivo,
            @Parameter(description = "Só para CSV não reconhecido: a coluna da data, começando em 0.")
            @RequestParam(required = false) Integer colunaData,
            @Parameter(description = "Só para CSV não reconhecido: a coluna da descrição.")
            @RequestParam(required = false) Integer colunaDescricao,
            @Parameter(description = "Só para CSV não reconhecido: a coluna do valor.")
            @RequestParam(required = false) Integer colunaValor,
            @Parameter(description = "Só para CSV não reconhecido: true se a despesa vem com sinal de menos.")
            @RequestParam(defaultValue = "true") boolean despesaNegativa,
            @Parameter(description = "Só para a fatura de um cartão: qual cartão.")
            @RequestParam(required = false) UUID cartaoId,
            @Parameter(description = "Só para a fatura de um cartão: o mês do vencimento (AAAA-MM).", example = "2027-01")
            @RequestParam(required = false) String fatura) throws IOException {
        if (arquivo.getSize() > ImportacaoService.TAMANHO_MAXIMO) {
            // Antes de ler o arquivo para a memória.
            throw new ArquivoGrandeDemaisException();
        }
        return service.previa(arquivo.getBytes(), colunas(colunaData, colunaDescricao, colunaValor, despesaNegativa),
                cartaoId, fatura);
    }

    @Operation(summary = "Confirmar a importação",
            description = "Salva os lançamentos que a pessoa deixou marcados na revisão, numa transação só: um "
                    + "inválido não salva nenhum, e o erro diz qual (lancamentos[N].campo). Os que já foram "
                    + "importados antes (mesmo idExterno) são ignorados e contados, sem erro. Datas de até 5 anos "
                    + "atrás e 1 ano à frente. Com `cartaoId` e `fatura`, tudo entra na fatura do cartão, e um item com "
                    + "`lancamentoId` leva para ele um lançamento que já existe.")
    @ApiResponse(responseCode = "201", description = "Quantos foram salvos e ignorados, e as somas.")
    @ApiResponse(responseCode = "400", description = "Um lançamento inválido; nada foi salvo.")
    @ApiResponse(responseCode = "401", description = "Sem login (ou sessão expirada).")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ImportacaoConcluidaResponse confirmar(@Valid @RequestBody ConfirmarImportacaoRequest request) {
        return service.confirmar(request);
    }

    /** As três colunas vêm juntas ou nenhuma vem. */
    private static ColunasIndicadas colunas(Integer data, Integer descricao, Integer valor, boolean despesaNegativa) {
        if (data == null && descricao == null && valor == null) {
            return null;
        }
        if (data == null || descricao == null || valor == null) {
            throw new CampoInvalidoException("colunas", "Indique as três colunas: data, descrição e valor.");
        }
        return new ColunasIndicadas(data, descricao, valor, despesaNegativa);
    }
}
