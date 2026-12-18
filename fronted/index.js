// ================== CONFIG ==================
// If you serve the frontend from Go (http://localhost:8080), use "/tasks" instead.
 // Uses the local API on your computer and the deployed API in production.
const API =
  location.hostname === "localhost" || location.hostname === "127.0.0.1"
    ? "http://localhost:8080/tasks"
    : "https://task-manager-1-yija.onrender.com/tasks";

// ================== HELPERS ==================
const $ = (id) => document.getElementById(id);

const els = {
  form: $("taskForm"),
  formCard: $("formCard"),
  formTitle: $("formTitle"),
  formHint: $("formHint"),
  taskId: $("taskId"),
  title: $("title"),
  titleError: $("titleError"),
  description: $("description"),
  status: $("status"),
  dueDate: $("dueDate"),
  submitBtn: $("submitBtn"),
  cancelBtn: $("cancelBtn"),
  search: $("search"),
  chips: $("chips"),
  list: $("taskList"),
  toasts: $("toasts"),
  overlay: $("overlay"),
  modalText: $("modalText"),
  modalConfirm: $("modalConfirm"),
  modalCancel: $("modalCancel"),
  themeToggle: $("themeToggle"),
};

const STATUS_LABEL = {
  pending: "Pending",
  in_progress: "In progress",
  completed: "Completed",
};

// Small SVG icons (static, safe to use with innerHTML)
const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>',
};

// ================== STATE ==================
let tasks = [];
let currentFilter = "all";
let searchText = "";

// ================== API CALLS ==================
async function request(url, options) {
  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new Error("Cannot reach the server. Is it running?");
  }
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || "Something went wrong");
  return data;
}

