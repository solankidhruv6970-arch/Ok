import assert from "node:assert/strict";
import { WebSocket } from "ws";

const BASE_URL = process.env.SMOKE_URL || "http://localhost:3000";
const WS_URL = BASE_URL.replace(/^http/, "ws") + "/api/live-ws";
const AUTH_TOKEN = (process.env.API_AUTH_TOKEN || "").trim();

async function runSmokeTests() {
  console.log(`Running smoke tests against ${BASE_URL}...`);

  // 1. Check /api/health
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200, "Health endpoint should return 200");
  const health = await healthRes.json();
  assert.equal(health.ok, true, "Health payload ok should be true");
  assert.equal(health.liveWs, true, "Live WebSocket flag should be true");
  console.log("PASS: /api/health", health);

  // 2. Check /api/gemini/chat validation (and auth if enabled)
  const headers = {
    "Content-Type": "application/json",
    ...(AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {}),
  };

  if (AUTH_TOKEN) {
    const unauthRes = await fetch(`${BASE_URL}/api/gemini/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hello" }),
    });
    assert.equal(unauthRes.status, 401, "Missing auth token must return 401");
    console.log("PASS: /api/gemini/chat rejects unauthenticated request");
  }

  const badChatRes = await fetch(`${BASE_URL}/api/gemini/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(badChatRes.status, 400, "Missing prompt must return 400");
  console.log("PASS: /api/gemini/chat validates prompt input");

  // 3. Check WebSocket /api/live-ws handshake
  await new Promise((resolve, reject) => {
    const wsTarget = AUTH_TOKEN
      ? `${WS_URL}?token=${encodeURIComponent(AUTH_TOKEN)}`
      : WS_URL;
    const ws = new WebSocket(wsTarget);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error("WebSocket handshake timed out"));
    }, 5000);

    ws.on("open", () => {
      clearTimeout(timer);
      console.log("PASS: WebSocket /api/live-ws connected");
      ws.close();
      resolve();
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  console.log("All Zoya server smoke tests passed.");
}

runSmokeTests().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
