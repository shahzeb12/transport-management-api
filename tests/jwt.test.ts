import { describe, expect, test } from "bun:test";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env";
import {
  generateAccessToken,
  verifyAccessToken,
} from "../src/utils/jwt";

const validPayload = {
  userId: "user-123",
  role: "ADMIN",
  companyId: "company-123",
};

describe("JWT utilities", () => {
  test("generates and verifies a valid access token", () => {
    const token = generateAccessToken(validPayload);

    expect(typeof token).toBe("string");
    expect(verifyAccessToken(token)).toEqual(validPayload);
  });

  test("accepts a null companyId", () => {
    const token = generateAccessToken({
      ...validPayload,
      companyId: null,
    });

    expect(verifyAccessToken(token).companyId).toBeNull();
  });

  test("rejects an expired token", () => {
    const token = jwt.sign(validPayload, env.JWT_ACCESS_SECRET, {
      expiresIn: -1,
      algorithm: "HS256",
    });

    expect(() => verifyAccessToken(token)).toThrow();
  });

  test("rejects a token signed with a different secret", () => {
    const token = jwt.sign(validPayload, "different-secret", {
      algorithm: "HS256",
    });

    expect(() => verifyAccessToken(token)).toThrow();
  });

  test("rejects a token with a missing userId", () => {
    const token = jwt.sign(
      { role: "ADMIN", companyId: null },
      env.JWT_ACCESS_SECRET,
      { algorithm: "HS256" },
    );

    expect(() => verifyAccessToken(token)).toThrow();
  });

  test("rejects a token with an invalid companyId type", () => {
    const token = jwt.sign(
      { ...validPayload, companyId: 123 },
      env.JWT_ACCESS_SECRET,
      { algorithm: "HS256" },
    );

    expect(() => verifyAccessToken(token)).toThrow();
  });

  test("rejects a token signed with HS384", () => {
    const token = jwt.sign(validPayload, env.JWT_ACCESS_SECRET, {
      algorithm: "HS384",
    });

    expect(() => verifyAccessToken(token)).toThrow();
  });

  test("rejects a malformed token", () => {
    expect(() => verifyAccessToken("not-a-valid-token")).toThrow();
  });
});
