import { HumanMessage, AIMessage } from "@langchain/core/messages";
import { isSafeCloudinaryImageUrl } from "./validateImageUrl.js";

// Only visible user and assistant text can seed a new edit branch.
export const buildBranchMessages = (history) => {
  if (!Array.isArray(history)) return [];
  return history.slice(-40).flatMap((item) => {
    if (!item || !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string" || (!item.content.trim() && !(item.role === "user" && isSafeCloudinaryImageUrl(item.image_url)))) return [];
    const text = item.content.slice(0, 20000);
    const image = item.role === "user" && isSafeCloudinaryImageUrl(item.image_url)
      ? "\n\nAttached image URL: " + item.image_url : "";
    return [item.role === "user" ? new HumanMessage(text + image) : new AIMessage(text)];
  });
};

