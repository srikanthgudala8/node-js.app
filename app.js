const fs = require("fs");
const os = require("os");
const path = require("path");
const express = require("express");
const { version } = require("./package.json");

const app = express();
const PORT = process.env.PORT || 3000;

// Tasks are saved in a file, so they survive an app restart.
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data", "tasks.json");
const MAX_TASKS = 100;

// Edit this list to change the default tasks.
const DEFAULT_TASKS = ["Go for a walk", "Do a workout", "Play a random game", "Read a book","Cleaning the Desk"];

// Adds any default task that is not already in the list.
function addDefaults(tasks) {
  let id = tasks.reduce((max, task) => Math.max(max, task.id), 0);
  for (const title of DEFAULT_TASKS) {
    if (tasks.length < MAX_TASKS && !tasks.some((task) => task.title === title)) {
      tasks.push({ id: ++id, title, done: false });
    }
  }
  return tasks;
}

function loadTasks() {
  // First run: start with the default tasks.
  if (!fs.existsSync(DATA_FILE)) return addDefaults([]);
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function saveTasks(tasks) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2));
}

// Log every request; see them with "pm2 logs node-app"
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
});

app.use(express.json({ limit: "10kb" }));

// Serves public/index.html at "/"
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/info", (req, res) => {
  res.json({
    version,
    hostname: os.hostname(),
    node: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.get("/api/hello/:name", (req, res) => {
  res.json({ message: `Hello, ${req.params.name}!` });
});

// List tasks
app.get("/api/tasks", (req, res) => {
  res.json(loadTasks());
});

// Add a task
app.post("/api/tasks", (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title || title.length > 200) {
    return res.status(400).json({ error: "title must be 1 to 200 characters" });
  }
  const tasks = loadTasks();
  if (tasks.length >= MAX_TASKS) {
    return res.status(400).json({ error: `limit of ${MAX_TASKS} tasks reached` });
  }
  const id = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
  const task = { id, title, done: false };
  tasks.push(task);
  saveTasks(tasks);
  res.status(201).json(task);
});

// Put back any missing default tasks
app.post("/api/tasks/defaults", (req, res) => {
  const tasks = addDefaults(loadTasks());
  saveTasks(tasks);
  res.json(tasks);
});

// Switch a task between done and not done
app.patch("/api/tasks/:id", (req, res) => {
  const tasks = loadTasks();
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: "task not found" });
  task.done = !task.done;
  saveTasks(tasks);
  res.json(task);
});

// Delete a task
app.delete("/api/tasks/:id", (req, res) => {
  const tasks = loadTasks();
  const remaining = tasks.filter((t) => t.id !== Number(req.params.id));
  if (remaining.length === tasks.length) {
    return res.status(404).json({ error: "task not found" });
  }
  saveTasks(remaining);
  res.status(204).end();
});

// Unknown routes
app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});

// Errors, such as invalid JSON in a request
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "server error" : "invalid request" });
});

// 0.0.0.0 makes the app reachable from outside the EC2 server.
app.listen(PORT, "0.0.0.0", (err) => {
  if (err) {
    console.error(`Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Server v${version} running on port ${PORT}`);
});
