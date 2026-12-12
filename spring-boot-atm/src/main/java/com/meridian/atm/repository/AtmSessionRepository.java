package com.meridian.atm.repository;

import com.meridian.atm.entity.AtmSession;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AtmSessionRepository extends JpaRepository<AtmSession, String> {
}
