const os = require("os");
const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// Serves public/index.html at "/"
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/info", (req, res) => {
  res.json({ hostname: os.hostname(), node: process.version });
});

app.get("/api/hello/:name", (req, res) => {
  res.json({ message: `Hello, ${req.params.name}!` });
});

// 0.0.0.0 makes the app reachable from outside the EC2 server.
app.listen(PORT, "0.0.0.0", (err) => {
  if (err) {
    console.error(`Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Server running on port ${PORT}`);
});
