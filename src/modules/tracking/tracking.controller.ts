import type { NextFunction, Request, Response } from "express";

import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { ApiError } from "../../utils/api-error";
import { successResponse } from "../../utils/api-response";
import { subscribeFleetEvents } from "./tracking.events";
import { getFleetSnapshot, getMyRide } from "./tracking.service";

const SNAPSHOT_INTERVAL_MS = 15_000;
const HEARTBEAT_INTERVAL_MS = 25_000;

export async function getFleetController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new ApiError(401, "Authentication required");
    }

    if (!authenticatedReq.user.companyId) {
      throw new ApiError(403, "You are not assigned to a company");
    }

    const snapshot = await getFleetSnapshot(authenticatedReq.user.companyId);

    return successResponse(res, {
      message: "Fleet snapshot retrieved successfully",
      data: snapshot,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyRideController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new ApiError(401, "Authentication required");
    }

    if (!authenticatedReq.user.companyId) {
      throw new ApiError(403, "You are not assigned to a company");
    }

    const ride = await getMyRide(
      authenticatedReq.user.userId,
      authenticatedReq.user.companyId
    );

    return successResponse(res, {
      message: ride ? "Active ride retrieved successfully" : "No active ride",
      data: ride,
    });
  } catch (error) {
    return next(error);
  }
}

export async function streamFleetController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authenticatedReq = req as AuthenticatedRequest;

  if (!authenticatedReq.user) {
    return next(new ApiError(401, "Authentication required"));
  }

  const companyId = authenticatedReq.user.companyId;

  if (!companyId) {
    return next(new ApiError(403, "You are not assigned to a company"));
  }

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let closed = false;

  const send = (event: string, data: unknown) => {
    if (closed) {
      return;
    }

    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const snapshotTimer = setInterval(() => {
    getFleetSnapshot(companyId)
      .then((snapshot) => send("snapshot", snapshot))
      .catch((error) => {
        console.error("Failed to refresh fleet snapshot:", error);
      });
  }, SNAPSHOT_INTERVAL_MS);

  const heartbeatTimer = setInterval(() => {
    if (!closed) {
      res.write(": heartbeat\n\n");
    }
  }, HEARTBEAT_INTERVAL_MS);

  let unsubscribe: (() => Promise<void>) | undefined;

  try {
    send("snapshot", await getFleetSnapshot(companyId));
    unsubscribe = await subscribeFleetEvents(companyId, (event) => {
      send(event.type, event);
    });
  } catch (error) {
    console.error("Fleet stream initialization failed:", error);
    send("error", { message: "Fleet stream unavailable" });
  }

  req.on("close", () => {
    closed = true;
    clearInterval(snapshotTimer);
    clearInterval(heartbeatTimer);
    void unsubscribe?.();
  });
}
