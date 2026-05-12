const canvas = document.querySelector("#machineCanvas");
const ctx = canvas.getContext("2d");
const form = document.querySelector("#taskForm");
const input = document.querySelector("#taskInput");
const taskList = document.querySelector("#taskList");
const taskCount = document.querySelector("#taskCount");
const completedList = document.querySelector("#completedList");
const completedCount = document.querySelector("#completedCount");
const playButton = document.querySelector("#playButton");
const resetButton = document.querySelector("#resetButton");
const selectedTask = document.querySelector("#selectedTask");

const STORAGE_KEY = "task-claw-items";
const palette = ["#ff5b5f", "#ffc857", "#30c5a8", "#56a8ff", "#b36bff", "#ff8f4f"];
const sampleTasks = ["Read a book", "Write a report", "Clean my room", "Answer emails", "Plan tomorrow"];

let { tasks, completedTasks } = loadTasks();
let balls = [];
let claw = {
  x: 490,
  y: 92,
  targetX: 490,
  targetY: 92,
  open: 1,
  heldBall: null,
  releasedBall: null,
  state: "idle",
  stateStarted: performance.now(),
};
let lastFrame = performance.now();
let machineWidth = canvas.width;
let machineHeight = canvas.height;

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (saved && !Array.isArray(saved) && Array.isArray(saved.tasks)) {
      return {
        tasks: saved.tasks,
        completedTasks: Array.isArray(saved.completedTasks) ? saved.completedTasks : [],
      };
    }
    if (Array.isArray(saved) && saved.length) {
      return { tasks: saved, completedTasks: [] };
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  return {
    tasks: sampleTasks.map((text, index) => ({
      id: uid(),
      text,
      color: palette[index % palette.length],
    })),
    completedTasks: [],
  };
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks, completedTasks }));
}

function syncBalls() {
  const existing = new Map(balls.map((ball) => [ball.id, ball]));
  const playBox = getPlayBox();

  balls = tasks.map((task, index) => {
    const previous = existing.get(task.id);
    if (previous) {
      previous.text = task.text;
      previous.color = task.color;
      return previous;
    }

    return {
      id: task.id,
      text: task.text,
      color: task.color,
      radius: 32,
      x: playBox.left + 70 + (index % 5) * 70 + Math.random() * 20,
      y: playBox.top - 160 - index * 18,
      vx: (Math.random() - 0.5) * 3,
      vy: 0,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.08,
      chosen: false,
    };
  });
}

function getPlayBox() {
  return {
    left: 88,
    right: machineWidth - 88,
    top: 158,
    bottom: machineHeight - 92,
  };
}

function getChuteBox() {
  const playBox = getPlayBox();
  return {
    x: playBox.right - 148,
    y: playBox.bottom - 96,
    width: 112,
    height: 70,
  };
}

function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  machineWidth = rect.width;
  machineHeight = rect.height;
  claw.x = Math.min(Math.max(claw.x, 90), machineWidth - 90);
  claw.targetX = Math.min(Math.max(claw.targetX, 90), machineWidth - 90);
}

function renderTasks() {
  taskList.innerHTML = "";
  taskCount.textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;
  playButton.disabled = claw.state !== "idle" || tasks.length === 0;

  tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = "task-item";
    item.dataset.id = task.id;

    const dot = document.createElement("span");
    dot.className = "ball-dot";
    dot.style.background = task.color;

    const name = document.createElement("span");
    name.className = "task-name";
    name.textContent = task.text;

    const edit = document.createElement("button");
    edit.className = "icon-button edit-action";
    edit.type = "button";
    edit.title = "Edit task";
    edit.setAttribute("aria-label", `Edit ${task.text}`);
    edit.textContent = "\u270e";
    edit.addEventListener("click", () => startEdit(item, task));

    const remove = document.createElement("button");
    remove.className = "icon-button delete-action";
    remove.type = "button";
    remove.title = "Delete task";
    remove.setAttribute("aria-label", `Delete ${task.text}`);
    remove.textContent = "\u00d7";
    remove.addEventListener("click", () => deleteTask(task.id));

    item.append(dot, name, edit, remove);
    taskList.append(item);
  });

  renderCompletedTasks();
}

