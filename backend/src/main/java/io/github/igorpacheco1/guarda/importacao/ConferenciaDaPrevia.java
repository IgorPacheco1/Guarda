package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Compara as linhas do extrato com o que já está no app (ADR-0038) e diz a situação de cada uma. Sem Spring
 * e sem banco, para as regras serem testadas sozinhas.
 *
 * <p>Cada lançamento existente "casa" com uma linha só: dois cafés iguais no extrato e um no app dão um
 * repetido e um novo.
 */
final class ConferenciaDaPrevia {

    /** O banco às vezes lança a compra um ou dois dias depois do dia em que a pessoa anotou. */
    private static final long DIAS_DE_DIFERENCA = 3;

    /** Os centavos da divisão podem cair numa parcela diferente no banco e no app. */
    private static final BigDecimal DIFERENCA_NA_PARCELA = new BigDecimal("0.10");

    /** Uma linha do extrato. {@code dataNoArquivo} só é diferente da data numa parcela ajustada. */
    record Linha(LancamentoLido lido, LocalDate dataNoArquivo, int parcela, int totalDeParcelas, String idExterno) {
    }

    /** Um lançamento que já está no app. Os campos do cartão são {@code null} fora dele. */
    record Existente(UUID id, LocalDate data, BigDecimal valor, TipoCategoria tipo, String descricao,
                     UUID categoriaId, String categoria, String idExterno,
                     UUID cartaoId, Integer parcela, Integer totalDeParcelas, YearMonth fatura) {
    }

    /** {@code existente}: o parecido ({@code TALVEZ_JA_LANCADO}) ou o que vai para o cartão ({@code FORA_DO_CARTAO}). */
    record Resultado(SituacaoNaPrevia situacao, Existente existente) {
    }

    private final List<Existente> existentes;
    private final FaturaDeDestino destino;
    private final boolean temCartao;
    private final ExtratoLido.Tipo tipoDoExtrato;
    private final Set<UUID> usados = new HashSet<>();

    /**
     * @param destino   a fatura escolhida, ou {@code null} para o extrato da conta
     * @param temCartao se a pessoa tem algum cartão: só então o pagamento da fatura contaria duas vezes
     */
    ConferenciaDaPrevia(List<Existente> existentes, FaturaDeDestino destino, boolean temCartao,
                        ExtratoLido.Tipo tipoDoExtrato) {
        this.existentes = existentes;
        this.destino = destino;
        this.temCartao = temCartao;
        this.tipoDoExtrato = tipoDoExtrato;
    }

    List<Resultado> conferir(List<Linha> linhas) {
        // Primeiro os que têm o mesmo id externo: esses não servem de "parecido" para outra linha.
        Resultado[] resultados = new Resultado[linhas.size()];
        Set<String> idsNoArquivo = new HashSet<>();
        for (int i = 0; i < linhas.size(); i++) {
            Linha linha = linhas.get(i);
            if (linha.idExterno() != null && !(destino != null && ehPagamento(linha.lido()))) {
                resultados[i] = peloId(linha.idExterno(), idsNoArquivo);
            }
        }
        for (int i = 0; i < linhas.size(); i++) {
            if (resultados[i] == null) {
                resultados[i] = peloConteudo(linhas.get(i));
            }
        }
        return List.of(resultados);
    }

    private Resultado peloId(String id, Set<String> idsNoArquivo) {
        Existente mesmoId = primeiro(e -> id.equals(e.idExterno()));
        if (mesmoId != null) {
            idsNoArquivo.add(id);
            return destino != null && mesmoId.cartaoId() == null
                    ? new Resultado(SituacaoNaPrevia.FORA_DO_CARTAO, mesmoId)
                    : new Resultado(SituacaoNaPrevia.JA_IMPORTADO, null);
        }
        // O mesmo lançamento duas vezes no arquivo: só o primeiro entra.
        return idsNoArquivo.add(id) ? null : new Resultado(SituacaoNaPrevia.JA_IMPORTADO, null);
    }

    private Resultado peloConteudo(Linha linha) {
        if (temCartao && ehPagamento(linha.lido())) {
            return new Resultado(SituacaoNaPrevia.PAGAMENTO_DA_FATURA, null);
        }
        if (destino != null) {
            Existente noCartao = usar(existentes.stream()
                    .filter(e -> livre(e, linha) && mesmaCompra(e, linha))
                    .min(Comparator.comparingLong(e -> diasEntre(e.data(), linha.lido().data())))
                    .orElse(null));
            if (noCartao != null) {
                return new Resultado(SituacaoNaPrevia.TALVEZ_JA_LANCADO, noCartao);
            }
            Existente solto = primeiro(e -> e.cartaoId() == null && livre(e, linha) && igual(e, linha));
            if (solto != null) {
                return new Resultado(SituacaoNaPrevia.FORA_DO_CARTAO, solto);
            }
        }
        Existente parecido = primeiro(e -> livre(e, linha) && igual(e, linha));
        return parecido != null ? new Resultado(SituacaoNaPrevia.TALVEZ_JA_LANCADO, parecido)
                : new Resultado(SituacaoNaPrevia.NOVO, null);
    }

    private boolean ehPagamento(LancamentoLido lido) {
        if (lido.tipo() == TipoCategoria.DESPESA) {
            return destino == null && TextosDaFatura.pagaAFatura(lido.descricao());
        }
        // No extrato da conta, um crédito é dinheiro que entrou ("Pagamento recebido de João").
        return (destino != null || tipoDoExtrato == ExtratoLido.Tipo.CARTAO)
                && TextosDaFatura.pagamentoRecebido(lido.descricao());
    }

    /** Uma compra do mesmo cartão, nesta fatura ou numa vizinha: os bancos variam perto do fechamento. */
    private boolean mesmaCompra(Existente e, Linha linha) {
        if (!destino.cartaoId().equals(e.cartaoId())
                || Math.abs(ChronoUnit.MONTHS.between(e.fatura(), destino.fatura())) > 1
                || e.totalDeParcelas() != linha.totalDeParcelas()) {
            return false;
        }
        BigDecimal diferenca = e.valor().subtract(linha.lido().valor()).abs();
        return linha.totalDeParcelas() > 1
                ? e.parcela() == linha.parcela() && diferenca.compareTo(DIFERENCA_NA_PARCELA) <= 0
                : diferenca.signum() == 0 && diasEntre(e.data(), linha.lido().data()) <= DIAS_DE_DIFERENCA;
    }

    private boolean livre(Existente e, Linha linha) {
        return !usados.contains(e.id()) && e.tipo() == linha.lido().tipo();
    }

    private static boolean igual(Existente e, Linha linha) {
        return e.valor().compareTo(linha.lido().valor()) == 0
                && (e.data().equals(linha.lido().data()) || e.data().equals(linha.dataNoArquivo()));
    }

    private Existente primeiro(Predicate<Existente> regra) {
        return usar(existentes.stream().filter(e -> !usados.contains(e.id())).filter(regra).findFirst().orElse(null));
    }

    private Existente usar(Existente existente) {
        if (existente != null) {
            usados.add(existente.id());
        }
        return existente;
    }

    private static long diasEntre(LocalDate a, LocalDate b) {
        return Math.abs(ChronoUnit.DAYS.between(a, b));
    }
}
