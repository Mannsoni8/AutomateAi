import { test } from "node:test";
import assert from "node:assert/strict";
import { makeChatTitle, editConversation, branchHistory } from "../src/lib/chatContent.js";

test("titles normalize whitespace and truncate on a word boundary", () => {
  assert.equal(makeChatTitle("  Plan\n a launch  "), "Plan a launch");
  assert.equal(makeChatTitle("", true), "Image conversation");
  const title = makeChatTitle("Explain the differences between these deployment environments and their settings");
  assert.ok(title.endsWith("…"));
  assert.ok(title.length <= 61);
});
test("editing discards later messages and preserves attachments", () => {
  const messages = [{role:"user", content:"first"}, {role:"assistant", content:"reply"},
    {role:"user", content:"old", image_url:"https://example.com/image"}, {role:"assistant", content:"stale"}];
  const edited = editConversation(messages, 2, " new ");
  assert.deepEqual(edited, [...messages.slice(0,2), {...messages[2], content:"new"}]);
  assert.equal(messages.length, 4);
  assert.throws(() => editConversation(messages, 1, "wrong role"));
  assert.throws(() => editConversation(messages, 0, " "));
});
test("branch history excludes approval cards and internal fields", () => {
  assert.deepEqual(branchHistory([{role:"assistant", interrupted:true, interrupt:{}},
    {role:"user",content:"hi", privateField:1}]), [{role:"user",content:"hi",image_url:null}]);
});
