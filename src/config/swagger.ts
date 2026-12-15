import type { OpenAPIV3 } from "openapi-types";

export const swaggerDocument: OpenAPIV3.Document = {
  openapi: "3.0.3",
  info: {
    title: "Transport Management API",
    version: "1.0.0",
    description:
      "REST API for transport, fleet, vehicle, driver, trip, and booking management.",
  },
  servers: [
    {
      url: "http://localhost:3000/api",
      description: "Local development server",
    },
  ],
  tags: [
    { name: "Health", description: "API health checks" },
    { name: "Authentication", description: "User authentication" },
    { name: "Users", description: "User management" },
    { name: "Vehicles", description: "Fleet vehicle management" },
    { name: "Bookings", description: "Trip booking management" },
  ],
  
paths: {
  "/auth/register": {
    post: {
      tags: ["Authentication"],
      summary: "Register a new passenger",
      description: "Creates a new passenger account.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name", "email", "password"],
              properties: {
                name: { type: "string", example: "John Doe" },
                email: { type: "string", format: "email", example: "john@example.com" },
                password: { type: "string", format: "password", example: "Password123" },
              },
            },
          },
        },
      },
      responses: {
        "201": { description: "Passenger registered successfully" },
        "400": { description: "Validation error" },
        "429": { description: "Too many registration attempts" },
      },
    },
  },
  "/auth/login": {
    post: {
      tags: ["Authentication"],
      summary: "Authenticate a user",
      description: "Authenticates a user and returns an access token.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: { type: "string", format: "email", example: "john@example.com" },
                password: { type: "string", format: "password", example: "Password123" },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Login successful" },
        "401": { description: "Invalid credentials" },
        "429": { description: "Too many login attempts" },
      },
    },
  },
},

};
