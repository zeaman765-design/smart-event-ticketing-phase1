import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { startFeedbackScheduler } from "./services/scheduler.service.js";

const feedbackTimer = startFeedbackScheduler();

const server = app.listen(env.port, () => {
  console.log(`API server running at http://localhost:${env.port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received. Closing server...`);
  clearInterval(feedbackTimer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
