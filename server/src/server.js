import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { startFeedbackScheduler } from "./services/scheduler.service.js";

let server;
let feedbackTimer;

export async function startServer() {
  // Ensure PostgreSQL connection & Prisma engine are ready before accepting HTTP traffic
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;

  feedbackTimer = startFeedbackScheduler();
  server = app.listen(env.port, () => {
    console.log(`API server running at http://localhost:${env.port}`);
  });
  return server;
}

async function shutdown(signal) {
  console.log(`${signal} received. Closing server...`);
  if (feedbackTimer) clearInterval(feedbackTimer);
  if (server) {
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  } else {
    await prisma.$disconnect();
    process.exit(0);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
