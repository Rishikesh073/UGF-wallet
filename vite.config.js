import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function localApiPlugin() {
  return {
    name: "local-vercel-api",
    configureServer(server) {
      const env = loadEnv("development", process.cwd(), "");
      Object.assign(process.env, env);

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();

        try {
          const urlObj = new URL(req.url, "http://localhost");
          let relPath = urlObj.pathname.replace(/^\/+/, "");
          let filePath = path.resolve(process.cwd(), `${relPath}.js`);
          const query = Object.fromEntries(urlObj.searchParams.entries());

          if (!fs.existsSync(filePath)) {
            const indexFile = path.resolve(process.cwd(), relPath, "index.js");
            if (fs.existsSync(indexFile)) {
              filePath = indexFile;
            } else if (relPath.startsWith("api/auctions/")) {
              const id = relPath.split("/")[2];
              const dynFile = path.resolve(process.cwd(), "api/auctions/[id].js");
              if (id && fs.existsSync(dynFile)) {
                filePath = dynFile;
                query.id = id;
              }
            }
          }

          if (!fs.existsSync(filePath)) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "API route not found" }));
            return;
          }

          let body = {};
          if (req.method === "POST" || req.method === "PATCH" || req.method === "PUT") {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const raw = Buffer.concat(chunks).toString("utf8");
            if (raw) body = JSON.parse(raw);
          }

          req.query = query;
          req.body = body;
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (data) => {
            if (!res.getHeader("Content-Type")) {
              res.setHeader("Content-Type", "application/json");
            }
            res.end(JSON.stringify(data));
          };

          const mod = await import(`${pathToFileURL(filePath).href}?t=${Date.now()}`);
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: err?.message || "Local API error" }));
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
});
