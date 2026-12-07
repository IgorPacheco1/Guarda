package io.github.igorpacheco1.guarda.exportacao;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Exporta tudo o que a pessoa guardou num {@code .zip} com CSV (ADR-0036, #268): a portabilidade
 * da LGPD.
 *
 * <p>O arquivo é escrito direto na resposta, enquanto as linhas saem do banco: nada é montado
 * inteiro na memória nem gravado em disco, e nada fica guardado no servidor. Por isso as
 * transações são lidas com {@link JdbcTemplate} e um {@link RowCallbackHandler} (uma linha por
 * vez, em lotes de {@value #LOTE}), e não com uma lista de entidades.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExportacaoService {

    static final String TRANSACOES = "transacoes.csv";
    static final String CATEGORIAS = "categorias.csv";
    static final String LEIAME = "LEIAME.txt";

    /** Quantas linhas o banco manda de cada vez. Sem isso, o driver do PostgreSQL traz tudo de uma vez. */
    static final int LOTE = 500;

    /** O "lançado em" sai no horário de Brasília, como o resto do app mostra os dias. */
    static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    private static final DateTimeFormatter DATA_E_HORA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    /**
     * O filtro por {@code usuario_id} é a primeira barreira; o RLS do banco é a segunda
     * (ADR-0025, ADR-0034). Em ordem de data, como num extrato.
     */
    private static final String SQL_TRANSACOES = """
            SELECT t.data, c.tipo, c.nome AS categoria, t.valor, t.descricao, t.criado_em
            FROM transacao t
            JOIN categoria c ON c.id = t.categoria_id
            WHERE t.usuario_id = ?
            ORDER BY t.data, t.criado_em, t.id
            """;

    private final JdbcTemplate jdbc;
    private final CategoriaRepository categorias;
    private final UsuarioAtual usuarioAtual;

    /**
     * Escreve o {@code .zip} em {@code saida}. Não fecha {@code saida}: quem abriu (o servidor, para
     * a resposta) é quem fecha.
     */
    public void exportar(OutputStream saida) throws IOException {
        UUID usuarioId = usuarioAtual.id();
        ZipOutputStream zip = new ZipOutputStream(saida, StandardCharsets.UTF_8);
        // O Writer não é fechado: fechar ele fecharia o zip e a resposta junto.
        Writer texto = new BufferedWriter(new OutputStreamWriter(zip, StandardCharsets.UTF_8));

        zip.putNextEntry(new ZipEntry(TRANSACOES));
        escreverTransacoes(texto, usuarioId);
        terminar(texto, zip);

        zip.putNextEntry(new ZipEntry(CATEGORIAS));
        escreverCategorias(texto, usuarioId);
        terminar(texto, zip);

        zip.putNextEntry(new ZipEntry(LEIAME));
        escreverLeiame(texto);
        terminar(texto, zip);

        zip.finish();
    }

    private void escreverTransacoes(Writer texto, UUID usuarioId) throws IOException {
        texto.write(Csv.BOM);
        texto.write(Csv.linha("Data", "Tipo", "Categoria", "Valor", "Descrição", "Lançado em"));
        RowCallbackHandler porLinha = linha -> {
            try {
                texto.write(Csv.linha(
                        Csv.data(linha.getObject("data", LocalDate.class)),
                        nomeDoTipo(TipoCategoria.valueOf(linha.getString("tipo"))),
                        linha.getString("categoria"),
                        Csv.valor(linha.getBigDecimal("valor")),
                        linha.getString("descricao"),
                        DATA_E_HORA.format(linha.getObject("criado_em", OffsetDateTime.class).atZoneSameInstant(FUSO))));
            } catch (IOException e) {
                // O RowCallbackHandler não pode lançar IOException; ela volta a ser IOException em exportar().
                throw new UncheckedIOException(e);
            }
        };
        try {
            jdbc.query(conexao -> {
                PreparedStatement consulta = conexao.prepareStatement(SQL_TRANSACOES);
                consulta.setFetchSize(LOTE);
                consulta.setObject(1, usuarioId);
                return consulta;
            }, porLinha);
        } catch (UncheckedIOException e) {
            throw e.getCause();
        }
    }

    /** As categorias que a pessoa enxerga: as dela e as do sistema, que os lançamentos também usam. */
    private void escreverCategorias(Writer texto, UUID usuarioId) throws IOException {
        texto.write(Csv.BOM);
        texto.write(Csv.linha("Nome", "Tipo", "Ícone", "Cor", "Padrão do app"));
        for (Categoria categoria : categorias.findVisiveis(usuarioId)) {
            texto.write(Csv.linha(
                    categoria.getNome(),
                    nomeDoTipo(categoria.getTipo()),
                    categoria.getIcone(),
                    categoria.getCor(),
                    categoria.isSistema() ? "Sim" : "Não"));
        }
    }

    private void escreverLeiame(Writer texto) throws IOException {
        texto.write(Csv.BOM);
        try (InputStream leiame = new ClassPathResource("exportacao/LEIAME.txt").getInputStream()) {
            texto.write(new String(leiame.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private static void terminar(Writer texto, ZipOutputStream zip) throws IOException {
        texto.flush();
        zip.closeEntry();
    }

    private static String nomeDoTipo(TipoCategoria tipo) {
        return tipo == TipoCategoria.RECEITA ? "Receita" : "Despesa";
    }
}
