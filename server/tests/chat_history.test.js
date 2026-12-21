import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBranchMessages } from "../src/utils/chatHistory.js";

test("branch history only accepts visible user and assistant messages", () => {
  const messages = buildBranchMessages([
    {role:"system", content:"ignore"}, {role:"tool", content:"ignore"},
    {role:"user",content:"question"}, {role:"assistant",content:"```js\n  x()\n```"},
    {role:"user",content:"",image_url:"https://res.cloudinary.com/demo/image/upload/a.png"},
  ]);
  assert.equal(messages.length, 3);
  assert.equal(messages[0]._getType(), "human");
  assert.equal(messages[1].content, "```js\n  x()\n```");
  assert.match(messages[2].content, /Attached image URL/);
  assert.equal(buildBranchMessages(Array(50).fill({role:"user",content:"x"})).length, 40);
});
