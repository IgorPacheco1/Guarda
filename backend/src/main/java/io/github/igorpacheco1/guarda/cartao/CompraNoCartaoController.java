package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.CompraResponse;
import io.github.igorpacheco1.guarda.cartao.dto.EditarCompraRequest;
import io.github.igorpacheco1.guarda.cartao.dto.LancarCompraRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

/** Endpoints HTTP das compras no cartão (#404, ADR-0045). As regras ficam no {@link CompraNoCartaoService}. */
@Tag(name = "Compras no cartão", description = "Cada parcela é um lançamento normal, no seu mês. Para mexer em uma "
        + "parcela só, edite ou exclua o lançamento dela em `/transacoes/{id}`; aqui se mexe na compra inteira.")
@RestController
@RequestMapping("/api/v1/cartoes")
@RequiredArgsConstructor
public class CompraNoCartaoController {

    private final CompraNoCartaoService service;

    @Operation(summary = "Lança uma compra no cartão (idempotente)",
            description = "Cria um lançamento por parcela, todos ou nenhum. A parcela N cai N-1 meses depois da compra, e "
                    + "os centavos que sobram da divisão vão na primeira. A compra feita no dia do fechamento entra na "
                    + "próxima fatura. Reenviar o mesmo `id` com os mesmos dados devolve a compra que já existe. A data "
                    + "precisa estar entre 1 ano antes e 1 ano depois de hoje; as parcelas podem passar disso.")
    @ApiResponse(responseCode = "201", description = "Compra lançada. O cabeçalho `Location` aponta para ela.")
    @ApiResponse(responseCode = "200", description = "Reenvio idêntico: devolve a compra que já existia.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`), inclusive categoria inexistente "
            + "(`categoriaId`), estorno parcelado (`parcelas`) e fatura longe da calculada (`fatura`).")
    @ApiResponse(responseCode = "404", description = "Cartão não encontrado.")
    @ApiResponse(responseCode = "409", description = "O `id` já está em uso, com dados diferentes.")
    @ApiResponse(responseCode = "410", description = "O `id` é de uma compra que foi excluída; nada é criado.")
    @PostMapping("/{id}/compras")
    public ResponseEntity<CompraResponse> lancarCompra(@PathVariable UUID id,
                                                       @Valid @RequestBody LancarCompraRequest request) {
        ResultadoDaCompra resultado = service.lancar(id, request);
        if (!resultado.criada()) {
            return ResponseEntity.ok(resultado.compra());
        }
        URI location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/v1/cartoes/compras/{compraId}")
                .buildAndExpand(resultado.compra().id())
                .toUri();
        return ResponseEntity.created(location).body(resultado.compra());
    }

    @Operation(summary = "Busca uma compra pelo id, com as parcelas")
    @ApiResponse(responseCode = "200", description = "A compra.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Compra não encontrada.")
    @GetMapping("/compras/{compraId}")
    public CompraResponse buscarCompra(@PathVariable UUID compraId) {
        return service.buscar(compraId);
    }

    @Operation(summary = "Edita a compra inteira",
            description = "A descrição e a categoria valem para todas as parcelas. Se o valor total ou o número de "
                    + "parcelas mudar, a compra é dividida de novo; se não, os valores ficam como estão, inclusive os "
                    + "que foram mudados numa parcela só.")
    @ApiResponse(responseCode = "200", description = "Compra editada.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`), inclusive cartão inexistente "
            + "(`cartaoId`), ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Compra não encontrada.")
    @PutMapping("/compras/{compraId}")
    public CompraResponse editarCompra(@PathVariable UUID compraId, @Valid @RequestBody EditarCompraRequest request) {
        return service.atualizar(compraId, request);
    }

    @Operation(summary = "Exclui a compra inteira", description = "Exclui os lançamentos de todas as parcelas.")
    @ApiResponse(responseCode = "204", description = "Compra excluída.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Compra não encontrada.")
    @DeleteMapping("/compras/{compraId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluirCompra(@PathVariable UUID compraId) {
        service.excluir(compraId);
    }
}
