import { describe, it, expect } from "vitest";
import { expectedScore, newRating, rateMatch } from "./core.js";

describe("expectedScore", () => {
  it("is 0.5 for equal ratings", () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5, 12);
  });

  it("gives ~0.76 for a 200-point advantage and ~10/11 for 400 points", () => {
    expect(expectedScore(1700, 1500)).toBeCloseTo(0.7597, 4);
    expect(expectedScore(1900, 1500)).toBeCloseTo(10 / 11, 12);
  });

  it("is complementary when the players are swapped", () => {
    expect(expectedScore(1620, 1480) + expectedScore(1480, 1620)).toBeCloseTo(1, 12);
  });

  it("stays strictly within (0, 1) for large gaps", () => {
    const high = expectedScore(3000, 0);
    const low = expectedScore(0, 3000);
    expect(high).toBeGreaterThan(0.99);
    expect(high).toBeLessThanOrEqual(1);
    expect(low).toBeGreaterThanOrEqual(0);
    expect(low).toBeLessThan(0.01);
  });
});

describe("newRating", () => {
  it("moves up by k * (1 - expected) on a win", () => {
    expect(newRating(1500, 32, 0.75, 1)).toBeCloseTo(1508, 12);
  });

  it("moves down by k * expected on a loss", () => {
    expect(newRating(1500, 32, 0.75, 0)).toBeCloseTo(1476, 12);
  });

  it("is unchanged when the result equals the expectation", () => {
    expect(newRating(1500, 32, 0.5, 0.5)).toBe(1500);
  });

  it("accepts fractional actual scores and scales with k", () => {
    expect(newRating(1000, 10, 0.5, 0.8)).toBeCloseTo(1003, 12);
    expect(newRating(1000, 0, 0.5, 1)).toBe(1000);
  });
});

describe("rateMatch", () => {
  it("awards equal-rated players +/- k/2 on a decisive result", () => {
    const [a, b] = rateMatch(1500, 1500, 1, 32);
    expect(a).toBeCloseTo(1516, 12);
    expect(b).toBeCloseTo(1484, 12);
  });

  it("leaves equal-rated players unchanged on a draw", () => {
    const [a, b] = rateMatch(1500, 1500, 0.5, 32);
    expect(a).toBeCloseTo(1500, 12);
    expect(b).toBeCloseTo(1500, 12);
  });

  it("rewards an upset more than an expected win", () => {
    const [upsetWinner] = rateMatch(1400, 1600, 1, 32);
    const [favouriteWinner] = rateMatch(1600, 1400, 1, 32);
    expect(upsetWinner - 1400).toBeGreaterThan(favouriteWinner - 1600);
  });

  it("is zero-sum when both players share a K-factor", () => {
    const [a, b] = rateMatch(1720, 1480, 0, 24);
    expect(a + b).toBeCloseTo(1720 + 1480, 10);
    expect(a).toBeLessThan(1720);
  });

  it("defaults kB to kA and honours a separate kB", () => {
    expect(rateMatch(1500, 1500, 1, 20)).toEqual(rateMatch(1500, 1500, 1, 20, 20));
    const [a, b] = rateMatch(1500, 1500, 1, 40, 10);
    expect(a).toBeCloseTo(1520, 12);
    expect(b).toBeCloseTo(1495, 12);
  });
});
