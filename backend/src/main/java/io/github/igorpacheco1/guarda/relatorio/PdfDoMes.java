package io.github.igorpacheco1.guarda.relatorio;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import org.openpdf.text.Document;
import org.openpdf.text.DocumentException;
import org.openpdf.text.Element;
import org.openpdf.text.Font;
import org.openpdf.text.PageSize;
import org.openpdf.text.Paragraph;
import org.openpdf.text.Phrase;
import org.openpdf.text.Rectangle;
import org.openpdf.text.pdf.BaseFont;
import org.openpdf.text.pdf.PdfPCell;
import org.openpdf.text.pdf.PdfPTable;
import org.openpdf.text.pdf.PdfWriter;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;

/**
 * Desenha o PDF do mês com o OpenPDF (ADR-0037, #270): cabeçalho, resumo, gastos e receitas por
 * categoria e a lista de lançamentos, tudo em tabelas.
 *
 * <p>Só desenha: os números chegam prontos em {@link DadosDoMes}. A fonte é a Manrope do app,
 * embutida no arquivo (licença OFL, em {@code resources/fontes}), para os acentos saírem certos em
 * qualquer leitor de PDF e o arquivo ter a cara do Guardá.
 */
@Component
public class PdfDoMes {

    private static final Locale PORTUGUES = Locale.forLanguageTag("pt-BR");
    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATA_E_HORA = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    // As cores do tema claro do app (docs/design-system.md).
    private static final Color TEXTO = new Color(0x1d, 0x1e, 0x20);
    private static final Color SECUNDARIO = new Color(0x55, 0x58, 0x5e);
    private static final Color DESTAQUE = new Color(0xb4, 0x50, 0x1f);
    private static final Color RECEITA = new Color(0x27, 0x6b, 0x43);
    private static final Color BORDA = new Color(0xe7, 0xe3, 0xde);
    private static final Color FUNDO_DO_CABECALHO = new Color(0xfa, 0xf9, 0xf7);
    /** O laranja da marca, só no nome do app, como na logo. */
    private static final Color GUARA = new Color(0xd9, 0x62, 0x2b);

    private final BaseFont normal;
    private final BaseFont forte;

    public PdfDoMes() {
        this.normal = fonte("fontes/Manrope-Medium.ttf");
        this.forte = fonte("fontes/Manrope-Bold.ttf");
    }

