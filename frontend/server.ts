import index from "./index.html";

const PORT = Number(process.env.FRONTEND_PORT ?? 3001);

const server = Bun.serve({
  port: PORT,
  routes: {
    "/": index,
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Frontend running on http://localhost:${server.port}`);
