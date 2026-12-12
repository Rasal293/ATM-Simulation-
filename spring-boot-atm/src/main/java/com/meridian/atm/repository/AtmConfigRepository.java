package com.meridian.atm.repository;

import com.meridian.atm.entity.AtmConfig;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AtmConfigRepository extends JpaRepository<AtmConfig, Long> {
}
