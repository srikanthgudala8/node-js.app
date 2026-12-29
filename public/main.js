const $ = (id) => document.getElementById(id);
const scene = $("scene");
const list = $("tasks");
const message = $("message");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

let tasks = [];

async function api(url, method = "GET", body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Check that the app is running, then try again.");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Not saved: ${data.error || "the server had a problem"}.`);
  return data;
}

function say(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

// Moves the sun and updates the numbers. This is the page's progress bar.
function updateScene() {
  const total = tasks.length;
  const done = tasks.filter((task) => task.done).length;
  const left = total - done;
  const p = total ? done / total : 0;

  scene.style.setProperty("--p", p);
  scene.style.setProperty("--sun-top", `${85 - 55 * Math.sin(Math.PI * p)}%`);
  scene.dataset.phase = total && !left ? "night" : p >= 0.7 ? "evening" : p >= 0.3 ? "midday" : "morning";

  $("headline").textContent = !total ? "Nothing planned"
    : !left ? "All done"
    : `${left} ${left === 1 ? "task" : "tasks"} to go`;
  $("progress").textContent = total ? `${done} of ${total} done` : "Add a task to start the day";
  $("empty").hidden = total > 0;
}

function animate(row, opening) {
  if (calm.matches) return Promise.resolve();
  const closed = { height: "0px", opacity: 0 };
  const open = { height: `${row.offsetHeight}px`, opacity: 1 };
  return row.animate(opening ? [closed, open] : [open, closed], {
    duration: 280,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  }).finished;
}

function makeRow(task) {
  const row = document.createElement("li");
  row.innerHTML = `
    <label><input type="checkbox"><span class="wrap"><span class="name"></span></span></label>
    <button type="button" class="remove">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>
    </button>`;
  const box = row.querySelector("input");
  const remove = row.querySelector(".remove");
  // textContent, so a task can never run as HTML
  row.querySelector(".name").textContent = task.title;
  remove.setAttribute("aria-label", `Delete ${task.title}`);
  box.checked = task.done;

  let busy = false;
  box.onclick = (event) => { if (busy) event.preventDefault(); };
  box.onchange = async () => {
    busy = true;
    task.done = box.checked;
    updateScene();
    try {
      const saved = await api(`/api/tasks/${task.id}`, "PATCH");
      task.done = saved.done;
      say("");
    } catch (err) {
      task.done = !task.done;
      say(err.message, true);
    }
    box.checked = task.done;
    updateScene();
    busy = false;
  };

  remove.onclick = async () => {
    remove.disabled = true;
    try {
      await api(`/api/tasks/${task.id}`, "DELETE");
    } catch (err) {
      remove.disabled = false;
      return say(err.message, true);
    }
    tasks = tasks.filter((other) => other !== task);
    updateScene();
    say(`Deleted "${task.title}"`);
    const next = row.nextElementSibling || row.previousElementSibling;
    (next ? next.querySelector(".remove") : $("title")).focus();
    await animate(row, false);
    row.remove();
  };
  return row;
}

function addRows(added) {
  for (const task of added) {
    tasks.push(task);
    const row = makeRow(task);
    list.append(row);
    animate(row, true);
  }
  updateScene();
}

$("form").onsubmit = async (event) => {
  event.preventDefault();
  const input = $("title");
  const button = event.target.querySelector("button");
  button.disabled = true;
  try {
    const task = await api("/api/tasks", "POST", { title: input.value });
    addRows([task]);
    input.value = "";
    say(`Added "${task.title}"`);
  } catch (err) {
    say(err.message, true);
  }
  button.disabled = false;
  input.focus();
};

$("defaults").onclick = async () => {
  try {
    const all = await api("/api/tasks/defaults", "POST");
    const added = all.filter((task) => !tasks.some((mine) => mine.id === task.id));
    addRows(added);
    say(added.length
      ? `Added ${added.length} default ${added.length === 1 ? "task" : "tasks"}`
      : "All the default tasks are already in your list");
  } catch (err) {
    say(err.message, true);
  }
};

async function start() {
  try {
    tasks = await api("/api/tasks");
    list.replaceChildren(...tasks.map(makeRow));
    updateScene();
    const info = await api("/api/info");
    $("info").textContent = `Version ${info.version}, running on ${info.hostname} with Node.js ${info.node}`;
  } catch (err) {
    $("progress").textContent = "Your tasks could not be loaded";
    say(err.message.replace("Not saved: ", ""), true);
  }
}

start();
