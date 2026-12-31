package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.CartaoLancamentoRepository.TotalDaFatura;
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
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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

    /** O resumo das faturas de cada cartão, pelo id. Duas consultas ao todo, e não duas por cartão. */
    public Map<UUID, FaturasDoCartao> resumir(List<Cartao> daPessoa) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, Map<YearMonth, BigDecimal>> totais = parcelas.somarPorFatura(usuarioId).stream()
                .collect(Collectors.groupingBy(TotalDaFatura::getCartaoId,
                        Collectors.toMap(total -> YearMonth.parse(total.getMes()), TotalDaFatura::getTotal)));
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
        List<CompraDaFatura> compras = parcelas.findDaFatura(usuarioId, cartao.getId(), fatura.atDay(1)).stream()
                .map(CompraDaFatura::de).toList();
        // A soma da própria lista: o total da tela é sempre o das compras que ela mostra.
        BigDecimal total = compras.stream()
                .map(compra -> compra.categoria().tipo() == TipoCategoria.DESPESA
                        ? compra.valor() : compra.valor().negate())
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        CartaoFaturaPaga paga = pagas
                .findByUsuarioIdAndCartaoIdAndMesDaFatura(usuarioId, cartao.getId(), fatura.atDay(1)).orElse(null);
        ResumoDaFatura resumo = resumo(cartao.ciclo(), fatura, total, paga != null, hoje());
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

    private static YearMonth lerMes(String mes) {
        if (!mes.matches(MES_VALIDO)) {
            throw new CampoInvalidoException("mes", "Informe o mês da fatura no formato AAAA-MM.");
        }
        return YearMonth.parse(mes);
    }
}
