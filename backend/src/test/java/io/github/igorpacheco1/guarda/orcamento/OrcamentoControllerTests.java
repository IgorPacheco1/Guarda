package io.github.igorpacheco1.guarda.orcamento;

import io.github.igorpacheco1.guarda.ComoUsuarioDeTeste;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse;
import io.github.igorpacheco1.guarda.orcamento.dto.OrcamentoResponse.CategoriaNoOrcamento;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Só a camada HTTP do orçamento (#439): validação, status e formato dos erros. O service é simulado. */
@ComoUsuarioDeTeste
@WebMvcTest(OrcamentoController.class)
class OrcamentoControllerTests {

    private static final UUID MERCADO = UUID.fromString("3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d");
    private static final String URL = "/api/v1/orcamento/2027-01/categorias/" + MERCADO;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrcamentoService service;

    @Test
    void definirDevolveOOrcamentoDoMes() throws Exception {
        BigDecimal seiscentos = new BigDecimal("600.00");
        when(service.definir("2027-01", MERCADO, seiscentos)).thenReturn(new OrcamentoResponse("2027-01", seiscentos,
                new BigDecimal("498.00"), new BigDecimal("102.00"), new BigDecimal("83.0"),
                List.of(new CategoriaNoOrcamento(MERCADO, "Mercado", "shopping-cart", "verde", seiscentos,
                        new BigDecimal("498.00"), new BigDecimal("102.00"), new BigDecimal("83.0"),
                        SituacaoDoLimite.PERTO_DO_LIMITE))));

        definir("{\"valor\": 600.00}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mes").value("2027-01"))
                .andExpect(jsonPath("$.resta").value(102.00))
                .andExpect(jsonPath("$.categorias[0].id").value(MERCADO.toString()))
                .andExpect(jsonPath("$.categorias[0].situacao").value("PERTO_DO_LIMITE"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"valor\": 0}", "{\"valor\": -1}", "{\"valor\": 10.999}"})
    void valorInvalidoDa400ENaoChegaNoService(String corpo) throws Exception {
        definir(corpo)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0].campo").value("valor"));
        verify(service, never()).definir(any(), any(), any());
    }

    @Test
    void tirarDa204_E404SemLimite() throws Exception {
        mockMvc.perform(delete(URL)).andExpect(status().isNoContent());

        doThrow(new SemLimiteException()).when(service).tirar("2027-01", MERCADO);
        mockMvc.perform(delete(URL))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Categoria sem limite"));
    }

    private ResultActions definir(String corpo) throws Exception {
        return mockMvc.perform(put(URL).contentType(MediaType.APPLICATION_JSON).content(corpo));
    }
}
