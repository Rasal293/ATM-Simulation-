package com.meridian.atm.controller;

import com.meridian.atm.dto.AtmDtos.*;
import com.meridian.atm.entity.BankAccount;
import com.meridian.atm.repository.BankAccountRepository;
import com.meridian.atm.repository.BeneficiaryRepository;
import com.meridian.atm.security.AtmPrincipal;
import com.meridian.atm.service.AtmService;
import com.meridian.atm.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/atm")
public class AtmController {
    private final AtmService atmService;
    private final AuthService authService;
    private final BankAccountRepository accountRepository;
    private final BeneficiaryRepository beneficiaryRepository;

    public AtmController(
            AtmService atmService,
            AuthService authService,
            BankAccountRepository accountRepository,
            BeneficiaryRepository beneficiaryRepository
    ) {
        this.atmService = atmService;
        this.authService = authService;
        this.accountRepository = accountRepository;
        this.beneficiaryRepository = beneficiaryRepository;
    }

    @GetMapping("/status")
    public AtmPublicStatusResponse status() {
        return atmService.getPublicStatus();
    }

    @GetMapping("/account")
    public Map<String, Object> account(@AuthenticationPrincipal AtmPrincipal principal) {
        BankAccount acc = accountRepository.findById(principal.accountId()).orElseThrow();
        List<BeneficiaryResponse> beneficiaries = beneficiaryRepository
                .findByOwnerAccountIdOrderByIdDesc(principal.accountId())
                .stream()
                .map(b -> new BeneficiaryResponse(
                        b.getId(),
                        b.getBeneficiaryName(),
                        b.getBeneficiaryAccountNumber(),
                        b.getBankName()
                ))
                .toList();
        return Map.of(
                "account", authService.toSummary(acc, principal.authMethod(), principal.expiresAt()),
                "beneficiaries", beneficiaries
        );
    }

    @PostMapping("/withdraw")
    public OperationResultResponse withdraw(
            @AuthenticationPrincipal AtmPrincipal principal,
            @Valid @RequestBody WithdrawRequest request
    ) {
        return atmService.withdraw(principal, request);
    }

    @PostMapping("/deposit")
    public OperationResultResponse deposit(
            @AuthenticationPrincipal AtmPrincipal principal,
            @Valid @RequestBody DepositRequest request
    ) {
        return atmService.deposit(principal, request);
    }

    @PostMapping("/transfer")
    public OperationResultResponse transfer(
            @AuthenticationPrincipal AtmPrincipal principal,
            @Valid @RequestBody TransferRequest request
    ) {
        return atmService.transfer(principal, request);
    }

    @PostMapping("/change-pin")
    public Map<String, String> changePin(
            @AuthenticationPrincipal AtmPrincipal principal,
            @Valid @RequestBody ChangePinRequest request
    ) {
        atmService.changePin(principal, request);
        return Map.of("message", "PIN updated and BCrypt hashed securely.");
    }

    @GetMapping("/transactions")
    public Map<String, List<TransactionResponse>> transactions(
            @AuthenticationPrincipal AtmPrincipal principal,
            @RequestParam(defaultValue = "ALL") String type,
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "10") int limit
    ) {
        return Map.of("transactions", atmService.getTransactions(principal.accountId(), type, status, search, limit));
    }

    @GetMapping("/transactions/{txRef}/receipt")
    public Map<String, ReceiptResponse> receipt(
            @AuthenticationPrincipal AtmPrincipal principal,
            @PathVariable String txRef
    ) {
        return Map.of("receipt", atmService.getReceipt(principal.accountId(), txRef));
    }
}
