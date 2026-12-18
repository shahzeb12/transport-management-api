import { describe, expect, test } from "bun:test";
import express from "express";
import request from "supertest";

import { authorize } from "../src/middleware/role.middleware";
import type { AuthenticatedRequest } from "../src/middleware/auth.middleware";
import { errorMiddleware } from "../src/middleware/error.middleware";

function createApp(role?: string) {
  const app = express();

  app.get(
    "/protected",
    (req, _res, next) => {
      if (role) {
        (req as AuthenticatedRequest).user = {
          userId: "test-user",
          role,
          companyId: "test-company",
        };
      }

      next();
    },
    authorize("COMPANY_ADMIN", "DISPATCHER"),
    (_req, res) => {
      res.status(200).json({ message: "Access granted" });
    },
  );

  app.use(errorMiddleware);

  return app;
}

describe("Role authorization middleware", () => {
  test("rejects requests without an authenticated user", async () => {
    const response = await request(createApp()).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication required");
  });

  test("rejects users with a role not in the allowlist", async () => {
    const response = await request(createApp("PASSENGER")).get("/protected");

    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "You do not have permission to perform this action",
    );
  });

  test("allows COMPANY_ADMIN users", async () => {
    const response = await request(createApp("COMPANY_ADMIN")).get(
      "/protected",
    );

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Access granted");
  });

  test("allows DISPATCHER users", async () => {
    const response = await request(createApp("DISPATCHER")).get("/protected");

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Access granted");
  });
});
