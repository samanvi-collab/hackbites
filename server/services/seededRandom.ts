/**
 * Deterministic seeded pseudo-random number generator (FNV-1a seed hash + Mulberry32).
 * Guarantees identical sequences across repeated runs with the same seed string.
 */
export class SeededRandom {
  private state: number;
  public readonly seed: string;

  constructor(seed: string) {
    this.seed = seed;
    this.state = SeededRandom.hashSeed(seed);
  }

  private static hashSeed(seed: string): number {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0 || 0x9e3779b9;
  }

  /** Returns a deterministic float in [0, 1). */
  public nextFloat(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a deterministic integer in [min, max] inclusive. */
  public nextInt(min: number, max: number): number {
    if (max <= min) {
      return min;
    }
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }
}
