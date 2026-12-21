import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { config } from "../src/config/env.js";
import { connectGoogleController, connectInstagramController, googleCallbackController, instagramCallbackController } from "../src/controller/integration.controller.js";

for (const [provider, connect, callback] of [
  ["google", connectGoogleController, googleCallbackController],
  ["instagram", connectInstagramController, instagramCallbackController],
]) {
  test(`${provider} requires matching browser nonce before exchanging a code`, async () => {
    const original = config.JWT_SECRET;
    config.JWT_SECRET = "test-secret-for-oauth-state";
    try {
      const response = {
        statusCode: 200, cookies: {},
        cookie(name, value) { this.cookies[name] = value; return this; },
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
      };
      await connect({ user: { _id: "user123" } }, response);
      assert.equal(response.statusCode, 200);
      const state = new URL(response.body.url).searchParams.get("state");
      assert.equal(jwt.verify(state, config.JWT_SECRET).nonce, response.cookies.oauth_nonce);
      const rejected = { status(code) { this.code = code; return this; }, json() { return this; } };
      await callback({ query: { state, code: "unused" }, cookies: {} }, rejected);
      assert.equal(rejected.code, 400);
    } finally { config.JWT_SECRET = original; }
  });
}

