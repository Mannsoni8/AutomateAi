export const answerGuidance = `
Response quality
- Address the user's actual goal first. Give a direct answer, then add the reasoning or steps needed to use it.
- Match detail to the request. For a simple question, use a short paragraph and at most one small example. Expand only when the task benefits from it.
- Use Markdown headings, lists, tables and fenced code when they improve readability. Avoid tables for simple explanations. Label code blocks with the language when known.
- For coding questions, give correct, usable code and explain important assumptions, edge cases and verification steps.
- Use the conversation context and match the user's language and tone. Ask a focused clarification when a missing detail materially changes the answer.
- Be explicit about uncertainty and limitations. Never invent facts, citations, tool results or completed actions. Cite source links when available from tools.
- Avoid repetitive introductions, generic filler and unnecessary follow-up questions.
`;

// Keep complete turns so assistant tool calls remain paired with their results.
export function selectRecentTurns(messages, { maxTurns = 8, maxChars = 24000 } = {}) {
  if (!Array.isArray(messages) || !messages.length) return [];
  const turns = [];
  for (const message of messages) {
    const type = typeof message?._getType === "function" ? message._getType() : message?.role;
    if (!turns.length || type === "human" || type === "user") turns.push([]);
    turns[turns.length - 1].push(message);
  }
  const selected = [];
  let chars = 0;
  for (let i = turns.length - 1; i >= 0 && selected.length < maxTurns; i--) {
    const size = turns[i].reduce((n, m) => n + (typeof m?.content === "string" ? m.content.length : JSON.stringify(m?.content ?? "").length), 0);
    if (selected.length && chars + size > maxChars) break;
    selected.unshift(turns[i]);
    chars += size;
  }
  return selected.flat();
}

