import { createServer } from "node:http";

// A loop that hasn't come round in this long is stuck. An attempt almost always ends within
// 150 s (its deadline under the lease, §4.3), but Gemini's upload of a video isn't under that
// deadline, so a slow one can run a round past 3 minutes: 5 leaves room. An idle loop comes
// round every second.
export const STUCK_MS = 5 * 60 * 1000;

// The worker's health check (design §15.3). It has no port to the world, so Fly asks it on an
// inner one: GET /health is 200 while each loop has come round lately, else 503. Fly restarts
// nothing for it: a stuck worker shows in the check, and stops a deploy. lastRounds: when each loop last came round (workLoop's onRound).
export function healthServer(lastRounds: () => number[], now = () => Date.now()) {
  return createServer((req, res) => {
    if (req.url !== "/health") {
      res.writeHead(404).end();
      return;
    }
    const ok = lastRounds().every((at) => now() - at < STUCK_MS);
    res.writeHead(ok ? 200 : 503, { "content-type": "text/plain" }).end(ok ? "ok" : "stuck");
  });
}
