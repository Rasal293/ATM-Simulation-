package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.AtmStatusUpdateRequest;
import com.meridian.atm.entity.AdminRole;
import com.meridian.atm.entity.AtmConfig;
import com.meridian.atm.entity.AtmStatus;
import com.meridian.atm.service.AdminService;
import com.meridian.atm.service.InsightsScenarioService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class AtmIntegrationTest {
    @Mock private AdminService adminService;
    @Mock private InsightsScenarioService insightsScenarioService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        AdminController adminController = new AdminController(adminService);
        ReflectionTestUtils.setField(adminController, "adminPasscode", "test-pass");
        InsightsScenarioController scenarioController = new InsightsScenarioController(insightsScenarioService);
        mockMvc = MockMvcBuilders.standaloneSetup(adminController, scenarioController).build();
    }

    @Test
    void auditorRoleIsForbiddenFromHardwareMutations() throws Exception {
        mockMvc.perform(patch("/api/admin/atm-status")
                        .header("Authorization", "Bearer test-pass")
                        .header("X-Admin-Role", "AUDITOR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"MAINTENANCE\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void technicianCanUpdateAtmStatusAndApplyScenario() throws Exception {
        AtmConfig cfg = new AtmConfig();
        cfg.setStatus(AtmStatus.MAINTENANCE);
        cfg.setCashCassetteBalance(new BigDecimal("94500.00"));
        when(adminService.updateAtmConfig(any(AtmStatusUpdateRequest.class), eq(AdminRole.TECHNICIAN))).thenReturn(cfg);
        when(insightsScenarioService.applyScenario("LOW_CASH")).thenReturn(Map.of("scenario", "LOW_CASH"));
        when(insightsScenarioService.getNotifications()).thenReturn(Map.of("unreadCount", 1, "notifications", List.of()));

        mockMvc.perform(patch("/api/admin/atm-status")
                        .header("Authorization", "Bearer test-pass")
                        .header("X-Admin-Role", "TECHNICIAN")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"MAINTENANCE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atmConfig.status").value("MAINTENANCE"));

        mockMvc.perform(post("/api/scenarios/apply")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scenario\":\"LOW_CASH\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scenario").value("LOW_CASH"));

        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(1));
    }
}
