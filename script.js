const STORAGE = {
  students: "presenca_qr_students",
  logs: "presenca_qr_logs",
  schoolName: "presenca_qr_school_name",
  webhookUrl: "presenca_qr_webhook_url"
};

const DEFAULT_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbyO2AkBJF4Q_zPVIHReXSwsfgpFSPqZDPZtKvCopo0CNKuBgqVrAi19ie4XVN20jO3H/exec";

const state = {
  students: [],
  logs: [],
  schoolName: "Escola Júlio Ribeiro",
  webhookUrl: DEFAULT_WEBHOOK_URL,
  scanner: null,
  deferredPrompt: null,
  lastScan: { value: "", time: 0 }
};

const el = {
  feedback: document.getElementById("feedback"),
  schoolName: document.getElementById("schoolName"),
  webhookUrl: document.getElementById("webhookUrl"),
  totalStudents: document.getElementById("totalStudents"),
  todayAttendances: document.getElementById("todayAttendances"),
  lastStatus: document.getElementById("lastStatus"),
  todayLabel: document.getElementById("todayLabel"),
  integrationBadge: document.getElementById("integrationBadge"),
  latestLogs: document.getElementById("latestLogs"),
  studentForm: document.getElementById("studentForm"),
  studentName: document.getElementById("studentName"),
  studentRoom: document.getElementById("studentRoom"),
  studentRa: document.getElementById("studentRa"),
  studentSearch: document.getElementById("studentSearch"),
  studentList: document.getElementById("studentList"),
  manualCode: document.getElementById("manualCode"),
  manualRegisterBtn: document.getElementById("manualRegisterBtn"),
  historyTable: document.getElementById("historyTable"),
  exportBtn: document.getElementById("exportBtn"),
  clearLogsBtn: document.getElementById("clearLogsBtn"),
  installBtn: document.getElementById("installBtn"),
  scanResult: document.getElementById("scanResult"),
  tabs: document.querySelectorAll(".tab"),
  panels: document.querySelectorAll(".tab-panel")
};

function uid() {
  return "ALU-" + Math.random().toString(36).slice(2, 10).toUpperCase();
}

function nowIso() {
  return new Date().toISOString();
}