    /** O PDF pronto, em bytes. Um mês tem no máximo algumas centenas de lançamentos: cabe na memória. */
    public byte[] gerar(DadosDoMes dados) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        Document documento = new Document(PageSize.A4, 40, 40, 40, 40);
        PdfWriter.getInstance(documento, saida);
        documento.addTitle("Guardá: resumo de " + nomeDoMes(dados));
        documento.addCreator("Guardá");
        documento.open();
        try {
            cabecalho(documento, dados);
            resumo(documento, dados);
            porCategoria(documento, "Despesas por categoria", dados, TipoCategoria.DESPESA, dados.despesas());
            porCategoria(documento, "Receitas por categoria", dados, TipoCategoria.RECEITA, dados.receitas());
            lancamentos(documento, dados);
        } finally {
            documento.close();
        }
        return saida.toByteArray();
    }

    private void cabecalho(Document documento, DadosDoMes dados) {
        documento.add(new Paragraph("Guardá", fonte(forte, 14, GUARA)));
        Paragraph titulo = new Paragraph("Resumo de " + nomeDoMes(dados), fonte(forte, 22, TEXTO));
        titulo.setSpacingBefore(4);
        documento.add(titulo);
        Paragraph gerado = new Paragraph("Gerado em " + DATA_E_HORA.format(dados.geradoEm()) + " (horário de Brasília)",
                fonte(normal, 9, SECUNDARIO));
        gerado.setSpacingAfter(16);
        documento.add(gerado);
    }

    private void resumo(Document documento, DadosDoMes dados) {
        PdfPTable tabela = tabela(new float[]{1, 1, 1});
        for (String rotulo : List.of("Receitas", "Despesas", "Saldo do mês")) {
            tabela.addCell(celula(rotulo, fonte(normal, 9, SECUNDARIO), Element.ALIGN_LEFT, null));
        }
        tabela.addCell(celula("+ " + dinheiro(dados.receitas()), fonte(forte, 14, RECEITA), Element.ALIGN_LEFT, null));
        tabela.addCell(celula("− " + dinheiro(dados.despesas()), fonte(forte, 14, TEXTO), Element.ALIGN_LEFT, null));
        BigDecimal saldo = dados.saldo();
        String sinal = saldo.signum() < 0 ? "− " : "";
        tabela.addCell(celula(sinal + dinheiro(saldo.abs()), fonte(forte, 14, DESTAQUE), Element.ALIGN_LEFT, null));
        tabela.setSpacingAfter(16);
        documento.add(tabela);
    }

    private void porCategoria(Document documento, String titulo, DadosDoMes dados,
                              TipoCategoria tipo, BigDecimal totalDoTipo) {
        List<DadosDoMes.Categoria> doTipo = dados.categorias().stream().filter(c -> c.tipo() == tipo).toList();
        if (doTipo.isEmpty()) {
            return;
        }
        documento.add(tituloDeSecao(titulo));
        PdfPTable tabela = tabela(new float[]{5, 3, 2});
        cabecalhoDaTabela(tabela, "Categoria", "Valor", "% do total");
        for (DadosDoMes.Categoria categoria : doTipo) {
            Font texto = fonte(normal, 10, TEXTO);
            tabela.addCell(celula(categoria.nome(), texto, Element.ALIGN_LEFT, BORDA));
            tabela.addCell(celula(dinheiro(categoria.total()), texto, Element.ALIGN_RIGHT, BORDA));
            tabela.addCell(celula(porcentagem(categoria.total(), totalDoTipo), texto, Element.ALIGN_RIGHT, BORDA));
        }
        tabela.setSpacingAfter(16);
        documento.add(tabela);
    }

    private void lancamentos(Document documento, DadosDoMes dados) {
        documento.add(tituloDeSecao("Lançamentos"));
        if (dados.lancamentos().isEmpty()) {
            documento.add(new Paragraph("Nenhum lançamento neste mês.", fonte(normal, 10, SECUNDARIO)));
            return;
        }
        PdfPTable tabela = tabela(new float[]{2, 3, 5, 3});
        cabecalhoDaTabela(tabela, "Data", "Categoria", "Descrição", "Valor");
        for (DadosDoMes.Lancamento lancamento : dados.lancamentos()) {
            Font texto = fonte(normal, 10, TEXTO);
            boolean receita = lancamento.tipo() == TipoCategoria.RECEITA;
            tabela.addCell(celula(DATA.format(lancamento.data()), texto, Element.ALIGN_LEFT, BORDA));
            tabela.addCell(celula(lancamento.categoria(), texto, Element.ALIGN_LEFT, BORDA));
            String descricao = lancamento.descricao() == null ? "" : lancamento.descricao();
            tabela.addCell(celula(descricao, fonte(normal, 10, SECUNDARIO), Element.ALIGN_LEFT, BORDA));
            // Receita e despesa também se diferenciam pelo sinal, não só pela cor (design system).
            tabela.addCell(celula((receita ? "+ " : "− ") + dinheiro(lancamento.valor()),
                    fonte(forte, 10, receita ? RECEITA : TEXTO), Element.ALIGN_RIGHT, BORDA));
        }
        documento.add(tabela);
    }

    private Paragraph tituloDeSecao(String texto) {
        Paragraph titulo = new Paragraph(texto, fonte(forte, 13, TEXTO));
        titulo.setSpacingAfter(6);
        return titulo;
    }

    /** As tabelas repetem o cabeçalho quando passam para a página seguinte. */
    private void cabecalhoDaTabela(PdfPTable tabela, String... colunas) {
        for (int i = 0; i < colunas.length; i++) {
            int alinhamento = i == 0 || colunas[i].equals("Categoria") || colunas[i].equals("Descrição")
                    ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT;
            PdfPCell celula = celula(colunas[i], fonte(forte, 9, SECUNDARIO), alinhamento, BORDA);
            celula.setBackgroundColor(FUNDO_DO_CABECALHO);
            tabela.addCell(celula);
        }
        tabela.setHeaderRows(1);
    }

    private static PdfPTable tabela(float[] larguras) {
        PdfPTable tabela = new PdfPTable(larguras);
        tabela.setWidthPercentage(100);
        return tabela;
    }

    /** Uma célula sem bordas laterais; com {@code linha}, um divisor fino embaixo. */
    private static PdfPCell celula(String texto, Font fonte, int alinhamento, Color linha) {
        PdfPCell celula = new PdfPCell(new Phrase(texto, fonte));
        celula.setHorizontalAlignment(alinhamento);
        celula.setPaddingTop(5);
        celula.setPaddingBottom(7);
        celula.setPaddingLeft(4);
        celula.setPaddingRight(4);
        if (linha == null) {
            celula.setBorder(Rectangle.NO_BORDER);
        } else {
            celula.setBorder(Rectangle.BOTTOM);
            celula.setBorderColor(linha);
        }
        return celula;
    }

    private static Font fonte(BaseFont base, float tamanho, Color cor) {
        return new Font(base, tamanho, Font.NORMAL, cor);
    }

    /** {@code novembro de 2026}. */
    static String nomeDoMes(DadosDoMes dados) {
        return dados.mes().getMonth().getDisplayName(TextStyle.FULL, PORTUGUES) + " de " + dados.mes().getYear();
    }

    /** {@code R$ 1.234,50}. */
    static String dinheiro(BigDecimal valor) {
        DecimalFormat formato = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(PORTUGUES));
        return "R$ " + formato.format(valor);
    }

    /** {@code 45,3%} da parte no total. Total zero não acontece (a categoria só aparece se teve valor), mas dá {@code 0,0%}. */
    static String porcentagem(BigDecimal parte, BigDecimal total) {
        if (total.signum() == 0) {
            return "0,0%";
        }
        BigDecimal porcento = parte.multiply(BigDecimal.valueOf(100)).divide(total, 1, RoundingMode.HALF_UP);
        return porcento.toPlainString().replace('.', ',') + "%";
    }

    private static BaseFont fonte(String caminho) {
        try (InputStream arquivo = new ClassPathResource(caminho).getInputStream()) {
            byte[] bytes = arquivo.readAllBytes();
            // IDENTITY_H + EMBEDDED: só as letras usadas entram no PDF, com o mapa que permite copiar o texto.
            return BaseFont.createFont(caminho, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, true, bytes, null);
        } catch (IOException e) {
            throw new UncheckedIOException("Fonte do PDF não encontrada: " + caminho, e);
        } catch (DocumentException e) {
            throw new IllegalStateException("Fonte do PDF inválida: " + caminho, e);
        }
    }
}
