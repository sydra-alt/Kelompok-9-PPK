require("dotenv/config");

const cors = require("cors");
const express = require("express");

const attendanceRouter = require("./routes/attendance");
const paymentsRouter = require("./routes/payments");
const sessionsRouter = require("./routes/sessions");

const app = express();
const port = Number(process.env.PORT ?? 3001) || 3001;

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "kelompok-9-ppk-backend" });
});

app.use("/api/attendance", attendanceRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/payments", paymentsRouter);

app.use((_req, res) => {
  res
    .status(404)
    .json({ code: "NOT_FOUND", message: "Endpoint tidak ditemukan." });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
}

module.exports = app;
