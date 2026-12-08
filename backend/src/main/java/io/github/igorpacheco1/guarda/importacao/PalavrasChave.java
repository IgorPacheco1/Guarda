package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * Palavras que costumam aparecer na descrição do banco e a categoria do sistema que elas indicam
 * (#327, ADR-0038): "Uber" é Transporte, "iFood" é Alimentação fora. É o terceiro palpite da
 * importação, depois do histórico da própria pessoa: serve para a primeira importação não vir quase
 * toda em "Outras despesas".
 *
 * <p>As palavras estão escritas como {@link Textos#chave} deixa a descrição (sem acento, minúsculas,
 * sem números) e só valem como palavra inteira: "bar" acha "Bar do Zé", mas não "Barbearia". A
 * expressão mais longa ganha ("uber eats" é Alimentação fora, e não Transporte). Ficam no código, e
 * não no banco: mudar a lista é mudar o comportamento, e isso passa por revisão e testes.
 */
final class PalavrasChave {

    /** Expressões que contêm uma palavra-chave, mas não são aquela categoria: não indicam nada. */
    private static final List<String> IGNORADAS = List.of(
            "mercado livre", "mercado pago", "mercadopago", "pao de acucar card");

    private static final Map<String, List<String>> DESPESAS = Map.ofEntries(
            Map.entry("Transporte", List.of(
                    "uber", "cabify", "taxi", "buser", "blablacar", "posto", "postos", "auto posto",
                    "combustivel", "combustiveis", "gasolina", "shell", "ipiranga", "petrobras",
                    "estacionamento", "pedagio", "sem parar", "conectcar", "veloe", "metro", "onibus")),
            Map.entry("Alimentação fora", List.of(
                    "ifood", "ifd", "uber eats", "rappi", "aiqfome", "restaurante", "lanchonete", "lanches",
                    "padaria", "panificadora", "pizzaria", "hamburgueria", "burger", "mcdonalds",
                    "mc donalds", "subway", "habibs", "outback", "cafeteria", "starbucks", "bar", "boteco",
                    "sorveteria", "acai", "churrascaria", "delivery")),
            Map.entry("Mercado", List.of(
                    "supermercado", "supermercados", "mercado", "mercearia", "atacadao", "atacarejo",
                    "assai", "carrefour", "pao de acucar", "hortifruti", "sacolao", "verdemar",
                    "super nosso", "supernosso", "mart minas", "acougue")),
            Map.entry("Saúde", List.of(
                    "farmacia", "farmacias", "drogaria", "drogarias", "droga raia", "drogasil",
                    "pague menos", "hospital", "clinica", "laboratorio", "odontologia", "unimed",
                    "hapvida", "amil")),
            Map.entry("Assinaturas", List.of(
                    "netflix", "spotify", "disney", "hbo", "prime video", "amazon prime",
                    "youtube premium", "globoplay", "deezer", "icloud", "google one", "paramount",
                    "crunchyroll", "chatgpt", "openai")),
            Map.entry("Contas da casa", List.of(
                    "luz", "energia", "cemig", "enel", "copasa", "sabesp", "saneamento", "comgas",
                    "internet", "telefone", "vivo", "claro", "tim")),
            Map.entry("Moradia", List.of("aluguel", "condominio", "imobiliaria")),
            Map.entry("Educação", List.of(
                    "escola", "colegio", "faculdade", "universidade", "mensalidade escolar", "udemy",
                    "alura", "livraria")),
            Map.entry("Lazer", List.of(
                    "cinema", "cinemark", "ingresso", "ingressos", "sympla", "steam", "playstation",
                    "xbox", "nintendo", "teatro")),
            Map.entry("Vestuário", List.of(
                    "renner", "riachuelo", "zara", "shein", "hering", "centauro", "netshoes", "calcados")),
            Map.entry("Cuidados pessoais", List.of(
                    "salao", "barbearia", "cabeleireiro", "academia", "smartfit", "smart fit",
                    "perfumaria", "boticario")),
            Map.entry("Impostos e taxas", List.of(
                    "iptu", "ipva", "darf", "detran", "tarifa", "anuidade", "iof")),
            Map.entry("Dívidas e empréstimos", List.of(
                    "emprestimo", "financiamento", "consignado")));

    private static final Map<String, List<String>> RECEITAS = Map.ofEntries(
            Map.entry("Salário", List.of("salario", "salarios", "folha de pagamento", "proventos")),
            Map.entry("Rendimentos", List.of("rendimento", "rendimentos", "juros", "dividendos", "cdb")),
            Map.entry("Benefícios", List.of(
                    "beneficio", "inss", "aposentadoria", "fgts", "bolsa familia", "seguro desemprego",
                    "auxilio")));

    /** Uma palavra (ou expressão) e a categoria que ela indica, com espaço nas pontas para achar palavra inteira. */
    private record Regra(String procurada, String categoria) {
    }

    private static final List<Regra> REGRAS_DAS_DESPESAS = regras(DESPESAS);
    private static final List<Regra> REGRAS_DAS_RECEITAS = regras(RECEITAS);

    private PalavrasChave() {
    }

    /**
     * O nome da categoria do sistema que a descrição indica, só entre as do mesmo tipo. Vazio
     * quando nenhuma palavra aparece.
     *
     * @param chave a descrição como {@link Textos#chave} deixa
     */
    static Optional<String> categoria(String chave, TipoCategoria tipo) {
        if (chave == null) {
            return Optional.empty();
        }
        String texto = " " + chave + " ";
        for (String ignorada : IGNORADAS) {
            texto = texto.replace(" " + ignorada + " ", " ");
        }
        String procurado = texto;
        List<Regra> regras = tipo == TipoCategoria.RECEITA ? REGRAS_DAS_RECEITAS : REGRAS_DAS_DESPESAS;
        return regras.stream()
                .filter(regra -> procurado.contains(regra.procurada()))
                .map(Regra::categoria)
                .findFirst();
    }

    /** Todas as categorias que a lista cita: o teste confere que cada uma existe no banco. */
    static Stream<String> categoriasCitadas() {
        return Stream.concat(DESPESAS.keySet().stream(), RECEITAS.keySet().stream());
    }

    /** As expressões com mais palavras primeiro; no empate, a ordem alfabética, para o resultado não depender do Map. */
    private static List<Regra> regras(Map<String, List<String>> porCategoria) {
        return porCategoria.entrySet().stream()
                .flatMap(entrada -> entrada.getValue().stream()
                        .map(palavra -> new Regra(" " + palavra + " ", entrada.getKey())))
                .sorted(Comparator.comparingInt((Regra regra) -> -regra.procurada().split(" ").length)
                        .thenComparing(Regra::procurada))
                .toList();
    }
}
