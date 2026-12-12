package com.meridian.atm.controller;

import com.meridian.atm.security.AtmPrincipal;
import com.meridian.atm.service.InnovationSuiteService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class InnovationSuiteController {

    private final InnovationSuiteService innovationService;

    public InnovationSuiteController(InnovationSuiteService innovationService) {
        this.innovationService = innovationService;
    }

    // 1. Agentic Banking Intelligence
    @GetMapping("/agent/history")
    public Map<String, Object> agentHistory(@AuthenticationPrincipal AtmPrincipal principal) {
        return Map.of("workflows", innovationService.getAgentHistory(principal.accountId()));
    }

    @PostMapping("/agent/plan")
    public Map<String, Object> agentPlan(
            @AuthenticationPrincipal AtmPrincipal principal,
            @RequestBody Map<String, Object> body
    ) {
        String prompt = String.valueOf(body.getOrDefault("prompt", ""));
        return Map.of("workflow", innovationService.planAgentWorkflow(principal, prompt));
    }

    @PostMapping("/agent/execute")
    public Map<String, Object> agentExecute(
            @AuthenticationPrincipal AtmPrincipal principal,
            @RequestBody Map<String, Object> body
    ) {
        String workflowRef = String.valueOf(body.getOrDefault("workflowRef", ""));
        boolean confirm = Boolean.TRUE.equals(body.get("confirmExecution"));
        String targetAccount = body.get("targetAccountNumber") != null ? String.valueOf(body.get("targetAccountNumber")) : null;
        return Map.of("workflow", innovationService.executeAgentWorkflow(principal, workflowRef, confirm, targetAccount));
    }

    @PostMapping("/agent/{workflowRef}/reject")
    public Map<String, Object> agentReject(
            @AuthenticationPrincipal AtmPrincipal principal,
            @PathVariable String workflowRef
    ) {
        return Map.of("workflow", innovationService.rejectAgentWorkflow(principal, workflowRef));
    }

    // 2. AI Fraud Intelligence Graph
    @GetMapping("/fraud-graph")
    public Map<String, Object> fraudGraph() {
        return innovationService.getFraudGraph();
    }

    // 3. Offline-First Banking Continuity
    @GetMapping("/offline/status")
    public Map<String, Object> offlineStatus() {
        return innovationService.getOfflineStatus();
    }

    @PostMapping("/offline/toggle-outage")
    public Map<String, Object> toggleOutage(@RequestBody Map<String, Object> body) {
        boolean outage = Boolean.TRUE.equals(body.get("simulatedOutage"));
        return innovationService.toggleOutage(outage);
    }

    @PostMapping("/offline/queue")
    public Map<String, Object> enqueueOffline(
            @AuthenticationPrincipal AtmPrincipal principal,
            @RequestBody Map<String, Object> body
    ) {
        String operationType = String.valueOf(body.getOrDefault("operationType", "OFFLINE_VOUCHER"));
        BigDecimal amount = body.get("amount") != null ? new BigDecimal(String.valueOf(body.get("amount"))) : BigDecimal.ZERO;
        String idempotencyKey = body.get("idempotencyKey") != null ? String.valueOf(body.get("idempotencyKey")) : null;
        return innovationService.enqueueOfflineOperation(principal, operationType, amount, idempotencyKey);
    }

    @PostMapping("/offline/reconcile")
    public Map<String, Object> reconcileOffline(@AuthenticationPrincipal AtmPrincipal principal) {
        return innovationService.reconcileOfflineQueue(principal);
    }

    // 4. Privacy-Preserving Digital Identity
    @GetMapping("/identity/overview")
    public Map<String, Object> identityOverview(@AuthenticationPrincipal AtmPrincipal principal) {
        return innovationService.getIdentityOverview(principal);
    }

    @SuppressWarnings("unchecked")
    @PostMapping("/identity/present")
    public Map<String, Object> presentIdentity(
            @AuthenticationPrincipal AtmPrincipal principal,
            @RequestBody Map<String, Object> body
    ) {
        List<String> predicates = body.get("predicates") instanceof List<?> list
                ? list.stream().map(String::valueOf).toList()
                : List.of("AGE_OVER_18", "KYC_VERIFIED");
        String verifier = body.get("verifierName") != null ? String.valueOf(body.get("verifierName")) : "Meridian Clearing Node";
        return Map.of("consent", innovationService.presentSelectiveProof(principal, predicates, verifier));
    }

    @PostMapping("/identity/verify")
    public Map<String, Object> verifyIdentity(@RequestBody Map<String, Object> body) {
        return innovationService.verifySelectiveProof(String.valueOf(body.getOrDefault("consentRef", "")));
    }

    @PostMapping("/identity/consents/{consentRef}/revoke")
    public Map<String, Object> revokeIdentity(
            @AuthenticationPrincipal AtmPrincipal principal,
            @PathVariable String consentRef
    ) {
        return Map.of("consent", innovationService.revokeIdentityConsent(principal, consentRef));
    }

    // 5. Tamper-Evident Transaction Ledger
    @GetMapping("/ledger/overview")
    public Map<String, Object> ledgerOverview() {
        return innovationService.getLedgerOverview();
    }

    @PostMapping("/ledger/verify")
    public Map<String, Object> ledgerVerify() {
        return innovationService.verifyLedgerChain();
    }

    @PostMapping("/ledger/simulate-tamper")
    public Map<String, Object> ledgerTamper() {
        return innovationService.simulateTamper();
    }

    @PostMapping("/ledger/restore")
    public Map<String, Object> ledgerRestore() {
        return innovationService.restoreLedger();
    }

    // 6. Banking Scenario Simulation Lab
    @GetMapping("/lab/runs")
    public Map<String, Object> labRuns() {
        return Map.of("runs", innovationService.getSimulationRuns());
    }

    @PostMapping("/lab/run")
    public Map<String, Object> labRun(@RequestBody Map<String, Object> body) {
        int burstCount = Integer.parseInt(String.valueOf(body.getOrDefault("burstCount", 40)));
        int faultRatePct = Integer.parseInt(String.valueOf(body.getOrDefault("faultRatePct", 10)));
        BigDecimal vault = new BigDecimal(String.valueOf(body.getOrDefault("startingVaultInr", "94500")));
        return Map.of("run", innovationService.runScenarioSimulation(burstCount, faultRatePct, vault));
    }

    // 7. Post-Quantum Security Research Mode
    @PostMapping("/pqc/benchmark")
    public Map<String, Object> pqcBenchmark() throws Exception {
        return innovationService.runPqcBenchmark();
    }
}
