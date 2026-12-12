package com.meridian.atm.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "cash_cassettes")
public class CashCassette {
    @Id
    private Integer denomination;

    @Column(name = "note_count", nullable = false)
    private int noteCount;

    @Column(nullable = false)
    private int capacity;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Integer getDenomination() { return denomination; }
    public void setDenomination(Integer denomination) { this.denomination = denomination; }
    public int getNoteCount() { return noteCount; }
    public void setNoteCount(int noteCount) { this.noteCount = noteCount; }
    public int getCapacity() { return capacity; }
    public void setCapacity(int capacity) { this.capacity = capacity; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