function renderCompletedTasks() {
  completedList.innerHTML = "";
  completedCount.textContent = `${completedTasks.length} ${completedTasks.length === 1 ? "completed" : "completed"}`;

  completedTasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = "task-item completed-item";
    item.dataset.id = task.id;

    const dot = document.createElement("span");
    dot.className = "ball-dot";
    dot.style.background = task.color;

    const name = document.createElement("span");
    name.className = "task-name";
    name.textContent = task.text;

    const restore = document.createElement("button");
    restore.className = "icon-button restore-action";
    restore.type = "button";
    restore.title = "Return to machine";
    restore.setAttribute("aria-label", `Return ${task.text} to machine`);
    restore.textContent = "\u21a9";
    restore.addEventListener("click", () => restoreTask(task.id));

    item.append(dot, name, restore);
    completedList.append(item);
  });
}

function startEdit(item, task) {
  item.innerHTML = "";
  item.style.gridTemplateColumns = "18px minmax(0, 1fr) auto auto";

  const dot = document.createElement("span");
  dot.className = "ball-dot";
  dot.style.background = task.color;

  const editInput = document.createElement("input");
  editInput.value = task.text;
  editInput.maxLength = 72;

  const save = document.createElement("button");
  save.className = "icon-button";
  save.type = "button";
  save.title = "Save task";
  save.setAttribute("aria-label", "Save task");
  save.textContent = "\u2713";

  const cancel = document.createElement("button");
  cancel.className = "icon-button";
  cancel.type = "button";
  cancel.title = "Cancel edit";
  cancel.setAttribute("aria-label", "Cancel edit");
  cancel.textContent = "\u21ba";

  const commit = () => {
    const nextText = editInput.value.trim();
    if (!nextText) {
      editInput.focus();
      return;
    }
    tasks = tasks.map((itemTask) =>
      itemTask.id === task.id ? { ...itemTask, text: nextText } : itemTask,
    );
    saveTasks();
    syncBalls();
    renderTasks();
  };

  save.addEventListener("click", commit);
  cancel.addEventListener("click", renderTasks);
  editInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") commit();
    if (event.key === "Escape") renderTasks();
  });

  item.append(dot, editInput, save, cancel);
  editInput.focus();
  editInput.select();
}

function addTask(text) {
  const color = palette[(tasks.length + completedTasks.length) % palette.length];
  tasks.push({ id: uid(), text, color });
  saveTasks();
  syncBalls();
  renderTasks();
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
  saveTasks();
  syncBalls();
  renderTasks();
}

function completeTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  tasks = tasks.filter((item) => item.id !== id);
  completedTasks = [{ ...task, completedAt: Date.now() }, ...completedTasks];
  saveTasks();
  syncBalls();
  renderTasks();
}

function restoreTask(id) {
  const task = completedTasks.find((item) => item.id === id);
  if (!task) return;
  completedTasks = completedTasks.filter((item) => item.id !== id);
  const { completedAt, ...activeTask } = task;
  tasks.push(activeTask);
  selectedTask.textContent = `${task.text} is back in the machine`;
  saveTasks();
  syncBalls();
  renderTasks();
}

function chooseBall() {
  if (!balls.length || claw.state !== "idle") return;
  const playBox = getPlayBox();
  const ball = balls[Math.floor(Math.random() * balls.length)];
  balls.forEach((item) => {
    item.chosen = item.id === ball.id;
  });
  claw.state = "move";
  claw.stateStarted = performance.now();
  claw.heldBall = ball;
  claw.targetX = Math.min(Math.max(ball.x, playBox.left + 48), playBox.right - 48);
  claw.targetY = Math.min(ball.y - 8, playBox.bottom - 140);
  claw.open = 1;
  selectedTask.textContent = "The claw is thinking";
  playButton.disabled = true;
}

