
import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error";

export function errorMiddleware(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const requestId = res.locals.requestId;

  // Request body too large
  if ("type" in err && err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request body too large. Maximum allowed size is 1 MB.",
      data: null,
    });
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: err.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
      data: null,
    });
  }

  // Application errors
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      data: null,
    });
  }

  // Unexpected errors
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      requestId,
      method: req.method,
      url: req.originalUrl,
      statusCode: 500,
      message: err.message,
      stack: err.stack,
    })
  );

  return res.status(500).json({
    success: false,
    message: "Internal server error",
    data: null,
  });
}
