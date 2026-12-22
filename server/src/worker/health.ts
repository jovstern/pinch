import { createServer } from "node:http";
import type { Logger } from "pino";

// A loop that hasn't come round in this long is stuck. An attempt almost always ends within
// 150 s (its deadline under the lease, §4.3), but Gemini's upload of a video isn't under that
// deadline, so a slow one can run a round past 3 minutes: 5 leaves room. An idle loop comes
// round every second.
export const STUCK_MS = 5 * 60 * 1000;

// Healthy while each loop has come round lately: what /health and the heartbeat both ask.
export function isHealthy(lastRounds: number[], now: number) {
  return lastRounds.every((at) => now - at < STUCK_MS);
}

// The worker's health check (design §15.3). It has no port to the world, so Fly asks it on an
// inner one: GET /health is 200 while each loop has come round lately, else 503. Fly restarts
// nothing for it: a stuck worker shows in the check, and stops a deploy. lastRounds: when each loop last came round (workLoop's onRound).
export function healthServer(lastRounds: () => number[], now = () => Date.now()) {
  return createServer((req, res) => {
    if (req.url !== "/health") {
      res.writeHead(404).end();
      return;
    }
    const ok = isHealthy(lastRounds(), now());
    res.writeHead(ok ? 200 : 503, { "content-type": "text/plain" }).end(ok ? "ok" : "stuck");
  });
}

// The worker's heartbeat (design §15.5): each beat pings the address while the worker is healthy,
// so a stuck worker or a stopped one goes quiet and Healthchecks.io emails. A ping that fails is
// only logged: the next minute's tries again, and the worker carries on. ping: fetch, or the
// tests' stand-in.
export function heartbeat(
  url: string,
  healthy: () => boolean,
  logger: Logger,
  ping: (url: string) => Promise<unknown> = pingAddress,
) {
  return async () => {
    if (!healthy()) return;
    try {
      await ping(url);
    } catch (error) {
      logger.warn({ err: error }, "heartbeat ping failed");
    }
  };
}

// An answer that isn't 2xx (a wrong address, a 429) is a failed ping too, so the log says why the
// pings stopped. The body is dropped, so the connection is freed at once.
async function pingAddress(address: string) {
  const response = await fetch(address, { signal: AbortSignal.timeout(10_000) });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Healthchecks.io answered ${String(response.status)}`);
}
