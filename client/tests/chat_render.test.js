import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("Markdown responses render code copy controls and formatted content", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
  try {
    const { AssistantContent } = await server.ssrLoadModule("/src/components/AssistantContent.jsx");
    const html = renderToStaticMarkup(React.createElement(AssistantContent, {
      content: "# Example\n\n**Bold**\n\n```js\n  const x = 1;\n```"
    }));
    assert.match(html, /<h1>Example<\/h1>/);
    assert.match(html, /<strong>Bold<\/strong>/);
    assert.match(html, /Copy code/);
    assert.doesNotMatch(html, /Copy response/);
    assert.match(html, / {2}const x = 1;/);
  } finally { await server.close(); }
});


