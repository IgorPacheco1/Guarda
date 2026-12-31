package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.CompraResponse;
import io.github.igorpacheco1.guarda.cartao.dto.EditarCompraRequest;
import io.github.igorpacheco1.guarda.cartao.dto.LancarCompraRequest;
import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.Transacao;
import io.github.igorpacheco1.guarda.transacao.TransacaoConflitanteException;
import io.github.igorpacheco1.guarda.transacao.TransacaoExcluidaException;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Compras no cartão, à vista e parceladas (#404, ADR-0045).
 *
 * <ul>
 *   <li>Cada parcela é um lançamento normal, no seu mês. Por isso o saldo, os resumos, a Busca, o PDF e
 *       a exportação não têm nenhum caso especial.</li>
 *   <li>Tudo numa transação só do banco: ou entram todas as parcelas, ou nenhuma.</li>
 *   <li>A fatura é decidida na hora da compra e fica gravada. A pessoa pode trocar pela anterior ou
 *       pela próxima, porque os bancos variam perto do fechamento.</li>
 *   <li>Estorno é uma compra numa categoria de receita, sempre à vista.</li>
 *   <li>Reenviar não duplica: a primeira parcela usa o id da compra. Assim, excluir a compra (ou o
 *       lançamento de uma compra à vista, por qualquer tela) também registra esse id como excluído, e
 *       um reenvio atrasado da fila recebe 410, como nos outros lançamentos (#98).</li>
 *   <li>Mexer em <b>uma</b> parcela é editar ou excluir o lançamento dela ({@code /transacoes}). Aqui se
 *       mexe na compra inteira.</li>
 * </ul>
 *
 * <p>Um cartão arquivado ainda aceita compras: ele só some das escolhas do app, e uma compra pode ter
 * ficado na fila sem internet desde antes de ele ser arquivado.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CompraNoCartaoService {

    private static final DateTimeFormatter MES_BR = DateTimeFormatter.ofPattern("MM/yyyy");

    private final CartaoRepository cartoes;
    private final CartaoLancamentoRepository parcelas;
    private final TransacaoRepository transacoes;
    private final TransacaoService transacaoService;
    private final UsuarioAtual usuarioAtual;

    public CompraResponse buscar(UUID compraId) {
        return CompraResponse.de(buscarParcelas(compraId));
    }

    @Transactional
    public ResultadoDaCompra lancar(UUID cartaoId, LancarCompraRequest request) {
        UUID usuarioId = usuarioAtual.id();
        if (request.id() != null && transacoes.foiExcluida(request.id(), usuarioId)) {
            throw new TransacaoExcluidaException();
        }
        Cartao cartao = cartoes.findByIdAndUsuarioId(cartaoId, usuarioId).orElseThrow(CartaoNaoEncontradoException::new);
        UUID compraId = request.id() != null ? request.id() : UUID.randomUUID();
        // O reenvio é reconhecido antes das outras regras: uma compra que já entrou não pode voltar
        // como inválida só porque a data dela saiu do limite de 1 ano enquanto estava na fila.
        List<CartaoLancamento> existentes = parcelas.findDaCompra(compraId, usuarioId);
        if (!existentes.isEmpty()) {
            return reenvio(existentes, cartaoId, request);
        }

        // O limite de 1 ano vale para a compra. As parcelas vão até 23 meses depois dela.
        transacaoService.validarData(request.data());
        Categoria categoria = transacaoService.buscarCategoria(request.categoriaId());
        validarParcelas(categoria, request.valor(), request.parcelas());
        YearMonth calculada = cartao.ciclo().faturaDaCompra(request.data());
        YearMonth fatura = request.fatura() == null ? calculada : escolhida(request.fatura(), calculada);
        String descricao = TransacaoService.normalizarDescricao(request.descricao());

        List<BigDecimal> valores = DivisaoEmParcelas.dividir(request.valor(), request.parcelas());
        for (int numero = 1; numero <= request.parcelas(); numero++) {
            // A primeira parcela leva o id da compra; veja o comentário da classe.
            UUID id = numero == 1 ? compraId : UUID.randomUUID();
            boolean gravou = inserir(id, usuarioId, cartaoId, compraId, categoria, valores.get(numero - 1),
                    request.data(), descricao, numero, request.parcelas(), fatura);
            if (!gravou) {
                // Outro pedido usou o id. Se foi este mesmo envio, ao mesmo tempo, a compra já está lá.
                List<CartaoLancamento> doOutro = parcelas.findDaCompra(compraId, usuarioId);
                if (doOutro.isEmpty()) {
                    throw new TransacaoConflitanteException();
                }
                return reenvio(doOutro, cartaoId, request);
            }
        }
        return new ResultadoDaCompra(CompraResponse.de(parcelas.findDaCompra(compraId, usuarioId)), true);
    }

    /**
     * Edita a compra inteira. A descrição e a categoria valem para todas as parcelas; as datas e as
     * faturas só mudam se a data, o cartão ou a fatura mudarem.
     *
     * <p>Se o valor total e o número de parcelas continuam os mesmos, os valores não são redivididos, e
     * uma parcela mudada ou excluída sozinha continua assim. Se um dos dois muda, a compra é dividida de
     * novo, com todas as parcelas.
     */
    @Transactional
    public CompraResponse atualizar(UUID compraId, EditarCompraRequest request) {
        UUID usuarioId = usuarioAtual.id();
        List<CartaoLancamento> existentes = buscarParcelas(compraId);
        CompraResponse antes = CompraResponse.de(existentes);
        Cartao cartao = cartoes.findByIdAndUsuarioId(request.cartaoId(), usuarioId)
                .orElseThrow(() -> new CampoInvalidoException("cartaoId", "Cartão não encontrado."));

        boolean mudouAData = !request.data().equals(antes.data());
        if (mudouAData) {
            transacaoService.validarData(request.data());
        }
        Categoria categoria = transacaoService.buscarCategoria(request.categoriaId());
        validarParcelas(categoria, request.valor(), request.parcelas());
        YearMonth fatura = faturaNaEdicao(request, antes, cartao, mudouAData);
        String descricao = TransacaoService.normalizarDescricao(request.descricao());

        int total = request.parcelas();
        boolean dividirDeNovo = request.valor().compareTo(antes.valor()) != 0 || total != antes.totalDeParcelas();
        List<BigDecimal> valores = DivisaoEmParcelas.dividir(request.valor(), total);
        boolean[] existe = new boolean[total + 1];
        for (CartaoLancamento linha : existentes) {
            int numero = linha.getParcela();
            if (numero > total) {
                excluirParcela(linha);
                continue;
            }
            existe[numero] = true;
            Transacao lancamento = linha.getTransacao();
            lancamento.atualizar(categoria,
                    dividirDeNovo ? valores.get(numero - 1) : lancamento.getValor(),
                    mudouAData ? request.data().plusMonths(numero - 1L) : lancamento.getData(),
                    descricao);
            linha.atualizar(cartao.getId(), total, fatura.plusMonths(numero - 1L));
        }
        if (dividirDeNovo) {
            for (int numero = 1; numero <= total; numero++) {
                if (!existe[numero]) {
                    inserir(UUID.randomUUID(), usuarioId, cartao.getId(), compraId, categoria, valores.get(numero - 1),
                            request.data(), descricao, numero, total, fatura);
                }
            }
        }
        return CompraResponse.de(parcelas.findDaCompra(compraId, usuarioId));
    }

    /** Exclui a compra inteira, com todas as parcelas. */
    @Transactional
    public void excluir(UUID compraId) {
        buscarParcelas(compraId).forEach(this::excluirParcela);
    }

    private void excluirParcela(CartaoLancamento linha) {
        UUID lancamento = linha.getTransacao().getId();
        parcelas.delete(linha);
        // Pelo TransacaoService: o id fica registrado como excluído (#98).
        transacaoService.excluir(lancamento);
    }

    /** Grava uma parcela: o lançamento e a linha do cartão. {@code false} se o id já está em uso. */
    private boolean inserir(UUID id, UUID usuarioId, UUID cartaoId, UUID compraId, Categoria categoria, BigDecimal valor,
                            LocalDate dataDaCompra, String descricao, int numero, int total, YearMonth primeiraFatura) {
        // Sempre a partir da data da compra: 31/01, 28/02, 31/03, sem "grudar" no dia 28.
        int gravadas = transacoes.inserirSeNaoExistir(id, usuarioId, categoria.getId(), valor,
                dataDaCompra.plusMonths(numero - 1L), descricao, Instant.now());
        if (gravadas == 0) {
            return false;
        }
        // getReferenceById: só o id é preciso para ligar; o lançamento é lido depois, com a compra toda.
        parcelas.save(new CartaoLancamento(usuarioId, cartaoId, compraId, transacoes.getReferenceById(id), numero,
                total, primeiraFatura.plusMonths(numero - 1L)));
        return true;
    }

    private List<CartaoLancamento> buscarParcelas(UUID compraId) {
        List<CartaoLancamento> linhas = parcelas.findDaCompra(compraId, usuarioAtual.id());
        if (linhas.isEmpty()) {
            throw new CompraNaoEncontradaException();
        }
        return linhas;
    }

    /** A compra já existe: devolve ela se o envio é igual; com dados diferentes, 409 (#19). */
    private static ResultadoDaCompra reenvio(List<CartaoLancamento> existentes, UUID cartaoId, LancarCompraRequest request) {
        CompraResponse compra = CompraResponse.de(existentes);
        boolean igual = compra.cartaoId().equals(cartaoId)
                && compra.totalDeParcelas() == request.parcelas()
                && compra.parcelas().size() == request.parcelas()
                && compra.valor().compareTo(request.valor()) == 0
                && compra.data().equals(request.data())
                && compra.categoria().id().equals(request.categoriaId())
                && Objects.equals(compra.descricao(), TransacaoService.normalizarDescricao(request.descricao()))
                && (request.fatura() == null || request.fatura().equals(compra.fatura()));
        if (!igual) {
            throw new TransacaoConflitanteException();
        }
        return new ResultadoDaCompra(compra, false);
    }

    private static void validarParcelas(Categoria categoria, BigDecimal valor, int parcelas) {
        if (categoria.getTipo() == TipoCategoria.RECEITA && parcelas > 1) {
            throw new CampoInvalidoException("parcelas", "O estorno é sempre à vista: use 1 parcela.");
        }
        // Cada parcela é um lançamento, e um lançamento não pode ser de R$ 0,00.
        if (valor.movePointRight(2).compareTo(BigDecimal.valueOf(parcelas)) < 0) {
            throw new CampoInvalidoException("parcelas", "O valor é pequeno demais para tantas parcelas.");
        }
    }

    private static YearMonth faturaNaEdicao(EditarCompraRequest request, CompraResponse antes, Cartao cartao,
                                            boolean mudouAData) {
        YearMonth gravada = YearMonth.parse(antes.fatura());
        boolean mesmaCompra = !mudouAData && cartao.getId().equals(antes.cartaoId());
        // Nada que decide a fatura mudou: fica a gravada, mesmo que o dia do fechamento do cartão tenha mudado.
        if (mesmaCompra && (request.fatura() == null || request.fatura().equals(antes.fatura()))) {
            return gravada;
        }
        YearMonth calculada = cartao.ciclo().faturaDaCompra(request.data());
        return request.fatura() == null ? calculada : escolhida(request.fatura(), calculada);
    }

    /** A fatura que a pessoa escolheu: a calculada, a anterior ou a próxima. */
    private static YearMonth escolhida(String fatura, YearMonth calculada) {
        YearMonth mes = YearMonth.parse(fatura);
        if (mes.isBefore(calculada.minusMonths(1)) || mes.isAfter(calculada.plusMonths(1))) {
            throw new CampoInvalidoException("fatura", "Escolha a fatura de %s, a anterior ou a próxima."
                    .formatted(calculada.format(MES_BR)));
        }
        return mes;
    }
}
