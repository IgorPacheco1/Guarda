package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.cartao.Cartao;
import io.github.igorpacheco1.guarda.cartao.CartaoLancamento;
import io.github.igorpacheco1.guarda.cartao.CartaoLancamentoRepository;
import io.github.igorpacheco1.guarda.cartao.CartaoNaoEncontradoException;
import io.github.igorpacheco1.guarda.cartao.CartaoRepository;
import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.categoria.dto.CategoriaResponse;
import io.github.igorpacheco1.guarda.importacao.dto.ConfirmarImportacaoRequest;
import io.github.igorpacheco1.guarda.importacao.dto.ImportacaoConcluidaResponse;
import io.github.igorpacheco1.guarda.importacao.dto.LancamentoImportadoRequest;
import io.github.igorpacheco1.guarda.importacao.dto.LancamentoParecidoResponse;
import io.github.igorpacheco1.guarda.importacao.dto.LinhaDaPreviaResponse;
import io.github.igorpacheco1.guarda.importacao.dto.PreviaDaImportacaoResponse;
import io.github.igorpacheco1.guarda.limites.LimiteDePrevias;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.transacao.Transacao;
import io.github.igorpacheco1.guarda.transacao.TransacaoRepository;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * A prévia da importação de um extrato (#275, ADR-0038): confere o arquivo, lê com o leitor certo
 * e diz, de cada lançamento, a categoria sugerida e se ele parece já estar no app.
 *
 * <p>A prévia não grava nada: o arquivo chega na memória, é lido e descartado; a pessoa revisa no
 * app e confirma depois ({@link #confirmar}, #276). Nada do conteúdo vai para o log.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ImportacaoService {

    /** O mesmo valor de {@code spring.servlet.multipart.max-file-size}: aqui vale também nos testes. */
    public static final long TAMANHO_MAXIMO = 2L * 1024 * 1024;

    /** Lançamentos por importação. Um ano de extrato de uma pessoa costuma ficar bem abaixo disso. */
    public static final int MAXIMO_DE_LANCAMENTOS = 1000;

    /** Quantos lançamentos recentes da pessoa entram no histórico da categoria sugerida. */
    static final int TAMANHO_DO_HISTORICO = 2000;

    private final LeitorDeOfx leitorDeOfx;
    private final LeitorDeCsv leitorDeCsv;
    private final CategoriaRepository categorias;
    private final JdbcTemplate jdbc;
    private final UsuarioAtual usuarioAtual;
    private final LimiteDePrevias limite;
    private final TransacaoRepository transacoes;
    private final Clock clock;

    private final CartaoRepository cartoes;
    private final CartaoLancamentoRepository parcelas;

    /** AAAA-MM, de 2000 a 2099: fora disso é erro de digitação. */
    private static final String MES_VALIDO = "20\\d{2}-(0[1-9]|1[0-2])";

    /** Quantos dias em volta do período da fatura a comparação com as compras do cartão alcança. */
    private static final int FOLGA_EM_DIAS = 3;

    /**
     * @param colunas  as colunas indicadas pela pessoa, para um CSV que o Guardá não reconhece
     *                 ({@code null} na primeira tentativa)
     * @param cartaoId o cartão, quando o arquivo é a fatura dele (#410); {@code null} no extrato da conta
     * @param fatura   com o cartão: o mês do vencimento da fatura
     */
    public PreviaDaImportacaoResponse previa(byte[] arquivo, ColunasIndicadas colunas, UUID cartaoId, String fatura) {
        UUID usuarioId = usuarioAtual.id();
        // Conta toda prévia, mesmo as recusadas: cada uma lê um arquivo inteiro.
        limite.contar(usuarioId.toString()).ifPresent(espera -> {
            throw LimiteExcedidoException.dePrevias(espera);
        });
        FaturaDeDestino destino = destino(usuarioId, cartaoId, fatura);
        if (arquivo.length > TAMANHO_MAXIMO) {
            throw new ArquivoGrandeDemaisException();
        }
        if (arquivo.length == 0) {
            throw new ExtratoInvalidoException("O arquivo está vazio.");
        }

        ExtratoLido extrato = ler(arquivo, colunas);
        if (extrato.lancamentos().size() > MAXIMO_DE_LANCAMENTOS) {
            throw new ExtratoInvalidoException("O extrato tem %d lançamentos, e o máximo por importação é %d. "
                    .formatted(extrato.lancamentos().size(), MAXIMO_DE_LANCAMENTOS)
                    + "Baixe um período menor no app do banco.");
        }
        if (destino != null && extrato.tipo() == ExtratoLido.Tipo.CONTA) {
            throw new ExtratoInvalidoException("Este arquivo é o extrato da conta, e não a fatura do cartão. Escolha "
                    + "\"Conta do banco\" ou o arquivo da fatura.");
        }

        List<ConferenciaDaPrevia.Linha> lidas = extrato.lancamentos().stream()
                .map(lido -> linha(lido, usuarioId, destino)).toList();
        boolean temCartao = destino != null || cartoes.existsByUsuarioId(usuarioId);
        List<ConferenciaDaPrevia.Resultado> resultados = new ConferenciaDaPrevia(
                existentes(usuarioId, lidas, destino), destino, temCartao, extrato.tipo()).conferir(lidas);
        Sugestoes sugestoes = sugestoes(usuarioId);

        List<LinhaDaPreviaResponse> linhas = new ArrayList<>();
        for (int i = 0; i < lidas.size(); i++) {
            linhas.add(resposta(lidas.get(i), resultados.get(i), sugestoes, destino != null));
        }
        LocalDate de = lidas.stream().map(l -> l.lido().data()).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate ate = lidas.stream().map(l -> l.lido().data()).max(Comparator.naturalOrder()).orElseThrow();
        return new PreviaDaImportacaoResponse(extrato.origem(), de, ate, extrato.tipo() == ExtratoLido.Tipo.CARTAO,
                List.copyOf(linhas));
    }

    /** O cartão e a fatura vêm juntos ou nenhum vem. O cartão de outra pessoa dá 404. */
    private FaturaDeDestino destino(UUID usuarioId, UUID cartaoId, String fatura) {
        if (cartaoId == null && fatura == null) {
            return null;
        }
        if (cartaoId == null) {
            throw new CampoInvalidoException("cartaoId", "Escolha o cartão da fatura.");
        }
        if (fatura == null || !fatura.matches(MES_VALIDO)) {
            throw new CampoInvalidoException("fatura", "Informe o mês da fatura no formato AAAA-MM.");
        }
        Cartao cartao = cartoes.findByIdAndUsuarioId(cartaoId, usuarioId).orElseThrow(CartaoNaoEncontradoException::new);
        return new FaturaDeDestino(cartaoId, cartao.ciclo(), YearMonth.parse(fatura));
    }

    /** A linha do extrato pronta para comparar. Numa fatura, com a parcela lida da descrição. */
    private static ConferenciaDaPrevia.Linha linha(LancamentoLido lido, UUID usuarioId, FaturaDeDestino destino) {
        // O id externo sai do que veio no arquivo, antes de qualquer ajuste.
        String idExterno = lido.idExterno(usuarioId);
        if (destino == null || lido.tipo() == TipoCategoria.RECEITA) {
            return new ConferenciaDaPrevia.Linha(lido, lido.data(), 1, 1, idExterno);
        }
        TextosDaFatura.Parcela parcela = TextosDaFatura.parcela(lido.descricao());
        LancamentoLido ajustado = new LancamentoLido(destino.dataDaParcela(lido.data(), parcela.numero()), lido.valor(),
                lido.tipo(), parcela.descricao(), lido.identificacao());
        return new ConferenciaDaPrevia.Linha(ajustado, lido.data(), parcela.numero(), parcela.total(), idExterno);
    }

    private static LinhaDaPreviaResponse resposta(ConferenciaDaPrevia.Linha linha, ConferenciaDaPrevia.Resultado resultado,
                                                  Sugestoes sugestoes, boolean naFatura) {
        LancamentoLido lido = linha.lido();
        ConferenciaDaPrevia.Existente existente = resultado.existente();
        // O que vai para o cartão já tem a categoria que a pessoa escolheu: fica com ela.
        Categoria categoria = resultado.situacao() == SituacaoNaPrevia.FORA_DO_CARTAO
                ? sugestoes.visiveis().getOrDefault(existente.categoriaId(), sugestoes.para(lido))
                : sugestoes.para(lido);
        return new LinhaDaPreviaResponse(lido.data(), lido.descricao(), lido.valor(), lido.tipo(),
                CategoriaResponse.de(categoria), resultado.situacao(), linha.idExterno(),
                existente == null ? null : new LancamentoParecidoResponse(existente.id(), existente.data(),
                        existente.valor(), existente.descricao(), existente.categoria()),
                naFatura ? linha.parcela() : null, naFatura ? linha.totalDeParcelas() : null);
    }

    /**
     * Escolhe o leitor pelo <b>conteúdo</b>, e não pela extensão nem pelo tipo que o navegador
     * mandou (os dois podem estar errados ou ter sido trocados de propósito).
     */
    private ExtratoLido ler(byte[] arquivo, ColunasIndicadas colunas) {
        if (pareceOfx(arquivo)) {
            return leitorDeOfx.ler(arquivo);
        }
        if (pareceBinario(arquivo)) {
            throw new ArquivoNaoAceitoException();
        }
        return leitorDeCsv.ler(arquivo, colunas);
    }

    /** OFX 1.x começa com {@code OFXHEADER:}, e o 2.x é um XML; os dois têm a tag {@code <OFX>}. */
    static boolean pareceOfx(byte[] arquivo) {
        String inicio = new String(arquivo, 0, Math.min(arquivo.length, 4096), StandardCharsets.ISO_8859_1)
                .replace("ï»¿", "") // a marca BOM do UTF-8, lida byte a byte
                .stripLeading()
                .toUpperCase(Locale.ROOT);
        return (inicio.startsWith("OFXHEADER:") || inicio.startsWith("<?XML")) && inicio.contains("<OFX>");
    }

    /**
     * Um arquivo que não é texto: tem o byte zero, ou caracteres de controle no começo (PDF,
     * imagem, zip e planilha {@code .xlsx} têm). Texto de extrato só usa tab, quebra de linha e
     * retorno.
     */
    static boolean pareceBinario(byte[] arquivo) {
        for (int i = 0; i < arquivo.length; i++) {
            int b = arquivo[i] & 0xFF;
            if (b == 0) {
                return true;
            }
            boolean controle = b < 0x20 && b != '\t' && b != '\n' && b != '\r';
            if (i < 4096 && controle) {
                return true;
            }
        }
        return false;
    }

    /**
     * Os lançamentos da pessoa no período do extrato e os que já têm um dos ids externos do
     * extrato (que podem estar fora do período, se a data mudou no banco). Numa fatura, também as
     * compras do cartão nela e nas vizinhas. O filtro por {@code usuario_id} vem junto do RLS (ADR-0034).
     */
    private List<ConferenciaDaPrevia.Existente> existentes(UUID usuarioId, List<ConferenciaDaPrevia.Linha> linhas,
                                                          FaturaDeDestino destino) {
        int folga = destino == null ? 0 : FOLGA_EM_DIAS;
        List<LocalDate> datas = linhas.stream()
                .flatMap(linha -> Stream.of(linha.lido().data(), linha.dataNoArquivo())).toList();
        LocalDate de = datas.stream().min(Comparator.naturalOrder()).orElseThrow().minusDays(folga);
        LocalDate ate = datas.stream().max(Comparator.naturalOrder()).orElseThrow().plusDays(folga);
        // Os hashes só têm letras e números: juntos por vírgula, viram um array no SQL (string_to_array).
        String comId = String.join(",", linhas.stream().map(ConferenciaDaPrevia.Linha::idExterno)
                .filter(Objects::nonNull).distinct().toList());
        return jdbc.query("""
                        SELECT t.id, t.data, t.valor, c.tipo, t.descricao, t.categoria_id, c.nome AS categoria,
                               t.id_externo, l.cartao_id, l.parcela, l.total_parcelas, l.mes_da_fatura
                        FROM transacao t
                        JOIN categoria c ON c.id = t.categoria_id
                        LEFT JOIN cartao_lancamento l ON l.transacao_id = t.id
                        WHERE t.usuario_id = ?
                          AND (t.data BETWEEN ? AND ? OR t.id_externo = ANY (string_to_array(?, ','))
                               OR (l.cartao_id = CAST(? AS UUID)
                                   AND l.mes_da_fatura BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)))
                        ORDER BY t.data, t.criado_em, t.id
                        """,
                (linha, n) -> {
                    LocalDate mesDaFatura = linha.getObject("mes_da_fatura", LocalDate.class);
                    return new ConferenciaDaPrevia.Existente(
                            linha.getObject("id", UUID.class),
                            linha.getObject("data", LocalDate.class),
                            linha.getBigDecimal("valor"),
                            TipoCategoria.valueOf(linha.getString("tipo")),
                            linha.getString("descricao"),
                            linha.getObject("categoria_id", UUID.class),
                            linha.getString("categoria"),
                            linha.getString("id_externo"),
                            linha.getObject("cartao_id", UUID.class),
                            linha.getObject("parcela", Integer.class),
                            linha.getObject("total_parcelas", Integer.class),
                            mesDaFatura == null ? null : YearMonth.from(mesDaFatura));
                },
                usuarioId, de, ate, comId,
                destino == null ? null : destino.cartaoId().toString(),
                destino == null ? null : destino.fatura().minusMonths(1).atDay(1).toString(),
                destino == null ? null : destino.fatura().plusMonths(1).atDay(1).toString());
    }

    /** Uma descrição (normalizada) e o tipo: a mesma descrição pode ser despesa num dia e estorno no outro. */
    private record ChaveDoHistorico(String descricao, TipoCategoria tipo) {
    }

    /**
     * A categoria sugerida (ADR-0038, #327), nesta ordem:
     * <ol>
     *   <li>a que a pessoa usou por último com a mesma descrição ({@link Textos#chave}) e o mesmo tipo;</li>
     *   <li>a que ela usou por último com a mesma loja, mesmo com códigos, cidade ou "Pix enviado para"
     *       diferentes ({@link Textos#chaveTolerante});</li>
     *   <li>a categoria do sistema que uma palavra da descrição indica ({@link PalavrasChave});</li>
     *   <li>a categoria padrão do tipo ("Outras despesas" ou "Outras receitas").</li>
     * </ol>
     * Só entram categorias que a pessoa enxerga e do mesmo tipo do lançamento.
     */
    private Sugestoes sugestoes(UUID usuarioId) {
        Map<UUID, Categoria> visiveis = new HashMap<>();
        Map<TipoCategoria, Categoria> padroes = new HashMap<>();
        Map<ChaveDoHistorico, Categoria> doSistema = new HashMap<>();
        for (Categoria categoria : categorias.findVisiveis(usuarioId)) {
            visiveis.put(categoria.getId(), categoria);
            padroes.putIfAbsent(categoria.getTipo(), categoria);
            if (categoria.isSistema()) {
                doSistema.put(new ChaveDoHistorico(categoria.getNome(), categoria.getTipo()), categoria);
                if (categoria.getNome().startsWith("Outras ")) {
                    padroes.put(categoria.getTipo(), categoria);
                }
            }
        }
        Map<ChaveDoHistorico, Categoria> historico = new HashMap<>();
        Map<ChaveDoHistorico, Categoria> tolerante = new HashMap<>();
        jdbc.query("""
                        SELECT t.descricao, t.categoria_id, c.tipo
                        FROM transacao t
                        JOIN categoria c ON c.id = t.categoria_id
                        WHERE t.usuario_id = ? AND t.descricao IS NOT NULL
                        ORDER BY t.data DESC, t.criado_em DESC
                        LIMIT ?
                        """,
                (RowCallbackHandler) linha -> {
                    String descricao = linha.getString("descricao");
                    TipoCategoria tipo = TipoCategoria.valueOf(linha.getString("tipo"));
                    Categoria categoria = visiveis.get(linha.getObject("categoria_id", UUID.class));
                    if (categoria == null) {
                        return;
                    }
                    // A primeira que aparece é a mais recente: as seguintes não trocam.
                    String chave = Textos.chave(descricao);
                    if (chave != null) {
                        historico.putIfAbsent(new ChaveDoHistorico(chave, tipo), categoria);
                    }
                    String solta = Textos.chaveTolerante(descricao);
                    if (solta != null) {
                        tolerante.putIfAbsent(new ChaveDoHistorico(solta, tipo), categoria);
                    }
                },
                usuarioId, TAMANHO_DO_HISTORICO);
        return new Sugestoes(visiveis, historico, tolerante, doSistema, padroes);
    }

    private record Sugestoes(Map<UUID, Categoria> visiveis, Map<ChaveDoHistorico, Categoria> historico,
                             Map<ChaveDoHistorico, Categoria> tolerante,
                             Map<ChaveDoHistorico, Categoria> doSistema, Map<TipoCategoria, Categoria> padroes) {

        Categoria para(LancamentoLido lido) {
            TipoCategoria tipo = lido.tipo();
            String chave = Textos.chave(lido.descricao());
            if (chave != null) {
                Categoria exata = historico.get(new ChaveDoHistorico(chave, tipo));
                if (exata != null) {
                    return exata;
                }
            }
            String solta = Textos.chaveTolerante(lido.descricao());
            if (solta != null) {
                Categoria parecida = tolerante.get(new ChaveDoHistorico(solta, tipo));
                if (parecida != null) {
                    return parecida;
                }
            }
            return PalavrasChave.categoria(chave, tipo)
                    .map(nome -> doSistema.get(new ChaveDoHistorico(nome, tipo)))
                    .orElse(padroes.get(tipo));
        }
    }

    /** Até quando para trás um extrato pode ir: bem mais que um lançamento comum (1 ano), para trazer o histórico. */
    static final Period PASSADO_DA_IMPORTACAO = Period.ofYears(5);

    /** Até quando para frente: a fatura do cartão pode trazer parcelas futuras. */
    static final Period FUTURO_DA_IMPORTACAO = Period.ofYears(1);

    private static final DateTimeFormatter FORMATO_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /**
     * Salva os lançamentos revisados (#276, ADR-0038). Tudo numa transação só: um lançamento
     * inválido não salva nenhum, e a resposta diz qual (por exemplo, {@code lancamentos[3].data}).
     * Um lançamento cujo id externo já está no app é ignorado e contado, sem erro.
     *
     * <p>Numa fatura (#410), cada lançamento entra no cartão como uma compra só dele: as outras parcelas não
     * são criadas. Os que já existiam fora do cartão são levados para ele, sem criar outro.
     */
    @Transactional
    public ImportacaoConcluidaResponse confirmar(ConfirmarImportacaoRequest request) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, Categoria> visiveis = new HashMap<>();
        categorias.findVisiveis(usuarioId).forEach(categoria -> visiveis.put(categoria.getId(), categoria));
        FaturaDeDestino destino = destino(usuarioId, request.cartaoId(), request.fatura());

        // Primeiro confere tudo; só então grava. Assim um erro no fim da lista não deixa nada pela metade.
        List<LancamentoImportadoRequest> lancamentos = request.lancamentos();
        LocalDate hoje = LocalDate.now(clock);
        LocalDate minima = hoje.minus(PASSADO_DA_IMPORTACAO);
        LocalDate maxima = hoje.plus(FUTURO_DA_IMPORTACAO);
        for (int i = 0; i < lancamentos.size(); i++) {
            LancamentoImportadoRequest lancamento = lancamentos.get(i);
            if (!visiveis.containsKey(lancamento.categoriaId())) {
                throw new CampoInvalidoException("lancamentos[%d].categoriaId".formatted(i), "Categoria não encontrada.");
            }
            if (lancamento.data().isBefore(minima) || lancamento.data().isAfter(maxima)) {
                throw new CampoInvalidoException("lancamentos[%d].data".formatted(i), "A data deve estar entre %s e %s."
                        .formatted(minima.format(FORMATO_BR), maxima.format(FORMATO_BR)));
            }
            validarNoCartao(lancamento, "lancamentos[%d]".formatted(i), destino != null,
                    visiveis.get(lancamento.categoriaId()).getTipo());
        }
        Map<UUID, Transacao> jaExistentes = jaExistentes(lancamentos, usuarioId, visiveis);

        int salvos = 0;
        int levados = 0;
        BigDecimal receitas = BigDecimal.ZERO.setScale(2);
        BigDecimal despesas = BigDecimal.ZERO.setScale(2);
        Instant agora = Instant.now(clock);
        for (LancamentoImportadoRequest lancamento : lancamentos) {
            Categoria categoria = visiveis.get(lancamento.categoriaId());
            if (lancamento.lancamentoId() != null) {
                // Já está num cartão: é o reenvio de uma confirmação que deu certo.
                if (!parcelas.existsByUsuarioIdAndTransacaoId(usuarioId, lancamento.lancamentoId())) {
                    Transacao existente = jaExistentes.get(lancamento.lancamentoId());
                    existente.atualizar(categoria, existente.getValor(), existente.getData(), existente.getDescricao());
                    porNoCartao(existente, lancamento, destino, usuarioId);
                    levados++;
                }
                continue;
            }
            UUID id = UUID.randomUUID();
            int gravados = transacoes.inserirImportado(id, usuarioId, categoria.getId(),
                    lancamento.valor(), lancamento.data(), Textos.descricao(lancamento.descricao()),
                    lancamento.idExterno(), agora);
            if (gravados == 0) {
                continue;
            }
            if (destino != null) {
                // getReferenceById: só o id é preciso para ligar as duas linhas.
                porNoCartao(transacoes.getReferenceById(id), lancamento, destino, usuarioId);
            }
            salvos++;
            if (categoria.getTipo() == TipoCategoria.RECEITA) {
                receitas = receitas.add(lancamento.valor());
            } else {
                despesas = despesas.add(lancamento.valor());
            }
        }
        return new ImportacaoConcluidaResponse(salvos, lancamentos.size() - salvos - levados, levados, receitas, despesas);
    }

    /** As regras que só existem numa fatura: a parcela faz sentido, e o estorno é à vista. */
    private static void validarNoCartao(LancamentoImportadoRequest lancamento, String campo, boolean naFatura,
                                        TipoCategoria tipo) {
        Integer parcela = lancamento.parcela();
        Integer total = lancamento.totalDeParcelas();
        if (!naFatura) {
            if (parcela != null || total != null || lancamento.lancamentoId() != null) {
                throw new CampoInvalidoException("cartaoId", "Escolha o cartão da fatura.");
            }
            return;
        }
        if ((parcela == null) != (total == null) || (parcela != null && parcela > total)) {
            throw new CampoInvalidoException(campo + ".parcela", "A parcela deve ser de 1 até o total de parcelas.");
        }
        if (total != null && total > 1 && tipo == TipoCategoria.RECEITA) {
            throw new CampoInvalidoException(campo + ".totalDeParcelas", "O estorno é sempre à vista: use 1 parcela.");
        }
    }

    /** Os lançamentos que vão para o cartão, conferidos: são da pessoa, e a categoria nova é do mesmo tipo. */
    private Map<UUID, Transacao> jaExistentes(List<LancamentoImportadoRequest> lancamentos, UUID usuarioId,
                                              Map<UUID, Categoria> visiveis) {
        Map<UUID, Transacao> encontrados = new HashMap<>();
        for (int i = 0; i < lancamentos.size(); i++) {
            UUID id = lancamentos.get(i).lancamentoId();
            if (id == null) {
                continue;
            }
            String campo = "lancamentos[%d]".formatted(i);
            Transacao existente = transacoes.findByIdAndUsuarioId(id, usuarioId).orElseThrow(() ->
                    new CampoInvalidoException(campo + ".lancamentoId", "Lançamento não encontrado."));
            if (encontrados.put(id, existente) != null) {
                throw new CampoInvalidoException(campo + ".lancamentoId", "Este lançamento está repetido na lista.");
            }
            if (visiveis.get(lancamentos.get(i).categoriaId()).getTipo() != existente.getCategoria().getTipo()) {
                throw new CampoInvalidoException(campo + ".categoriaId", "A categoria deve ser do mesmo tipo do lançamento.");
            }
        }
        return encontrados;
    }

    /** Uma compra só com esta parcela. O id da compra é o do lançamento, como numa compra à vista. */
    private void porNoCartao(Transacao transacao, LancamentoImportadoRequest lancamento, FaturaDeDestino destino,
                             UUID usuarioId) {
        int parcela = lancamento.parcela() == null ? 1 : lancamento.parcela();
        int total = lancamento.totalDeParcelas() == null ? 1 : lancamento.totalDeParcelas();
        parcelas.save(new CartaoLancamento(usuarioId, destino.cartaoId(), transacao.getId(), transacao, parcela, total,
                destino.fatura()));
    }
}
