import { HumanMessage } from "@langchain/core/messages";
import { buildBranchMessages } from "../utils/chatHistory.js";
import { Command } from "@langchain/langgraph";
import workFlow from "../utils/chatGraph.js";
import agentModel from "../model/agent.model.js";
import { createAgentGraph } from "../utils/agentGraph.js";
import { deductCredits } from "../utils/deductCredits.js";
import { isSafeCloudinaryImageUrl } from "../utils/validateImageUrl.js";

const formatPlainTextResponse = (content) => {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.filter(part => part?.type === "text").map(part => part.text || "").join("\n");
  return "";
};

const buildUserThreadId = (userId, clientThreadId, suffix = "default") => {
  const uid = String(userId);
  if (
    typeof clientThreadId === "string" &&
    clientThreadId.startsWith(`${uid}:`)
  ) {
    return clientThreadId;
  }
  return `${uid}:${suffix}`;
};

export const chatController = async (req, res) => {
  try {
    const { message, image_url, threadId: clientThreadId } = req.body;
    const text =
      typeof message === "string"
        ? message.trim()
        : (message?.message || message?.content || "").trim();
    const imageUrl = image_url || message?.image_url || null;

    if (!text && !imageUrl) {
      return res.status(400).json({ message: "Message required" });
    }

    if (imageUrl && !isSafeCloudinaryImageUrl(imageUrl)) {
      return res
        .status(400)
        .json({ message: "Image URL must be a valid HTTPS Cloudinary URL" });
    }

    const messageContent = imageUrl
      ? text
        ? `${text}\n\nAttached image URL: ${imageUrl}`
        : `Attached image URL: ${imageUrl}`
      : text;

    // Route action requests (such as Instagram publishing, email, calendar, image analysis) to the tool-enabled agent graph
    const isActionRequest =
      Boolean(imageUrl) ||
      /instagram|post|publish|calendar|email|schedule|mail|search|analyze|describe|image|photo|picture/i.test(
        text,
      );

    let graphToInvoke = workFlow;
    let threadId = buildUserThreadId(req.user._id, clientThreadId, "chat");

    // Verify user has sufficient credits before executing LLM
    if (req.user && typeof req.user.credits === "number" && req.user.credits < 2) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }

    if (isActionRequest) {
      const userAgent = await agentModel.findOne({ userId: req.user._id });
      const agentConfig = userAgent || {
        name: "Automate Assistant",
        instructions:
          "You are Automate AI, a helpful personal assistant with web search, Gmail, Google Calendar, and Instagram publishing capabilities.",
      };
      graphToInvoke = await createAgentGraph(agentConfig, req.user._id);
      threadId = buildUserThreadId(
        req.user._id,
        clientThreadId,
        String(agentConfig._id || "default"),
      );
    }

    const data = await graphToInvoke.invoke(
      {
        messages: [...buildBranchMessages(req.body.branchHistory), new HumanMessage(messageContent)],
      },
      { configurable: { thread_id: threadId }, recursionLimit: 25 },
    );

    if (data.__interrupt__ && data.__interrupt__.length > 0) {
      const interruptPayload = data.__interrupt__[0].value;
      return res.status(200).json({
        interrupted: true,
        interrupt: interruptPayload,
        threadId,
      });
    }

    await deductCredits({ userId: req.user._id, credits: 2 });

    const lastMessage = formatPlainTextResponse(
      data.messages[data.messages.length - 1]?.content || "",
    );

    return res.status(200).json(lastMessage);
  } catch (error) {
    const errorStr = String(error?.message || error);
    if (
      error?.message === "Insufficient Credits" ||
      errorStr.includes("Insufficient Credits")
    ) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }
    if (
      error?.status === 429 ||
      errorStr.includes("429") ||
      errorStr.includes("rate_limit_exceeded") ||
      errorStr.includes("RateLimitQuotaExhaustedError")
    ) {
      return res.status(429).json({
        message:
          "AI rate limit reached. Please wait a few seconds and try again.",
      });
    }
    return res
      .status(500)
      .json({ message: `Chat controller error ${error.message || error}` });
  }
};

