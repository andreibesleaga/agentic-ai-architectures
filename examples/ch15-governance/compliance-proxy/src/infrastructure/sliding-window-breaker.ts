import { ICircuitBreaker } from "../domain/circuit-breaker";

/**
 * Sliding-window circuit breaker adapted from kaiban-distributed.
 * Opens when failure count within the time window exceeds threshold.
 * Auto-recovers when old failures expire out of the window.
 */
export class SlidingWindowBreaker implements ICircuitBreaker {
  private failures: number[] = [];
  private opened = false;

  constructor(
    private readonly threshold: number,
    private readonly windowMs: number,
  ) {}

  recordSuccess(): void {
    this.pruneOld();
    if (this.opened && this.failures.length < this.threshold) {
      this.opened = false;
    }
  }

  recordFailure(): void {
    this.failures.push(Date.now());
    if (!this.opened && this.failures.length >= this.threshold) {
      this.opened = true;
    }
  }

  isOpen(): boolean {
    this.pruneOld();
    if (this.opened && this.failures.length < this.threshold) {
      this.opened = false;
    }
    return this.opened;
  }

  private pruneOld(): void {
    const cutoff = Date.now() - this.windowMs;
    this.failures = this.failures.filter((ts) => ts > cutoff);
  }
}
