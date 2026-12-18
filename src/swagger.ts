
import { readFile, writeFile } from "node:fs/promises";
import swaggerAutogen from "swagger-autogen";

const doc = {
  openapi: "3.0.3",
  info: {
    title: "Transport Management API",
    description:
      "REST API for transport, fleet, vehicle, driver, trip, and booking management.",
    version: "1.0.0",
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "Local development server",
    },
  ],
  tags: [
    { name: "Authentication", description: "User registration and login" },
    { name: "Users", description: "User management and GDPR data rights" },
    { name: "Vehicles", description: "Company vehicle management" },
    { name: "Bookings", description: "Trip booking management" },
    { name: "Drivers", description: "Company driver management" },
    { name: "Trips", description: "Company trip management" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
};

const outputFile = "./src/swagger-output.json";

// Express Router: scan only the root application file.
const endpointsFiles = ["./src/app.ts"];

async function generateSwagger() {
  try {
    await swaggerAutogen({
  openapi: "3.0.3",
  autoHeaders: false,
    })(
      outputFile,
      endpointsFiles,
      doc,
    );
        const spec = JSON.parse(await readFile(outputFile, "utf8"));

    const roleRequirements = {
      "/api/v1/users/": {
        get: ["SUPER_ADMIN", "COMPANY_ADMIN"],
      },
      "/api/v1/users/me": {
        delete: [
          "SUPER_ADMIN",
          "COMPANY_ADMIN",
          "DISPATCHER",
          "DRIVER",
          "PASSENGER",
        ],
      },
      "/api/v1/users/me/export": {
        get: [
          "SUPER_ADMIN",
          "COMPANY_ADMIN",
          "DISPATCHER",
          "DRIVER",
          "PASSENGER",
        ],
      },
      "/api/v1/vehicles/": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  post: ["COMPANY_ADMIN", "DISPATCHER"],
},

"/api/v1/vehicles/{id}": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  patch: ["COMPANY_ADMIN", "DISPATCHER"],
},
      "/api/v1/bookings/": {
        post: ["PASSENGER"],
        get: ["PASSENGER", "COMPANY_ADMIN", "DISPATCHER"],
      },
      "/api/v1/bookings/{id}/cancel": {
        patch: ["PASSENGER", "COMPANY_ADMIN", "DISPATCHER"],
      },
      "/api/v1/drivers/": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  post: ["COMPANY_ADMIN"],
},
"/api/v1/drivers/{id}": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  patch: ["COMPANY_ADMIN"],
},
"/api/v1/trips/": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  post: ["COMPANY_ADMIN", "DISPATCHER"],
},
"/api/v1/trips/{id}": {
  get: ["COMPANY_ADMIN", "DISPATCHER"],
  patch: ["COMPANY_ADMIN", "DISPATCHER"],
},

    };

    for (const [path, methods] of Object.entries(roleRequirements)) {
      for (const [method, roles] of Object.entries(methods)) {
        const operation = spec.paths?.[path]?.[method];

        if (operation) {
          operation["x-required-roles"] = roles;
        }
      }
    }

    await writeFile(outputFile, `${JSON.stringify(spec, null, 2)}\n`);
    console.log("Swagger documentation generated successfully.");
  } catch (error) {
    console.error("Failed to generate Swagger documentation:", error);
    process.exitCode = 1;
  }
}

await generateSwagger();
