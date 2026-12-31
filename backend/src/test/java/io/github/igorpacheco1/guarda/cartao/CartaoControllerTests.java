package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoRequest;
import io.github.igorpacheco1.guarda.cartao.dto.CartaoResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Só a camada HTTP dos cartões (#403): validação, status e formato dos erros. O service é simulado. */
@ComoUsuarioDeTeste
@WebMvcTest(CartaoController.class)
class CartaoControllerTests {

    private static final String URL = "/api/v1/cartoes";
    private static final UUID ID = UUID.fromString("3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d");

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CartaoService service;

    @Test
    void criarRetorna201ComLocation() throws Exception {
        CartaoRequest pedido = new CartaoRequest("Roxinho", "roxo", 28, 5, new BigDecimal("3000.00"), true);
        when(service.criar(pedido)).thenReturn(
                new CartaoResponse(ID, "Roxinho", "roxo", 28, 5, new BigDecimal("3000.00"), true, false, false,
                        BigDecimal.ZERO, null, null));

        criar("""
                {"apelido": "Roxinho", "cor": "roxo", "diaFechamento": 28, "diaVencimento": 5, "limite": 3000.00,
                 "nasProximasContas": true}
                """)
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", endsWith(URL + "/" + ID)))
                .andExpect(jsonPath("$.apelido").value("Roxinho"));
    }

    @Test
    void semOsCamposObrigatoriosDa400ComCadaUm() throws Exception {
        criar("{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[*].campo",
                        contains("apelido", "cor", "diaFechamento", "diaVencimento", "nasProximasContas")));
        verify(service, never()).criar(any());
    }

    @Test
    void valoresForaDaRegraDao400ComCadaCampo() throws Exception {
        String comTudoErrado = """
                {"apelido": "%s", "cor": "%s", "diaFechamento": %d, "diaVencimento": %d, "limite": %s,
                 "nasProximasContas": true}
                """;
        for (String invalido : new String[]{
                comTudoErrado.formatted("a".repeat(51), "dourado", 0, 32, "0"),
                comTudoErrado.formatted("  ", "Roxo", 32, -1, "10.999")}) {
            criar(invalido)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.erros[*].campo",
                            contains("apelido", "cor", "diaFechamento", "diaVencimento", "limite")));
        }
        verify(service, never()).criar(any());
    }

    @Test
    void arquivarSemDizerASituacaoDa400() throws Exception {
        mockMvc.perform(put(URL + "/" + ID + "/arquivado").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("arquivado"));
        verify(service, never()).arquivar(any(), anyBoolean());
    }

    @Test
    void excluirComComprasDa409ESugereArquivar() throws Exception {
        doThrow(new CartaoComComprasException()).when(service).excluir(ID);

        mockMvc.perform(delete(URL + "/" + ID))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Cartão com compras"))
                .andExpect(jsonPath("$.detail").value(containsString("Arquive")));
    }

    private ResultActions criar(String corpo) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(corpo));
    }
}