function todayKey(value = new Date()) {
  const d = new Date(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatTime(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function parseQr(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return { studentId: raw };
  }
}

function makeQrPayload(student) {
  return JSON.stringify({
    studentId: student.id,
    escola: state.schoolName,
    tipo: "presenca-diaria"
  });
}

function saveState() {
  localStorage.setItem(STORAGE.students, JSON.stringify(state.students));
  localStorage.setItem(STORAGE.logs, JSON.stringify(state.logs));
  localStorage.setItem(STORAGE.schoolName, state.schoolName);
  localStorage.setItem(STORAGE.webhookUrl, state.webhookUrl);
}

function loadState() {
  try {
    state.students = JSON.parse(localStorage.getItem(STORAGE.students) || "[]");
    state.logs = JSON.parse(localStorage.getItem(STORAGE.logs) || "[]");
  } catch {
    state.students = [];
    state.logs = [];
  }
  state.schoolName = localStorage.getItem(STORAGE.schoolName) || "Escola Júlio Ribeiro";
  state.webhookUrl = localStorage.getItem(STORAGE.webhookUrl) || DEFAULT_WEBHOOK_URL;
}

function showFeedback(type, message) {
  el.feedback.className = `feedback ${type}`;
  el.feedback.textContent = message;
  el.feedback.classList.remove("hidden");
}

function clearFeedbackAfterDelay() {
  window.clearTimeout(clearFeedbackAfterDelay.timer);
  clearFeedbackAfterDelay.timer = window.setTimeout(() => {
    el.feedback.classList.add("hidden");
  }, 5000);
}

function csvEscape(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function exportCsv() {
  const rows = [
    ["Aluno", "Sala", "RA", "Data", "Hora", "Status", "Mensagem"],
    ...state.logs.map((item) => [
      item.nome || "",
      item.sala || "",
      item.ra || "",
      item.data || "",
      item.hora || "",
      item.status || "",
      item.message || "",
    ]),
  ];

  const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `presencas-local-${todayKey()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderStats() {
  const today = todayKey();
  const todayLogs = state.logs.filter((item) => item.dataKey === today && item.status !== "erro");
  el.totalStudents.textContent = state.students.length;
  el.todayAttendances.textContent = todayLogs.length;
  el.lastStatus.textContent = state.logs[0] ? state.logs[0].status : "--";
  el.todayLabel.textContent = today;
  el.integrationBadge.textContent = state.webhookUrl ? "Conectado" : "Sem conexão";
}

function renderLatestLogs() {
  const items = state.logs.slice(0, 8);
  if (!items.length) {
    el.latestLogs.innerHTML = '<div class="empty-state">Ainda não há leituras neste aparelho.</div>';
    return;
  }

  el.latestLogs.innerHTML = items.map((item) => `
    <div class="log-item">
      <strong>${escapeHtml(item.nome || "Aluno não encontrado")}</strong>
      <div class="scan-meta">Sala ${escapeHtml(item.sala || "-")} • RA ${escapeHtml(item.ra || "-")}</div>
      <div class="scan-meta">${escapeHtml(item.data || "-")} • ${escapeHtml(item.hora || "-")} • ${escapeHtml(item.status || "-")}</div>
      <div class="scan-meta">${escapeHtml(item.message || "")}</div>
    </div>
  `).join("");
}

function renderStudents() {
  const term = el.studentSearch.value.trim().toLowerCase();
  const filtered = !term
    ? state.students
    : state.students.filter((student) =>
        [student.nome, student.sala, student.ra, student.id]
          .some((field) => String(field).toLowerCase().includes(term))
      );

  if (!filtered.length) {
    el.studentList.innerHTML = '<div class="empty-state">Nenhum aluno local encontrado.</div>';
    return;
  }

  el.studentList.innerHTML = filtered.map((student) => `
    <article class="student-card">
      <h4>${escapeHtml(student.nome)}</h4>
      <div class="scan-meta">Sala ${escapeHtml(student.sala)}</div>
      <div class="scan-meta">RA ${escapeHtml(student.ra)}</div>
      <div class="scan-meta">ID ${escapeHtml(student.id)}</div>
      <div class="qr-box" id="qr-${student.id}"></div>
      <div class="student-actions">
        <button class="btn btn--secondary" type="button" data-download-qr="${student.id}">Baixar QR</button>
      </div>
    </article>
  `).join("");

  filtered.forEach((student) => {
    const qrContainer = document.getElementById(`qr-${student.id}`);
    if (!qrContainer) return;
    const qrData = encodeURIComponent(makeQrPayload(student));
    qrContainer.innerHTML = `
      <img
        src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${qrData}"
        alt="QR Code de ${escapeHtml(student.nome)}"
        loading="lazy"
      />
    `;
  });
}

function renderHistory() {
  if (!state.logs.length) {
    el.historyTable.innerHTML = `
      <tr>
        <td colspan="7"><div class="empty-state">Nenhuma leitura registrada neste aparelho.</div></td>
      </tr>
    `;
    return;
  }

  el.historyTable.innerHTML = state.logs.map((item) => `
    <tr>
      <td>${escapeHtml(item.nome || "-")}</td>
      <td>${escapeHtml(item.sala || "-")}</td>
      <td>${escapeHtml(item.ra || "-")}</td>
      <td>${escapeHtml(item.data || "-")}</td>
      <td>${escapeHtml(item.hora || "-")}</td>
      <td>${escapeHtml(item.status || "-")}</td>
      <td>${escapeHtml(item.message || "")}</td>
    </tr>
  `).join("");
}

function renderLastScanResult(log) {
  if (!log) {
    el.scanResult.className = "scan-result empty-state";
    el.scanResult.innerHTML = "Ainda não houve leitura.";
    return;
  }

  const statusClass = log.status === "presente"
    ? "status-ok"
    : log.status === "ja_registrada"
    ? "status-repeat"
    : "status-error";

  el.scanResult.className = "scan-result card scan-result-card";
  el.scanResult.innerHTML = `
    <div class="${statusClass}">${escapeHtml(log.status || "sem_status")}</div>
    <strong>${escapeHtml(log.nome || "Aluno não identificado")}</strong>
    <div class="scan-meta">Sala ${escapeHtml(log.sala || "-")} • RA ${escapeHtml(log.ra || "-")}</div>
    <div class="scan-meta">Data ${escapeHtml(log.data || "-")} • Hora ${escapeHtml(log.hora || "-")}</div>
    <div>${escapeHtml(log.message || "")}</div>
  `;
}

function renderAll() {
  el.schoolName.value = state.schoolName;
  el.webhookUrl.value = state.webhookUrl;
  renderStats();
  renderLatestLogs();
  renderStudents();
  renderHistory();
  renderLastScanResult(state.logs[0] || null);
}

function callAppsScript(params) {
  return new Promise((resolve, reject) => {
    if (!state.webhookUrl.trim()) {
      reject(new Error("URL do Web App não configurada."));
      return;
    }

    const callbackName = "jsonp_cb_" + Math.random().toString(36).slice(2);
    const url = new URL(state.webhookUrl);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
    url.searchParams.set("callback", callbackName);

    const script = document.createElement("script");
    let finished = false;

    window[callbackName] = (data) => {
      finished = true;
      cleanup();
      resolve(data);
    };

    function cleanup() {
      delete window[callbackName];
      script.remove();
      if (timeoutId) clearTimeout(timeoutId);
    }

    script.onerror = () => {
      if (finished) return;
      cleanup();
      reject(new Error("Falha ao acessar o Apps Script."));
    };

    const timeoutId = setTimeout(() => {
      if (finished) return;
      cleanup();
      reject(new Error("Tempo esgotado ao acessar o Apps Script."));
    }, 15000);

    script.src = url.toString();
    document.body.appendChild(script);
  });
}

async function addStudent(event) {
  event.preventDefault();

  const nome = el.studentName.value.trim();
  const sala = el.studentRoom.value.trim();
  const ra = el.studentRa.value.trim();

  if (!nome || !sala || !ra) {
    showFeedback("error", "Preencha nome, sala e RA.");
    clearFeedbackAfterDelay();
    return;
  }

  const student = {
    id: uid(),
    nome,
    sala,
    ra,
    criadoEm: nowIso()
  };

  try {
    const result = await callAppsScript({
      action: "registerStudent",
      escola: state.schoolName,
      id: student.id,
      nome: student.nome,
      sala: student.sala,
      ra: student.ra
    });

    if (!result.ok) {
      throw new Error(result.message || "Não foi possível cadastrar o aluno.");
    }

    state.students = [
      student,
      ...state.students.filter((item) => item.ra !== student.ra)
    ];

    saveState();
    renderAll();
    el.studentForm.reset();
    showFeedback("success", result.message || `Aluno ${student.nome} cadastrado na planilha.`);
    clearFeedbackAfterDelay();
  } catch (error) {
    showFeedback("error", error.message || "Erro ao cadastrar o aluno.");
    clearFeedbackAfterDelay();
  }
}

async function registerAttendance(rawValue, origem = "QR Code") {
  if (!rawValue) return;

  const now = Date.now();
  if (rawValue === state.lastScan.value && now - state.lastScan.time < 3000) {
    return;
  }
  state.lastScan = { value: rawValue, time: now };

  const parsed = parseQr(rawValue);
  const studentId = parsed.studentId || parsed.id || rawValue;

  try {
    const result = await callAppsScript({
      action: "registerAttendance",
      escola: state.schoolName,
      studentId,
      origem,
      timestamp: nowIso()
    });

    const log = {
      id: "LOG-" + Math.random().toString(36).slice(2, 10).toUpperCase(),
      studentId: result.student ? result.student.id : studentId,
      nome: result.student ? result.student.nome : "",
      sala: result.student ? result.student.sala : "",
      ra: result.student ? result.student.ra : "",
      data: result.date || todayKey(),
      dataKey: result.date || todayKey(),
      hora: result.time || formatTime(nowIso()),
      status: result.status || "sem_status",
      message: result.message || "",
      origem
    };

    state.logs.unshift(log);
    saveState();
    renderAll();

    if (result.ok) {
      showFeedback("success", result.message || "Leitura processada com sucesso.");
    } else {
      showFeedback("error", result.message || "Não foi possível registrar a presença.");
    }
    clearFeedbackAfterDelay();
  } catch (error) {
    const log = {
      id: "LOG-" + Math.random().toString(36).slice(2, 10).toUpperCase(),
      studentId,
      nome: "",
      sala: "",
      ra: "",
      data: todayKey(),
      dataKey: todayKey(),
      hora: formatTime(nowIso()),
      status: "erro",
      message: error.message || "Erro ao conectar com a planilha.",
      origem
    };
    state.logs.unshift(log);
    saveState();
    renderAll();
    showFeedback("error", log.message);
    clearFeedbackAfterDelay();
  }
}

function downloadStudentQr(studentId) {
  const student = state.students.find((item) => item.id === studentId);
  if (!student) return;
  const qrData = encodeURIComponent(makeQrPayload(student));
  const link = document.createElement("a");
  link.href = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${qrData}`;
  link.download = `qr-${student.nome.replaceAll(" ", "-").toLowerCase()}.png`;
  link.click();
}

function setupTabs() {
  el.tabs.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.tab;
      el.tabs.forEach((item) => item.classList.remove("is-active"));
      el.panels.forEach((panel) => panel.classList.remove("is-active"));
      button.classList.add("is-active");
      document.getElementById(target).classList.add("is-active");
    });
  });
}