function updateClaw(now, dt) {
  const speed = claw.state === "lift" ? 6.5 : 5.2;
  claw.x += (claw.targetX - claw.x) * Math.min(1, dt * speed);
  claw.y += (claw.targetY - claw.y) * Math.min(1, dt * speed);

  if (claw.state === "move" && distance(claw, { x: claw.targetX, y: claw.targetY }) < 4) {
    claw.state = "drop";
    claw.stateStarted = now;
    claw.targetY = Math.min((claw.heldBall?.y || claw.y) + 8, getPlayBox().bottom - 56);
  }

  if (claw.state === "drop" && distance(claw, { x: claw.targetX, y: claw.targetY }) < 5) {
    claw.state = "grab";
    claw.stateStarted = now;
  }

  if (claw.state === "grab") {
    claw.open = Math.max(0, 1 - (now - claw.stateStarted) / 520);
    if (now - claw.stateStarted > 620) {
      claw.state = "lift";
      claw.targetY = 84;
      if (claw.heldBall) {
        claw.heldBall.x = claw.x;
        claw.heldBall.y = claw.y + 48;
        claw.heldBall.vx = 0;
        claw.heldBall.vy = 0;
      }
    }
  }

  if (claw.state === "lift" && claw.y < 92) {
    const chute = getChuteBox();
    claw.state = "exit";
    claw.targetX = chute.x + chute.width / 2;
    claw.targetY = chute.y - 92;
  }

  if (claw.state === "exit" && distance(claw, { x: claw.targetX, y: claw.targetY }) < 5) {
    const selected = claw.heldBall;
    selectedTask.textContent = selected ? selected.text : "Try again";
    claw.state = "release";
    claw.stateStarted = now;
  }

  if (claw.state === "release") {
    claw.open = Math.min(1, (now - claw.stateStarted) / 420);
    if (now - claw.stateStarted > 420 && claw.heldBall) {
      const chute = getChuteBox();
      claw.heldBall.inChute = true;
      claw.heldBall.chosen = false;
      claw.heldBall.x = chute.x + chute.width / 2;
      claw.heldBall.y = chute.y - claw.heldBall.radius - 6;
      claw.heldBall.vx = 0;
      claw.heldBall.vy = 70;
      claw.heldBall.spin = 0.02;
      claw.releasedBall = claw.heldBall;
      claw.heldBall = null;
    }
    if (now - claw.stateStarted > 1180) {
      if (claw.releasedBall) {
        completeTask(claw.releasedBall.id);
      }
      claw.state = "home";
      claw.releasedBall = null;
      claw.targetX = machineWidth / 2;
      claw.targetY = 92;
    }
  }

  if (claw.state === "home" && distance(claw, { x: claw.targetX, y: claw.targetY }) < 5) {
    claw.state = "idle";
    claw.open = 1;
    balls.forEach((ball) => {
      ball.chosen = false;
    });
    renderTasks();
  }
}

function updateBalls(dt) {
  const playBox = getPlayBox();
  const gravity = 1200;
  const airDrag = 0.998;
  const floorFriction = 0.96;

  balls.forEach((ball) => {
    if (claw.heldBall === ball && ["grab", "lift", "exit", "release"].includes(claw.state)) {
      ball.x += (claw.x - ball.x) * 0.34;
      ball.y += (claw.y + 54 - ball.y) * 0.34;
      ball.rotation += 0.04;
      return;
    }

    if (ball.inChute) {
      updateChuteBall(ball, dt, gravity);
      return;
    }

    ball.vy += gravity * dt;
    ball.vx *= airDrag;
    ball.x += ball.vx;
    ball.y += ball.vy * dt;
    ball.rotation += ball.spin;

    if (ball.x - ball.radius < playBox.left) {
      ball.x = playBox.left + ball.radius;
      ball.vx *= -0.78;
    }
    if (ball.x + ball.radius > playBox.right) {
      ball.x = playBox.right - ball.radius;
      ball.vx *= -0.78;
    }
    if (ball.y + ball.radius > playBox.bottom) {
      ball.y = playBox.bottom - ball.radius;
      ball.vy *= -0.28;
      ball.vx *= floorFriction;
      ball.spin *= 0.98;
      if (Math.abs(ball.vy) < 45) ball.vy = 0;
    }
    if (ball.y - ball.radius < playBox.top) {
      ball.y = playBox.top + ball.radius;
      ball.vy *= -0.3;
    }
  });

  for (let i = 0; i < balls.length; i += 1) {
    for (let j = i + 1; j < balls.length; j += 1) {
      resolveCollision(balls[i], balls[j]);
    }
  }
}

