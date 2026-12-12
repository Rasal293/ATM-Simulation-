package com.meridian.atm.repository;

import com.meridian.atm.entity.ComponentHealth;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ComponentHealthRepository extends JpaRepository<ComponentHealth, String> {
}
