package io.github.igorpacheco1.guarda.importacao;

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
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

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

    /**
     * @param colunas as colunas indicadas pela pessoa, para um CSV que o Guardá não reconhece
     *                ({@code null} na primeira tentativa)
     */
    public PreviaDaImportacaoResponse previa(byte[] arquivo, ColunasIndicadas colunas) {
        UUID usuarioId = usuarioAtual.id();
        // Conta toda prévia, mesmo as recusadas: cada uma lê um arquivo inteiro.
        limite.contar(usuarioId.toString()).ifPresent(espera -> {
            throw LimiteExcedidoException.dePrevias(espera);
        });
        if (arquivo.length > TAMANHO_MAXIMO) {
            throw new ArquivoGrandeDemaisException();
        }
        if (arquivo.length == 0) {
            throw new ExtratoInvalidoException("O arquivo está vazio.");
        }

        ExtratoLido extrato = ler(arquivo, colunas);
        List<LancamentoLido> lidos = extrato.lancamentos();
        if (lidos.size() > MAXIMO_DE_LANCAMENTOS) {
            throw new ExtratoInvalidoException("O extrato tem %d lançamentos, e o máximo por importação é %d. "
                    .formatted(lidos.size(), MAXIMO_DE_LANCAMENTOS) + "Baixe um período menor no app do banco.");
        }

        List<String> ids = lidos.stream().map(lido -> lido.idExterno(usuarioId)).toList();
        List<Existente> existentes = existentes(usuarioId, lidos, ids);
        Sugestoes sugestoes = sugestoes(usuarioId);

        // Primeiro os já importados (mesmo id externo): cada lançamento existente "casa" com uma
        // linha só, e os que casaram não servem de "parecido" para outra linha.
        Set<UUID> usados = new HashSet<>();
        Set<String> idsNoArquivo = new HashSet<>();
        SituacaoNaPrevia[] situacoes = new SituacaoNaPrevia[lidos.size()];
        for (int i = 0; i < lidos.size(); i++) {
            String id = ids.get(i);
            if (id == null) {
                continue;
            }
            Existente mesmoId = existentes.stream()
                    .filter(e -> id.equals(e.idExterno()) && !usados.contains(e.id()))
                    .findFirst().orElse(null);
            if (mesmoId != null) {
                usados.add(mesmoId.id());
                situacoes[i] = SituacaoNaPrevia.JA_IMPORTADO;
            } else if (!idsNoArquivo.add(id)) {
                // O mesmo lançamento duas vezes no arquivo: só o primeiro entra.
                situacoes[i] = SituacaoNaPrevia.JA_IMPORTADO;
            }
        }

        List<LinhaDaPreviaResponse> linhas = new ArrayList<>();
        for (int i = 0; i < lidos.size(); i++) {
            LancamentoLido lido = lidos.get(i);
            LancamentoParecidoResponse parecido = null;
            SituacaoNaPrevia situacao = situacoes[i];
            if (situacao == null) {
                Existente igual = existentes.stream()
                        .filter(e -> !usados.contains(e.id()) && e.data().equals(lido.data())
                                && e.valor().compareTo(lido.valor()) == 0 && e.tipo() == lido.tipo())
                        .findFirst().orElse(null);
                if (igual != null) {
                    usados.add(igual.id());
                    situacao = SituacaoNaPrevia.TALVEZ_JA_LANCADO;
                    parecido = new LancamentoParecidoResponse(igual.id(), igual.data(), igual.valor(),
                            igual.descricao(), igual.categoria());
                } else {
                    situacao = SituacaoNaPrevia.NOVO;
                }
            }
            linhas.add(new LinhaDaPreviaResponse(lido.data(), lido.descricao(), lido.valor(), lido.tipo(),
                    CategoriaResponse.de(sugestoes.para(lido)), situacao, ids.get(i), parecido));
        }

        LocalDate de = lidos.stream().map(LancamentoLido::data).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate ate = lidos.stream().map(LancamentoLido::data).max(Comparator.naturalOrder()).orElseThrow();
        return new PreviaDaImportacaoResponse(extrato.origem(), de, ate, List.copyOf(linhas));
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

    /** Um lançamento que já está no app, para comparar com o extrato. */
    private record Existente(UUID id, LocalDate data, BigDecimal valor, TipoCategoria tipo,
                             String descricao, String categoria, String idExterno) {
    }

    /**
     * Os lançamentos da pessoa no período do extrato e os que já têm um dos ids externos do
     * extrato (que podem estar fora do período, se a data mudou no banco). O filtro por
     * {@code usuario_id} vem junto do RLS (ADR-0034).
     */
    private List<Existente> existentes(UUID usuarioId, List<LancamentoLido> lidos, List<String> ids) {
        LocalDate de = lidos.stream().map(LancamentoLido::data).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate ate = lidos.stream().map(LancamentoLido::data).max(Comparator.naturalOrder()).orElseThrow();
        // Os hashes só têm letras e números: juntos por vírgula, viram um array no SQL (string_to_array).
        String comId = String.join(",", ids.stream().filter(id -> id != null).distinct().toList());
        return jdbc.query("""
                        SELECT t.id, t.data, t.valor, c.tipo, t.descricao, c.nome AS categoria, t.id_externo
                        FROM transacao t
                        JOIN categoria c ON c.id = t.categoria_id
                        WHERE t.usuario_id = ?
                          AND (t.data BETWEEN ? AND ? OR t.id_externo = ANY (string_to_array(?, ',')))
                        ORDER BY t.data, t.criado_em, t.id
                        """,
                (linha, n) -> new Existente(
                        linha.getObject("id", UUID.class),
                        linha.getObject("data", LocalDate.class),
                        linha.getBigDecimal("valor"),
                        TipoCategoria.valueOf(linha.getString("tipo")),
                        linha.getString("descricao"),
                        linha.getString("categoria"),
                        linha.getString("id_externo")),
                usuarioId, de, ate, comId);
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
        return new Sugestoes(historico, tolerante, doSistema, padroes);
    }

    private record Sugestoes(Map<ChaveDoHistorico, Categoria> historico, Map<ChaveDoHistorico, Categoria> tolerante,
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
     */
    @Transactional
    public ImportacaoConcluidaResponse confirmar(ConfirmarImportacaoRequest request) {
        UUID usuarioId = usuarioAtual.id();
        Map<UUID, Categoria> visiveis = new HashMap<>();
        categorias.findVisiveis(usuarioId).forEach(categoria -> visiveis.put(categoria.getId(), categoria));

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
        }

        int salvos = 0;
        BigDecimal receitas = BigDecimal.ZERO.setScale(2);
        BigDecimal despesas = BigDecimal.ZERO.setScale(2);
        Instant agora = Instant.now(clock);
        for (LancamentoImportadoRequest lancamento : lancamentos) {
            Categoria categoria = visiveis.get(lancamento.categoriaId());
            int gravados = transacoes.inserirImportado(UUID.randomUUID(), usuarioId, categoria.getId(),
                    lancamento.valor(), lancamento.data(), Textos.descricao(lancamento.descricao()),
                    lancamento.idExterno(), agora);
            if (gravados == 0) {
                continue;
            }
            salvos++;
            if (categoria.getTipo() == TipoCategoria.RECEITA) {
                receitas = receitas.add(lancamento.valor());
            } else {
                despesas = despesas.add(lancamento.valor());
            }
        }
        return new ImportacaoConcluidaResponse(salvos, lancamentos.size() - salvos, receitas, despesas);
    }
}
