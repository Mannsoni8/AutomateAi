import { test } from "node:test";
import assert from "node:assert/strict";
import { assertSafePublicHttpsUrl, fetchPublicImage } from "../src/utils/validateImageUrl.js";

test("rejects private, local and credential-bearing image URLs", () => {
  for (const url of ["https://127.0.0.1/", "https://169.254.169.254/", "https://[::1]/",
    "https://[::ffff:127.0.0.1]/", "https://localhost/", "https://user@example.com/"]) {
    assert.throws(() => assertSafePublicHttpsUrl(url));
  }
  assert.equal(assertSafePublicHttpsUrl("https://example.com/image"), "https://example.com/image");
});
test("rejects private URLs before opening a connection", async () => {
  await assert.rejects(fetchPublicImage("https://10.0.0.1/"));
});
