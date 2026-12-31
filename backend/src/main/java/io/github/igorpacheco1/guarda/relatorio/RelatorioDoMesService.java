package io.github.igorpacheco1.guarda.relatorio;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.TotaisDoPeriodo;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.UUID;

/**
 * Monta o PDF do mês de quem está logado (ADR-0037, #270): busca os números com as mesmas
 * consultas do saldo e do resumo do Mês e passa para o {@link PdfDoMes} desenhar.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class RelatorioDoMesService {

    /** O "gerado em" sai no horário de Brasília, como o resto do app mostra as datas. */
    static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    private final TransacaoRepository transacoes;
    private final TransacaoService transacaoService;
    private final UsuarioAtual usuarioAtual;
    private final PdfDoMes pdf;
    private final Clock clock;

    /**
     * O PDF do mês ({@code "2026-11"}). O mês é conferido aqui: fora do formato, {@code 400} no campo
     * {@code mes}, antes de qualquer consulta.
     */
    public byte[] gerar(String mes) {
        return gerar(lerMes(mes));
    }

    static YearMonth lerMes(String mes) {
        try {
            return YearMonth.parse(mes);
        } catch (DateTimeParseException | NullPointerException e) {
            throw new CampoInvalidoException("mes", "Mês inválido. Use o formato AAAA-MM, como 2026-11.");
        }
    }

    byte[] gerar(YearMonth mes) {
        UUID usuarioId = usuarioAtual.id();
        LocalDate de = mes.atDay(1);
        LocalDate ate = mes.atEndOfMonth();
        TotaisDoPeriodo totais = transacoes.somarPorTipo(usuarioId, de, ate);
        var categorias = transacoes.somarPorCategoria(usuarioId, de, ate).stream()
                .map(c -> new DadosDoMes.Categoria(c.getNome(), TipoCategoria.valueOf(c.getTipo()), c.getTotal()))
                .toList();
        var lancamentos = transacaoService.responder(transacoes.listarDoPeriodo(usuarioId, de, ate)).stream()
                .map(t -> new DadosDoMes.Lancamento(t.data(), t.categoria().nome(), t.categoria().tipo(), t.valor(),
                        descricaoComParcela(t.descricao(), t.cartao())))
                .toList();
        return pdf.gerar(new DadosDoMes(mes, LocalDateTime.now(clock.withZone(FUSO)),
                totais.getReceitas(), totais.getDespesas(), categorias, lancamentos));
    }

    /** "Mochila (parcela 2 de 10)" (#412). À vista ou fora do cartão, só a descrição. */
    static String descricaoComParcela(String descricao, TransacaoResponse.NoCartao cartao) {
        if (cartao == null || cartao.totalDeParcelas() == 1) {
            return descricao;
        }
        String qual = cartao.parcela() + " de " + cartao.totalDeParcelas();
        return descricao == null ? "Parcela " + qual : descricao + " (parcela " + qual + ")";
    }
}
