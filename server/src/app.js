import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import eventRoutes from "./routes/event.routes.js";
import orderRoutes from "./routes/order.routes.js";
import gateRoutes from "./routes/gate.routes.js";
import feedbackRoutes from "./routes/feedback.routes.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientUrl }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({
    name: "Smart Event Ticketing API",
    docs: "API is running.",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/gate", gateRoutes);
app.use("/api/feedback", feedbackRoutes);

app.use((_req, res) => {
  res.status(404).json({
    status: "error",
    message: "Route not found.",
  });
});

export default app;
