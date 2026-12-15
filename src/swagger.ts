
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
    { name: "Vehicles", description: "Company vehicle management" },
    { name: "Bookings", description: "Trip booking management" },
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

    console.log("Swagger documentation generated successfully.");
  } catch (error) {
    console.error("Failed to generate Swagger documentation:", error);
    process.exitCode = 1;
  }
}

await generateSwagger();
