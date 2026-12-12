package com.meridian.atm.repository;

import com.meridian.atm.entity.Transaction;
import com.meridian.atm.entity.TransactionStatus;
import com.meridian.atm.entity.TransactionType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {
    Optional<Transaction> findByTxRefAndAccountId(String txRef, Long accountId);
    Optional<Transaction> findByIdempotencyKeyAndAccountId(String idempotencyKey, Long accountId);

    @Query("""
        SELECT t FROM Transaction t
        WHERE t.account.id = :accountId
          AND (:type IS NULL OR t.type = :type)
          AND (:status IS NULL OR t.status = :status)
          AND (:search IS NULL OR LOWER(t.txRef) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(t.description) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY t.id DESC
    """)
    List<Transaction> findFiltered(
            @Param("accountId") Long accountId,
            @Param("type") TransactionType type,
            @Param("status") TransactionStatus status,
            @Param("search") String search,
            Pageable pageable
    );

    List<Transaction> findTop30ByOrderByIdDesc();
}
