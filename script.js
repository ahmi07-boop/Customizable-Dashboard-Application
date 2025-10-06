// === CONFIG ===
const WEATHER_API_KEY = "40bda60d52a15f0317684e823b15a042";

const dashboard = document.getElementById("dashboard");
const widgetSelect = document.getElementById("widgetSelect");
let widgets = JSON.parse(localStorage.getItem("widgets")) || [];

// === RENDER DASHBOARD ===
function renderDashboard() {
  dashboard.innerHTML = "";
  widgets.forEach(widget => {
    const el = createWidgetElement(widget);
    dashboard.appendChild(el);
  });
  enableDragAndDrop();
  localStorage.setItem("widgets", JSON.stringify(widgets));
}

// === CREATE WIDGET ===
function createWidgetElement(widget) {
  const div = document.createElement("div");
  div.classList.add("widget");
  div.setAttribute("draggable", "true");
  div.dataset.id = widget.id;

  div.innerHTML = `
    <header>
      <h2>${widget.title}</h2>
      <button onclick="removeWidget('${widget.id}')">×</button>
    </header>
    <div class="content">Loading...</div>
  `;

  // Populate content
  loadWidgetContent(div, widget);

  return div;
}

// === LOAD CONTENT BASED ON TYPE ===
async function loadWidgetContent(div, widget) {
  const content = div.querySelector(".content");
  switch (widget.type) {
    case "weather":
      content.innerHTML = await getWeatherWidget();
      break;
    case "news":
      content.innerHTML = await getNewsWidget();
      break;
    case "tasks":
      content.innerHTML = getTaskWidget(widget);
      initTaskWidget(div, widget);
      break;
    case "clock":
      content.innerHTML = `<h3 class="clock-time">--:--:--</h3>`;
      initClockWidget(div);
      break;
  }
}

// === WIDGET ADD/REMOVE ===
widgetSelect.addEventListener("change", e => {
  const type = e.target.value;
  if (!type) return;
  const id = Date.now().toString();
  const title = type.charAt(0).toUpperCase() + type.slice(1);
  widgets.push({ id, type, title, tasks: [] });
  renderDashboard();
  e.target.value = "";
});

function removeWidget(id) {
  widgets = widgets.filter(w => w.id !== id);
  renderDashboard();
}

// === WEATHER WIDGET ===
async function getWeatherWidget() {
  try {
    const coords = await getUserLocation();
    const { latitude, longitude } = coords;
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${WEATHER_API_KEY}&units=metric`
    );
    const data = await res.json();
    return `
      <p><strong>${data.name}</strong></p>
      <p>🌡 ${data.main.temp}°C — ${data.weather[0].description}</p>
    `;
  } catch {
    return `<p>⚠️ Unable to fetch your location. Showing default city.</p>` + 
      (await getFallbackWeather());
  }
}

async function getUserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) reject("Geolocation not supported");
    navigator.geolocation.getCurrentPosition(
      pos => resolve(pos.coords),
      () => reject("Permission denied")
    );
  });
}

async function getFallbackWeather() {
  const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=London&appid=${WEATHER_API_KEY}&units=metric`);
  const data = await res.json();
  return `
    <p><strong>${data.name}</strong></p>
    <p>🌡 ${data.main.temp}°C — ${data.weather[0].description}</p>
  `;
}

// === NEWS WIDGET (RSS-based, no API) ===
async function getNewsWidget() {
  try {
    const PROXY = "https://api.allorigins.win/get?url=";
    const RSS_URL = encodeURIComponent("https://feeds.bbci.co.uk/news/rss.xml");
    const res = await fetch(`${PROXY}${RSS_URL}`);
    const data = await res.json();
    const parser = new DOMParser();
    const xml = parser.parseFromString(data.contents, "text/xml");
    const items = xml.querySelectorAll("item");

    let html = "<ul>";
    items.forEach((item, i) => {
      if (i < 5) {
        html += `<li><a href="${item.querySelector("link").textContent}" target="_blank">${item.querySelector("title").textContent}</a></li>`;
      }
    });
    html += "</ul>";

    return html;
  } catch (err) {
    console.error("RSS error:", err);
    return `<p>⚠️ Unable to load RSS feed.</p>`;
  }
}
// === TASK WIDGET ===
function getTaskWidget(widget) {
  const tasks = widget.tasks || [];
  return `
    <div class="task-input">
      <input type="text" placeholder="New task..." />
      <button class="add-task-btn">Add</button>
    </div>
    <ul class="task-list">
      ${tasks.map(task => `<li>${task}</li>`).join("")}
    </ul>
  `;
}

function initTaskWidget(div, widget) {
  const input = div.querySelector("input");
  const list = div.querySelector(".task-list");
  const addBtn = div.querySelector(".add-task-btn");

  addBtn.addEventListener("click", () => {
    const value = input.value.trim();
    if (value) {
      widget.tasks.push(value);
      list.innerHTML = widget.tasks.map(task => `<li>${task}</li>`).join("");
      input.value = "";
      saveWidgets();
    }
  });
}

function saveWidgets() {
  localStorage.setItem("widgets", JSON.stringify(widgets));
}

// === CLOCK WIDGET ===
function initClockWidget(div) {
  const timeEl = div.querySelector(".clock-time");
  setInterval(() => {
    timeEl.textContent = new Date().toLocaleTimeString();
  }, 1000);
}

// === DRAG & DROP ===
function enableDragAndDrop() {
  const draggables = document.querySelectorAll(".widget");
  const container = dashboard;

  draggables.forEach(d => {
    d.addEventListener("dragstart", () => d.classList.add("dragging"));
    d.addEventListener("dragend", () => {
      d.classList.remove("dragging");
      saveOrder();
    });
  });

  container.addEventListener("dragover", e => {
    e.preventDefault();
    const afterElement = getDragAfterElement(container, e.clientY);
    const dragging = document.querySelector(".dragging");
    if (afterElement == null) container.appendChild(dragging);
    else container.insertBefore(dragging, afterElement);
  });
}

function getDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll(".widget:not(.dragging)")];
  return draggableElements.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      } else return closest;
    },
    { offset: Number.NEGATIVE_INFINITY }
  ).element;
}

function saveOrder() {
  const ordered = [...document.querySelectorAll(".widget")].map(el => el.dataset.id);
  widgets.sort((a, b) => ordered.indexOf(a.id) - ordered.indexOf(b.id));
  saveWidgets();
}

// === INIT ===
renderDashboard();
// === THEME TOGGLE ===
const themeToggle = document.getElementById("themeToggle");
let currentTheme = localStorage.getItem("theme") || "light";
document.documentElement.setAttribute("data-theme", currentTheme);

themeToggle.textContent = currentTheme === "dark" ? "🌞" : "🌓";

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", currentTheme);
  themeToggle.textContent = currentTheme === "dark" ? "🌞" : "🌓";
  localStorage.setItem("theme", currentTheme);
});

