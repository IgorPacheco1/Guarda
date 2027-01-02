package io.github.igorpacheco1.guarda.orcamento;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaNaoEncontradaException;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse.CategoriaNoOrcamento;
import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.MesDoPedido;
import io.github.igorpacheco1.guarda.transacao.TotalDaCategoria;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O orçamento por categoria (#439, ADR-0046).
 *
 * <ul>
 *   <li>O gasto é a mesma consulta do resumo do Mês: os dois números nunca são diferentes.</li>
 *   <li>Mudar ou tirar o limite vale do mês escolhido em diante. Os meses passados não mudam, então um mês
 *       que já passou é recusado.</li>
 *   <li>O mês atual é o de Brasília: às 22h do dia 31, em UTC já é o mês seguinte.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class OrcamentoService {

    /** O mesmo alcance da data de um lançamento: planejar mais longe que isso é erro de digitação. */
    private static final int MESES_A_FRENTE = 12;

    private static final BigDecimal CEM = BigDecimal.valueOf(100);

    /** Zero com duas casas, como os outros valores em dinheiro da API. */
    private static final BigDecimal ZERO_REAIS = new BigDecimal("0.00");

    private final OrcamentoLimiteRepository limites;
    private final TransacaoRepository transacoes;
    private final CategoriaRepository categorias;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    public OrcamentoResponse buscar(String mes) {
        return montar(lerMes(mes));
    }

    /** Define o limite da categoria a partir do mês, ou muda o que já havia. */
    @Transactional
    public OrcamentoResponse definir(String mes, UUID categoriaId, BigDecimal valor) {
        YearMonth inicio = lerMesDeInicio(mes);
        Categoria categoria = buscarCategoria(categoriaId);
        if (categoria.getTipo() == TipoCategoria.RECEITA) {
            throw new CampoInvalidoException("categoriaId",
                    "O limite é para o que você gasta. Escolha uma categoria de despesa.");
        }
        limites.definir(usuarioAtual.id(), categoriaId, inicio.atDay(1), valor);
        return montar(inicio);
    }

    /** Tira o limite a partir do mês. O que valia antes continua nos meses passados. */
    @Transactional
    public void tirar(String mes, UUID categoriaId) {
        YearMonth inicio = lerMesDeInicio(mes);
        buscarCategoria(categoriaId);
        boolean temLimite = limites.emVigor(usuarioAtual.id(), inicio.atDay(1)).stream()
                .anyMatch(limite -> limite.getId().equals(categoriaId));
        if (!temLimite) {
            throw new SemLimiteException();
        }
        limites.tirar(usuarioAtual.id(), categoriaId, inicio.atDay(1));
    }

    private OrcamentoResponse montar(YearMonth mes) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, BigDecimal> gastos = transacoes.somarPorCategoria(usuarioId, mes.atDay(1), mes.atEndOfMonth())
                .stream()
                .collect(Collectors.toMap(TotalDaCategoria::getId, TotalDaCategoria::getTotal));
        List<CategoriaNoOrcamento> linhas = limites.emVigor(usuarioId, mes.atDay(1)).stream()
                .map(limite -> linha(limite, gastos.getOrDefault(limite.getId(), ZERO_REAIS)))
                .sorted(Comparator.comparing(CategoriaNoOrcamento::percentual).reversed()
                        .thenComparing(CategoriaNoOrcamento::nome))
                .toList();

        BigDecimal limite = somar(linhas.stream().map(CategoriaNoOrcamento::limite).toList());
        BigDecimal gasto = somar(linhas.stream().map(CategoriaNoOrcamento::gasto).toList());
        return new OrcamentoResponse(mes.toString(), limite, gasto, limite.subtract(gasto),
                percentual(gasto, limite), linhas);
    }

    private static CategoriaNoOrcamento linha(LimiteEmVigor categoria, BigDecimal gasto) {
        BigDecimal limite = categoria.getLimite();
        return new CategoriaNoOrcamento(categoria.getId(), categoria.getNome(), categoria.getIcone(),
                categoria.getCor(), limite, gasto, limite.subtract(gasto), percentual(gasto, limite),
                SituacaoDoLimite.de(gasto, limite));
    }

    /**
     * Uma casa decimal, sempre para baixo: 79,96% não pode aparecer como "80%" numa categoria que ainda não
     * chegou ao aviso.
     */
    private static BigDecimal percentual(BigDecimal gasto, BigDecimal limite) {
        if (limite.signum() == 0) {
            return new BigDecimal("0.0");
        }
        return gasto.multiply(CEM).divide(limite, 1, RoundingMode.DOWN);
    }

    private static BigDecimal somar(List<BigDecimal> valores) {
        return valores.stream().reduce(ZERO_REAIS, BigDecimal::add);
    }

    /** Do sistema ou da própria pessoa; a de outra pessoa dá 404, como se não existisse. */
    private Categoria buscarCategoria(UUID id) {
        return categorias.findVisivelPorId(id, usuarioAtual.id()).orElseThrow(CategoriaNaoEncontradaException::new);
    }

    private YearMonth lerMesDeInicio(String mes) {
        YearMonth inicio = lerMes(mes);
        YearMonth atual = YearMonth.from(Brasilia.hoje(clock));
        if (inicio.isBefore(atual)) {
            throw new CampoInvalidoException("mes", "Os meses que já passaram não mudam. O limite vale do mês atual em "
                    + "diante.");
        }
        if (inicio.isAfter(atual.plusMonths(MESES_A_FRENTE))) {
            throw new CampoInvalidoException("mes", "O limite pode começar em até 12 meses.");
        }
        return inicio;
    }

    private static YearMonth lerMes(String mes) {
        return MesDoPedido.ler(mes, "Informe o mês do orçamento no formato AAAA-MM.");
    }
}
