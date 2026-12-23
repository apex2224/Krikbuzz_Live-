import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { registerAuthRoutes } from "./auth.js";
import { createDb } from "./db.js";
import { registerMatchRoutes } from "./matches.js";
import { registerPredictionRoutes } from "./predictions.js";
import { startSimulator } from "./simulator.js";
import { setupWebSocket } from "./ws.js";

const app = express();
const server = createServer(app);
const db = createDb();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  return res.json({ status: "ok" });
});

registerAuthRoutes(app, db);
registerMatchRoutes(app, db);
registerPredictionRoutes(app, db);

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(error);
  return res.status(500).json({ error: "Internal server error" });
});

setupWebSocket(server, db);
for (const matchId of [1, 2, 3]) {
  startSimulator(db, matchId, 3000);
}

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => {
  console.log(`Krikbuzz server listening on http://localhost:${port}`);
});
