package com.meridian.atm.repository;

import com.meridian.atm.entity.MaintenanceLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MaintenanceLogRepository extends JpaRepository<MaintenanceLog, Long> {
    List<MaintenanceLog> findTop40ByOrderByIdDesc();
}
