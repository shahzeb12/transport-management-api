import index from "./index.html";

const PORT = Number(process.env.FRONTEND_PORT ?? 3001);

const server = Bun.serve({
  port: PORT,
  routes: {
    "/": index,
    "/config.json": () =>
      new Response(
        JSON.stringify({
          googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",
        }),
        {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        },
      ),
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Frontend running on http://localhost:${server.port}`);
