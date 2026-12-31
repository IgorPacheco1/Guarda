package io.github.igorpacheco1.guarda.transacao;

import io.github.igorpacheco1.guarda.categoria.Categoria;
import io.github.igorpacheco1.guarda.categoria.CategoriaRepository;
import io.github.igorpacheco1.guarda.categoria.TipoCategoria;
import io.github.igorpacheco1.guarda.shared.Brasilia;
import io.github.igorpacheco1.guarda.shared.CampoInvalidoException;
import io.github.igorpacheco1.guarda.shared.PaginaResponse;
import io.github.igorpacheco1.guarda.transacao.dto.CriarTransacaoRequest;
import io.github.igorpacheco1.guarda.transacao.dto.ResumoDiarioResponse;
import io.github.igorpacheco1.guarda.transacao.dto.ResumoMensalResponse;
import io.github.igorpacheco1.guarda.transacao.dto.ResumoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.SaldoResponse;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoRequest;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse;
import io.github.igorpacheco1.guarda.usuario.UsuarioAtual;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Slice;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Regras de negócio das transações.
 *
 * <ul>
 *   <li>Cada pessoa vê e altera só as próprias transações (#129): a de outra pessoa responde 404,
 *       igual a um id que não existe. O dono vem da sessão, nunca do cliente.</li>
 *   <li>A categoria é obrigatória e precisa existir E ser uma que a pessoa enxerga (do sistema ou
 *       dela); senão, 400 no campo {@code categoriaId}.</li>
 *   <li>Descrição em branco vira "sem descrição" ({@code null}); espaços nas pontas são removidos.</li>
 *   <li>Na edição, a categoria pode mudar, inclusive para uma de outro tipo.</li>
 *   <li>A data precisa estar entre 1 ano antes e 1 ano depois de hoje, para pegar erros de
 *       digitação ("2062" no lugar de "2026"). Na edição, só é conferida se a data mudou:
 *       assim um lançamento antigo continua podendo ter a descrição corrigida (decisão da #20).</li>
 *   <li>A listagem é paginada (#92): páginas a partir de 1, de 1 a 100 itens. Os filtros (#93)
 *       se combinam; valores não podem ser negativos e o mínimo não passa do máximo.</li>
 *   <li>Criação idempotente (#19): o cliente pode enviar o próprio id. Reenviar o mesmo id com
 *       os mesmos dados devolve a transação existente, sem duplicar; com dados diferentes, 409.</li>
 *   <li>O id de uma transação excluída fica guardado e não pode ser usado de novo por quem a
 *       excluiu: 410 (#98). Um id que já é de outra pessoa dá 409, sem dizer de quem (#129).</li>
 * </ul>
 *
 * <p>As regras de valor e de descrição ficam nos DTOs de entrada (Bean Validation).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TransacaoService {

    /** Distância máxima entre a data do lançamento e hoje, para trás e para frente. */
    private static final Period LIMITE_DA_DATA = Period.ofYears(1);

    private static final BigDecimal CEM = BigDecimal.valueOf(100);

    /** Maior texto aceito na busca pela descrição: o mesmo tamanho máximo da descrição. */
    static final int TAMANHO_MAXIMO_DA_BUSCA = 255;

    /** Maior página que um cliente pode pedir (#92). */
    public static final int TAMANHO_MAXIMO_DA_PAGINA = 100;

    /** Maior período do gasto por dia (#189): um mês. Evita alguém pedir 200 anos de dias. */
    public static final int MAXIMO_DE_DIAS_DO_RESUMO_DIARIO = 31;

    /** Maior período da soma por mês (#398): dez anos. */
    public static final int MAXIMO_DE_MESES_DO_RESUMO_MENSAL = 120;

    private static final DateTimeFormatter FORMATO_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final TransacaoRepository repository;
    private final CategoriaRepository categoriaRepository;
    private final Clock clock;
    private final UsuarioAtual usuarioAtual;

    /**
     * Uma página das transações que atendem ao filtro, da mais recente para a mais antiga. Os
     * filtros preenchidos se combinam; sem nenhum, todas (#93).
     *
     * @param pagina  número da página, começando em 1 (na API; o Spring conta a partir de 0)
     * @param tamanho quantas transações por página, de 1 a {@value #TAMANHO_MAXIMO_DA_PAGINA}
     */
    public PaginaResponse<TransacaoResponse> listar(FiltroDeTransacoes filtro, int pagina, int tamanho) {
        validarPaginacao(pagina, tamanho);
        FiltroDeTransacoes filtroValidado = validarFiltro(filtro);
        Slice<Transacao> transacoes = repository.buscar(usuarioAtual.id(), filtroValidado, pagina - 1, tamanho);
        Map<UUID, CompraDoLancamento> noCartao = noCartao(transacoes.getContent());
        return PaginaResponse.de(transacoes.map(t -> TransacaoResponse.de(t, noCartao.get(t.getId()))));
    }

    /** Os lançamentos no formato da API, cada um com o cartão dele. Também usado na cópia offline (#407). */
    public List<TransacaoResponse> responder(List<Transacao> transacoes) {
        Map<UUID, CompraDoLancamento> noCartao = noCartao(transacoes);
        return transacoes.stream().map(t -> TransacaoResponse.de(t, noCartao.get(t.getId()))).toList();
    }

    /** As compras no cartão entre os lançamentos, pelo id. Uma consulta para todos, e não uma por lançamento. */
    private Map<UUID, CompraDoLancamento> noCartao(List<Transacao> transacoes) {
        if (transacoes.isEmpty()) {
            return Map.of();
        }
        return repository.buscarNoCartao(usuarioAtual.id(), transacoes.stream().map(Transacao::getId).toList()).stream()
                .collect(Collectors.toMap(CompraDoLancamento::getTransacaoId, compra -> compra));
    }

    /** Receitas, despesas e saldo do período. Período sem transações dá tudo zero. */
    public SaldoResponse calcularSaldo(LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        TotaisDoPeriodo totais = repository.somarPorTipo(usuarioAtual.id(), de, ate);
        // setScale(2): o zero do COALESCE vem sem casas decimais; assim tudo sai como 0.00.
        // UNNECESSARY: os valores já têm no máximo 2 casas, então nunca há arredondamento.
        BigDecimal receitas = totais.getReceitas().setScale(2, RoundingMode.UNNECESSARY);
        BigDecimal despesas = totais.getDespesas().setScale(2, RoundingMode.UNNECESSARY);
        return new SaldoResponse(de, ate, receitas, despesas, receitas.subtract(despesas));
    }

    /**
     * Resumo por categoria do período (#95): total, quantidade e percentual de cada categoria
     * sobre o total do seu tipo, com receitas e despesas separadas.
     *
     * <p>A conta do percentual fica aqui, e não no app, para toda tela mostrar o mesmo número,
     * arredondado do mesmo jeito. É feita em {@code BigDecimal} (ADR-0007): primeiro multiplica
     * por 100, depois divide, para não perder casas no meio da conta.
     */
    public ResumoResponse resumir(LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        List<TotalDaCategoria> linhas = repository.somarPorCategoria(usuarioAtual.id(), de, ate);
        return new ResumoResponse(de, ate,
                resumirTipo(linhas, TipoCategoria.RECEITA),
                resumirTipo(linhas, TipoCategoria.DESPESA));
    }

    /**
     * Gasto por dia do período (#189): as despesas de cada dia, de {@code de} até {@code ate}, com
     * zero nos dias sem gasto. O banco só devolve os dias com gasto; o resto é completado aqui,
     * percorrendo o período dia a dia ({@code datesUntil}), porque assim o gráfico recebe sempre um
     * item por dia, sem buracos.
     *
     * <p>O período tem no máximo {@value #MAXIMO_DE_DIAS_DO_RESUMO_DIARIO} dias.
     */
    public ResumoDiarioResponse resumirPorDia(LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        if (ChronoUnit.DAYS.between(de, ate) >= MAXIMO_DE_DIAS_DO_RESUMO_DIARIO) {
            throw new CampoInvalidoException("ate",
                    "O período pode ter no máximo %d dias.".formatted(MAXIMO_DE_DIAS_DO_RESUMO_DIARIO));
        }
        Map<LocalDate, BigDecimal> gastoPorDia = repository.somarDespesasPorDia(usuarioAtual.id(), de, ate).stream()
                .collect(Collectors.toMap(TotalDoDia::data, TotalDoDia::total));
        List<ResumoDiarioResponse.GastoDoDia> dias = de.datesUntil(ate.plusDays(1))
                .map(dia -> new ResumoDiarioResponse.GastoDoDia(dia,
                        gastoPorDia.getOrDefault(dia, BigDecimal.ZERO).setScale(2, RoundingMode.UNNECESSARY)))
                .toList();
        BigDecimal total = dias.stream()
                .map(ResumoDiarioResponse.GastoDoDia::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.UNNECESSARY);
        return new ResumoDiarioResponse(de, ate, total, dias);
    }

    /**
     * Receitas, despesas e saldo de cada mês do período (#398), com zero nos meses sem lançamento.
     * Como no gasto por dia, o banco só devolve os meses com lançamento, e o resto é completado aqui.
     *
     * <p>Só entram os dias de {@code de} até {@code ate}: se o período começa ou termina no meio de um
     * mês, esse mês soma só os dias pedidos. Assim o total é sempre igual ao do {@link #calcularSaldo}.
     *
     * <p>O período tem no máximo {@value #MAXIMO_DE_MESES_DO_RESUMO_MENSAL} meses.
     *
     * @param de primeiro dia, ou {@code null} para começar no mês do primeiro lançamento da pessoa
     */
    public ResumoMensalResponse resumirPorMes(LocalDate de, LocalDate ate) {
        LocalDate inicio = de == null && ate != null ? inicioDeTudo(ate) : de;
        validarPeriodo(inicio, ate);
        YearMonth primeiroMes = YearMonth.from(inicio);
        long quantidadeDeMeses = primeiroMes.until(YearMonth.from(ate), ChronoUnit.MONTHS) + 1;
        if (quantidadeDeMeses > MAXIMO_DE_MESES_DO_RESUMO_MENSAL) {
            throw new CampoInvalidoException("ate",
                    "O período pode ter no máximo %d meses.".formatted(MAXIMO_DE_MESES_DO_RESUMO_MENSAL));
        }
        Map<String, TotaisDoMes> totaisPorMes = repository.somarPorMes(usuarioAtual.id(), inicio, ate).stream()
                .collect(Collectors.toMap(TotaisDoMes::getMes, totais -> totais));
        List<ResumoMensalResponse.TotalDoMes> meses = Stream.iterate(primeiroMes, mes -> mes.plusMonths(1))
                .limit(quantidadeDeMeses)
                .map(mes -> totalDoMes(mes, totaisPorMes.get(mes.toString())))
                .toList();
        BigDecimal receitas = somar(meses.stream().map(ResumoMensalResponse.TotalDoMes::receitas));
        BigDecimal despesas = somar(meses.stream().map(ResumoMensalResponse.TotalDoMes::despesas));
        return new ResumoMensalResponse(inicio, ate, receitas, despesas, receitas.subtract(despesas), meses);
    }

    /**
     * Onde "tudo" começa: no dia 1 do mês do primeiro lançamento. Quem não tem lançamento até
     * {@code ate} recebe só o mês de {@code ate}, zerado. Quem tem mais de dez anos de lançamentos
     * recebe os dez últimos, em vez de um erro que a pessoa não teria como resolver.
     */
    private LocalDate inicioDeTudo(LocalDate ate) {
        YearMonth ultimoMes = YearMonth.from(ate);
        YearMonth primeiroMes = repository.buscarPrimeiraData(usuarioAtual.id())
                .map(YearMonth::from)
                .filter(mes -> mes.isBefore(ultimoMes))
                .orElse(ultimoMes);
        if (primeiroMes.until(ultimoMes, ChronoUnit.MONTHS) >= MAXIMO_DE_MESES_DO_RESUMO_MENSAL) {
            primeiroMes = ultimoMes.minusMonths(MAXIMO_DE_MESES_DO_RESUMO_MENSAL - 1L);
        }
        return primeiroMes.atDay(1);
    }

    /** @param totais o que o banco somou no mês, ou {@code null} se ele não teve lançamento */
    private static ResumoMensalResponse.TotalDoMes totalDoMes(YearMonth mes, TotaisDoMes totais) {
        BigDecimal receitas = totais == null ? BigDecimal.ZERO : totais.getReceitas();
        BigDecimal despesas = totais == null ? BigDecimal.ZERO : totais.getDespesas();
        receitas = receitas.setScale(2, RoundingMode.UNNECESSARY);
        despesas = despesas.setScale(2, RoundingMode.UNNECESSARY);
        return new ResumoMensalResponse.TotalDoMes(mes.toString(), receitas, despesas, receitas.subtract(despesas));
    }

    private static BigDecimal somar(Stream<BigDecimal> valores) {
        return valores.reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.UNNECESSARY);
    }

    private static ResumoResponse.ResumoDoTipo resumirTipo(List<TotalDaCategoria> linhas, TipoCategoria tipo) {
        // A consulta já vem ordenada; o filter mantém a ordem.
        List<TotalDaCategoria> doTipo = linhas.stream()
                .filter(linha -> TipoCategoria.valueOf(linha.getTipo()) == tipo)
                .toList();
        BigDecimal total = doTipo.stream()
                .map(TotalDaCategoria::getTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.UNNECESSARY);
        List<ResumoResponse.ResumoDaCategoria> categorias = doTipo.stream()
                .map(linha -> new ResumoResponse.ResumoDaCategoria(
                        linha.getId(),
                        linha.getNome(),
                        linha.getIcone(),
                        linha.getCor(),
                        linha.getTotal().setScale(2, RoundingMode.UNNECESSARY),
                        linha.getQuantidade(),
                        percentual(linha.getTotal(), total)))
                .toList();
        return new ResumoResponse.ResumoDoTipo(total, categorias);
    }

    /**
     * {@code parte} em relação ao {@code total}, de 0 a 100, com uma casa decimal. HALF_UP é o
     * arredondamento "de escola": 33,35 vira 33,4. O total nunca é zero aqui, porque só entram
     * categorias com lançamento, e todo lançamento tem valor positivo.
     */
    static BigDecimal percentual(BigDecimal parte, BigDecimal total) {
        return parte.multiply(CEM).divide(total, 1, RoundingMode.HALF_UP);
    }

    public TransacaoResponse buscar(UUID id) {
        return responder(List.of(buscarEntidade(id))).getFirst();
    }

    @Transactional
    public ResultadoDaCriacao criar(CriarTransacaoRequest request) {
        // Primeiro de tudo: um id de transação excluída não volta, mesmo que o resto do envio
        // também tenha problema. "Foi excluída" é a resposta que mais ajuda o app (#98).
        UUID usuarioId = usuarioAtual.id();
        if (request.id() != null && repository.foiExcluida(request.id(), usuarioId)) {
            throw new TransacaoExcluidaException();
        }
        validarData(request.data());
        Categoria categoria = buscarCategoria(request.categoriaId());
        String descricao = normalizarDescricao(request.descricao());
        UUID id = (request.id() != null) ? request.id() : UUID.randomUUID();

        int gravadas = repository.inserirSeNaoExistir(
                id, usuarioId, categoria.getId(), request.valor(), request.data(), descricao, Instant.now());
        // Se o id já existe mas é de OUTRA pessoa, a busca (que filtra o dono) vem vazia: é conflito
        // (409), e não 404, porque o id é do cliente e já está ocupado. Não diz de quem é (#129).
        Transacao transacao = repository.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(TransacaoConflitanteException::new);

        boolean criada = (gravadas == 1);
        if (!criada && !temOsMesmosDados(transacao, categoria, request.valor(), request.data(), descricao)) {
            throw new TransacaoConflitanteException();
        }
        return new ResultadoDaCriacao(TransacaoResponse.de(transacao), criada);
    }

    @Transactional
    public TransacaoResponse atualizar(UUID id, TransacaoRequest request) {
        Transacao transacao = buscarEntidade(id);
        if (!request.data().equals(transacao.getData())) {
            validarData(request.data());
        }
        Categoria categoria = buscarCategoria(request.categoriaId());
        // Uma parcela virar receita daria um estorno parcelado, que não existe (ADR-0045).
        if (categoria.getTipo() == TipoCategoria.RECEITA && repository.ehDeCompraParcelada(id, usuarioAtual.id())) {
            throw new CampoInvalidoException("categoriaId",
                    "Este lançamento é uma parcela de uma compra no cartão: escolha uma categoria de despesa.");
        }
        transacao.atualizar(
                categoria,
                request.valor(),
                request.data(),
                normalizarDescricao(request.descricao()));
        // Não precisa chamar save(): a entidade foi lida nesta transação, então o Hibernate
        // percebe a mudança e faz o UPDATE sozinho no fim do método ("dirty checking").
        return responder(List.of(transacao)).getFirst();
    }

    @Transactional
    public void excluir(UUID id) {
        repository.delete(buscarEntidade(id));
        // Na mesma transação do banco: ou as duas coisas acontecem, ou nenhuma (#98).
        repository.registrarExclusao(id, usuarioAtual.id(), Instant.now(clock));
    }

    private Transacao buscarEntidade(UUID id) {
        return repository.findByIdAndUsuarioId(id, usuarioAtual.id()).orElseThrow(TransacaoNaoEncontradaException::new);
    }

    /** A categoria do lançamento, se a pessoa enxerga ela; senão, 400. Também usada nas compras no cartão (#404). */
    public Categoria buscarCategoria(UUID categoriaId) {
        // Só do sistema ou do próprio usuário: a de outra pessoa dá o mesmo erro de uma inexistente.
        return categoriaRepository.findVisivelPorId(categoriaId, usuarioAtual.id())
                .orElseThrow(() -> new CampoInvalidoException("categoriaId", "Categoria não encontrada."));
    }

    /**
     * Compara um reenvio com o que já está gravado. O valor é comparado com {@code compareTo},
     * e não com {@code equals}, porque para o {@code equals} 52.9 e 52.90 são diferentes (ADR-0007).
     * A descrição já chega normalizada, então " Feira " e "Feira" contam como iguais.
     */
    private static boolean temOsMesmosDados(Transacao existente, Categoria categoria,
                                            BigDecimal valor, LocalDate data, String descricao) {
        return existente.getCategoria().getId().equals(categoria.getId())
                && existente.getValor().compareTo(valor) == 0
                && existente.getData().equals(data)
                && Objects.equals(existente.getDescricao(), descricao);
    }

    /**
     * A página e o tamanho vêm da URL, então qualquer cliente pode mandar qualquer número. O
     * limite do tamanho protege o servidor: sem ele, {@code tamanho=1000000} traria a tabela
     * inteira de uma vez, que é justamente o que a paginação existe para evitar.
     */
    private static void validarPaginacao(int pagina, int tamanho) {
        if (pagina < 1) {
            throw new CampoInvalidoException("pagina", "A página deve ser 1 ou maior.");
        }
        if (tamanho < 1 || tamanho > TAMANHO_MAXIMO_DA_PAGINA) {
            throw new CampoInvalidoException("tamanho",
                    "O tamanho da página deve ser de 1 a %d.".formatted(TAMANHO_MAXIMO_DA_PAGINA));
        }
    }

    /**
     * Confere os filtros e devolve a versão "limpa" (descrição sem espaços nas pontas; em branco
     * vira "sem filtro"). Tudo antes de consultar o banco: filtro inválido nem chega lá.
     */
    private FiltroDeTransacoes validarFiltro(FiltroDeTransacoes filtro) {
        if (filtro.de() != null || filtro.ate() != null) {
            validarPeriodo(filtro.de(), filtro.ate());
        }
        if (filtro.descricao() != null && filtro.descricao().length() > TAMANHO_MAXIMO_DA_BUSCA) {
            // O app já corta em 255; isto protege a API de quem a chama direto com um texto enorme.
            throw new CampoInvalidoException("descricao",
                    "A busca pode ter no máximo %d caracteres.".formatted(TAMANHO_MAXIMO_DA_BUSCA));
        }
        if (filtro.categoriaId() != null && categoriaRepository.findVisivelPorId(filtro.categoriaId(), usuarioAtual.id()).isEmpty()) {
            throw new CampoInvalidoException("categoriaId", "Categoria não encontrada.");
        }
        BigDecimal minimo = filtro.valorMinimo();
        BigDecimal maximo = filtro.valorMaximo();
        if (minimo != null && minimo.signum() < 0) {
            throw new CampoInvalidoException("valorMinimo", "O valor mínimo não pode ser negativo.");
        }
        if (maximo != null && maximo.signum() < 0) {
            throw new CampoInvalidoException("valorMaximo", "O valor máximo não pode ser negativo.");
        }
        // compareTo, e não equals, para 10 e 10.00 serem o mesmo valor (ADR-0007).
        if (minimo != null && maximo != null && minimo.compareTo(maximo) > 0) {
            throw new CampoInvalidoException("valorMaximo", "O valor máximo deve ser igual ou maior que o mínimo.");
        }
        return filtro.comDescricao(normalizarDescricao(filtro.descricao()));
    }

    private static void validarPeriodo(LocalDate de, LocalDate ate) {
        if (de == null) {
            throw new CampoInvalidoException("de", "Informe a data inicial ('de') junto com a final ('ate').");
        }
        if (ate == null) {
            throw new CampoInvalidoException("ate", "Informe a data final ('ate') junto com a inicial ('de').");
        }
        if (de.isAfter(ate)) {
            throw new CampoInvalidoException("ate", "A data final deve ser igual ou posterior à data inicial.");
        }
    }

    /** A regra de 1 ano para trás e para a frente. Também usada nas compras no cartão (#404). */
    public void validarData(LocalDate data) {
        LocalDate hoje = Brasilia.hoje(clock);
        LocalDate minima = hoje.minus(LIMITE_DA_DATA);
        LocalDate maxima = hoje.plus(LIMITE_DA_DATA);
        if (data.isBefore(minima) || data.isAfter(maxima)) {
            throw new CampoInvalidoException("data", "A data deve estar entre %s e %s."
                    .formatted(minima.format(FORMATO_BR), maxima.format(FORMATO_BR)));
        }
    }

    /** Sem espaços nas pontas; em branco vira {@code null}. */
    public static String normalizarDescricao(String descricao) {
        if (descricao == null || descricao.isBlank()) {
            return null;
        }
        return descricao.strip();
    }
}
