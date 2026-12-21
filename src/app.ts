import swaggerUi from "swagger-ui-express";
import swaggerDocument from "./swagger-output.json";
import { requestIdMiddleware } from "./middleware/request-id.middleware";
import { requestLoggerMiddleware } from "./middleware/request-logger.middleware";
import { audit } from "./middleware/audit.middleware";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { errorMiddleware } from "./middleware/error.middleware";
import { notFoundMiddleware } from "./middleware/not-found.middleware";
import userRoutes from "./modules/users/user.routes";
import authRoutes from "./modules/auth/auth.routes";
import vehicleRoutes from "./modules/vehicles/vehicle.routes";
import bookingRoutes from "./modules/bookings/booking.routes";
import driverRoutes from "./modules/drivers/driver.routes";
import tripRoutes from "./modules/trips/trip.routes";
import auditLogRoutes from "./modules/audit/audit.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import trackingRoutes from "./modules/tracking/tracking.routes";

const app = express();

app.use(requestIdMiddleware);
app.use(requestLoggerMiddleware);
app.use(audit);
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));



app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Transport Management API is running",
  });
});


app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/vehicles", vehicleRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/drivers", driverRoutes);
app.use("/api/v1/trips", tripRoutes);
app.use("/api/v1/audit-logs", auditLogRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/tracking", trackingRoutes);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
