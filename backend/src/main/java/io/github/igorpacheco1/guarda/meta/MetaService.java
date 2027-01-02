package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.meta.dto.GuardadoResponse;
import io.github.igorpacheco1.guarda.meta.dto.MetaRequest;
import io.github.igorpacheco1.guarda.meta.dto.MetaResponse;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoRequest;
import io.github.igorpacheco1.guarda.meta.dto.MovimentoResponse;
import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * As metas de economia (#443, ADR-0047).
 *
 * <ul>
 *   <li><b>Guardar não é gasto.</b> Esta classe nem conhece os lançamentos: não há como ela mudar o saldo de
 *       um mês.</li>
 *   <li>O total guardado é sempre a soma dos movimentos.</li>
 *   <li>Guardar, retirar e desfazer travam a linha da meta, para o total nunca ficar abaixo de zero, mesmo com
 *       dois pedidos ao mesmo tempo.</li>
 *   <li>"Hoje" é o dia de Brasília.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MetaService {

    private static final String ICONE_PADRAO = "piggy-bank";
    private static final String COR_PADRAO = "azul";
    private static final BigDecimal ZERO_REAIS = new BigDecimal("0.00");

    /** Antes disso é erro de digitação. Dá para anotar o que já estava guardado há anos. */
    private static final LocalDate PRIMEIRA_DATA = LocalDate.of(2000, 1, 1);

    private final MetaRepository metas;
    private final MetaMovimentoRepository movimentos;
    private final UsuarioAtual usuarioAtual;
    private final Clock clock;

    /** Todas, com as arquivadas no fim. */
    public List<MetaResponse> listar() {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, BigDecimal> totais = movimentos.somarPorMeta(usuarioId).stream()
                .collect(Collectors.toMap(TotalDaMeta::getId, TotalDaMeta::getTotal));
        return metas.findDaPessoa(usuarioId).stream()
                .map(meta -> resposta(meta, totais.getOrDefault(meta.getId(), ZERO_REAIS)))
                .toList();
    }

    public MetaResponse buscar(UUID id) {
        return resposta(buscarEntidade(id));
    }

    @Transactional
    public MetaResponse criar(MetaRequest request) {
        YearMonth prazo = lerPrazo(request);
        recusarPrazoPassado(prazo);
        Meta meta = metas.save(new Meta(usuarioAtual.id(), request.nome().strip(), request.valor(), icone(request),
                cor(request), prazo));
        return resposta(meta, ZERO_REAIS);
    }

    @Transactional
    public MetaResponse atualizar(UUID id, MetaRequest request) {
        Meta meta = buscarEntidade(id);
        YearMonth prazo = lerPrazo(request);
        // Com o prazo já vencido, ainda dá para mudar o nome: só um prazo NOVO precisa estar no futuro.
        if (prazo != null && !prazo.equals(meta.prazo())) {
            recusarPrazoPassado(prazo);
        }
        meta.atualizar(request.nome().strip(), request.valor(), icone(request), cor(request), prazo);
        return resposta(meta);
    }

    /** Arquivar a que já está arquivada (ou o contrário) não é erro: o resultado é o pedido. */
    @Transactional
    public MetaResponse arquivar(UUID id, boolean arquivada) {
        Meta meta = buscarEntidade(id);
        meta.arquivar(arquivada);
        return resposta(meta);
    }

    /** Apaga a meta e, pelo banco ({@code ON DELETE CASCADE}), os movimentos dela. */
    @Transactional
    public void excluir(UUID id) {
        metas.delete(buscarEntidade(id));
    }

    public List<MovimentoResponse> listarMovimentos(UUID id) {
        buscarEntidade(id);
        return movimentos.findDaMeta(id, usuarioAtual.id()).stream().map(MovimentoResponse::de).toList();
    }

    /** Guarda ou retira. Reenviar o mesmo movimento devolve a meta como está, sem gravar de novo. */
    @Transactional
    public ResultadoDoMovimento movimentar(UUID metaId, MovimentoRequest request) {
        UUID usuarioId = usuarioAtual.id();
        validarData(request.data());
        Meta meta = travar(metaId);

        // Antes de conferir o total: a retirada que já foi feita não pode ser recusada por falta de dinheiro.
        Optional<MetaMovimento> anterior = movimentos.findByIdAndUsuarioId(request.id(), usuarioId);
        if (anterior.isPresent()) {
            if (!temOsMesmosDados(anterior.get(), metaId, request)) {
                throw new MovimentoConflitanteException();
            }
            return new ResultadoDoMovimento(resposta(meta), false);
        }

        BigDecimal guardado = movimentos.somarDaMeta(metaId, usuarioId);
        if (request.tipo() == TipoDeMovimento.RETIRAR && request.valor().compareTo(guardado) > 0) {
            throw new CampoInvalidoException("valor", "Só dá para retirar o que está guardado nesta meta.");
        }
        int gravados = movimentos.inserirSeNaoExistir(request.id(), usuarioId, metaId, request.tipo().name(),
                request.valor(), request.data());
        if (gravados == 0) {
            // O id existe, mas não é desta pessoa (a busca acima filtra a dona). Não diz de quem é.
            throw new MovimentoConflitanteException();
        }
        return new ResultadoDoMovimento(resposta(meta), true);
    }

    /** Desfaz um movimento: apaga a linha, se o total não ficar abaixo de zero. */
    @Transactional
    public void desfazer(UUID metaId, UUID movimentoId) {
        UUID usuarioId = usuarioAtual.id();
        travar(metaId);
        MetaMovimento movimento = movimentos.findByIdAndMetaIdAndUsuarioId(movimentoId, metaId, usuarioId)
                .orElseThrow(MovimentoNaoEncontradoException::new);
        if (movimento.getTipo() == TipoDeMovimento.GUARDAR
                && movimento.getValor().compareTo(movimentos.somarDaMeta(metaId, usuarioId)) > 0) {
            throw new DinheiroJaRetiradoException();
        }
        movimentos.delete(movimento);
    }

    /** Quanto a pessoa guardou no período, para o Mês mostrar à parte do saldo. */
    public GuardadoResponse guardadoNoPeriodo(LocalDate de, LocalDate ate) {
        if (de.isAfter(ate)) {
            throw new CampoInvalidoException("ate", "A data final deve ser igual ou depois da inicial.");
        }
        UUID usuarioId = usuarioAtual.id();
        return new GuardadoResponse(de, ate, movimentos.somarDoPeriodo(usuarioId, de, ate),
                metas.existsByUsuarioId(usuarioId));
    }

    private Meta buscarEntidade(UUID id) {
        // De outra pessoa dá 404, igual a um id que não existe.
        return metas.findByIdAndUsuarioId(id, usuarioAtual.id()).orElseThrow(MetaNaoEncontradaException::new);
    }

    private Meta travar(UUID id) {
        return metas.travar(id, usuarioAtual.id()).orElseThrow(MetaNaoEncontradaException::new);
    }

    private MetaResponse resposta(Meta meta) {
        return resposta(meta, movimentos.somarDaMeta(meta.getId(), usuarioAtual.id()));
    }

    private MetaResponse resposta(Meta meta, BigDecimal guardado) {
        return MetaResponse.de(meta, guardado,
                SituacaoDaMeta.de(meta.getValor(), guardado, meta.prazo(), mesAtual()));
    }

    private void validarData(LocalDate data) {
        if (data.isAfter(Brasilia.hoje(clock))) {
            throw new CampoInvalidoException("data", "A data não pode ser no futuro.");
        }
        if (data.isBefore(PRIMEIRA_DATA)) {
            throw new CampoInvalidoException("data", "A data deve ser de 2000 em diante.");
        }
    }

    private void recusarPrazoPassado(YearMonth prazo) {
        if (prazo != null && prazo.isBefore(mesAtual())) {
            throw new CampoInvalidoException("prazo", "O prazo deve ser o mês atual ou um mês depois dele.");
        }
    }

    private YearMonth mesAtual() {
        return YearMonth.from(Brasilia.hoje(clock));
    }

    private static boolean temOsMesmosDados(MetaMovimento movimento, UUID metaId, MovimentoRequest request) {
        return movimento.getMetaId().equals(metaId)
                && movimento.getTipo() == request.tipo()
                && movimento.getValor().compareTo(request.valor()) == 0
                && movimento.getData().equals(request.data());
    }

    private static YearMonth lerPrazo(MetaRequest request) {
        return request.prazo() == null ? null : YearMonth.parse(request.prazo());
    }

    private static String icone(MetaRequest request) {
        return request.icone() == null ? ICONE_PADRAO : request.icone();
    }

    private static String cor(MetaRequest request) {
        return request.cor() == null ? COR_PADRAO : request.cor();
    }
}
