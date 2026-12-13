import { prisma } from "../config/prisma.js";

export async function getHealth(_req, res) {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return res.status(200).json({
      status: "ok",
      message: "Smart Event Ticketing API is running.",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check database error:", error.message);

    return res.status(503).json({
      status: "error",
      message: "API is running, but the database is unavailable.",
      database: "disconnected",
    });
  }
}