export const agentChatController = async (req, res) => {
  try {
    const { message, agent, image_url, threadId: clientThreadId } = req.body;
    const text =
      typeof message === "string"
        ? message.trim()
        : (message?.message || message?.content || "").trim();
    const imageUrl = image_url || message?.image_url || null;

    if (!text && !imageUrl) {
      return res.status(400).json({ message: "Message required" });
    }
    if (typeof agent !== "string" || !agent.trim()) {
      return res.status(400).json({ message: "Valid agent name is required" });
    }
    if (imageUrl && !isSafeCloudinaryImageUrl(imageUrl)) {
      return res
        .status(400)
        .json({ message: "Image URL must be a valid HTTPS Cloudinary URL" });
    }
    const existingAgent = await agentModel.findOne({
      name: agent.trim(),
      userId: req.user._id,
    });

    if (!existingAgent) {
      return res.status(400).json({
        message: "Agent not found",
      });
    }

    // Verify user has sufficient credits before executing LLM
    if (req.user && typeof req.user.credits === "number" && req.user.credits < 10) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }

    const messageContent = imageUrl
      ? text
        ? `${text}\n\nAttached image URL: ${imageUrl}`
        : `Attached image URL: ${imageUrl}`
      : text;

    const threadId = buildUserThreadId(
      req.user._id,
      clientThreadId,
      String(existingAgent._id),
    );

    const graph = await createAgentGraph(existingAgent, req.user._id);

    const result = await graph.invoke(
      {
        messages: [...buildBranchMessages(req.body.branchHistory), new HumanMessage(messageContent)],
      },
      { configurable: { thread_id: threadId }, recursionLimit: 25 },
    );

    if (result.__interrupt__ && result.__interrupt__.length > 0) {
      const interruptPayload = result.__interrupt__[0].value;
      return res.status(200).json({
        interrupted: true,
        interrupt: interruptPayload,
        threadId,
        agent: existingAgent.name,
      });
    }

    await deductCredits({ userId: req.user._id, credits: 10 });

    const lastMessage = formatPlainTextResponse(
      result.messages[result.messages.length - 1]?.content || "",
    );

    return res.status(200).json(lastMessage);
  } catch (error) {
    const errorStr = String(error?.message || error);
    if (
      error?.message === "Insufficient Credits" ||
      errorStr.includes("Insufficient Credits")
    ) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }
    if (
      error?.status === 429 ||
      errorStr.includes("429") ||
      errorStr.includes("rate_limit_exceeded") ||
      errorStr.includes("RateLimitQuotaExhaustedError")
    ) {
      return res.status(429).json({
        message:
          "AI rate limit reached. Please wait a few seconds and try again.",
      });
    }
    return res.status(500).json({
      message: `Agent Chat controller error ${error.message || error}`,
    });
  }
};

export const resumeChatController = async (req, res) => {
  try {
    const { threadId: rawThreadId, decision, agent } = req.body;
    if (typeof rawThreadId !== "string" || !rawThreadId.trim()) {
      return res.status(400).json({ message: "threadId is required" });
    }
    const uid = String(req.user._id);
    if (!rawThreadId.startsWith(`${uid}:`)) {
      return res.status(403).json({ message: "Forbidden: Invalid thread ownership" });
    }
    const threadId = rawThreadId;

    // Verify user has sufficient credits before executing tool resume
    if (req.user && typeof req.user.credits === "number" && req.user.credits < 10) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }

    let graphToInvoke;
    if (agent) {
      if (typeof agent !== "string" || !agent.trim()) {
        return res.status(400).json({ message: "Valid agent name is required" });
      }
      const existingAgent = await agentModel.findOne({
        name: agent.trim(),
        userId: req.user._id,
      });
      if (!existingAgent) {
        return res.status(400).json({ message: "Agent not found" });
      }
      graphToInvoke = await createAgentGraph(existingAgent, req.user._id);
    } else {
      const userAgent = await agentModel.findOne({ userId: req.user._id });
      const agentConfig = userAgent || {
        name: "Automate Assistant",
        instructions:
          "You are Automate AI, a helpful personal assistant with web search, Gmail, Google Calendar, and Instagram publishing capabilities.",
      };
      graphToInvoke = await createAgentGraph(agentConfig, req.user._id);
    }

    const resumeDecision =
      typeof decision === "object" && decision !== null
        ? decision
        : { approved: Boolean(decision) };

    const command = new Command({ resume: resumeDecision });
    const result = await graphToInvoke.invoke(command, {
      configurable: { thread_id: threadId },
      recursionLimit: 25,
    });

    if (result.__interrupt__ && result.__interrupt__.length > 0) {
      return res.status(200).json({
        interrupted: true,
        interrupt: result.__interrupt__[0].value,
        threadId,
        agent,
      });
    }

    await deductCredits({ userId: req.user._id, credits: 10 });

    const lastMessage = formatPlainTextResponse(
      result.messages[result.messages.length - 1]?.content || "",
    );

    return res.status(200).json(lastMessage);
  } catch (error) {
    const errorStr = String(error?.message || error);
    if (
      error?.message === "Insufficient Credits" ||
      errorStr.includes("Insufficient Credits")
    ) {
      return res.status(402).json({
        message: "Insufficient Credits. Please upgrade your plan.",
      });
    }
    if (
      error?.status === 429 ||
      errorStr.includes("429") ||
      errorStr.includes("rate_limit_exceeded") ||
      errorStr.includes("RateLimitQuotaExhaustedError")
    ) {
      return res.status(429).json({
        message:
          "AI rate limit reached. Please wait a few seconds and try again.",
      });
    }
    return res
      .status(500)
      .json({ message: `Resume chat error ${error.message || error}` });
  }
};
