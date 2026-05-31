import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SlidingWindowBreaker } from "../../src/infrastructure/sliding-window-breaker";

describe("SlidingWindowBreaker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts closed", () => {
    const cb = new SlidingWindowBreaker(3, 60_000);
    expect(cb.isOpen()).toBe(false);
  });

  it("opens after threshold failures within window", () => {
    const cb = new SlidingWindowBreaker(3, 60_000);
    cb.recordFailure();
    cb.recordFailure();
    expect(cb.isOpen()).toBe(false);
    cb.recordFailure();
    expect(cb.isOpen()).toBe(true);
  });

  it("auto-recovers when failures expire out of window", () => {
    const cb = new SlidingWindowBreaker(3, 10_000);
    cb.recordFailure();
    cb.recordFailure();
    cb.recordFailure();
    expect(cb.isOpen()).toBe(true);

    // Advance time past the window
    vi.advanceTimersByTime(11_000);
    expect(cb.isOpen()).toBe(false);
  });

  it("closes on success when failures drop below threshold", () => {
    const cb = new SlidingWindowBreaker(3, 60_000);
    cb.recordFailure();
    cb.recordFailure();
    cb.recordFailure();
    expect(cb.isOpen()).toBe(true);

    // Wait for some failures to expire
    vi.advanceTimersByTime(61_000);
    cb.recordSuccess();
    expect(cb.isOpen()).toBe(false);
  });

  it("stays closed with failures below threshold", () => {
    const cb = new SlidingWindowBreaker(5, 60_000);
    cb.recordFailure();
    cb.recordFailure();
    cb.recordFailure();
    expect(cb.isOpen()).toBe(false);
  });

  it("does not count expired failures toward threshold", () => {
    const cb = new SlidingWindowBreaker(3, 10_000);
    cb.recordFailure();
    cb.recordFailure();
    vi.advanceTimersByTime(11_000);
    cb.recordFailure();
    expect(cb.isOpen()).toBe(false); // Only 1 failure in window
  });
});
