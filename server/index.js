import express from "express";
import { config } from "./src/config/env.js";
import { connectDB } from "./src/config/db.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import authRouter from "./src/routers/auth.route.js";
import agentRouter from "./src/routers/agent.routes.js";
import chatRouter from "./src/routers/chat.route.js";
import integrationRouter from "./src/routers/integration.route.js";
import paymentRouter from "./src/routers/payment.route.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Block MongoDB operator injection ($ne, $gt, etc.) in incoming HTTP payloads
const hasDollarKey = (obj) => {
  if (!obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) return obj.some(hasDollarKey);
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$") || key.includes(".")) return true;
    if (hasDollarKey(obj[key])) return true;
  }
  return false;
};

app.use((req, res, next) => {
  if (
    hasDollarKey(req.body) ||
    hasDollarKey(req.query) ||
    hasDollarKey(req.params)
  ) {
    return res.status(400).json({ message: "Invalid request payload" });
  }
  next();
});

const allowedOrigins = (config.FRONTED_URL || "")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

if (process.env.NODE_ENV === "production" && !allowedOrigins.length) throw new Error("FRONTED_URL is required in production");

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/+$/, "");
      if (
        allowedOrigins.length === 0 ||
        allowedOrigins.includes(cleanOrigin) ||
        process.env.NODE_ENV !== "production"
      ) {
        return callback(null, cleanOrigin);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
);

app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !req.cookies?.token) return next();
  const origin = req.get("Origin");
  if (process.env.NODE_ENV === "production" && (!origin || !allowedOrigins.includes(origin.replace(/\/+$/, "")))) {
    return res.status(403).json({ message: "Untrusted request origin" });
  }
  next();
});
app.use("/api/auth", authRouter);
app.use("/api/agents", agentRouter);
app.use("/api/chat", chatRouter);
app.use("/api/integrations", integrationRouter);
app.use("/api/payment", paymentRouter);

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running",
    timestamp: new Date(),
  });
});

// Handle 404 for missing routes
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  res.status(500).json({ message: "Internal server error" });
});

const port = config.PORT || 8000;

await connectDB();

app.listen(port, () => {
  console.log("Server is running");
});

