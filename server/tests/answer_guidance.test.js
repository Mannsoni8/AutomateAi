import { test } from "node:test";
import assert from "node:assert/strict";
import { HumanMessage, AIMessage, ToolMessage } from "@langchain/core/messages";
import { selectRecentTurns, answerGuidance } from "../src/utils/answerGuidance.js";

test("keeps complete recent turns including tool calls and results", () => {
  const old = [new HumanMessage("old"), new AIMessage("answer")];
  const current = [new HumanMessage("search"), new AIMessage({ content: "", tool_calls: [
    { id: "call1", name: "search", args: {}, type: "tool_call" }
  ] }), new ToolMessage({ content: "result", tool_call_id: "call1" })];
  const selected = selectRecentTurns([...old, ...current], { maxTurns: 1 });
  assert.deepEqual(selected, current);
  assert.equal(selected[2].tool_call_id, "call1");
});

test("respects history budget without dropping the current request", () => {
  const messages = [new HumanMessage("a".repeat(100)), new AIMessage("reply"), new HumanMessage("new")];
  assert.deepEqual(selectRecentTurns(messages, { maxChars: 10 }), [messages[2]]);
  assert.deepEqual(selectRecentTurns(null), []);
  assert.match(answerGuidance, /uncertainty/);
});