// The backend PUT needs ALL fields, so we always send the full task.
function updateTask(t, changes) {
  return request(`${API}/${t.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: t.title,
      description: t.description,
      status: t.status,
      due_date: t.due_date || null,
      ...changes,
    }),
  });
}

// ================== TOASTS + MODAL ==================
function toast(message, type = "success") {
  const div = document.createElement("div");
  div.className = "toast " + (type === "error" ? "error" : "");
  div.textContent = (type === "error" ? "⚠️ " : "✅ ") + message;
  els.toasts.appendChild(div);
  setTimeout(() => {
    div.classList.add("out");
    setTimeout(() => div.remove(), 300);
  }, 3200);
}

function confirmDelete(title) {
  return new Promise((resolve) => {
    els.modalText.textContent = `"${title}" will be permanently removed.`;
    els.overlay.classList.add("open");

    const close = (answer) => {
      els.overlay.classList.remove("open");
      els.modalConfirm.onclick = null;
      els.modalCancel.onclick = null;
      els.overlay.onclick = null;
      document.removeEventListener("keydown", onKey);
      resolve(answer);
    };
    const onKey = (e) => e.key === "Escape" && close(false);

    els.modalConfirm.onclick = () => close(true);
    els.modalCancel.onclick = () => close(false);
    els.overlay.onclick = (e) => e.target === els.overlay && close(false);
    document.addEventListener("keydown", onKey);
  });
}

// ================== RENDERING ==================
function animateNumber(el, to) {
  const from = parseInt(el.textContent, 10) || 0;
  if (from === to) return;
  const start = performance.now();
  const duration = 600;
  function step(now) {
    const p = Math.min((now - start) / duration, 1);
    el.textContent = Math.round(from + (to - from) * p);
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function updateStats() {
  const count = (s) => tasks.filter((t) => t.status === s).length;
  const total = tasks.length;
  const done = count("completed");
  const percent = total ? Math.round((done / total) * 100) : 0;

  animateNumber($("statTotal"), total);
  animateNumber($("statPending"), count("pending"));
  animateNumber($("statProgress"), count("in_progress"));
  animateNumber($("statDone"), done);

  $("barFill").style.width = percent + "%";
  $("progressText").textContent = `${percent}% completed`;
}

function renderChips() {
  const filters = [
    ["all", "All", tasks.length],
    ["pending", "Pending", tasks.filter((t) => t.status === "pending").length],
    ["in_progress", "In progress", tasks.filter((t) => t.status === "in_progress").length],
    ["completed", "Completed", tasks.filter((t) => t.status === "completed").length],
  ];
  els.chips.innerHTML = "";
  filters.forEach(([value, label, n]) => {
    const b = document.createElement("button");
    b.className = "chip" + (currentFilter === value ? " active" : "");
    b.innerHTML = `${label}<small>${n}</small>`;
    b.onclick = () => {
      currentFilter = value;
      render();
    };
    els.chips.appendChild(b);
  });
}

function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function actionButton(cls, icon, label, handler) {
  const b = document.createElement("button");
  b.className = "act " + cls;
  b.innerHTML = icon + "<span>" + label + "</span>";
  b.onclick = handler;
  return b;
}

function createCard(t, index) {
  const card = document.createElement("article");
  card.className = `card task-card ${t.status}`;
  card.style.animationDelay = index * 0.05 + "s";
  card.dataset.id = t.id;

  card.innerHTML = `
    <div class="task-top"><h3></h3><span class="badge ${t.status}"></span></div>
    <p class="task-desc"></p>
    <div class="meta"></div>
    <div class="actions"></div>`;

  // textContent keeps user text safe from XSS
  card.querySelector("h3").textContent = t.title;
  card.querySelector(".badge").textContent = STATUS_LABEL[t.status] || t.status;
  card.querySelector(".task-desc").textContent = t.description || "No description";

  const meta = card.querySelector(".meta");
  if (t.due_date) {
    const due = document.createElement("span");
    const overdue = new Date(t.due_date) < new Date() && t.status !== "completed";
    due.textContent = "📅 Due " + formatDate(t.due_date) + (overdue ? " • Overdue" : "");
    if (overdue) due.className = "overdue";
    meta.appendChild(due);
  }
  const created = document.createElement("span");
  created.textContent = "🕒 Created " + formatDate(t.created_at);
  meta.appendChild(created);

  const actions = card.querySelector(".actions");
  if (t.status === "pending") {
    actions.appendChild(actionButton("start", ICON.play, "Start", () => changeStatus(t, "in_progress", card)));
  }
  if (t.status !== "completed") {
    actions.appendChild(actionButton("done", ICON.check, "Done", () => changeStatus(t, "completed", card)));
  }
  actions.appendChild(actionButton("edit", ICON.edit, "Edit", () => startEdit(t)));
  actions.appendChild(actionButton("del", ICON.trash, "Delete", () => removeTask(t, card)));
  return card;
}

function emptyState(message, sub) {
  const div = document.createElement("div");
  div.className = "empty";
  div.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="#5b5ef4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="3"></rect>
      <path d="M8 8h8M8 12h8M8 16h4"></path>
    </svg>
    <h3></h3><p></p>`;
  div.querySelector("h3").textContent = message;
  div.querySelector("p").textContent = sub;
  return div;
}

function render() {
  updateStats();
  renderChips();

  const q = searchText.trim().toLowerCase();
  const visible = tasks.filter((t) => {
    const okStatus = currentFilter === "all" || t.status === currentFilter;
    const okSearch = !q || t.title.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q);
    return okStatus && okSearch;
  });

  els.list.innerHTML = "";
  if (tasks.length === 0) {
    els.list.appendChild(emptyState("No tasks yet", "Add your first task using the form above."));
    return;
  }
  if (visible.length === 0) {
    els.list.appendChild(emptyState("Nothing matches", "Try another filter or search word."));
    return;
  }
  visible.forEach((t, i) => els.list.appendChild(createCard(t, i)));
}

function showSkeleton() {
  els.list.innerHTML = "";
  for (let i = 0; i < 3; i++) {
    const s = document.createElement("div");
    s.className = "card skeleton";
    els.list.appendChild(s);
  }
}

// ================== LOAD (READ) ==================
async function loadTasks(first = false) {
  if (first) showSkeleton();
  try {
    tasks = (await request(API)) || [];
    render();
  } catch (err) {
    els.list.innerHTML = "";
    els.list.appendChild(emptyState("Cannot load tasks", err.message));
    toast(err.message, "error");
  }
}

