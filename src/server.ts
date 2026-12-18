import { createServer } from "node:http";
import { checkDatabaseConnection, prisma } from "./config/database";
import { env } from "./config/env";
import { connectRedis, redis } from "./config/redis";
import { startBookingNotificationWorker } from "./workers/booking-notification.worker";
import type { Worker } from "bullmq";

const PORT = env.PORT;
let server: ReturnType<typeof createServer> | undefined;
let notificationWorker: Worker | undefined;
let isShuttingDown = false;

function handleShutdown(signal: string) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`${signal} received`);

  if (server) {
    void shutdown(server);
  }
}

async function shutdown(server: ReturnType<typeof createServer>) {
  console.log("Shutting down server...");

  server.close(async () => {
    try {
      if (notificationWorker) {
        await notificationWorker.close();
        console.log("Notification worker stopped");
      }

      await prisma.$disconnect();
      console.log("Database disconnected");

      if (redis.isOpen) {
        await redis.quit();
      }

      console.log("Redis disconnected");
      process.exit(0);
    } catch (error) {
      console.error("Error during shutdown:", error);
      process.exit(1);
    }
  });
}

async function startServer() {
  try {
    await checkDatabaseConnection();
    await connectRedis();

    notificationWorker = startBookingNotificationWorker();
    console.log("Booking notification worker started");

    const { default: app } = await import("./app");

    const httpServer = createServer(app);
    server = httpServer;

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);

    try {
      await prisma.$disconnect();
      console.log("Database disconnected");

      if (redis.isOpen) {
        await redis.quit();
        console.log("Redis disconnected");
      }
    } catch (cleanupError) {
      console.error("Error during startup cleanup:", cleanupError);
    }

    process.exit(1);
  }
}

startServer();
process.on("SIGTERM", () => handleShutdown("SIGTERM"));

process.on("SIGINT", () => handleShutdown("SIGINT"));
