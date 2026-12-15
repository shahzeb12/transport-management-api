import { Response } from "express";

interface ApiResponseOptions<T> {
  message: string;
  data?: T;
}

export function successResponse<T>(
  res: Response,
  options: ApiResponseOptions<T>,
  statusCode = 200
) {
  return res.status(statusCode).json({
    success: true,
    message: options.message,
    data: options.data ?? null,
  });
}
