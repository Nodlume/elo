import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RatingPool } from "./pool.js";
import type { Rating } from "./types.js";

describe("RatingPool construction and registration", () => {
  it("defaults to a 1500 start rating", () => {
    const pool = new RatingPool();
    expect(pool.addPlayer("a")).toEqual({
      id: "a",
      rating: 1500,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    });
  });

  it("returns the existing record from addPlayer and ignores a new rating", () => {
    const pool = new RatingPool();
    const first = pool.addPlayer("a", 1700);
    const second = pool.addPlayer("a", 900);
    expect(second).toBe(first);
    expect(second.rating).toBe(1700);
    expect(pool.size).toBe(1);
  });

  it("auto-registers on getPlayer with the configured initial rating", () => {
    const pool = new RatingPool({ initialRating: 1000 });
    expect(pool.has("x")).toBe(false);
    expect(pool.getPlayer("x").rating).toBe(1000);
    expect(pool.has("x")).toBe(true);
  });

  it("sorts the leaderboard by rating descending", () => {
    const pool = new RatingPool();
    pool.addPlayer("low", 1200);
    pool.addPlayer("high", 1800);
    pool.addPlayer("mid", 1500);
    expect(pool.leaderboard().map((p) => p.id)).toEqual(["high", "mid", "low"]);
  });
});

describe("RatingPool.recordMatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("moves evenly matched players by K/2 in opposite directions", () => {
    const pool = new RatingPool({ kFactor: 32 });
    const result = pool.recordMatch("a", "b", 1);
    expect(result.playerA).toEqual({ id: "a", oldRating: 1500, newRating: 1516, delta: 16 });
    expect(result.playerB).toEqual({ id: "b", oldRating: 1500, newRating: 1484, delta: -16 });
    expect(pool.getPlayer("a").rating).toBe(1516);
  });

  it("leaves evenly matched players unchanged on a draw", () => {
    const pool = new RatingPool();
    const result = pool.recordMatch("a", "b", 0.5);
    expect(result.playerA.delta).toBeCloseTo(0);
    expect(result.playerB.delta).toBeCloseTo(0);
  });

  it("tracks wins, losses, draws and games played for both players", () => {
    const pool = new RatingPool();
    pool.recordMatch("a", "b", 1);
    pool.recordMatch("a", "b", 0);
    pool.recordMatch("a", "b", 0.5);
    const a = pool.getPlayer("a");
    const b = pool.getPlayer("b");
    expect([a.wins, a.losses, a.draws, a.gamesPlayed]).toEqual([1, 1, 1, 3]);
    expect([b.wins, b.losses, b.draws, b.gamesPlayed]).toEqual([1, 1, 1, 3]);
  });

  it("calls a K-factor function per player with that player's record", () => {
    const seen: Rating[] = [];
    const pool = new RatingPool({
      kFactor: (p: Rating) => {
        seen.push({ ...p });
        return p.id === "a" ? 40 : 10;
      },
    });
    const result = pool.recordMatch("a", "b", 1);
    expect(seen.map((p) => p.id)).toEqual(["a", "b"]);
    expect(result.playerA.delta).toBeCloseTo(20);
    expect(result.playerB.delta).toBeCloseTo(-5);
  });

  it("clamps ratings to the configured bounds and reports the clamped delta", () => {
    const pool = new RatingPool({ minRating: 1490, maxRating: 1510, kFactor: 32 });
    const result = pool.recordMatch("a", "b", 1);
    expect(result.playerA.newRating).toBe(1510);
    expect(result.playerA.delta).toBe(10);
    expect(result.playerB.newRating).toBe(1490);
    expect(result.playerB.delta).toBe(-10);
  });

  it("logs matches with a timestamp and filters history by player", () => {
    const pool = new RatingPool();
    pool.recordMatch("a", "b", 1);
    pool.recordMatch("b", "c", 0.5);
    const all = pool.getHistory();
    expect(all).toEqual([
      { playerA: "a", playerB: "b", outcome: 1, timestamp: Date.now() },
      { playerA: "b", playerB: "c", outcome: 0.5, timestamp: Date.now() },
    ]);
    expect(pool.getHistory("b")).toHaveLength(2);
    expect(pool.getHistory("c")).toHaveLength(1);
    expect(pool.getHistory("nobody")).toEqual([]);
  });

  it("returns a copy of history that cannot mutate the pool's log", () => {
    const pool = new RatingPool();
    pool.recordMatch("a", "b", 1);
    pool.getHistory().length = 0;
    expect(pool.getHistory()).toHaveLength(1);
  });
});

describe("RatingPool.recordFreeForAll", () => {
  it("records every pair in order with win/draw outcomes from scores", () => {
    const pool = new RatingPool();
    const results = pool.recordFreeForAll([
      { id: "first", score: 10 },
      { id: "second", score: 5 },
      { id: "third", score: 5 },
    ]);
    expect(results).toHaveLength(3);
    expect(pool.getHistory().map((m) => [m.playerA, m.playerB, m.outcome])).toEqual([
      ["first", "second", 1],
      ["first", "third", 1],
      ["second", "third", 0.5],
    ]);
    expect(pool.getPlayer("first").gamesPlayed).toBe(2);
    expect(pool.getPlayer("second").draws).toBe(1);
  });

  it("records a lower-scored first entry as a loss", () => {
    const pool = new RatingPool();
    pool.recordFreeForAll([
      { id: "a", score: 1 },
      { id: "b", score: 2 },
    ]);
    expect(pool.getPlayer("a").losses).toBe(1);
    expect(pool.getPlayer("b").wins).toBe(1);
  });

  it("returns nothing and registers nobody for fewer than two entries", () => {
    const pool = new RatingPool();
    expect(pool.recordFreeForAll([])).toEqual([]);
    expect(pool.recordFreeForAll([{ id: "solo", score: 1 }])).toEqual([]);
    expect(pool.size).toBe(0);
  });
});

describe("RatingPool removal and reset", () => {
  it("removePlayer reports whether the id existed and keeps history", () => {
    const pool = new RatingPool();
    pool.recordMatch("a", "b", 1);
    expect(pool.removePlayer("a")).toBe(true);
    expect(pool.removePlayer("a")).toBe(false);
    expect(pool.has("a")).toBe(false);
    expect(pool.getHistory("a")).toHaveLength(1);
  });

  it("reset clears players and history but keeps the config", () => {
    const pool = new RatingPool({ initialRating: 1000 });
    pool.recordMatch("a", "b", 1);
    pool.reset();
    expect(pool.size).toBe(0);
    expect(pool.getHistory()).toEqual([]);
    expect(pool.getPlayer("a").rating).toBe(1000);
  });
});
