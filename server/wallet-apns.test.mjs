import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { classifyAPNsResponse, createApnsSender } from "./wallet-apns.mjs";

test("Wallet push uses certificate-authenticated production APNs and the Pass Type ID", async (t) => {
  const topic = "pass.test.papupay";
  const token = "ab".repeat(32);
  let lastRequest;
  const socket = new EventEmitter();
  socket.setTimeout = () => {};
  socket.destroy = () => socket.emit("close");
  socket.request = (headers) => {
    const stream = new EventEmitter();
    stream.setTimeout = () => {};
    stream.setEncoding = () => {};
    stream.end = (body) => {
      lastRequest = { headers, body };
      queueMicrotask(() => { stream.emit("response", { ":status": 200 }); stream.emit("end"); });
    };
    return stream;
  };
  const credentials = { certificate: "leaf PEM fixture", wwdr: "chain PEM fixture", key: "private key fixture" };
  const push = createApnsSender(async () => credentials, (origin, tls) => {
    assert.equal(origin, "https://api.push.apple.com");
    assert.equal(tls.key, credentials.key);
    assert.equal(tls.cert, `${credentials.certificate}\n${credentials.wwdr}`);
    return socket;
  });
  t.after(push.close);
  assert.deepEqual(await push.send(token, topic), { outcome: "sent" });
  assert.equal(lastRequest.headers[":path"], `/3/device/${token}`);
  assert.equal(lastRequest.headers[":method"], "POST");
  assert.equal(lastRequest.headers["apns-topic"], topic);
  assert.equal(lastRequest.body, "{}");
  assert.deepEqual(classifyAPNsResponse(429, { "retry-after": "60" }, "{}"), { outcome: "retry", status: 429, afterMs: 60_000 });
  assert.deepEqual(classifyAPNsResponse(410, {}, '{"reason":"Unregistered"}'), { outcome: "unregistered" });
});

// The notification queue itself (coalescing, retries, leases) is tested with the
// card store in src/merchant/cards/store.db.test.ts.
