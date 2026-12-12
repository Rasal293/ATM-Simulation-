package com.meridian.atm.repository;

import com.meridian.atm.entity.SecurityEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SecurityEventRepository extends JpaRepository<SecurityEvent, Long> {
    List<SecurityEvent> findTop60ByOrderByIdDesc();
    List<SecurityEvent> findTop60BySeverityOrderByIdDesc(String severity);
    long countBySeverityIn(List<String> severities);
    long countByEventTypeIn(List<String> eventTypes);
}
