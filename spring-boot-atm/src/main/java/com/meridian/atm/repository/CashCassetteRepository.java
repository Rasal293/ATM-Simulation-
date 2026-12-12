package com.meridian.atm.repository;

import com.meridian.atm.entity.CashCassette;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CashCassetteRepository extends JpaRepository<CashCassette, Integer> {
    List<CashCassette> findAllByOrderByDenominationDesc();
}
