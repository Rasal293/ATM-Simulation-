package com.meridian.atm.repository;

import com.meridian.atm.entity.Beneficiary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BeneficiaryRepository extends JpaRepository<Beneficiary, Long> {
    List<Beneficiary> findByOwnerAccountIdOrderByIdDesc(Long ownerAccountId);
    Optional<Beneficiary> findByOwnerAccountIdAndBeneficiaryAccountNumber(Long ownerAccountId, String accountNumber);
}
