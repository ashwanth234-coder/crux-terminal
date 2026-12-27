import assert from "node:assert/strict";
import test from "node:test";
import { makeAllowance } from "./geckoAllowance.ts";

const setup = (reply: () => Response) => {
  let t = 0;
  const at: number[] = [];
  const get = makeAllowance({ now: () => t, sleep: async (ms) => void (t += ms), fetch: (async () => (at.push(t), reply())) as unknown as typeof fetch });
  return { get, at, tick: (ms: number) => (t += ms) };
};

test("lists leave room for the chart: two a minute, the third waits; charts have the rest", async () => {
  const s = setup(() => Response.json({}));
  await s.get("a");
  await s.get("b");
  for (let i = 0; i < 3; i++) await s.get("c", "chart");
  assert.deepEqual(s.at, [0, 0, 0, 0, 0]);
  await assert.rejects(s.get("d", "chart"), /resting/, "a chart never waits: it draws what it has and asks again");
  s.tick(30_000);
  await s.get("e");
  assert.equal(s.at[5], 60_000, "a list waits its turn");
});

test("a refusal that reaches the page as a network error rests the reads", async () => {
  let fail = true;
  const s = setup(() => {
    if (fail) throw new TypeError("Failed to fetch");
    return Response.json({});
  });
  await assert.rejects(s.get("a", "chart"), /Failed to fetch/);
  fail = false;
  await assert.rejects(s.get("a", "chart"), /resting/);
  s.tick(13_000);
  assert.equal((await s.get("a", "chart")).status, 200);
});
