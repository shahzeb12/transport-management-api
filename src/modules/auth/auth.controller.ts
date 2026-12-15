import { Request, Response, NextFunction } from "express";
import { successResponse } from "../../utils/api-response";
import { registerSchema, loginSchema } from "./auth.validation";
import { registerUser, loginUser } from "./auth.service";

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const input = loginSchema.parse(req.body);

    const result = await loginUser(input);

    return successResponse(res, {
      message: "Login successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const input = registerSchema.parse(req.body);

    const user = await registerUser(input);

    return successResponse(
      res,
      {
        message: "Registration successful",
        data: user,
      },
      201
    );
  } catch (error) {
    next(error);
  }
}
