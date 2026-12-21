export function makeChatTitle(prompt, hasImage = false) {
  const clean = String(prompt || "").replace(/\s+/g, " ").trim();
  if (!clean) return hasImage ? "Image conversation" : "New chat";
  if (clean.length <= 60) return clean;
  const prefix = clean.slice(0, 60);
  const boundary = prefix.lastIndexOf(" ");
  return (boundary >= 35 ? prefix.slice(0, boundary) : prefix).trimEnd() + "…";
}

export function editConversation(messages, index, content) {
  if (!Array.isArray(messages) || messages[index]?.role !== "user" || !content.trim()) {
    throw new Error("A user message and nonempty replacement are required");
  }
  return [...messages.slice(0, index), { ...messages[index], content: content.trim() }];
}

export function branchHistory(messages) {
  return messages.filter(m => !m.interrupted && ["user", "assistant"].includes(m.role))
    .map(({ role, content, image_url }) => ({ role, content: content || "", image_url: image_url || null }));
}