function resolveCollision(a, b) {
  if (claw.heldBall === a || claw.heldBall === b || a.inChute || b.inChute) return;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDistance = a.radius + b.radius;
  const actualDistance = Math.hypot(dx, dy) || 1;
  if (actualDistance >= minDistance) return;

  const nx = dx / actualDistance;
  const ny = dy / actualDistance;
  const overlap = minDistance - actualDistance;

  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;

  const tx = -ny;
  const ty = nx;
  const contactFriction = 0.68;
  const restitution = 0.1;
  const collisionDamping = 0.76;
  const dpTanA = a.vx * tx + a.vy * ty;
  const dpTanB = b.vx * tx + b.vy * ty;
  const dpNormA = a.vx * nx + a.vy * ny;
  const dpNormB = b.vx * nx + b.vy * ny;
  const relativeNormalSpeed = dpNormB - dpNormA;

  if (relativeNormalSpeed > 0) {
    a.vx *= collisionDamping;
    a.vy *= collisionDamping;
    b.vx *= collisionDamping;
    b.vy *= collisionDamping;
    return;
  }

  a.vx = (tx * dpTanA * contactFriction + nx * dpNormB * restitution) * collisionDamping;
  a.vy = (ty * dpTanA * contactFriction + ny * dpNormB * restitution) * collisionDamping;
  b.vx = (tx * dpTanB * contactFriction + nx * dpNormA * restitution) * collisionDamping;
  b.vy = (ty * dpTanB * contactFriction + ny * dpNormA * restitution) * collisionDamping;

  if (Math.abs(a.vy) < 42) a.vy = 0;
  if (Math.abs(b.vy) < 42) b.vy = 0;
}

function updateChuteBall(ball, dt, gravity) {
  const chute = getChuteBox();
  const left = chute.x + ball.radius + 4;
  const right = chute.x + chute.width - ball.radius - 4;
  const floor = chute.y + chute.height - ball.radius - 2;

  ball.vy += gravity * dt;
  ball.vx *= 0.9;
  ball.x += ball.vx;
  ball.y += ball.vy * dt;
  ball.rotation += ball.spin;

  if (ball.x < left) {
    ball.x = left;
    ball.vx *= -0.18;
  }
  if (ball.x > right) {
    ball.x = right;
    ball.vx *= -0.18;
  }
  if (ball.y > floor) {
    ball.y = floor;
    ball.vy *= -0.12;
    ball.spin *= 0.9;
    if (Math.abs(ball.vy) < 24) ball.vy = 0;
  }
}

function drawMachine() {
  const playBox = getPlayBox();
  ctx.clearRect(0, 0, machineWidth, machineHeight);

  const gradient = ctx.createLinearGradient(0, 0, 0, machineHeight);
  gradient.addColorStop(0, "#202b39");
  gradient.addColorStop(0.48, "#17202c");
  gradient.addColorStop(1, "#111820");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, machineWidth, machineHeight);

  drawCabinet(playBox);
  drawPrizeChute(playBox, "back");
  balls.forEach(drawBall);
  drawClaw();
  drawPrizeChute(playBox, "front");
}

