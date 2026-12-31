package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.CartaoLancamentoRepository.TotalDaFatura;
import io.github.igorpacheco1.guarda.cartao.dto.FaturaDoPeriodo;
import io.github.igorpacheco1.guarda.cartao.dto.FaturaResponse;
import io.github.igorpacheco1.guarda.cartao.dto.FaturaResponse.CompraDaFatura;
import io.github.igorpacheco1.guarda.cartao.dto.ResumoDaFatura;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * As faturas dos cartões (#405, ADR-0045).
 *
 * <ul>
 *   <li>O total e a situação são sempre calculados: despesas menos estornos.</li>
 *   <li>Marcar como paga <b>não cria lançamento</b> e não muda nenhum saldo. Esta classe nem conhece o
 *       que grava lançamentos.</li>
 *   <li>Uma fatura paga que muda depois continua paga, com {@code mudouDepoisDePaga}. Marcar de novo
 *       confirma o total novo.</li>
 *   <li>"Hoje" é o dia de Brasília: às 22h do dia do vencimento, em UTC já é amanhã, e a fatura
 *       apareceria atrasada sem estar.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FaturaService {

    static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    /** AAAA-MM, de 2000 a 2099: fora disso é erro de digitação. */
    private static final String MES_VALIDO = "20\\d{2}-(0[1-9]|1[0-2])";

    /** Os mesmos limites dos vencimentos das contas: as duas listas aparecem juntas. */
    private static final Period PERIODO_MAXIMO = Period.ofYears(2);
    private static final Period ATRASO_MAXIMO = Period.ofYears(1);

    private final CartaoRepository cartoes;
    private final CartaoLancamentoRepository parcelas;
    private final CartaoFaturaPagaRepository pagas;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    public FaturaResponse buscar(UUID cartaoId, String mes) {
        return montar(buscarCartao(cartaoId), lerMes(mes));
    }

    /** Marca como paga, ou confirma de novo uma que mudou depois de paga. */
    @Transactional
    public FaturaResponse marcarComoPaga(UUID cartaoId, String mes, LocalDate pagaEm) {
        Cartao cartao = buscarCartao(cartaoId);
        YearMonth fatura = lerMes(mes);
        if (pagaEm.isAfter(hoje())) {
            throw new CampoInvalidoException("pagaEm", "O dia do pagamento não pode ser no futuro.");
        }
        FaturaResponse antes = montar(cartao, fatura);
        if (antes.compras().isEmpty()) {
            throw new CampoInvalidoException("mes", "Esta fatura não tem compras.");
        }
        pagas.marcar(usuarioAtual.id(), cartaoId, fatura.atDay(1), pagaEm, antes.total());
        return montar(cartao, fatura);
    }

    @Transactional
    public void desfazerPagamento(UUID cartaoId, String mes) {
        buscarCartao(cartaoId);
        pagas.delete(pagas.findByUsuarioIdAndCartaoIdAndMesDaFatura(usuarioAtual.id(), cartaoId, lerMes(mes).atDay(1))
                .orElseThrow(FaturaNaoPagaException::new));
    }

    /**
     * As faturas com algo a pagar que vencem entre {@code de} e {@code ate}, para aparecerem junto das contas
     * (#409). Só as dos cartões com {@code nasProximasContas}. Também vêm as atrasadas de antes de {@code de}
     * (até 1 ano), como nos vencimentos das contas. As de um cartão arquivado continuam vindo: a dívida não
     * some porque o cartão saiu de uso.
     */
    public List<FaturaDoPeriodo> doPeriodo(LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        UUID usuarioId = usuarioAtual.id();
        List<Cartao> escolhidos = nasProximasContas(usuarioId);
        if (escolhidos.isEmpty()) {
            return List.of();
        }
        Map<UUID, Map<YearMonth, BigDecimal>> totais = totaisPorCartao(usuarioId);
        Map<UUID, Map<YearMonth, LocalDate>> pagamentos = pagasPorCartao(usuarioId);
        LocalDate hoje = hoje();
        LocalDate inicioDasAtrasadas = hoje.minus(ATRASO_MAXIMO);

        List<FaturaDoPeriodo> resposta = new ArrayList<>();
        for (Cartao cartao : escolhidos) {
            Map<YearMonth, LocalDate> pagasDoCartao = pagamentos.getOrDefault(cartao.getId(), Map.of());
            totais.getOrDefault(cartao.getId(), Map.of()).forEach((mes, total) -> {
                if (total.signum() <= 0) {
                    return;
                }
                LocalDate pagaEm = pagasDoCartao.get(mes);
                ResumoDaFatura fatura = resumo(cartao.ciclo(), mes, total, pagaEm != null, hoje);
                LocalDate vencimento = fatura.vencimento();
                boolean noPeriodo = !vencimento.isBefore(de) && !vencimento.isAfter(ate);
                boolean atrasadaDeAntes = vencimento.isBefore(de) && fatura.situacao() == SituacaoDaFatura.ATRASADA
                        && !vencimento.isBefore(inicioDasAtrasadas);
                if (noPeriodo || atrasadaDeAntes) {
                    resposta.add(new FaturaDoPeriodo(cartao.getId(), cartao.getApelido(), cartao.getCor(),
                            fatura.mes(), vencimento, fatura.total(), fatura.situacao(), pagaEm));
                }
            });
        }
        resposta.sort(Comparator.comparing(FaturaDoPeriodo::vencimento).thenComparing(FaturaDoPeriodo::apelido));
        return resposta;
    }

    /**
     * As faturas com compras de {@code de} a {@code ate} (os meses do vencimento), de todos os cartões, para a
     * cópia que o app usa sem internet (#411). Três consultas ao todo, e não duas por fatura.
     */
    public List<FaturaResponse> comComprasEntre(YearMonth de, YearMonth ate) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, Map<YearMonth, List<CartaoLancamento>>> linhas = parcelas
                .findDasFaturas(usuarioId, de.atDay(1), ate.atDay(1)).stream()
                .collect(Collectors.groupingBy(CartaoLancamento::getCartaoId,
                        Collectors.groupingBy(CartaoLancamento::fatura)));
        if (linhas.isEmpty()) {
            return List.of();
        }
        Map<UUID, Map<YearMonth, CartaoFaturaPaga>> pagamentos = pagas.findByUsuarioId(usuarioId).stream()
                .collect(Collectors.groupingBy(CartaoFaturaPaga::getCartaoId,
                        Collectors.toMap(CartaoFaturaPaga::fatura, Function.identity())));
        LocalDate hoje = hoje();
        return cartoes.findDaPessoa(usuarioId).stream()
                .flatMap(cartao -> linhas.getOrDefault(cartao.getId(), Map.of()).entrySet().stream()
                        .sorted(Map.Entry.comparingByKey())
                        .map(fatura -> montar(cartao, fatura.getKey(), fatura.getValue(),
                                pagamentos.getOrDefault(cartao.getId(), Map.of()).get(fatura.getKey()), hoje)))
                .toList();
    }

    /**
     * O próximo vencimento de cada cartão em uso, para o calendário do aparelho (#409). Vem mesmo sem compras
     * ainda: o lembrete se repete todo mês, e o arquivo é adicionado uma vez só.
     */
    public List<LembreteDaFatura> lembretes() {
        UUID usuarioId = usuarioAtual.id();
        List<Cartao> emUso = nasProximasContas(usuarioId).stream().filter(cartao -> !cartao.isArquivado()).toList();
        if (emUso.isEmpty()) {
            return List.of();
        }
        Map<UUID, Map<YearMonth, LocalDate>> pagamentos = pagasPorCartao(usuarioId);
        LocalDate hoje = hoje();
        return emUso.stream()
                .map(cartao -> lembrete(cartao, pagamentos.getOrDefault(cartao.getId(), Map.of()).keySet(), hoje))
                .toList();
    }

    private static LembreteDaFatura lembrete(Cartao cartao, Set<YearMonth> pagas, LocalDate hoje) {
        CicloDaFatura ciclo = cartao.ciclo();
        YearMonth proxima = YearMonth.from(hoje);
        while (ciclo.vencimento(proxima).isBefore(hoje) || pagas.contains(proxima)) {
            proxima = proxima.plusMonths(1);
        }
        YearMonth primeira = proxima;
        return new LembreteDaFatura(cartao.getId(), cartao.getApelido(), cartao.getDiaVencimento(),
                ciclo.vencimento(primeira),
                pagas.stream().filter(mes -> mes.isAfter(primeira)).sorted().map(ciclo::vencimento).toList());
    }

    private List<Cartao> nasProximasContas(UUID usuarioId) {
        return cartoes.findDaPessoa(usuarioId).stream().filter(Cartao::isNasProximasContas).toList();
    }

    private Map<UUID, Map<YearMonth, BigDecimal>> totaisPorCartao(UUID usuarioId) {
        return parcelas.somarPorFatura(usuarioId).stream()
                .collect(Collectors.groupingBy(TotalDaFatura::getCartaoId,
                        Collectors.toMap(total -> YearMonth.parse(total.getMes()), TotalDaFatura::getTotal)));
    }

    /** O dia em que cada fatura foi paga. */
    private Map<UUID, Map<YearMonth, LocalDate>> pagasPorCartao(UUID usuarioId) {
        return pagas.findByUsuarioId(usuarioId).stream()
                .collect(Collectors.groupingBy(CartaoFaturaPaga::getCartaoId,
                        Collectors.toMap(CartaoFaturaPaga::fatura, CartaoFaturaPaga::getPagaEm)));
    }

    /** O resumo das faturas de cada cartão, pelo id. Duas consultas ao todo, e não duas por cartão. */
    public Map<UUID, FaturasDoCartao> resumir(List<Cartao> daPessoa) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, Map<YearMonth, BigDecimal>> totais = totaisPorCartao(usuarioId);
        Map<UUID, Map<YearMonth, BigDecimal>> pagos = pagas.findByUsuarioId(usuarioId).stream()
                .collect(Collectors.groupingBy(CartaoFaturaPaga::getCartaoId,
                        Collectors.toMap(CartaoFaturaPaga::fatura, CartaoFaturaPaga::getTotal)));
        LocalDate hoje = hoje();
        Map<UUID, FaturasDoCartao> resposta = new HashMap<>();
        for (Cartao cartao : daPessoa) {
            resposta.put(cartao.getId(), resumir(cartao.ciclo(), totais.getOrDefault(cartao.getId(), Map.of()),
                    pagos.getOrDefault(cartao.getId(), Map.of()), hoje));
        }
        return resposta;
    }

    public FaturasDoCartao resumir(Cartao cartao) {
        return resumir(List.of(cartao)).get(cartao.getId());
    }

    /**
     * @param totais o total de cada fatura que tem compras
     * @param pagos  quanto a pessoa pagou em cada fatura marcada como paga
     */
    static FaturasDoCartao resumir(CicloDaFatura ciclo, Map<YearMonth, BigDecimal> totais,
                                   Map<YearMonth, BigDecimal> pagos, LocalDate hoje) {
        YearMonth aberta = ciclo.faturaDaCompra(hoje);
        BigDecimal usado = BigDecimal.ZERO;
        YearMonth aPagar = null;
        for (Map.Entry<YearMonth, BigDecimal> fatura : totais.entrySet()) {
            YearMonth mes = fatura.getKey();
            BigDecimal total = fatura.getValue();
            BigDecimal pago = pagos.get(mes);
            if (pago != null) {
                // Paga: só o que entrou depois do pagamento ainda ocupa o limite.
                usado = usado.add(total.subtract(pago).max(BigDecimal.ZERO));
                continue;
            }
            usado = usado.add(total);
            if (mes.isBefore(aberta) && total.signum() > 0 && (aPagar == null || mes.isBefore(aPagar))) {
                aPagar = mes;
            }
        }
        return new FaturasDoCartao(
                usado.max(BigDecimal.ZERO).setScale(2, RoundingMode.UNNECESSARY),
                aPagar == null ? null : resumo(ciclo, aPagar, totais.get(aPagar), false, hoje),
                resumo(ciclo, aberta, totais.getOrDefault(aberta, BigDecimal.ZERO), pagos.containsKey(aberta), hoje));
    }

    private static ResumoDaFatura resumo(CicloDaFatura ciclo, YearMonth mes, BigDecimal total, boolean paga,
                                         LocalDate hoje) {
        return new ResumoDaFatura(mes.toString(), ciclo.fechamento(mes), ciclo.vencimento(mes),
                total.setScale(2, RoundingMode.UNNECESSARY), SituacaoDaFatura.de(ciclo, mes, hoje, total, paga));
    }

    private FaturaResponse montar(Cartao cartao, YearMonth fatura) {
        UUID usuarioId = usuarioAtual.id();
        return montar(cartao, fatura, parcelas.findDaFatura(usuarioId, cartao.getId(), fatura.atDay(1)),
                pagas.findByUsuarioIdAndCartaoIdAndMesDaFatura(usuarioId, cartao.getId(), fatura.atDay(1)).orElse(null),
                hoje());
    }

    private static FaturaResponse montar(Cartao cartao, YearMonth fatura, List<CartaoLancamento> linhas,
                                         CartaoFaturaPaga paga, LocalDate hoje) {
        List<CompraDaFatura> compras = linhas.stream().map(CompraDaFatura::de).toList();
        // A soma da própria lista: o total da tela é sempre o das compras que ela mostra.
        BigDecimal total = compras.stream()
                .map(compra -> compra.categoria().tipo() == TipoCategoria.DESPESA
                        ? compra.valor() : compra.valor().negate())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        ResumoDaFatura resumo = resumo(cartao.ciclo(), fatura, total, paga != null, hoje);
        return new FaturaResponse(cartao.getId(), resumo.mes(), resumo.fechamento(), resumo.vencimento(),
                resumo.total(), resumo.situacao(),
                paga == null ? null : paga.getPagaEm(),
                paga == null ? null : paga.getTotal(),
                paga != null && paga.getTotal().compareTo(total) != 0,
                compras);
    }

    private Cartao buscarCartao(UUID cartaoId) {
        return cartoes.findByIdAndUsuarioId(cartaoId, usuarioAtual.id()).orElseThrow(CartaoNaoEncontradoException::new);
    }

    private LocalDate hoje() {
        return LocalDate.now(clock.withZone(FUSO));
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

    private static YearMonth lerMes(String mes) {
        if (!mes.matches(MES_VALIDO)) {
            throw new CampoInvalidoException("mes", "Informe o mês da fatura no formato AAAA-MM.");
        }
        return YearMonth.parse(mes);
    }
}
