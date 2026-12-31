package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.conta.ContaPagamentoRepository.PagamentoComLancamento;
import io.github.igorpacheco1.guarda.conta.dto.ContaRequest;
import io.github.igorpacheco1.guarda.conta.dto.ContaResponse;
import io.github.igorpacheco1.guarda.conta.dto.VencimentoResponse;
import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse.CategoriaResumo;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Regras das contas a pagar e a receber (#302, ADR-0039).
 *
 * <ul>
 *   <li>A categoria precisa ser uma que a pessoa enxerga (do sistema ou dela); o tipo dela diz se a
 *       conta é a pagar ou a receber.</li>
 *   <li>Parcelas só na parcelada, de 2 a 120.</li>
 *   <li>A de todo mês pode ter um fim, de 2 a 120 meses (#400). Na edição, o fim não pode ficar antes
 *       de um vencimento já pago: ele sumiria da lista, com o lançamento ainda no Mês.</li>
 *   <li>O primeiro vencimento fica entre 1 ano atrás e 2 anos à frente, para pegar erros de
 *       digitação ("2062"). Na edição, só é conferido se mudou.</li>
 *   <li>Os vencimentos não são gravados: saem da regra ({@link CalendarioDeVencimentos}).</li>
 * </ul>
 */
// Nome explícito: auth.ContaService (a conta do usuário) já ocupa o nome padrão "contaService".
@Service("contasAPagarService")
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ContaService {

    public static final int PARCELAS_MINIMAS = 2;
    public static final int PARCELAS_MAXIMAS = 120;
    public static final int MESES_MINIMOS = 2;
    public static final int MESES_MAXIMOS = 120;

    /** Até quando para trás e para frente o primeiro vencimento pode ir. */
    static final Period PASSADO_DO_VENCIMENTO = Period.ofYears(1);
    static final Period FUTURO_DO_VENCIMENTO = Period.ofYears(2);

    /** O maior período de uma consulta de vencimentos: as contas que se repetem não têm fim. */
    static final Period PERIODO_MAXIMO = Period.ofYears(2);

    /**
     * Até quando para trás uma conta não paga aparece como atrasada. Uma conta criada com o primeiro
     * vencimento lá atrás (para registrar o histórico) não vira uma lista enorme de atrasadas.
     */
    static final Period ATRASO_MAXIMO = Period.ofYears(1);

    private static final DateTimeFormatter FORMATO_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final ContaRepository contas;
    private final ContaPagamentoRepository pagamentos;
    private final CategoriaRepository categorias;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    public List<ContaResponse> listar() {
        return contas.findDaPessoa(usuarioAtual.id()).stream().map(ContaResponse::de).toList();
    }

    public ContaResponse buscar(UUID id) {
        return ContaResponse.de(buscarEntidade(id));
    }

    @Transactional
    public ContaResponse criar(ContaRequest request) {
        validarParcelas(request);
        validarMeses(request);
        validarPrimeiroVencimento(request.primeiroVencimento());
        Conta conta = new Conta(usuarioAtual.id(), buscarCategoria(request.categoriaId()),
                request.descricao().strip(), request.valor(), request.primeiroVencimento(),
                request.repeticao(), request.parcelas(), request.meses());
        return ContaResponse.de(contas.save(conta));
    }

    @Transactional
    public ContaResponse atualizar(UUID id, ContaRequest request) {
        Conta conta = buscarEntidade(id);
        validarParcelas(request);
        validarMeses(request);
        if (!request.primeiroVencimento().equals(conta.getPrimeiroVencimento())) {
            validarPrimeiroVencimento(request.primeiroVencimento());
        }
        validarFimDepoisDosPagos(conta, request);
        // Muda os próximos vencimentos; os já pagos continuam, porque o lançamento deles existe.
        conta.atualizar(buscarCategoria(request.categoriaId()), request.descricao().strip(), request.valor(),
                request.primeiroVencimento(), request.repeticao(), request.parcelas(), request.meses());
        return ContaResponse.de(conta);
    }

    /** Apaga a conta e os pagamentos dela (cascata no banco); os lançamentos já gerados ficam. */
    @Transactional
    public void excluir(UUID id) {
        contas.delete(buscarEntidade(id));
    }

    /**
     * Os vencimentos de todas as contas da pessoa entre {@code de} e {@code ate}, em ordem de data,
     * cada um com a situação. Também vêm as atrasadas de antes de {@code de} (até 1 ano atrás de
     * hoje), para o grupo "Atrasadas" da lista não depender do período que a tela pediu.
     */
    public List<VencimentoResponse> vencimentos(LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        UUID usuarioId = usuarioAtual.id();
        LocalDate hoje = Brasilia.hoje(clock);
        LocalDate inicioDasAtrasadas = hoje.minus(ATRASO_MAXIMO);
        LocalDate inicio = de.isBefore(inicioDasAtrasadas) ? de : inicioDasAtrasadas;

        List<Conta> daPessoa = contas.findDaPessoa(usuarioId);
        if (daPessoa.isEmpty()) {
            return List.of();
        }
        Map<String, PagamentoComLancamento> pagos = pagamentos
                .findComLancamento(usuarioId, daPessoa.stream().map(Conta::getId).toList()).stream()
                .collect(Collectors.toMap(p -> chave(p.getContaId(), p.getVencimento()), Function.identity()));

        List<VencimentoResponse> resposta = new ArrayList<>();
        for (Conta conta : daPessoa) {
            for (CalendarioDeVencimentos.Vencimento v : CalendarioDeVencimentos.entre(conta.getPrimeiroVencimento(),
                    conta.getRepeticao(), conta.totalDeVencimentos(), inicio, ate)) {
                PagamentoComLancamento pago = pagos.get(chave(conta.getId(), v.data()));
                SituacaoDoVencimento situacao = pago != null ? SituacaoDoVencimento.PAGA
                        : v.data().isBefore(hoje) ? SituacaoDoVencimento.ATRASADA
                        : SituacaoDoVencimento.EM_ABERTO;
                boolean noPeriodo = !v.data().isBefore(de);
                // Antes do período, só as atrasadas (dentro do limite) entram.
                if (noPeriodo || (situacao == SituacaoDoVencimento.ATRASADA && !v.data().isBefore(inicioDasAtrasadas))) {
                    resposta.add(vencimento(conta, v, situacao, pago));
                }
            }
        }
        resposta.sort(Comparator.comparing(VencimentoResponse::vencimento).thenComparing(VencimentoResponse::descricao));
        return resposta;
    }

    private static VencimentoResponse vencimento(Conta conta, CalendarioDeVencimentos.Vencimento v,
                                                 SituacaoDoVencimento situacao, PagamentoComLancamento pago) {
        Categoria categoria = conta.getCategoria();
        return new VencimentoResponse(conta.getId(), conta.getDescricao(), conta.getValor(), v.data(),
                conta.getRepeticao(), v.numero(), conta.totalDeVencimentos(), situacao,
                new CategoriaResumo(categoria.getId(), categoria.getNome(), categoria.getTipo(),
                        categoria.getIcone(), categoria.getCor()),
                pago == null ? null : new VencimentoResponse.Pagamento(pago.getTransacaoId(), pago.getValor(), pago.getData()));
    }

    private static String chave(UUID contaId, LocalDate vencimento) {
        return contaId + "@" + vencimento;
    }

    private Conta buscarEntidade(UUID id) {
        // De outra pessoa dá 404, igual a um id que não existe.
        return contas.findByIdAndUsuarioId(id, usuarioAtual.id()).orElseThrow(ContaNaoEncontradaException::new);
    }

    private Categoria buscarCategoria(UUID categoriaId) {
        return categorias.findVisivelPorId(categoriaId, usuarioAtual.id())
                .orElseThrow(() -> new CampoInvalidoException("categoriaId", "Categoria não encontrada."));
    }

    private static void validarParcelas(ContaRequest request) {
        Integer parcelas = request.parcelas();
        if (request.repeticao() == Repeticao.PARCELADA) {
            if (parcelas == null || parcelas < PARCELAS_MINIMAS || parcelas > PARCELAS_MAXIMAS) {
                throw new CampoInvalidoException("parcelas",
                        "Informe em quantas vezes, de %d a %d.".formatted(PARCELAS_MINIMAS, PARCELAS_MAXIMAS));
            }
        } else if (parcelas != null) {
            throw new CampoInvalidoException("parcelas", "As parcelas só valem para a conta parcelada.");
        }
    }

    private static void validarMeses(ContaRequest request) {
        Integer meses = request.meses();
        if (meses == null) {
            return;
        }
        if (request.repeticao() != Repeticao.MENSAL) {
            throw new CampoInvalidoException("meses", "O número de meses só vale para a conta de todo mês.");
        }
        if (meses < MESES_MINIMOS || meses > MESES_MAXIMOS) {
            throw new CampoInvalidoException("meses",
                    "Informe por quantos meses, de %d a %d.".formatted(MESES_MINIMOS, MESES_MAXIMOS));
        }
    }

    /**
     * O novo fim não pode deixar de fora um vencimento já pago. Compara os meses, e não os dias: a
     * edição também pode ter mudado o dia do vencimento, e o do mesmo mês continua valendo.
     */
    private void validarFimDepoisDosPagos(Conta conta, ContaRequest request) {
        if (request.meses() == null) {
            return;
        }
        LocalDate ultimoPago = pagamentos.buscarUltimoVencimentoPago(usuarioAtual.id(), conta.getId()).orElse(null);
        LocalDate fim = CalendarioDeVencimentos.ultimo(request.primeiroVencimento(), request.meses());
        if (ultimoPago != null && YearMonth.from(ultimoPago).isAfter(YearMonth.from(fim))) {
            throw new CampoInvalidoException("meses",
                    "O vencimento de %s já foi pago. A conta precisa ir pelo menos até ele."
                            .formatted(ultimoPago.format(FORMATO_BR)));
        }
    }

    private void validarPrimeiroVencimento(LocalDate vencimento) {
        LocalDate hoje = Brasilia.hoje(clock);
        LocalDate minimo = hoje.minus(PASSADO_DO_VENCIMENTO);
        LocalDate maximo = hoje.plus(FUTURO_DO_VENCIMENTO);
        if (vencimento.isBefore(minimo) || vencimento.isAfter(maximo)) {
            throw new CampoInvalidoException("primeiroVencimento", "O vencimento deve estar entre %s e %s."
                    .formatted(minimo.format(FORMATO_BR), maximo.format(FORMATO_BR)));
        }
    }

    private static void validarPeriodo(LocalDate de, LocalDate ate) {
        if (de == null) {
            throw new CampoInvalidoException("de", "Informe a data inicial ('de').");
        }
        if (ate == null) {
            throw new CampoInvalidoException("ate", "Informe a data final ('ate').");
        }
        if (de.isAfter(ate)) {
            throw new CampoInvalidoException("ate", "A data final deve ser igual ou posterior à data inicial.");
        }
        if (ate.isAfter(de.plus(PERIODO_MAXIMO))) {
            throw new CampoInvalidoException("ate", "O período pode ter no máximo 2 anos.");
        }
    }
}
