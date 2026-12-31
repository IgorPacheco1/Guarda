package io.github.igorpacheco1.guarda.offline;

import io.github.igorpacheco1.guarda.cartao.CartaoService;
import io.github.igorpacheco1.guarda.cartao.FaturaService;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.dto.CategoriaResponse;
import io.github.igorpacheco1.guarda.conta.ContaService;
import io.github.igorpacheco1.guarda.limites.LimiteDeCopias;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.offline.dto.CopiaOfflineResponse;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.transacao.TransacaoService;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Monta a cópia dos últimos 12 meses para o app usar sem internet (#333, ADR-0041), numa consulta
 * só, em vez de o app montar página por página com as outras rotas.
 *
 * <p>Os vencimentos saem do {@link ContaService}, com a mesma regra da tela Contas: o app não
 * repete o cálculo da repetição. O filtro por pessoa vem de cada consulta e do RLS do banco
 * (ADR-0025, ADR-0034), como no resto da API.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CopiaOfflineService {

    private final TransacaoRepository transacoes;
    private final TransacaoService transacaoService;
    private final CategoriaRepository categorias;
    private final ContaService contas;
    private final CartaoService cartoes;
    private final FaturaService faturas;
    private final LimiteDeCopias limite;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    public CopiaOfflineResponse montar() {
        UUID usuarioId = usuarioAtual.id();
        limite.contar(usuarioId.toString()).ifPresent(espera -> {
            throw LimiteExcedidoException.deCopias(espera);
        });

        Instant agora = clock.instant();
        PeriodoDaCopia periodo = PeriodoDaCopia.em(agora);
        return new CopiaOfflineResponse(
                agora,
                periodo.de(),
                periodo.ate(),
                periodo.vencimentosAte(),
                transacaoService.responder(transacoes.listarDoPeriodo(usuarioId, periodo.de(), periodo.ate())),
                categorias.findVisiveis(usuarioId).stream().map(CategoriaResponse::de).toList(),
                contas.listar(),
                contas.vencimentos(periodo.de(), periodo.vencimentosAte()),
                cartoes.listar(),
                faturas.comComprasEntre(YearMonth.from(periodo.de()), YearMonth.from(periodo.vencimentosAte())));
    }
}