// ================== STATUS CHANGE (UPDATE) ==================
async function changeStatus(t, status, card) {
  try {
    await updateTask(t, { status });
    toast(status === "completed" ? "Task completed. Great job! 🎉" : "Task started. Let's go! 🚀");
    await loadTasks();
    const fresh = els.list.querySelector(`[data-id="${t.id}"]`);
    if (fresh) fresh.classList.add("just-updated");
  } catch (err) {
    toast(err.message, "error");
  }
}

// ================== DELETE ==================
async function removeTask(t, card) {
  const yes = await confirmDelete(t.title);
  if (!yes) return;
  try {
    await request(`${API}/${t.id}`, { method: "DELETE" });
    card.classList.add("removing");
    setTimeout(() => loadTasks(), 350);
    toast("Task deleted");
    if (els.taskId.value === String(t.id)) resetForm();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ================== FORM (CREATE + UPDATE) ==================
// Date helpers: <input type="datetime-local"> uses local time without timezone
function toInputValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Same rules as the Go backend: letters and spaces only
function validateTitle(value) {
  const v = value.trim();
  if (!v) return "Title is required";
  if (/\p{N}/u.test(v)) return "Title must contain only text, numbers are not allowed";
  if (!/^[\p{L}\p{M} ]+$/u.test(v)) return "Title can contain only letters and spaces";
  return "";
}

els.title.addEventListener("input", () => {
  els.titleError.textContent = els.title.value ? validateTitle(els.title.value) : "";
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const problem = validateTitle(els.title.value);
  els.titleError.textContent = problem;
  if (problem) {
    els.title.focus();
    return;
  }

  const id = els.taskId.value;
  const body = {
    title: els.title.value.trim(),
    description: els.description.value,
    status: els.status.value,
    due_date: els.dueDate.value ? new Date(els.dueDate.value).toISOString() : null,
  };

  // Loading state on the button
  const oldLabel = els.submitBtn.innerHTML;
  els.submitBtn.disabled = true;
  els.submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    await request(id ? `${API}/${id}` : API, {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    toast(id ? "Task updated successfully" : "Task added successfully");
    resetForm();
    await loadTasks();
  } catch (err) {
    els.titleError.textContent = err.message; // shows backend validation messages
    toast(err.message, "error");
    els.submitBtn.innerHTML = oldLabel;
  } finally {
    els.submitBtn.disabled = false;
  }
});

function startEdit(t) {
  els.taskId.value = t.id;
  els.title.value = t.title;
  els.description.value = t.description;
  els.status.value = t.status;
  els.dueDate.value = toInputValue(t.due_date);
  els.titleError.textContent = "";

  els.formCard.classList.add("editing");
  els.formTitle.textContent = "✏️ Edit task";
  els.formHint.textContent = "Change the details and press \"Update Task\", or cancel to go back.";
  els.submitBtn.innerHTML = ICON.save + " Update Task";
  els.cancelBtn.style.display = "inline-flex";

  els.formCard.scrollIntoView({ behavior: "smooth", block: "center" });
  els.title.focus();
}

function resetForm() {
  els.form.reset();
  els.taskId.value = "";
  els.titleError.textContent = "";
  els.formCard.classList.remove("editing");
  els.formTitle.textContent = "➕ Add a new task";
  els.formHint.textContent = "Fill in the details below and press \"Add Task\".";
  els.submitBtn.innerHTML = ICON.plus + " Add Task";
  els.cancelBtn.style.display = "none";
}

els.cancelBtn.addEventListener("click", resetForm);

// ================== SEARCH ==================
els.search.addEventListener("input", () => {
  searchText = els.search.value;
  render();
});

// ================== THEME (light / dark) ==================
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  els.themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
}

els.themeToggle.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("theme", next); } catch {}
});

try { applyTheme(localStorage.getItem("theme") || "light"); } catch { applyTheme("light"); }

// ================== START ==================
resetForm();
loadTasks(true);