function drawCabinet(playBox) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 4;
  roundRect(playBox.left, playBox.top, playBox.right - playBox.left, playBox.bottom - playBox.top, 10);
  ctx.stroke();

  ctx.fillStyle = "rgba(86,168,255,0.11)";
  ctx.fillRect(playBox.left + 6, playBox.top + 6, playBox.right - playBox.left - 12, playBox.bottom - playBox.top - 12);

  ctx.fillStyle = "#c22f3c";
  roundRect(48, machineHeight - 84, machineWidth - 96, 58, 8);
  ctx.fill();
  ctx.fillStyle = "#ffc857";
  for (let x = 72; x < machineWidth - 72; x += 46) {
    ctx.beginPath();
    ctx.arc(x, machineHeight - 55, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#ffc857";
  roundRect(60, 38, machineWidth - 120, 64, 8);
  ctx.fill();
  ctx.fillStyle = "#2b1c10";
  ctx.font = "900 28px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TASK CLAW", machineWidth / 2, 70);
  ctx.restore();
}

function drawPrizeChute(playBox, layer = "front") {
  const chute = getChuteBox();
  ctx.save();
  if (layer === "back") {
    ctx.fillStyle = "#0d1118";
    roundRect(chute.x, chute.y, chute.width, chute.height, 8);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 4;
    roundRect(chute.x, chute.y, chute.width, chute.height, 8);
    ctx.stroke();
    ctx.fillStyle = "rgba(13,17,24,0.46)";
    ctx.fillRect(chute.x + 4, chute.y + 4, chute.width - 8, 18);
    ctx.fillStyle = "#30c5a8";
    ctx.font = "800 13px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("OUT", chute.x + chute.width / 2, chute.y + 38);
  }
  ctx.restore();
}

function drawBall(ball) {
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.rotation);
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;

  ctx.fillStyle = ball.color;
  ctx.beginPath();
  ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(-11, -13, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(-ball.rotation);
  ctx.fillStyle = "#16171d";
  ctx.font = "800 10px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  wrapText(shorten(ball.text), 0, 2, ball.radius * 1.35, 12);

  if (ball.chosen) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, ball.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawClaw() {
  ctx.save();
  ctx.strokeStyle = "#dbe7f5";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(claw.x, 100);
  ctx.lineTo(claw.x, claw.y);
  ctx.stroke();

  ctx.fillStyle = "#e9eff8";
  roundRect(claw.x - 30, claw.y - 12, 60, 26, 8);
  ctx.fill();

  const spread = 20 + claw.open * 20;
  ctx.strokeStyle = "#f4f7fb";
  ctx.lineWidth = 7;
  drawArm(-1, spread);
  drawArm(1, spread);
  ctx.restore();
}

function drawArm(side, spread) {
  ctx.beginPath();
  ctx.moveTo(claw.x + side * 16, claw.y + 8);
  ctx.lineTo(claw.x + side * spread, claw.y + 46);
  ctx.lineTo(claw.x + side * (spread - 14), claw.y + 70);
  ctx.stroke();
}

function shorten(text) {
  return text.length > 28 ? `${text.slice(0, 25)}...` : text;
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  const lines = [];
  let line = "";

  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  lines.push(line);

  const visible = lines.slice(0, 3);
  const startY = y - ((visible.length - 1) * lineHeight) / 2;
  visible.forEach((lineText, index) => ctx.fillText(lineText, x, startY + index * lineHeight));
}

function roundRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function loop(now) {
  const dt = Math.min(0.032, (now - lastFrame) / 1000);
  lastFrame = now;
  updateClaw(now, dt);
  updateBalls(dt);
  drawMachine();
  requestAnimationFrame(loop);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addTask(text);
  input.value = "";
  input.focus();
});

playButton.addEventListener("click", chooseBall);

resetButton.addEventListener("click", () => {
  tasks = sampleTasks.map((text, index) => ({
    id: uid(),
    text,
    color: palette[index % palette.length],
  }));
  completedTasks = [];
  selectedTask.textContent = "Waiting for the claw";
  saveTasks();
  syncBalls();
  renderTasks();
});

window.addEventListener("resize", () => {
  fitCanvas();
  syncBalls();
});

fitCanvas();
syncBalls();
renderTasks();
requestAnimationFrame(loop);
