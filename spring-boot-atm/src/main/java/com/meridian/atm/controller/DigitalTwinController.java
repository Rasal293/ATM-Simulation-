package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.service.DigitalTwinService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/twin")
public class DigitalTwinController {
    private final DigitalTwinService digitalTwinService;

    public DigitalTwinController(DigitalTwinService digitalTwinService) {
        this.digitalTwinService = digitalTwinService;
    }

    @GetMapping("/overview")
    public DigitalTwinOverviewDto overview() {
        return digitalTwinService.getOverview();
    }

    @PatchMapping("/components/{id}")
    public Map<String, ComponentHealthDto> updateComponent(
            @PathVariable String id,
            @Valid @RequestBody ComponentHealthUpdateRequest req
    ) {
        return Map.of("component", digitalTwinService.updateComponentStatus(id, req.status()));
    }

    @PostMapping("/restore-all")
    public Map<String, Object> restoreAll() {
        digitalTwinService.restoreAll();
        return Map.of("restored", true, "overview", digitalTwinService.getOverview());
    }

    @PatchMapping("/cassettes")
    public Map<String, List<CashCassetteDto>> updateCassettes(@Valid @RequestBody CassetteUpdateRequest req) {
        return Map.of("cassettes", digitalTwinService.updateCassettes(req));
    }
}