function setupDelegatedActions() {
  document.addEventListener("click", (event) => {
    const downloadId = event.target.getAttribute("data-download-qr");
    if (downloadId) {
      downloadStudentQr(downloadId);
    }
  });
}

function setupScanner() {
  try {
    state.scanner = new Html5QrcodeScanner("reader", {
      fps: 10,
      qrbox: { width: 250, height: 250 },
      rememberLastUsedCamera: true,
      showTorchButtonIfSupported: true,
    }, false);

    state.scanner.render(
      (decodedText) => registerAttendance(decodedText, "QR Code"),
      () => {}
    );
  } catch {
    showFeedback("error", "Não foi possível iniciar a câmera neste navegador.");
    clearFeedbackAfterDelay();
  }
}

function setupEvents() {
  el.schoolName.addEventListener("input", (event) => {
    state.schoolName = event.target.value.trim() || "Escola Júlio Ribeiro";
    saveState();
  });

  el.webhookUrl.addEventListener("input", (event) => {
    state.webhookUrl = event.target.value.trim() || DEFAULT_WEBHOOK_URL;
    saveState();
    renderStats();
  });

  el.studentForm.addEventListener("submit", addStudent);
  el.studentSearch.addEventListener("input", renderStudents);

  el.manualRegisterBtn.addEventListener("click", async () => {
    const value = el.manualCode.value.trim();
    await registerAttendance(value, "Manual");
    el.manualCode.value = "";
  });

  el.exportBtn.addEventListener("click", exportCsv);

  el.clearLogsBtn.addEventListener("click", () => {
    state.logs = [];
    saveState();
    renderAll();
    showFeedback("success", "Histórico local apagado.");
    clearFeedbackAfterDelay();
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredPrompt = event;
    el.installBtn.classList.remove("hidden");
  });

  el.installBtn.addEventListener("click", async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    el.installBtn.classList.add("hidden");
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js");
  });
}

loadState();
setupTabs();
setupDelegatedActions();
setupEvents();
renderAll();
setupScanner();
