import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "vitest";
import type { ClientHttp2Session } from "node:http2";
import { classifyAPNsResponse, createApnsSender, type SigningMaterial } from "./wallet-apns.ts";

// Fakes for the HTTP/2 session and stream: just the parts the sender uses.
interface FakeEmitter extends EventEmitter {
  [key: string]: unknown;
}

test("Wallet push uses certificate-authenticated production APNs and the Pass Type ID", async ({
  onTestFinished,
}) => {
  const topic = "pass.test.papupay";
  const token = "ab".repeat(32);
  let lastRequest: { headers: Record<string, string>; body: string } | undefined;
  const socket = new EventEmitter() as FakeEmitter;
  socket.setTimeout = () => {};
  socket.destroy = () => socket.emit("close");
  socket.request = (headers: Record<string, string>) => {
    const stream = new EventEmitter() as FakeEmitter;
    stream.setTimeout = () => {};
    stream.setEncoding = () => {};
    stream.end = (body: string) => {
      lastRequest = { headers, body };
      queueMicrotask(() => {
        stream.emit("response", { ":status": 200 });
        stream.emit("end");
      });
    };
    return stream;
  };
  const credentials = {
    certificate: "leaf PEM fixture",
    wwdr: "chain PEM fixture",
    key: "private key fixture",
  };
  const push = createApnsSender(
    async () => credentials as unknown as SigningMaterial,
    (origin, tls) => {
      assert.equal(origin, "https://api.push.apple.com");
      assert.equal(tls.key, credentials.key);
      assert.equal(tls.cert, `${credentials.certificate}\n${credentials.wwdr}`);
      return socket as unknown as ClientHttp2Session;
    },
  );
  onTestFinished(push.close);
  assert.deepEqual(await push.send(token, topic), { outcome: "sent" });
  assert.ok(lastRequest);
  assert.equal(lastRequest.headers[":path"], `/3/device/${token}`);
  assert.equal(lastRequest.headers[":method"], "POST");
  assert.equal(lastRequest.headers["apns-topic"], topic);
  assert.equal(lastRequest.body, "{}");
  assert.deepEqual(classifyAPNsResponse(429, { "retry-after": "60" }, "{}"), {
    outcome: "retry",
    status: 429,
    afterMs: 60_000,
  });
  assert.deepEqual(classifyAPNsResponse(410, {}, '{"reason":"Unregistered"}'), {
    outcome: "unregistered",
  });
});

// The notification queue itself (coalescing, retries, leases) is tested with the
// card store in src/merchant/cards/store.db.test.ts.
