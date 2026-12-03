import { describe, expect, it } from "vitest";
import { constant, fide, linearDecay, uscf } from "./k-factors.js";
import type { Rating } from "./types.js";

function player(rating: number, gamesPlayed: number): Rating {
  return { id: "p", rating, gamesPlayed, wins: 0, losses: 0, draws: 0 };
}

describe("constant", () => {
  it("returns the same K regardless of the player", () => {
    const k = constant(24);
    expect(k(player(1000, 0))).toBe(24);
    expect(k(player(2800, 500))).toBe(24);
  });
});

describe("fide", () => {
  const k = fide();

  it("uses K=40 for players with fewer than 30 games, even at high ratings", () => {
    expect(k(player(1500, 0))).toBe(40);
    expect(k(player(2600, 29))).toBe(40);
  });

  it("uses K=20 for established players below 2400", () => {
    expect(k(player(1500, 30))).toBe(20);
    expect(k(player(2399, 100))).toBe(20);
  });

  it("uses K=10 for established players at 2400 and above", () => {
    expect(k(player(2400, 30))).toBe(10);
    expect(k(player(2800, 1000))).toBe(10);
  });
});

describe("uscf", () => {
  const k = uscf();

  it("switches K at the 2100 and 2400 boundaries", () => {
    expect(k(player(2099, 50))).toBe(32);
    expect(k(player(2100, 50))).toBe(24);
    expect(k(player(2399, 50))).toBe(24);
    expect(k(player(2400, 50))).toBe(16);
  });

  it("ignores games played", () => {
    expect(k(player(1500, 0))).toBe(k(player(1500, 1000)));
  });
});

describe("linearDecay", () => {
  const k = linearDecay(40, 10, 30);

  it("starts at high for a brand-new player", () => {
    expect(k(player(1500, 0))).toBe(40);
  });

  it("interpolates fractionally between high and low", () => {
    expect(k(player(1500, 15))).toBeCloseTo(25);
    expect(k(player(1500, 10))).toBeCloseTo(30);
  });

  it("stays at low once the games threshold is reached", () => {
    expect(k(player(1500, 30))).toBe(10);
    expect(k(player(1500, 500))).toBe(10);
  });

  it("supports an increasing schedule (low above high)", () => {
    expect(linearDecay(10, 20, 10)(player(1500, 5))).toBeCloseTo(15);
  });
});
