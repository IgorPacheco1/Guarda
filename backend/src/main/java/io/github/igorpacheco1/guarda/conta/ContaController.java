package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.conta.dto.ContaRequest;
import io.github.igorpacheco1.guarda.conta.dto.ContaResponse;
import io.github.igorpacheco1.guarda.conta.dto.PagarContaRequest;
import io.github.igorpacheco1.guarda.conta.dto.VencimentoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;

/**
 * Endpoints HTTP das contas a pagar e a receber (#302, ADR-0039). As regras ficam no
 * {@link ContaService} (cadastro e vencimentos), no {@link PagamentoDeContaService} (pagar e desfazer, #303) e
 * no {@link CalendarioDasContasService} (o arquivo {@code .ics}, #304).
 */
@Tag(name = "Contas", description = "Contas a pagar e a receber, com ou sem repetição. Pagar ou receber "
        + "vem do tipo da categoria. Os vencimentos são calculados pela regra.")
// Nome explícito: auth.ContaController (a conta do usuário) já ocupa o nome padrão "contaController".
@RestController("contasAPagarController")
@RequestMapping("/api/v1/contas")
@RequiredArgsConstructor
public class ContaController {

    private final ContaService service;
    private final PagamentoDeContaService pagamentos;
    private final CalendarioDasContasService calendario;

    /** {@code text/calendar; charset=utf-8}. */
    static final MediaType TEXT_CALENDAR = new MediaType("text", "calendar", StandardCharsets.UTF_8);

    @Operation(summary = "Lista as contas", description = "Da que vence primeiro para a última.")
    @ApiResponse(responseCode = "200", description = "As contas da pessoa.")
    @GetMapping
    public List<ContaResponse> listar() {
        return service.listar();
    }

    @Operation(summary = "Vencimentos do período",
            description = "Os vencimentos de todas as contas entre `de` e `ate` (até 2 anos), em ordem de data, "
                    + "cada um com a situação: `ATRASADA` (passou do dia e não foi pago), `EM_ABERTO` ou `PAGA` "
                    + "(com o lançamento gerado). Também vêm as atrasadas de antes de `de`, de até 1 ano atrás "
                    + "de hoje: quem mostra só o período filtra pela data.")
    @ApiResponse(responseCode = "200", description = "Os vencimentos.")
    @ApiResponse(responseCode = "400", description = "Período inválido: faltando uma das datas, `de` depois de "
            + "`ate`, mais de 2 anos ou data em formato inválido.")
    @GetMapping("/vencimentos")
    public List<VencimentoResponse> vencimentos(
            @Parameter(description = "Primeiro dia do período.", example = "2026-12-01")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @Parameter(description = "Último dia do período.", example = "2026-12-31")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.vencimentos(de, ate);
    }

    @Operation(summary = "Calendário das contas (.ics)",
            description = "As contas em aberto num arquivo iCalendar, para o calendário do aparelho (ADR-0040): um "
                    + "evento de dia inteiro por conta, a partir do próximo vencimento em aberto, com a repetição "
                    + "(as que têm fim, só com os vencimentos que faltam) e um aviso 1 dia antes, às 9h. O `UID` é fixo "
                    + "por conta: adicionar de novo atualiza o evento, onde o calendário respeita o `UID`. Entre as a "
                    + "pagar, cada cartão com `nasProximasContas` tem um evento mensal no vencimento da fatura, sem o "
                    + "valor. Gerado na hora e não guardado no servidor.")
    @ApiResponse(responseCode = "200", description = "O arquivo `.ics`.",
            content = @Content(mediaType = "text/calendar", schema = @Schema(type = "string")))
    @ApiResponse(responseCode = "400", description = "Opção inválida: tipo desconhecido ou nome com mais de 60 "
            + "caracteres (`nome`).")
    @GetMapping("/calendario.ics")
    public ResponseEntity<String> calendario(
            @Parameter(description = "Quais contas entram. Sem o parâmetro, as duas.", example = "PAGAR,RECEBER")
            @RequestParam(required = false) List<TipoDeConta> tipos,
            @Parameter(description = "Valor no título (\"Pagar Internet · R$ 99,90\"). `false` tira o valor, porque "
                    + "a agenda costuma aparecer na tela bloqueada.")
            @RequestParam(defaultValue = "true") boolean valorNoTitulo,
            @Parameter(description = "Categoria e parcelas na descrição do evento.")
            @RequestParam(defaultValue = "true") boolean detalhes,
            @Parameter(description = "Nome do calendário, até 60 caracteres. Sem ele (ou em branco): \"Guardá — Contas\".")
            @RequestParam(required = false) String nome) {
        String ics = calendario.gerar(new OpcoesDoCalendario(
                tipos == null || tipos.isEmpty() ? EnumSet.allOf(TipoDeConta.class) : EnumSet.copyOf(tipos),
                valorNoTitulo, detalhes, nome));
        return ResponseEntity.ok()
                .contentType(TEXT_CALENDAR)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("guarda-contas.ics")
                        .build()
                        .toString())
                .body(ics);
    }

    @Operation(summary = "Busca uma conta pelo id")
    @ApiResponse(responseCode = "200", description = "A conta.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Conta não encontrada.")
    @GetMapping("/{id}")
    public ContaResponse buscar(@PathVariable UUID id) {
        return service.buscar(id);
    }

    @Operation(summary = "Cria uma conta",
            description = "Parcelas só na `PARCELADA` (de 2 a 120). Meses só na `MENSAL`, e opcional (de 2 a 120): sem "
                    + "ele, a conta não tem data para acabar. O primeiro vencimento precisa estar entre 1 ano antes e 2 "
                    + "anos depois de hoje.")
    @ApiResponse(responseCode = "201", description = "Conta criada. O cabeçalho `Location` aponta para ela.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`), inclusive categoria "
            + "inexistente (`categoriaId`), parcelas (`parcelas`), meses (`meses`) e vencimento fora do intervalo "
            + "(`primeiroVencimento`).")
    @PostMapping
    public ResponseEntity<ContaResponse> criar(@Valid @RequestBody ContaRequest request) {
        ContaResponse criada = service.criar(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(criada.id())
                .toUri();
        return ResponseEntity.created(location).body(criada);
    }

    @Operation(summary = "Edita uma conta",
            description = "Substitui todos os campos. Numa conta que se repete, muda os próximos vencimentos; os já "
                    + "pagos continuam como estão. O primeiro vencimento só é conferido se mudar. O fim (`meses`) "
                    + "não pode ficar antes de um vencimento já pago.")
    @ApiResponse(responseCode = "200", description = "Conta editada.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`) ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Conta não encontrada.")
    @PutMapping("/{id}")
    public ContaResponse atualizar(@PathVariable UUID id, @Valid @RequestBody ContaRequest request) {
        return service.atualizar(id, request);
    }

    @Operation(summary = "Exclui uma conta",
            description = "Apaga a conta e os pagamentos dela. Os lançamentos que ela já gerou continuam no Mês.")
    @ApiResponse(responseCode = "204", description = "Conta excluída.")
    @ApiResponse(responseCode = "400", description = "Id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Conta não encontrada.")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id) {
        service.excluir(id);
    }

    @Operation(summary = "Paga ou recebe um vencimento",
            description = "Cria, numa transação só, o lançamento (com a categoria e a descrição da conta, e o valor "
                    + "e a data enviados, que podem ser diferentes do previsto) e o pagamento do vencimento. O "
                    + "lançamento aparece no Mês, na Busca, no PDF e na exportação como qualquer outro.")
    @ApiResponse(responseCode = "201", description = "Pago. Devolve o lançamento criado; o cabeçalho `Location` "
            + "aponta para ele.")
    @ApiResponse(responseCode = "400", description = "Dados inválidos (lista `erros`): data que não é vencimento da "
            + "conta (`vencimento`), valor ou data do lançamento (`valor`, `data`), ou id em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Conta não encontrada.")
    @ApiResponse(responseCode = "409", description = "O vencimento já foi pago.")
    @PostMapping("/{id}/pagamentos")
    public ResponseEntity<TransacaoResponse> pagar(@PathVariable UUID id, @Valid @RequestBody PagarContaRequest request) {
        TransacaoResponse lancamento = pagamentos.pagar(id, request);
        URI location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/v1/transacoes/{id}")
                .buildAndExpand(lancamento.id())
                .toUri();
        return ResponseEntity.created(location).body(lancamento);
    }

    @Operation(summary = "Desfaz o pagamento de um vencimento",
            description = "Apaga o pagamento e o lançamento que ele gerou, numa transação só. O vencimento volta a "
                    + "ficar em aberto (ou atrasado).")
    @ApiResponse(responseCode = "204", description = "Desfeito.")
    @ApiResponse(responseCode = "400", description = "Id ou data em formato inválido.")
    @ApiResponse(responseCode = "404", description = "Conta não encontrada, ou o vencimento não está pago.")
    @DeleteMapping("/{id}/pagamentos/{vencimento}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desfazerPagamento(
            @PathVariable UUID id,
            @Parameter(description = "O vencimento pago (AAAA-MM-DD).", example = "2026-12-10")
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate vencimento) {
        pagamentos.desfazer(id, vencimento);
    }
}
