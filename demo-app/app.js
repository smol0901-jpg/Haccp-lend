(function () {
  "use strict";

  const appEl = document.getElementById("app");
  let session = { user: null, settings: {} };
  let currentJournal = null;
  let currentTab = "form";
  let employees = [];
  let refCache = {};
  let selectedEmployee = null;
  let adminTab = "users";

  // ---------- API ----------
  async function api(path, opts) {
    const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
    if (res.status === 401) {
      session.user = null;
      renderLogin();
      throw new Error("Требуется вход");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Ошибка запроса");
    return data;
  }

  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2400);
  }
  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function fieldId(name) {
    return "f_" + name.replace(/[^a-zA-Zа-яА-ЯёЁ0-9]/g, "_");
  }

  // ---------- TOPBAR & SIDEBAR ----------
  function updateTopbar() {
    const topbar = document.getElementById("topbar");
    const sidebar = document.getElementById("sidebar");
    if (!session.user) {
      topbar.style.display = "none";
      sidebar.style.display = "none";
      return;
    }
    topbar.style.display = "flex";
    sidebar.style.display = "flex";
    const roleLabels = {
      superadmin: "Главный администратор", admin: "Администратор", sanvrach: "Санврач (просмотр)", haccp_editor: "ХАССП-редактор",
      shop_sauces: "Цех соусов", shop_meat: "Мясной цех", shop_prep: "Цех заготовок", shop_generic: "Гость цеха",
    };
    const badgeText = `${session.user.name} · ${roleLabels[session.user.role] || session.user.role}`;
    document.getElementById("userBadge").textContent = badgeText;
    document.getElementById("sbUserBadge").innerHTML = `<div class="sb-user-name">${escapeHtml(session.user.name)}</div><div class="sb-user-role">${escapeHtml(roleLabels[session.user.role] || session.user.role)}</div>`;
    const isAdmin = ["superadmin", "admin"].includes(session.user.role);
    const isCorrector = ["superadmin", "haccp_editor"].includes(session.user.role);
    document.getElementById("sbCorrector").style.display = isCorrector ? "flex" : "none";
    document.getElementById("btnAdmin").style.display = isAdmin ? "inline-block" : "none";
    document.getElementById("sbAdmin").style.display = isAdmin ? "flex" : "none";
    document.getElementById("sbAudits").style.display = isAdmin ? "flex" : "none";
    refreshMsgBadge();
  }

  async function refreshMsgBadge() {
    try {
      const r = await api("/api/messages/unread-count");
      const el = document.getElementById("sbMsgBadge");
      if (r.count > 0) { el.textContent = r.count; el.style.display = "inline-block"; }
      else el.style.display = "none";
    } catch (e) {}
  }

  document.getElementById("btnLogout").addEventListener("click", doLogout);
  document.getElementById("sbLogout").addEventListener("click", doLogout);
  async function doLogout() {
    await api("/api/auth/logout", { method: "POST" });
    session.user = null;
    renderLogin();
  }
  document.getElementById("btnAdmin").addEventListener("click", renderAdmin);
  document.querySelectorAll("#sbNav .sb-link").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.nav === "overview") renderOverview();
      else if (b.dataset.nav === "list") renderList();
      else if (b.dataset.nav === "admin") renderAdmin();
      else if (b.dataset.nav === "corrector") renderCorrector();
      else if (b.dataset.nav === "search") renderSearch();
      else if (b.dataset.nav === "messages") renderMessages();
      else if (b.dataset.nav === "audits") renderAudits();
    })
  );

  // ============================================================
  // LOGIN
  // ============================================================
  function renderLogin() {
    updateTopbar();
    appEl.innerHTML = `
      <div class="auth-wrap">
        <div class="auth-card">
          <h1>Журналы${window.__BRAND && window.__BRAND.name ? " — " + escapeHtml(window.__BRAND.name) : ""}</h1>
          <div class="field"><label>Логин</label><input type="text" id="loginInput" autocomplete="username"></div>
          <div class="field"><label>Пароль</label><input type="password" id="passInput" autocomplete="current-password"></div>
          <button class="primary" id="btnLogin">Войти</button>
          <div id="loginErr" class="auth-err"></div>
          <div class="auth-sep">или</div>
          <button class="secondary full" id="btnAnon">Войти как сотрудник цеха (без пароля)</button>
          <a href="visitor" target="_blank" class="visitor-link">Я представитель другой организации / посетитель →</a>
        </div>
      </div>`;
    document.getElementById("btnLogin").addEventListener("click", doLogin);
    document.getElementById("passInput").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
    document.getElementById("btnAnon").addEventListener("click", renderAnonPicker);
  }

  async function doLogin() {
    const login = document.getElementById("loginInput").value.trim();
    const password = document.getElementById("passInput").value;
    try {
      const res = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ login, password }) });
      session.user = res.user;
      await afterLogin();
    } catch (e) {
      document.getElementById("loginErr").textContent = e.message;
    }
  }

  async function renderAnonPicker() {
    let shops = [];
    try {
      shops = await api("/api/shops");
    } catch (e) {}
    appEl.innerHTML = `
      <div class="auth-wrap">
        <div class="auth-card">
          <h1>Вход в цех</h1>
          <p class="auth-hint">Выберите свой цех и укажите фамилию — пароль не требуется, но фамилия нужна, чтобы можно было отследить, кто пользовался терминалом.</p>
          <div class="field"><label>Цех</label>
            <select id="anonShop">${shops.map((s) => `<option value="${s.code}">${escapeHtml(s.name)}</option>`).join("")}</select>
          </div>
          <div class="field"><label>Фамилия</label><input type="text" id="anonSurname" placeholder="Иванов"></div>
          <button class="primary" id="btnAnonGo">Войти</button>
          <div id="anonErr" class="auth-err"></div>
          <button class="secondary full" id="btnBackLogin" style="margin-top:10px;">‹ Назад ко входу по паролю</button>
        </div>
      </div>`;
    document.getElementById("btnBackLogin").addEventListener("click", renderLogin);
    document.getElementById("btnAnonGo").addEventListener("click", async () => {
      const shopCode = document.getElementById("anonShop").value;
      const surname = document.getElementById("anonSurname").value.trim();
      try {
        const res = await api("/api/auth/login-anon", { method: "POST", body: JSON.stringify({ shopCode, surname }) });
        session.user = res.user;
        await afterLogin();
      } catch (e) {
        document.getElementById("anonErr").textContent = e.message;
      }
    });
  }

  async function afterLogin() {
    updateTopbar();
    const s = await api("/api/auth/session");
    session.settings = s.settings;
    const hc = await api("/api/health-checkin/status");
    if (hc.needed) renderHealthCheck();
    else renderOverview();
  }

  // ============================================================
  // HEALTH CHECK-IN
  // ============================================================
  function renderHealthCheck() {
    appEl.innerHTML = `
      <div class="auth-wrap">
        <div class="auth-card">
          <h1>Как самочувствие?</h1>
          <p class="auth-hint">Это обязательная отметка перед началом смены (Гигиенический журнал допуска персонала, О-01).</p>
          <button class="primary" id="btnHealthy" style="background:var(--ok-btn);">✓ Я здоров(а), допуск к работе</button>
          <button class="secondary full" id="btnSick" style="margin-top:10px;">Есть жалобы на самочувствие</button>
        </div>
      </div>`;
    document.getElementById("btnHealthy").addEventListener("click", async () => {
      await api("/api/health-checkin", { method: "POST", body: JSON.stringify({ healthy: true }) });
      toast("Отметка внесена. Хорошей смены!");
      renderOverview();
    });
    document.getElementById("btnSick").addEventListener("click", () => {
      appEl.innerHTML = `
        <div class="auth-wrap">
          <div class="auth-card">
            <h1>Опишите жалобу</h1>
            <div class="field"><label>Симптомы</label><textarea id="sickNote" placeholder="например: температура, боль в горле"></textarea></div>
            <div class="field"><label>Температура тела (если измеряли)</label><input type="text" id="sickTemp" placeholder="например 37.4"></div>
            <button class="primary" id="btnSickSubmit" style="background:var(--warnborder);">Отправить — к работе не допускаться</button>
          </div>
        </div>`;
      document.getElementById("btnSickSubmit").addEventListener("click", async () => {
        const note = document.getElementById("sickNote").value;
        const temperature = document.getElementById("sickTemp").value;
        await api("/api/health-checkin", { method: "POST", body: JSON.stringify({ healthy: false, note, temperature }) });
        toast("Отметка внесена. Сообщите директору производства лично.");
        renderOverview();
      });
    });
  }

  // ============================================================
  // OVERVIEW DASHBOARD
  // ============================================================
  function greeting() {
    const h = new Date().getHours();
    if (h < 6) return "Доброй ночи";
    if (h < 12) return "Доброе утро";
    if (h < 18) return "Добрый день";
    return "Добрый вечер";
  }

  async function renderOverview() {
    updateTopbar();
    appEl.innerHTML = `<div class="empty-state">Загрузка…</div>`;
    const data = await api("/api/dashboard/overview");
    const firstName = (session.user.name || "").split(" ")[0];

    const maxCount = Math.max(1, ...data.weekChart.map((d) => d.count));
    const chartBars = data.weekChart
      .map((d) => {
        const h = Math.round((d.count / maxCount) * 64) || (d.count > 0 ? 4 : 2);
        const dow = new Date(d.date + "T00:00:00").toLocaleDateString("ru-RU", { weekday: "short" });
        const isToday = d.date === new Date().toISOString().slice(0, 10);
        return `<div class="bar-col"><div class="bar-count">${d.count || ""}</div><div class="bar ${isToday ? "bar-today" : ""}" style="height:${h}px;"></div><div class="bar-label">${dow}</div></div>`;
      })
      .join("");

    let html = `<div class="ov-header"><div class="ov-eyebrow">${greeting()}</div><h1>${escapeHtml(firstName)}</h1><div class="ov-date">${new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}</div></div>`;

    html += `<div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-icon kpi-icon-blue"><svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></div>
        <div class="kpi-num">${data.todayCount}</div><div class="kpi-label">Записей сегодня</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon ${data.needsAttention.length ? "kpi-icon-warn" : "kpi-icon-green"}"><svg viewBox="0 0 24 24"><path d="M12 8v4M12 16h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg></div>
        <div class="kpi-num">${data.needsAttention.length}</div><div class="kpi-label">Не заполнено сегодня</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon ${data.notOkCount ? "kpi-icon-warn" : "kpi-icon-green"}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg></div>
        <div class="kpi-num">${data.notOkCount}</div><div class="kpi-label">Отклонений за 7 дней</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon kpi-icon-blue"><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15z"/></svg></div>
        <div class="kpi-num">${data.journalCount}</div><div class="kpi-label">Доступно журналов</div>
      </div>
    </div>`;

    html += `<div class="ov-grid">`;

    html += `<div class="ov-panel">
      <div class="ov-panel-title">Активность за неделю</div>
      <div class="chart">${chartBars}</div>
    </div>`;

    html += `<div class="ov-panel">
      <div class="ov-panel-title">Требует внимания</div>`;
    if (data.needsAttention.length === 0) {
      html += `<div class="ov-empty">✓ Все ежедневные журналы заполнены сегодня</div>`;
    } else {
      html += `<div class="attention-list">` + data.needsAttention.map((j) => `<div class="attention-item" data-jump="${j.id}"><span class="dot-bad"></span><b>${escapeHtml(j.id)}</b> ${escapeHtml(titleCase(j.title))}</div>`).join("") + `</div>`;
    }
    html += `</div>`;

    html += `<div id="ovExtraPanels" class="ov-panel-wide"></div>`;

    if (data.recentActivity && data.recentActivity.length > 0) {
      html += `<div class="ov-panel ov-panel-wide">
        <div class="ov-panel-title">Последние записи</div>
        <div class="activity-list">${data.recentActivity
          .map((a) => {
            const dt = new Date(a.submittedAt);
            return `<div class="activity-item"><span class="act-time">${dt.toLocaleDateString("ru-RU")} ${dt.toLocaleTimeString("ru-RU").slice(0, 5)}</span><span class="act-journal">${escapeHtml(a.journalId)}</span><span class="act-emp">${escapeHtml(a.employee)}</span></div>`;
          })
          .join("")}</div>
      </div>`;
    }

    html += `</div>`;
    html += `<button class="primary ov-cta" id="btnGoToJournals">Открыть все журналы</button>`;

    appEl.innerHTML = html;
    document.getElementById("btnGoToJournals").addEventListener("click", renderList);
    appEl.querySelectorAll("[data-jump]").forEach((el) => el.addEventListener("click", () => openJournal(el.dataset.jump)));
    loadExtraOverviewPanels();
  }

  async function loadExtraOverviewPanels() {
    const wrap = document.getElementById("ovExtraPanels");
    if (!wrap) return;
    let html = "";

    // live vitals: temperature/humidity sparklines
    try {
      const vitals = await api("/api/dashboard/vitals");
      if (vitals.length > 0) {
        html += `<div class="ov-panel-title">Живой контроль температуры и влажности</div><div class="vitals-grid">`;
        vitals.forEach((v) => {
          const vals = v.points.map((p) => p.v);
          const min = Math.min(...vals), max = Math.max(...vals);
          const range = max - min || 1;
          const w = 160, h = 40;
          const step = vals.length > 1 ? w / (vals.length - 1) : 0;
          const pathPts = vals.map((val, i) => `${(i * step).toFixed(1)},${(h - ((val - min) / range) * h).toFixed(1)}`).join(" ");
          const unit = v.kind === "humidity" ? "%" : "°C";
          html += `<div class="vital-card" data-jump="${v.journalId}">
            <div class="vital-top"><span class="vital-label">${escapeHtml(v.columnName)}</span><span class="vital-shop">${escapeHtml(v.shopGroup)}</span></div>
            <div class="vital-value">${v.latest}${unit}</div>
            <svg viewBox="0 0 ${w} ${h}" class="vital-spark" preserveAspectRatio="none"><polyline points="${pathPts}" fill="none" stroke="${v.kind === "humidity" ? "#3a97c2" : "#c1622b"}" stroke-width="2"/></svg>
          </div>`;
        });
        html += `</div>`;
      }
    } catch (e) {}

    // sick employees (admin only — endpoint 403s otherwise, caught silently)
    try {
      const sick = await api("/api/dashboard/sick");
      if (sick.length > 0) {
        html += `<div class="ov-panel-title" style="margin-top:18px;">⚠ Сотрудники с жалобами на здоровье (2 дня)</div><div class="admin-list">`;
        sick.forEach((s) => {
          html += `<div class="emp-list-row search-row" data-emp="${escapeHtml(s.employee)}"><div><div class="eln">${escapeHtml(s.employee)}</div><div class="elr">${new Date(s.submittedAt).toLocaleString("ru-RU")} · ${escapeHtml(s.values["Отметка о состоянии здоровья"] || "")}</div></div></div>`;
        });
        html += `</div>`;
      }
    } catch (e) {}

    // schedule vs health-checkin anomalies (admin only)
    try {
      const sched = await api("/api/dashboard/schedule-anomalies");
      if (sched.hasSchedule && (sched.missedShifts.length || sched.unscheduledCheckins.length)) {
        html += `<div class="ov-panel-title" style="margin-top:18px;">⚠ Расхождения графика и журнала здоровья</div>`;
        if (sched.missedShifts.length) {
          html += `<div class="anomaly-block"><b>По графику должны были работать, но нет отметки в журнале здоровья:</b>` +
            sched.missedShifts.map((s) => `<div class="anomaly-row">${escapeHtml(s.employee_name)} — ${new Date(s.date).toLocaleDateString("ru-RU")}${s.shift ? " (" + escapeHtml(s.shift) + ")" : ""}</div>`).join("") + `</div>`;
        }
        if (sched.unscheduledCheckins.length) {
          html += `<div class="anomaly-block" style="margin-top:8px;"><b>Отметились в журнале здоровья в день, не указанный в графике как рабочий:</b>` +
            sched.unscheduledCheckins.map((s) => `<div class="anomaly-row">${escapeHtml(s.employee)} — ${new Date(s.date).toLocaleDateString("ru-RU")}</div>`).join("") + `</div>`;
        }
      }
    } catch (e) {}

    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-jump]").forEach((el) => el.addEventListener("click", () => openJournal(el.dataset.jump)));
    wrap.querySelectorAll("[data-emp]").forEach((el) => el.addEventListener("click", () => renderEmployeeActivity(el.dataset.emp)));
  }

  // ============================================================
  // HACCP EDITOR (cross-shop corrections with mandatory reason)
  // ============================================================
  let correctorJournal = null;
  let correctorEntries = [];
  let correctorSelected = new Set();

  async function renderCorrector() {
    updateTopbar();
    correctorJournal = null;
    correctorSelected = new Set();
    const journals = await api("/api/haccp-editor/journals");
    let html = `<div class="backbar"><button id="btnBack">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Исправление записей (роль «ХАССП-редактор»)</h2>`;
    html += `<p class="auth-hint">Здесь можно исправить запись, сделанную не сегодня — например если день не был заполнен и данные внесли задним числом, или закралась ошибка. Любое исправление требует объяснения причины и фиксируется в журнале действий.</p>`;
    html += `<div class="admin-list">` + journals.map((j) => `<div class="emp-list-row corrector-jrow" data-id="${j.id}"><div><div class="eln">${escapeHtml(j.id)} — ${escapeHtml(titleCase(j.title))}</div><div class="elr">${escapeHtml(j.shopGroup)} · ${j.entryCount} записей</div></div><span class="jc-arrow">›</span></div>`).join("") + `</div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderOverview);
    appEl.querySelectorAll(".corrector-jrow").forEach((el) => el.addEventListener("click", () => openCorrectorJournal(el.dataset.id)));
  }

  async function openCorrectorJournal(id) {
    const data = await api(`/api/haccp-editor/journals/${id}/entries`);
    correctorJournal = data.journal;
    correctorEntries = data.entries;
    correctorSelected = new Set();
    renderCorrectorTable();
  }

  function renderCorrectorTable() {
    const j = correctorJournal;
    let html = `<div class="backbar"><button id="btnBackToList">‹ Все журналы для исправления</button></div>`;
    html += `<h2 class="page-title">${escapeHtml(j.id)} — ${escapeHtml(titleCase(j.title))}</h2>`;
    html += `<div class="corrector-toolbar"><button class="secondary" id="btnSelectAll">Выбрать все</button><button class="primary" id="btnBulkFix" disabled>Массово исправить выбранные (<span id="selCount">0</span>)</button></div>`;
    html += `<div class="entries-wrap"><table class="entries"><thead><tr><th></th><th>Время</th><th>Сотрудник</th>`;
    correctorJournal.columns.forEach((c) => { if (!/подпись/i.test(c.name)) html += `<th>${escapeHtml(c.name)}</th>`; });
    html += `<th></th></tr></thead><tbody>`;
    correctorEntries.forEach((e) => {
      const dt = new Date(e._submittedAt);
      html += `<tr><td><input type="checkbox" class="corr-check" data-id="${e._id}"></td><td>${dt.toLocaleDateString("ru-RU")} ${dt.toLocaleTimeString("ru-RU").slice(0, 5)}${e._editedAt ? ' <span title="Исправлено: ' + escapeHtml(e._editReason || "") + '" class="edited-badge">✎</span>' : ""}</td><td>${escapeHtml(e.employee)}</td>`;
      correctorJournal.columns.forEach((c) => { if (!/подпись/i.test(c.name)) html += `<td>${escapeHtml(e.values[c.name])}</td>`; });
      html += `<td><button class="secondary corr-edit-one" data-id="${e._id}" style="font-size:11px;padding:5px 8px;">Исправить</button></td></tr>`;
    });
    html += `</tbody></table></div>`;
    html += `<div id="correctorModalArea"></div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBackToList").addEventListener("click", renderCorrector);
    document.getElementById("btnSelectAll").addEventListener("click", () => {
      const all = correctorEntries.length === correctorSelected.size;
      correctorSelected = all ? new Set() : new Set(correctorEntries.map((e) => e._id));
      syncCorrectorChecks();
    });
    appEl.querySelectorAll(".corr-check").forEach((cb) =>
      cb.addEventListener("change", () => {
        if (cb.checked) correctorSelected.add(cb.dataset.id);
        else correctorSelected.delete(cb.dataset.id);
        updateBulkBtn();
      })
    );
    appEl.querySelectorAll(".corr-edit-one").forEach((b) => b.addEventListener("click", () => openReasonModal("single", b.dataset.id)));
    document.getElementById("btnBulkFix").addEventListener("click", () => openReasonModal("bulk"));
    updateBulkBtn();
  }
  function syncCorrectorChecks() {
    appEl.querySelectorAll(".corr-check").forEach((cb) => (cb.checked = correctorSelected.has(cb.dataset.id)));
    updateBulkBtn();
  }
  function updateBulkBtn() {
    document.getElementById("selCount").textContent = correctorSelected.size;
    document.getElementById("btnBulkFix").disabled = correctorSelected.size === 0;
  }

  // Step 1: mandatory reason modal. Step 2 (after reason given): actual edit form.
  function openReasonModal(mode, entryId) {
    const area = document.getElementById("correctorModalArea");
    area.innerHTML = `<div class="modal-overlay-local show"><div class="modal-box-local">
      <h3>Зачем вы это исправляете?</h3>
      <p class="auth-hint">Обязательное поле — причина сохраняется в журнале действий вместе с исправлением и видна другим администраторам.</p>
      <textarea id="correctReason" placeholder="Например: день не был заполнен вовремя, данные внесены со слов оператора смены; или: опечатка в дате, должно быть 14.08 вместо 04.08"></textarea>
      <div class="modal-actions-local">
        <button class="secondary" id="btnReasonCancel">Отмена</button>
        <button class="primary" id="btnReasonNext">Продолжить</button>
      </div>
    </div></div>`;
    document.getElementById("btnReasonCancel").addEventListener("click", () => (area.innerHTML = ""));
    document.getElementById("btnReasonNext").addEventListener("click", () => {
      const reason = document.getElementById("correctReason").value.trim();
      if (reason.length < 8) return toast("Опишите причину подробнее (минимум 8 символов)");
      if (mode === "single") openSingleEditForm(entryId, reason);
      else openBulkEditForm(reason);
    });
  }

  function openSingleEditForm(entryId, reason) {
    const area = document.getElementById("correctorModalArea");
    const entry = correctorEntries.find((e) => e._id === entryId);
    const fields = correctorJournal.columns
      .filter((c) => !/подпись/i.test(c.name))
      .map((c) => `<div class="field"><label>${escapeHtml(c.name)}</label><input type="text" class="corr-field" data-name="${escapeHtml(c.name)}" value="${escapeHtml(entry.values[c.name] || "")}"></div>`)
      .join("");
    area.innerHTML = `<div class="modal-overlay-local show"><div class="modal-box-local">
      <h3>Исправление записи</h3>
      <p class="auth-hint">Причина: «${escapeHtml(reason)}»</p>
      ${fields}
      <div class="modal-actions-local">
        <button class="secondary" id="btnEditCancel">Отмена</button>
        <button class="primary" id="btnEditSave">Сохранить исправление</button>
      </div>
    </div></div>`;
    document.getElementById("btnEditCancel").addEventListener("click", () => (area.innerHTML = ""));
    document.getElementById("btnEditSave").addEventListener("click", async () => {
      const values = {};
      area.querySelectorAll(".corr-field").forEach((el) => (values[el.dataset.name] = el.value));
      try {
        await api(`/api/haccp-editor/journals/${correctorJournal.id}/entries/${entryId}`, { method: "PUT", body: JSON.stringify({ reason, values }) });
        toast("Запись исправлена");
        openCorrectorJournal(correctorJournal.id);
      } catch (e) {
        toast(e.message);
      }
    });
  }

  function openBulkEditForm(reason) {
    const area = document.getElementById("correctorModalArea");
    const cols = correctorJournal.columns.filter((c) => !/подпись/i.test(c.name));
    area.innerHTML = `<div class="modal-overlay-local show"><div class="modal-box-local">
      <h3>Массовое исправление (${correctorSelected.size} записей)</h3>
      <p class="auth-hint">Причина: «${escapeHtml(reason)}». Выберите одно поле и новое значение — оно будет установлено во всех выбранных записях.</p>
      <div class="field"><label>Поле</label><select id="bulkField">${cols.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("")}</select></div>
      <div class="field"><label>Новое значение</label><input type="text" id="bulkValue"></div>
      <div class="modal-actions-local">
        <button class="secondary" id="btnBulkCancel">Отмена</button>
        <button class="primary" id="btnBulkSave">Применить ко всем выбранным</button>
      </div>
    </div></div>`;
    document.getElementById("btnBulkCancel").addEventListener("click", () => (area.innerHTML = ""));
    document.getElementById("btnBulkSave").addEventListener("click", async () => {
      const fieldName = document.getElementById("bulkField").value;
      const newValue = document.getElementById("bulkValue").value;
      try {
        const res = await api(`/api/haccp-editor/journals/${correctorJournal.id}/bulk-edit`, { method: "POST", body: JSON.stringify({ reason, entryIds: Array.from(correctorSelected), fieldName, newValue }) });
        toast(`Исправлено записей: ${res.updated}`);
        openCorrectorJournal(correctorJournal.id);
      } catch (e) {
        toast(e.message);
      }
    });
  }

  // ============================================================
  // SEARCH
  // ============================================================
  async function renderSearch(prefillQuery) {
    updateTopbar();
    let html = `<div class="backbar"><button id="btnBack">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Поиск</h2>`;
    html += `<div class="field"><input type="text" id="searchInput" placeholder="Журнал, запись, сотрудник…" value="${escapeHtml(prefillQuery || "")}"></div>`;
    html += `<div id="searchResults"></div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderOverview);
    const input = document.getElementById("searchInput");
    input.focus();
    let debounceTimer;
    input.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => runSearch(input.value), 300);
    });
    if (prefillQuery) runSearch(prefillQuery);
  }

  async function runSearch(q) {
    const resultsEl = document.getElementById("searchResults");
    if (!q || q.trim().length < 2) { resultsEl.innerHTML = `<div class="empty-state">Введите минимум 2 символа</div>`; return; }
    const res = await api(`/api/search?q=${encodeURIComponent(q.trim())}`);
    let html = "";
    if (res.employees.length) {
      html += `<div class="ov-panel-title" style="margin-top:14px;">Сотрудники</div>`;
      html += res.employees.map((e) => `<div class="search-row" data-emp="${escapeHtml(e.name)}"><b>${escapeHtml(e.name)}</b> <span class="elr">${escapeHtml(e.role || "")} ${e.shop ? "· " + escapeHtml(e.shop) : ""}</span></div>`).join("");
    }
    if (res.journals.length) {
      html += `<div class="ov-panel-title" style="margin-top:14px;">Журналы</div>`;
      html += res.journals.map((j) => `<div class="search-row" data-journal="${j.id}"><b>${escapeHtml(j.id)}</b> ${escapeHtml(titleCase(j.title))} <span class="elr">${escapeHtml(j.shopGroup)}</span></div>`).join("");
    }
    if (res.entries.length) {
      html += `<div class="ov-panel-title" style="margin-top:14px;">Записи</div>`;
      html += res.entries.map((e) => { const dt = new Date(e.submittedAt); return `<div class="search-row" data-journal="${e.journalId}"><b>${escapeHtml(e.journalId)}</b> ${dt.toLocaleDateString("ru-RU")} — ${escapeHtml(e.employee)}</div>`; }).join("");
    }
    if (!res.employees.length && !res.journals.length && !res.entries.length) html = `<div class="empty-state">Ничего не найдено</div>`;
    resultsEl.innerHTML = html;
    resultsEl.querySelectorAll("[data-emp]").forEach((el) => el.addEventListener("click", () => renderEmployeeActivity(el.dataset.emp)));
    resultsEl.querySelectorAll("[data-journal]").forEach((el) => el.addEventListener("click", () => openJournal(el.dataset.journal)));
  }

  async function renderEmployeeActivity(name) {
    updateTopbar();
    const data = await api(`/api/employee-activity?name=${encodeURIComponent(name)}`);
    let html = `<div class="backbar"><button id="btnBack">‹ Поиск</button></div>`;
    html += `<h2 class="page-title">${escapeHtml(name)}</h2>`;
    if (data.responsibleFor.length) {
      html += `<div class="ov-panel-title">Ответственный за журналы</div><div class="admin-list">` + data.responsibleFor.map((j) => `<div class="emp-list-row search-row" data-journal="${j.id}"><b>${escapeHtml(j.id)}</b> ${escapeHtml(titleCase(j.title))}</div>`).join("") + `</div>`;
    }
    html += `<div class="ov-panel-title" style="margin-top:16px;">Записи по журналам</div>`;
    if (data.activity.length === 0) html += `<div class="empty-state">Записей не найдено</div>`;
    else {
      html += `<div class="admin-list">` + data.activity.map((a) => `<div class="emp-list-row search-row" data-journal="${a.journalId}"><div><div class="eln">${escapeHtml(a.journalId)} — ${escapeHtml(titleCase(a.title))}</div><div class="elr">${escapeHtml(a.shopGroup)} · ${a.count} записей · последняя ${new Date(a.lastEntry).toLocaleString("ru-RU")}</div></div></div>`).join("") + `</div>`;
    }
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", () => renderSearch(name));
    appEl.querySelectorAll("[data-journal]").forEach((el) => el.addEventListener("click", () => openJournal(el.dataset.journal)));
  }

  // ============================================================
  // MESSAGES & REMARKS
  // ============================================================
  async function renderMessages() {
    updateTopbar();
    const inbox = await api("/api/messages/inbox");
    let html = `<div class="backbar"><button id="btnBack">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Сообщения</h2>`;
    if (["superadmin", "admin"].includes(session.user.role)) {
      html += `<button class="primary" id="btnNewMessage" style="margin-bottom:14px;">+ Написать сотруднику</button><div id="newMsgForm"></div>`;
    }
    if (inbox.length === 0) html += `<div class="empty-state">Входящих нет</div>`;
    else {
      html += `<div class="admin-list">` + inbox.map((m) => {
        const dt = new Date(m.created_at);
        const isRemark = m.kind === "remark";
        return `<div class="msg-row ${!m.read_at ? "msg-unread" : ""}" data-id="${m.id}">
          <div class="msg-top"><span class="msg-kind ${isRemark ? "msg-kind-remark" : ""}">${isRemark ? "Замечание" : "Сообщение"}</span><span class="msg-from">от ${escapeHtml(m.from_name)}</span><span class="msg-time">${dt.toLocaleString("ru-RU")}</span></div>
          <div class="msg-body">${escapeHtml(m.body)}</div>
          ${isRemark ? (m.status === "resolved" ? `<div class="msg-resolved">✓ Исправлено: ${escapeHtml(m.resolution_note || "")}</div>` : `<button class="secondary msg-resolve-btn" data-id="${m.id}" style="margin-top:8px;font-size:12px;">Отметить исправленным</button>`) : ""}
        </div>`;
      }).join("") + `</div>`;
    }
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderOverview);
    appEl.querySelectorAll(".msg-row.msg-unread").forEach((el) => api(`/api/messages/${el.dataset.id}/read`, { method: "POST" }).then(refreshMsgBadge));
    appEl.querySelectorAll(".msg-resolve-btn").forEach((b) =>
      b.addEventListener("click", async () => {
        const note = prompt("Как исправлено?");
        if (!note || note.trim().length < 3) return toast("Опишите подробнее");
        await api(`/api/remarks/${b.dataset.id}/resolve`, { method: "POST", body: JSON.stringify({ resolutionNote: note }) });
        renderMessages();
      })
    );
    const btnNew = document.getElementById("btnNewMessage");
    if (btnNew) btnNew.addEventListener("click", renderNewMessageForm);
  }

  async function renderNewMessageForm() {
    const users = await api("/api/users");
    const wrap = document.getElementById("newMsgForm");
    wrap.innerHTML = `<div class="section-card">
      <div class="field"><label>Кому</label><select id="msgTo">${users.filter((u) => u.role !== "superadmin" || session.user.role === "superadmin").map((u) => `<option value="${u.id}">${escapeHtml(u.name)} (${roleLabel(u.role)})</option>`).join("")}</select></div>
      <div class="field"><label>Тип</label><select id="msgKind"><option value="message">Обычное сообщение</option><option value="remark">Замечание (требует исправления)</option></select></div>
      <div class="field"><label>Текст</label><textarea id="msgBody" placeholder="Например: не убран рабочий стол после смены"></textarea></div>
      <button class="primary" id="btnSendMsg">Отправить</button>
    </div>`;
    document.getElementById("btnSendMsg").addEventListener("click", async () => {
      const toUserId = parseInt(document.getElementById("msgTo").value);
      const kind = document.getElementById("msgKind").value;
      const body = document.getElementById("msgBody").value.trim();
      if (!body) return toast("Введите текст");
      await api("/api/messages", { method: "POST", body: JSON.stringify({ toUserId, kind, body }) });
      toast("Отправлено");
      renderMessages();
    });
  }

  // ============================================================
  // AUDITS & SCORING
  // ============================================================
  let auditTab = "conduct";
  async function renderAudits() {
    updateTopbar();
    let html = `<div class="backbar"><button id="btnBack">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Аудиты и оценка</h2>`;
    html += `<div class="tabs admin-tabs">
      <button class="tab-btn ${auditTab === "conduct" ? "active" : ""}" data-at="conduct">Провести проверку</button>
      <button class="tab-btn ${auditTab === "history" ? "active" : ""}" data-at="history">История проверок</button>
      <button class="tab-btn ${auditTab === "questions" ? "active" : ""}" data-at="questions">Банк вопросов</button>
    </div><div id="auditContent"></div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderOverview);
    appEl.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => b.addEventListener("click", () => { auditTab = b.dataset.at; renderAudits(); }));
    if (auditTab === "conduct") renderAuditConduct();
    else if (auditTab === "history") renderAuditHistory();
    else if (auditTab === "questions") renderAuditQuestions();
  }

  async function renderAuditQuestions() {
    const wrap = document.getElementById("auditContent");
    const questions = await api("/api/admin/audit-questions");
    const byCategory = {};
    questions.forEach((q) => { (byCategory[q.category] = byCategory[q.category] || []).push(q); });
    let html = "";
    Object.entries(byCategory).forEach(([cat, qs]) => {
      html += `<div class="ov-panel-title" style="margin-top:14px;">${escapeHtml(cat)}</div><div class="admin-list">`;
      qs.forEach((q) => {
        html += `<div class="emp-list-row"><div><div class="eln">${escapeHtml(q.text)}</div><div class="elr">${q.max_points} баллов ${!q.active ? "· отключён" : ""}</div></div>
          <div style="display:flex;gap:6px;"><button class="secondary" data-toggle="${q.id}" data-active="${q.active}" style="font-size:11px;padding:5px 8px;">${q.active ? "Отключить" : "Включить"}</button><button class="entry-del" data-delq="${q.id}">✕</button></div></div>`;
      });
      html += `</div>`;
    });
    html += `<div class="section-card" style="margin-top:16px;"><h3 style="margin-top:0;">Добавить вопрос</h3>
      <div class="field"><label>Категория</label><input type="text" id="qCategory" placeholder="Уборка / Чистота / Форма / Качество / Знание ХАССП / своя"></div>
      <div class="field"><label>Текст вопроса</label><textarea id="qText"></textarea></div>
      <div class="field"><label>Максимум баллов</label><input type="number" id="qPoints" value="5" min="1" max="20"></div>
      <button class="primary" id="btnAddQuestion">Добавить</button>
    </div>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-toggle]").forEach((b) =>
      b.addEventListener("click", async () => { await api(`/api/admin/audit-questions/${b.dataset.toggle}`, { method: "PUT", body: JSON.stringify({ active: b.dataset.active !== "1" }) }); renderAuditQuestions(); })
    );
    wrap.querySelectorAll("[data-delq]").forEach((b) =>
      b.addEventListener("click", async () => { if (confirm("Удалить вопрос?")) { await api(`/api/admin/audit-questions/${b.dataset.delq}`, { method: "DELETE" }); renderAuditQuestions(); } })
    );
    document.getElementById("btnAddQuestion").addEventListener("click", async () => {
      const category = document.getElementById("qCategory").value.trim();
      const text = document.getElementById("qText").value.trim();
      const maxPoints = parseInt(document.getElementById("qPoints").value);
      if (!category || !text || !maxPoints) return toast("Заполните все поля");
      await api("/api/admin/audit-questions", { method: "POST", body: JSON.stringify({ category, text, maxPoints }) });
      toast("Вопрос добавлен");
      renderAuditQuestions();
    });
  }

  let auditAnswers = {}; // questionId -> {points, comment, photoBase64}
  async function renderAuditConduct() {
    const wrap = document.getElementById("auditContent");
    const questions = await api("/api/audit-questions");
    auditAnswers = {};
    questions.forEach((q) => (auditAnswers[q.id] = { points: q.max_points, comment: "", photoBase64: null }));
    const byCategory = {};
    questions.forEach((q) => { (byCategory[q.category] = byCategory[q.category] || []).push(q); });

    let html = `<div class="section-card">
      <div class="field"><label>Кого/что проверяем</label><select id="auditTargetType"><option value="shop">Цех</option><option value="employee">Сотрудник</option></select></div>
      <div class="field"><label>Название</label><input type="text" id="auditTargetName" placeholder="например: Цех соусов, или ФИО сотрудника"></div>
      <div class="field"><label>Заметки (необязательно)</label><textarea id="auditNotes"></textarea></div>
    </div>`;
    Object.entries(byCategory).forEach(([cat, qs]) => {
      html += `<div class="ov-panel-title" style="margin-top:14px;">${escapeHtml(cat)}</div>`;
      qs.forEach((q) => {
        html += `<div class="audit-q-row" data-qid="${q.id}">
          <div class="audit-q-text">${escapeHtml(q.text)} <span class="elr">(макс. ${q.max_points})</span></div>
          <div class="audit-q-controls">
            <input type="range" min="0" max="${q.max_points}" value="${q.max_points}" class="audit-slider" data-qid="${q.id}">
            <span class="audit-score-label" data-qid="${q.id}">${q.max_points}/${q.max_points}</span>
          </div>
          <input type="text" class="audit-comment" data-qid="${q.id}" placeholder="Комментарий (необязательно)">
          <input type="file" accept="image/*" class="audit-photo" data-qid="${q.id}">
        </div>`;
      });
    });
    html += `<button class="primary ov-cta" id="btnSaveAudit" style="margin-top:16px;">Сохранить результат проверки</button>`;
    wrap.innerHTML = html;

    wrap.querySelectorAll(".audit-slider").forEach((s) =>
      s.addEventListener("input", () => {
        const q = s.dataset.qid;
        auditAnswers[q].points = parseInt(s.value);
        wrap.querySelector(`.audit-score-label[data-qid="${q}"]`).textContent = `${s.value}/${s.max}`;
      })
    );
    wrap.querySelectorAll(".audit-comment").forEach((i) => i.addEventListener("input", () => (auditAnswers[i.dataset.qid].comment = i.value)));
    wrap.querySelectorAll(".audit-photo").forEach((i) =>
      i.addEventListener("change", () => {
        const file = i.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => (auditAnswers[i.dataset.qid].photoBase64 = e.target.result);
        reader.readAsDataURL(file);
      })
    );
    document.getElementById("btnSaveAudit").addEventListener("click", async () => {
      const targetType = document.getElementById("auditTargetType").value;
      const targetName = document.getElementById("auditTargetName").value.trim();
      const notes = document.getElementById("auditNotes").value.trim();
      if (!targetName) return toast("Укажите название цеха/сотрудника");
      const answers = questions.map((q) => ({ questionId: q.id, questionText: q.text, category: q.category, maxPoints: q.max_points, pointsGiven: auditAnswers[q.id].points, comment: auditAnswers[q.id].comment, photoBase64: auditAnswers[q.id].photoBase64 }));
      try {
        const res = await api("/api/audits", { method: "POST", body: JSON.stringify({ targetType, targetName, notes, answers }) });
        toast(`Сохранено: ${res.totalScore}/${res.maxScore} баллов`);
        auditTab = "history";
        renderAudits();
      } catch (e) {
        toast(e.message);
      }
    });
  }

  async function renderAuditHistory() {
    const wrap = document.getElementById("auditContent");
    const sessions = await api("/api/audits");
    if (sessions.length === 0) { wrap.innerHTML = `<div class="empty-state">Проверок пока не проводилось</div>`; return; }
    let html = `<div class="admin-list">` + sessions.map((s) => {
      const pct = s.max_score ? Math.round((s.total_score / s.max_score) * 100) : 0;
      const cls = pct >= 85 ? "badge-ok" : pct >= 60 ? "badge-warn" : "badge-bad";
      return `<div class="emp-list-row audit-hist-row" data-id="${s.id}"><div><div class="eln">${escapeHtml(s.target_name)} <span class="elr">(${s.target_type === "shop" ? "цех" : "сотрудник"})</span></div><div class="elr">${new Date(s.conducted_at).toLocaleString("ru-RU")} · проверил: ${escapeHtml(s.conducted_by)}</div></div><span class="${cls}">${s.total_score}/${s.max_score} (${pct}%)</span></div>`;
    }).join("") + `</div>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll(".audit-hist-row").forEach((el) => el.addEventListener("click", () => renderAuditDetail(el.dataset.id)));
  }

  async function renderAuditDetail(id) {
    const wrap = document.getElementById("auditContent");
    const data = await api(`/api/audits/${id}`);
    const pct = data.session.max_score ? Math.round((data.session.total_score / data.session.max_score) * 100) : 0;
    let html = `<button class="secondary" id="btnBackHist" style="margin-bottom:12px;">‹ К истории</button>`;
    html += `<div class="section-card"><h3 style="margin-top:0;">${escapeHtml(data.session.target_name)}</h3>
      <p class="auth-hint">${new Date(data.session.conducted_at).toLocaleString("ru-RU")} · Проверил: ${escapeHtml(data.session.conducted_by)}${data.session.notes ? " · " + escapeHtml(data.session.notes) : ""}</p>
      <div class="kpi-num" style="font-size:22px;">${data.session.total_score}/${data.session.max_score} баллов (${pct}%)</div>
    </div>`;
    html += `<div class="admin-list">` + data.answers.map((a) => `<div class="emp-list-row"><div><div class="eln">${escapeHtml(a.question_text)} <span class="elr">(${escapeHtml(a.category)})</span></div>${a.comment ? `<div class="elr">${escapeHtml(a.comment)}</div>` : ""}${a.photo_path ? `<img src="/api/audit-photos/${a.photo_path}" class="audit-photo-thumb">` : ""}</div><b>${a.points_given}/${a.max_points}</b></div>`).join("") + `</div>`;
    wrap.innerHTML = html;
    document.getElementById("btnBackHist").addEventListener("click", renderAuditHistory);
  }

  // ============================================================
  // JOURNAL LIST
  // ============================================================
  async function renderList() {
    currentJournal = null;
    updateTopbar();
    const grouped = await api("/api/journals");
    let html = `<div class="backbar"><button id="btnToOverview">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Все журналы</h2>`;
    const order = ["Цех соусов", "Мясной цех", "Цех заготовок", "Учёт кубов IBC", "Общие журналы"];
    const keys = Object.keys(grouped).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    if (keys.length === 0) html += `<div class="empty-state">Нет доступных журналов для вашей роли</div>`;
    for (const shop of keys) {
      html += `<div class="shop-group"><h2>${shop}</h2>`;
      for (const j of grouped[shop]) {
        html += `<div class="journal-card" data-id="${j.id}">
          <div class="jc-left"><div class="jc-id">${j.id}</div><div class="jc-title">${escapeHtml(titleCase(j.title))}</div><div class="jc-count">Записей: ${j.count}</div></div>
          <div class="jc-arrow">›</div></div>`;
      }
      html += `</div>`;
    }
    appEl.innerHTML = html;
    document.getElementById("btnToOverview").addEventListener("click", renderOverview);
    appEl.querySelectorAll(".journal-card").forEach((el) => el.addEventListener("click", () => openJournal(el.dataset.id)));
  }
  function titleCase(t) {
    return t.charAt(0) + t.slice(1).toLowerCase().replace(/(\. )([а-яё])/g, (m, p1, p2) => p1 + p2.toUpperCase());
  }

  async function openJournal(id, tab) {
    currentJournal = await api(`/api/journals/${id}`);
    selectedEmployee = null;
    currentTab = tab || "form";
    employees = await api("/api/employees");
    renderJournal();
  }

  function renderJournal() {
    const j = currentJournal;
    let html = `<div class="backbar"><button id="btnBack">‹ Все журналы</button></div>`;
    html += `<div class="journal-header"><h2>${escapeHtml(j.id)} — ${escapeHtml(titleCase(j.title))}</h2><div class="jh-purpose">${escapeHtml(j.purpose)}</div></div>`;
    html += `<div class="tabs">
      <button class="tab-btn ${currentTab === "form" ? "active" : ""}" data-tab="form">Новая запись</button>
      <button class="tab-btn ${currentTab === "history" ? "active" : ""}" data-tab="history">История</button>
    </div><div id="tabContent"></div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderList);
    appEl.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => { currentTab = b.dataset.tab; renderJournal(); }));
    if (currentTab === "form") renderForm();
    else renderHistory();
  }

  // ---------- FORM ----------
  async function renderForm() {
    const j = currentJournal;
    const wrap = document.getElementById("tabContent");
    if (!j.canWrite) {
      wrap.innerHTML = `<div class="empty-state">Ваша роль (санврач) — только просмотр. Переключитесь на вкладку «История».</div>`;
      return;
    }
    let html = `<div class="field"><label>Сотрудник (кто вносит запись)</label><div class="emp-grid" id="empGrid"></div></div>`;
    for (const col of j.columns) {
      if (/подпись/i.test(col.name)) continue;
      html += renderField(col, j);
    }
    html += `<div class="submit-bar"><button class="primary" id="btnSubmit">Сохранить запись</button></div>`;
    wrap.innerHTML = html;

    const empGrid = document.getElementById("empGrid");
    empGrid.innerHTML = employees
      .map((e) => `<button type="button" class="emp-btn" data-id="${e.id}"><span>${escapeHtml(e.name)}</span><span class="emp-role">${escapeHtml(e.role || "")}</span></button>`)
      .join("");
    empGrid.querySelectorAll(".emp-btn").forEach((b) => {
      b.addEventListener("click", () => {
        empGrid.querySelectorAll(".emp-btn").forEach((x) => x.classList.remove("selected"));
        b.classList.add("selected");
        selectedEmployee = employees.find((e) => e.id === parseInt(b.dataset.id));
      });
    });

    await bindRefFields(j);
    bindStatusButtons();
    prefillDefaults(j);
    bindBatchButtons(j);
    document.getElementById("btnSubmit").addEventListener("click", submitForm);
  }

  // ---------- ВЕСЫ (USB/RS232 через Web Serial) и СКАНЕР ШТРИХКОДОВ (USB, HID-клавиатура) ----------
  // Работает без прошивок и Wi-Fi: устройство подключено напрямую к этому ПК/планшету.
  let scalePort = null, scaleReader = null, scaleFieldId = null;
  const WEIGHT_RE = /([+-]?\d+[.,]?\d*)\s*(?:kg|кг|g|г)?\b/i;
  async function toggleScale(btn) {
    const fieldId = btn.dataset.scale;
    if (scalePort) { // отключить
      try { await scaleReader?.cancel(); } catch (e) {}
      try { await scalePort.close(); } catch (e) {}
      scalePort = null; scaleReader = null; scaleFieldId = null;
      document.querySelectorAll("[data-scale]").forEach((b) => { b.textContent = "⚖"; b.classList.remove("scale-on"); });
      return;
    }
    if (!("serial" in navigator)) { toast("Весы через браузер поддерживают только Chrome/Edge на компьютере, и только по https:// (см. вкладку «Настройка» → HTTPS)."); return; }
    try {
      scalePort = await navigator.serial.requestPort();
      await scalePort.open({ baudRate: 9600 });
      scaleFieldId = fieldId;
      btn.textContent = "⚖ …"; btn.classList.add("scale-on");
      const decoder = new TextDecoderStream();
      scalePort.readable.pipeTo(decoder.writable).catch(() => {});
      scaleReader = decoder.readable.getReader();
      let buf = "";
      (async () => {
        try {
          while (true) {
            const { value, done } = await scaleReader.read();
            if (done) break;
            buf += value;
            let idx;
            while ((idx = buf.search(/[\r\n]/)) >= 0) {
              const line = buf.slice(0, idx); buf = buf.slice(idx + 1);
              const m = WEIGHT_RE.exec(line);
              if (m && scaleFieldId) {
                const el = document.getElementById(scaleFieldId);
                if (el) { el.value = m[1].replace(",", "."); el.dispatchEvent(new Event("input", { bubbles: true })); }
                const b = document.querySelector(`[data-scale="${scaleFieldId}"]`);
                if (b) b.textContent = "⚖ " + m[1].replace(",", ".");
              }
            }
          }
        } catch (e) { /* порт закрыт */ }
      })();
    } catch (e) {
      if (e && e.name !== "NotFoundError") toast("Не удалось подключить весы: " + (e.message || e));
      scalePort = null;
    }
  }
  let scanActiveField = null, scanBuf = "", scanTimer = null;
  function toggleScan(btn) {
    const fieldId = btn.dataset.scan;
    if (scanActiveField === fieldId) { scanActiveField = null; btn.textContent = "📷"; btn.classList.remove("scale-on"); return; }
    document.querySelectorAll("[data-scan]").forEach((b) => { b.textContent = "📷"; b.classList.remove("scale-on"); });
    scanActiveField = fieldId; btn.textContent = "📷 …"; btn.classList.add("scale-on");
    toast("Сканирование включено — каждый скан добавит +1 в это поле");
  }
  document.addEventListener("keydown", (e) => {
    if (!scanActiveField) return;
    if (document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) && document.activeElement.id !== scanActiveField) return; // не мешаем печатать в другие поля
    clearTimeout(scanTimer);
    if (e.key === "Enter") {
      if (scanBuf.length >= 3) { // похоже на скан штрихкода, а не на случайное нажатие Enter
        const el = document.getElementById(scanActiveField);
        if (el) { el.value = (parseFloat(el.value) || 0) + 1; el.dispatchEvent(new Event("input", { bubbles: true })); }
        const b = document.querySelector(`[data-scan="${scanActiveField}"]`); if (b) b.textContent = "📷 +1";
      }
      scanBuf = "";
      return;
    }
    if (e.key.length === 1) scanBuf += e.key;
    scanTimer = setTimeout(() => (scanBuf = ""), 300); // сканер печатает быстро сплошным потоком — пауза 300мс сбрасывает буфер
  });
  document.addEventListener("click", (e) => {
    const sb = e.target.closest("[data-scale]"); if (sb) { e.preventDefault(); toggleScale(sb); }
    const kb = e.target.closest("[data-scan]"); if (kb) { e.preventDefault(); toggleScan(kb); }
  });

  function renderField(col, j) {
    const id = fieldId(col.name);
    let input = "";
    if (col.isBatch) {
      input = `<div class="batch-row"><input type="text" id="${id}" placeholder="Нажмите «Сгенерировать»" readonly><button type="button" class="secondary batch-btn" data-field="${id}">Сгенерировать номер</button></div>`;
    } else if (col.ref) {
      input = `<div id="${id}_wrap"><select id="${id}_select" class="ref-select"><option value="">— выбрать —</option></select><input type="text" id="${id}" style="display:none;margin-top:6px;" placeholder="Введите новое значение"></div>`;
    } else if (col.type === "date") {
      input = `<input type="date" id="${id}">`;
    } else if (col.type === "time") {
      input = `<input type="time" id="${id}">`;
    } else if (col.type === "number") {
      input = `<div class="num-field-row"><input type="number" step="0.1" inputmode="decimal" id="${id}" placeholder="0.0">
        <button type="button" class="secondary tiny-btn" data-scale="${id}" title="Подключить весы (USB/RS232)">⚖</button>
        <button type="button" class="secondary tiny-btn" data-scan="${id}" title="Считать штуки сканером (+1 на скан)">📷</button></div>`;
    } else if (col.type === "status") {
      const isDaNet = /да\s*\/\s*нет|да-нет/i.test(col.name); // «Соответствие (да/нет)» и т.п. — чтобы автозаполнение датчиком и ручной ввод писали одно и то же
      input = isDaNet
        ? `<div class="status-btns" id="${id}" data-value=""><button type="button" data-v="да">Да</button><button type="button" data-v="нет">Нет</button></div>`
        : `<div class="status-btns" id="${id}" data-value=""><button type="button" data-v="ОК">ОК / Годен</button><button type="button" data-v="НЕ ОК">Не ОК / Брак</button></div>`;
    } else {
      input = `<textarea id="${id}" placeholder="Введите значение"></textarea>`;
    }
    return `<div class="field"><label>${escapeHtml(col.name)}</label>${input}</div>`;
  }

  async function bindRefFields(j) {
    for (const col of j.columns) {
      if (!col.ref) continue;
      if (!refCache[col.ref]) refCache[col.ref] = await api(`/api/reference/${col.ref}`);
      const id = fieldId(col.name);
      const select = document.getElementById(`${id}_select`);
      const textInput = document.getElementById(id);
      if (!select) continue;
      refCache[col.ref].forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.name;
        opt.textContent = item.name;
        select.appendChild(opt);
      });
      const addOpt = document.createElement("option");
      addOpt.value = "__new__";
      addOpt.textContent = "+ Добавить своё...";
      select.appendChild(addOpt);
      select.addEventListener("change", () => {
        if (select.value === "__new__") {
          textInput.style.display = "block";
          textInput.value = "";
          textInput.focus();
        } else {
          textInput.style.display = "none";
          textInput.value = select.value;
        }
      });
    }
  }

  function bindBatchButtons(j) {
    document.querySelectorAll(".batch-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await api(`/api/journals/${j.id}/next-batch`, { method: "POST" });
          document.getElementById(btn.dataset.field).value = res.number;
        } catch (e) {
          toast(e.message);
        }
      });
    });
  }

  function bindStatusButtons() {
    document.querySelectorAll(".status-btns").forEach((wrap) => {
      wrap.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          wrap.dataset.value = btn.dataset.v;
          wrap.querySelectorAll("button").forEach((b) => b.classList.remove("selected-ok", "selected-bad"));
          btn.classList.add(btn.dataset.v === "ОК" ? "selected-ok" : "selected-bad");
        });
      });
    });
  }

  function prefillDefaults(j) {
    for (const col of j.columns) {
      const id = fieldId(col.name);
      const el = document.getElementById(id);
      if (!el) continue;
      if (col.type === "date") el.value = new Date().toISOString().slice(0, 10);
      if (col.type === "time") el.value = new Date().toTimeString().slice(0, 5);
    }
  }

  async function submitForm() {
    if (!selectedEmployee) return toast("Выберите сотрудника");
    const j = currentJournal;
    const values = {};
    let newRefEntries = [];
    for (const col of j.columns) {
      if (/подпись/i.test(col.name)) { values[col.name] = selectedEmployee.name; continue; }
      const id = fieldId(col.name);
      if (col.type === "status") {
        const w = document.getElementById(id);
        values[col.name] = w ? w.dataset.value : "";
      } else if (col.ref) {
        const select = document.getElementById(`${id}_select`);
        const textInput = document.getElementById(id);
        if (select && select.value === "__new__" && textInput.value.trim()) {
          values[col.name] = textInput.value.trim();
          newRefEntries.push({ ref: col.ref, name: textInput.value.trim() });
        } else {
          values[col.name] = select ? select.value : "";
        }
      } else {
        const el = document.getElementById(id);
        values[col.name] = el ? el.value : "";
      }
    }
    try {
      for (const nr of newRefEntries) {
        await api(`/api/reference/${nr.ref}`, { method: "POST", body: JSON.stringify({ name: nr.name }) });
        delete refCache[nr.ref];
      }
      await api(`/api/journals/${j.id}/entries`, { method: "POST", body: JSON.stringify({ employee: selectedEmployee.name, values }) });
      toast("Запись сохранена");
      renderForm();
    } catch (e) {
      toast("Ошибка: " + e.message);
    }
  }

  // ---------- HISTORY ----------
  async function renderHistory() {
    const j = currentJournal;
    const wrap = document.getElementById("tabContent");
    wrap.innerHTML = `<div class="empty-state">Загрузка…</div>`;
    const entries = await api(`/api/journals/${j.id}/entries`);
    let html = `<div class="export-bar">
      <a href="/api/journals/${j.id}/export.xlsx" id="expXlsxAll">⇩ Excel (.xlsx) — вся история</a>
      <span class="export-period">за период: <input type="date" id="expFrom"> — <input type="date" id="expTo"> <a href="#" id="expXlsxRange">⇩ Excel за период</a></span>
      <a href="/api/journals/${j.id}/export.csv">⇩ CSV</a> <a href="print/journal/${j.id}" target="_blank" class="print-link">🖨 Печать в PDF (для проверки)</a></div>`;
    if (entries.length === 0) {
      html += `<div class="empty-state">Записей пока нет</div>`;
    } else {
      const pendingCount = entries.filter((e) => e._source === "sensor" && !e._confirmedAt).length;
      if (pendingCount) html += `<div class="pending-banner">⏳ Записей от датчика, ожидающих подтверждения человеком: <b>${pendingCount}</b>. Проверьте значения и нажмите «Подтвердить» в нужной строке.</div>`;
      html += `<div class="entries-wrap"><table class="entries"><thead><tr><th>Время</th><th>Сотрудник</th>`;
      for (const col of j.columns) { if (!/подпись/i.test(col.name)) html += `<th>${escapeHtml(col.name)}</th>`; }
      html += `<th></th></tr></thead><tbody>`;
      for (const e of entries) {
        const dt = new Date(e._submittedAt);
        const pending = e._source === "sensor" && !e._confirmedAt;
        html += `<tr class="${pending ? "entry-pending" : ""}"><td>${dt.toLocaleDateString("ru-RU")} ${dt.toLocaleTimeString("ru-RU").slice(0, 5)}</td><td>${escapeHtml(e.employee)}${pending ? ` <span class="pending-badge" title="Ждёт подтверждения">⏳</span>` : e._source === "sensor" ? ` <span class="pending-badge ok" title="Подтверждено: ${escapeHtml(e._confirmedBy || "")}">✓</span>` : ""}</td>`;
        for (const col of j.columns) {
          if (/подпись/i.test(col.name)) continue;
          const v = (e.values[col.name] || "").toString();
          const bad = ["нет", "НЕ ОК", "не ок"].includes(v.trim());
          html += `<td${bad ? ' class="cell-noncompliant"' : ""}>${escapeHtml(v)}</td>`;
        }
        html += `<td style="white-space:nowrap;">${pending ? `<button class="secondary confirm-entry" data-id="${e._id}" style="font-size:11px;padding:5px 8px;">Подтвердить</button> ` : ""}${j.canDelete ? `<button class="entry-del" data-id="${e._id}">✕</button>` : ""}</td></tr>`;
      }
      html += `</tbody></table></div>`;
    }
    wrap.innerHTML = html;
    const expRange = wrap.querySelector("#expXlsxRange");
    if (expRange) expRange.addEventListener("click", (e) => {
      e.preventDefault();
      const from = wrap.querySelector("#expFrom").value, to = wrap.querySelector("#expTo").value;
      if (!from && !to) { toast("Укажите хотя бы одну дату"); return; }
      const qs = new URLSearchParams(); if (from) qs.set("from", from); if (to) qs.set("to", to);
      window.location.href = `/api/journals/${j.id}/export.xlsx?${qs}`;
    });
    wrap.querySelectorAll(".entry-del").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm("Удалить эту запись? Действие фиксируется в журнале действий.")) return;
        try {
          await api(`/api/journals/${j.id}/entries/${b.dataset.id}`, { method: "DELETE" });
          renderHistory();
        } catch (e) {
          toast(e.message);
        }
      })
    );
    wrap.querySelectorAll(".confirm-entry").forEach((b) =>
      b.addEventListener("click", async () => {
        try {
          await api(`/api/journals/${j.id}/entries/${b.dataset.id}/confirm`, { method: "POST" });
          renderHistory();
        } catch (e) {
          toast(e.message);
        }
      })
    );
  }

  // ============================================================
  // ADMIN PANEL
  // ============================================================
  async function renderAdmin() {
    updateTopbar();
    let html = `<div class="backbar"><button id="btnBack">‹ Обзор</button></div>`;
    html += `<h2 class="page-title">Панель администратора</h2>`;
    html += `<div class="tabs admin-tabs">
      <button class="tab-btn ${adminTab === "users" ? "active" : ""}" data-t="users">Пользователи</button>
      <button class="tab-btn ${adminTab === "journals" ? "active" : ""}" data-t="journals">Журналы</button>
      <button class="tab-btn ${adminTab === "compliance" ? "active" : ""}" data-t="compliance">Контроль заполнения</button>
      <button class="tab-btn ${adminTab === "backups" ? "active" : ""}" data-t="backups">Резервные копии</button>
      <button class="tab-btn ${adminTab === "sensors" ? "active" : ""}" data-t="sensors">Датчики</button>
      <button class="tab-btn ${adminTab === "log" ? "active" : ""}" data-t="log">Журнал действий</button>
      <button class="tab-btn ${adminTab === "settings" ? "active" : ""}" data-t="settings">Настройки</button>
      <button class="tab-btn ${adminTab === "ref" ? "active" : ""}" data-t="ref">Справочники</button>
      <button class="tab-btn ${adminTab === "me" ? "active" : ""}" data-t="me">Личный кабинет</button>
    </div><div id="adminContent"></div>`;
    appEl.innerHTML = html;
    document.getElementById("btnBack").addEventListener("click", renderOverview);
    appEl.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => b.addEventListener("click", () => { adminTab = b.dataset.t; renderAdmin(); }));
    if (adminTab === "users") renderAdminUsers();
    else if (adminTab === "journals") renderAdminJournals();
    else if (adminTab === "compliance") renderAdminCompliance();
    else if (adminTab === "backups") renderAdminBackups();
    else if (adminTab === "sensors") renderAdminSensors();
    else if (adminTab === "log") renderAdminLog();
    else if (adminTab === "settings") renderAdminSettings();
    else if (adminTab === "ref") renderAdminRef();
    else if (adminTab === "me") renderAdminMe();
  }

  const ROLE_OPTIONS = [
    ["admin", "Администратор (помощник)"],
    ["haccp_editor", "ХАССП-редактор (исправление прошлых записей)"],
    ["shop_sauces", "Цех соусов"],
    ["shop_meat", "Мясной цех"],
    ["shop_prep", "Цех заготовок"],
    ["sanvrach", "Санврач (только просмотр)"],
  ];

  async function renderAdminUsers() {
    const wrap = document.getElementById("adminContent");
    const users = await api("/api/users");
    let html = `<div class="admin-list">`;
    users.forEach((u) => {
      html += `<div class="emp-list-row"><div><div class="eln">${escapeHtml(u.name)} <span style="color:#999;">(${escapeHtml(u.login)})</span></div><div class="elr">${roleLabel(u.role)}${u.shop ? " · " + escapeHtml(u.shop) : ""}</div></div>`;
      html += u.role === "superadmin" ? `<span style="font-size:11px;color:#999;">неудаляем</span>` : `<button class="entry-del" data-id="${u.id}">✕</button>`;
      html += `</div>`;
    });
    html += `</div>`;
    html += `<div class="add-emp-form">
      <input type="text" id="nuLogin" placeholder="Логин">
      <input type="text" id="nuPass" placeholder="Пароль">
      <input type="text" id="nuName" placeholder="Имя (ФИО для отображения)">
      <select id="nuRole">${ROLE_OPTIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
      <button class="primary" id="btnAddUser">Создать пользователя</button>
    </div>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll(".entry-del").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm("Удалить этого пользователя?")) return;
        await api(`/api/users/${b.dataset.id}`, { method: "DELETE" });
        renderAdminUsers();
      })
    );
    document.getElementById("btnAddUser").addEventListener("click", async () => {
      const login = document.getElementById("nuLogin").value.trim();
      const password = document.getElementById("nuPass").value;
      const name = document.getElementById("nuName").value.trim();
      const role = document.getElementById("nuRole").value;
      if (!login || !password || !name) return toast("Заполните логин, пароль и имя");
      try {
        await api("/api/users", { method: "POST", body: JSON.stringify({ login, password, name, role }) });
        toast("Пользователь создан");
        renderAdminUsers();
      } catch (e) {
        toast(e.message);
      }
    });
  }
  function roleLabel(role) {
    const map = { superadmin: "Главный администратор", admin: "Администратор", sanvrach: "Санврач", shop_sauces: "Цех соусов", shop_meat: "Мясной цех", shop_prep: "Цех заготовок" };
    return map[role] || role;
  }

  // ---------- JOURNAL BUILDER ----------
  const SHOP_OPTIONS = [
    ["СОУСЫ", "Цех соусов"], ["ПТИЦА", "Мясной цех"], ["ЗАГОТОВКИ", "Цех заготовок"], ["КУБЫ", "Учёт кубов IBC"], ["ОБЩИЕ", "Общие журналы"],
  ];
  const FREQ_OPTIONS = [["as_needed", "По необходимости"], ["daily", "Ежедневно"], ["per_shift", "Каждую смену"], ["weekly", "Еженедельно"]];
  let builderColumns = [];

  async function renderAdminJournals() {
    const wrap = document.getElementById("adminContent");
    const journals = await api("/api/admin/journals-all");
    let html = `<div class="admin-list">`;
    journals.forEach((j) => {
      html += `<div class="emp-list-row"><div><div class="eln">${escapeHtml(j.id)} — ${escapeHtml(titleCase(j.title))} ${j.archived ? '<span style="color:#999;">(в архиве)</span>' : ""}</div>
        <div class="elr">${escapeHtml(j.shopGroup)} · ${j.columns.length} колонок · ${j.entryCount} записей ${j.isCustom ? "· добавлен администратором" : ""}</div></div>
        <div style="display:flex;gap:6px;">
        <button class="secondary" data-clone="${j.id}" style="font-size:11px;padding:5px 8px;">⧉ Клонировать структуру</button>
        <button class="secondary" data-archive="${j.id}" data-state="${j.archived ? 0 : 1}" style="font-size:11px;padding:5px 8px;">${j.archived ? "Вернуть" : "В архив"}</button>
        ${session.user.role === "superadmin" ? `<button class="entry-del" data-delete="${j.id}">✕</button>` : ""}
        </div></div>`;
    });
    html += `</div><div class="jb-actions"><button class="primary" id="btnNewJournal">+ Создать новый журнал вручную</button><button class="secondary" id="btnImportJournal">⇪ Импортировать журнал(ы) через JSON</button></div>
    <p class="auth-hint">Проще всего создавать похожий журнал: нажмите «⧉ Клонировать структуру» у ближайшего по смыслу готового журнала (например, температурного) — откроется конструктор с уже готовыми колонками, останется поменять номер, название и цех.</p>`;
    html += `<div id="journalBuilderForm"></div>`;
    wrap.innerHTML = html;

    wrap.querySelectorAll("[data-archive]").forEach((b) =>
      b.addEventListener("click", async () => {
        await api(`/api/admin/journals/${b.dataset.archive}`, { method: "PUT", body: JSON.stringify({ archived: b.dataset.state === "1" }) });
        renderAdminJournals();
      })
    );
    wrap.querySelectorAll("[data-delete]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!confirm(`Удалить журнал ${b.dataset.delete} безвозвратно вместе со всеми записями?`)) return;
        try {
          await api(`/api/admin/journals/${b.dataset.delete}`, { method: "DELETE" });
          renderAdminJournals();
        } catch (e) {
          if (confirm(e.message + "\n\nУдалить всё равно вместе с записями?")) {
            await api(`/api/admin/journals/${b.dataset.delete}?force=1`, { method: "DELETE" });
            renderAdminJournals();
          }
        }
      })
    );
    document.getElementById("btnNewJournal").addEventListener("click", () => {
      builderColumns = [{ name: "Дата", type: "date", ref: null, isBatch: false }];
      renderJournalBuilderForm();
    });
    document.getElementById("btnImportJournal").addEventListener("click", renderJournalImportForm);
    wrap.querySelectorAll("[data-clone]").forEach((b) =>
      b.addEventListener("click", () => {
        const src = journals.find((x) => x.id === b.dataset.clone);
        builderColumns = src.columns.map((c) => ({ name: c.name, type: c.type, ref: c.ref || null, isBatch: !!c.isBatch }));
        renderJournalBuilderForm();
        toast(`Колонки скопированы из ${src.id} — задайте новый номер, название и, если нужно, цех`);
      })
    );
  }

  function renderJournalImportForm() {
    const wrap = document.getElementById("journalBuilderForm");
    const example = JSON.stringify(
      [
        {
          id: "С-09", title: "ЖУРНАЛ ПРИМЕР", purpose: "Описание назначения журнала", shopCode: "СОУСЫ", shopGroup: "Цех соусов",
          expectedFrequency: "daily", batchTypeCode: null,
          columns: [{ name: "Дата", type: "date" }, { name: "Показатель", type: "number" }, { name: "Результат", type: "status" }, { name: "ФИО", type: "text" }, { name: "Подпись", type: "signature" }],
        },
      ],
      null, 2
    );
    wrap.innerHTML = `<div class="section-card">
      <h3 style="margin-top:0;">Импорт журнала через JSON</h3>
      <p class="auth-hint">Можно вставить один журнал (объект) или сразу несколько (массив). Допустимые типы колонок: <code>text</code>, <code>number</code>, <code>date</code>, <code>time</code>, <code>status</code>, <code>signature</code>. Поле <code>shopCode</code> — одно из: ${SHOP_OPTIONS.map(([v]) => `<code>${v}</code>`).join(", ")}.</p>
      <div class="field"><label>Загрузить файл .json</label><input type="file" id="importFile" accept="application/json"></div>
      <div class="field"><label>Или вставить JSON текстом</label><textarea id="importJsonText" style="min-height:220px;font-family:monospace;font-size:12px;" placeholder='${escapeHtml(example)}'></textarea></div>
      <div style="display:flex;gap:8px;">
        <button class="primary" id="btnDoImport">Импортировать</button>
        <button class="secondary" id="btnCancelImport">Отмена</button>
      </div>
      <div id="importResult"></div>
    </div>`;
    document.getElementById("importFile").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => (document.getElementById("importJsonText").value = ev.target.result);
      reader.readAsText(file, "UTF-8");
    });
    document.getElementById("btnCancelImport").addEventListener("click", () => (wrap.innerHTML = ""));
    document.getElementById("btnDoImport").addEventListener("click", async () => {
      let parsed;
      try {
        parsed = JSON.parse(document.getElementById("importJsonText").value);
      } catch (e) {
        return toast("Некорректный JSON: " + e.message);
      }
      try {
        const res = await api("/api/admin/journals/import", { method: "POST", body: JSON.stringify(parsed) });
        let resHtml = "";
        if (res.created.length) resHtml += `<div class="ov-empty" style="margin-top:12px;">Создано: ${res.created.join(", ")}</div>`;
        if (res.skipped.length) resHtml += `<div class="import-skip" style="margin-top:8px;">${res.skipped.map((s) => `Пропущено ${escapeHtml(s.id)}: ${escapeHtml(s.reason)}`).join("<br>")}</div>`;
        document.getElementById("importResult").innerHTML = resHtml;
        toast(`Создано журналов: ${res.created.length}`);
        if (res.created.length) renderAdminJournals();
      } catch (e) {
        toast(e.message);
      }
    });
  }

  function renderJournalBuilderForm() {
    const wrap = document.getElementById("journalBuilderForm");
    let html = `<div class="section-card">
      <h3 style="margin-top:0;">Новый журнал</h3>
      <div class="field"><label>Номер (короткий код, например С-07)</label><input type="text" id="nj-id"></div>
      <div class="field"><label>Название</label><input type="text" id="nj-title" placeholder="ЖУРНАЛ ..."></div>
      <div class="field"><label>Назначение (для листа инструкции)</label><textarea id="nj-purpose"></textarea></div>
      <div class="field"><label>Цех</label><select id="nj-shop">${SHOP_OPTIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></div>
      <div class="field"><label>Периодичность заполнения</label><select id="nj-freq">${FREQ_OPTIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></div>
      <div class="field"><label>Код партии (необязательно, буква для автономера — например «С»)</label><input type="text" id="nj-batchcode" maxlength="3"></div>
      <h4>Колонки</h4><div id="nj-columns"></div>
      <button class="secondary" id="btnAddCol" type="button">+ Добавить колонку</button>
      <div style="margin-top:16px;display:flex;gap:8px;">
        <button class="primary" id="btnSaveJournal">Создать журнал</button>
        <button class="secondary" id="btnCancelJournal">Отмена</button>
      </div>
    </div>`;
    wrap.innerHTML = html;
    renderBuilderColumns();
    document.getElementById("btnAddCol").addEventListener("click", () => {
      builderColumns.push({ name: "", type: "text", ref: null, isBatch: false });
      renderBuilderColumns();
    });
    document.getElementById("btnCancelJournal").addEventListener("click", () => { wrap.innerHTML = ""; });
    document.getElementById("btnSaveJournal").addEventListener("click", saveNewJournal);
  }

  function renderBuilderColumns() {
    const wrap = document.getElementById("nj-columns");
    wrap.innerHTML = builderColumns
      .map(
        (c, i) => `<div class="col-row" data-idx="${i}">
        <input type="text" class="col-name" placeholder="Название колонки" value="${escapeHtml(c.name)}">
        <select class="col-type">
          <option value="text" ${c.type === "text" ? "selected" : ""}>Текст</option>
          <option value="number" ${c.type === "number" ? "selected" : ""}>Число</option>
          <option value="date" ${c.type === "date" ? "selected" : ""}>Дата</option>
          <option value="time" ${c.type === "time" ? "selected" : ""}>Время</option>
          <option value="status" ${c.type === "status" ? "selected" : ""}>ОК/Не ОК</option>
          <option value="signature" ${c.type === "signature" ? "selected" : ""}>Подпись</option>
        </select>
        <label class="col-batch-lbl"><input type="checkbox" class="col-batch" ${c.isBatch ? "checked" : ""}> партия</label>
        <button type="button" class="col-del">✕</button>
      </div>`
      )
      .join("");
    wrap.querySelectorAll(".col-row").forEach((row) => {
      const idx = parseInt(row.dataset.idx);
      row.querySelector(".col-name").addEventListener("input", (e) => (builderColumns[idx].name = e.target.value));
      row.querySelector(".col-type").addEventListener("change", (e) => (builderColumns[idx].type = e.target.value));
      row.querySelector(".col-batch").addEventListener("change", (e) => (builderColumns[idx].isBatch = e.target.checked));
      row.querySelector(".col-del").addEventListener("click", () => { builderColumns.splice(idx, 1); renderBuilderColumns(); });
    });
  }

  async function saveNewJournal() {
    const id = document.getElementById("nj-id").value.trim();
    const title = document.getElementById("nj-title").value.trim();
    const purpose = document.getElementById("nj-purpose").value.trim();
    const shopCode = document.getElementById("nj-shop").value;
    const shopLabel = SHOP_OPTIONS.find(([v]) => v === shopCode)[1];
    const expectedFrequency = document.getElementById("nj-freq").value;
    const batchTypeCode = document.getElementById("nj-batchcode").value.trim() || null;
    const columns = builderColumns.filter((c) => c.name.trim());
    if (!id || !title || columns.length === 0) return toast("Заполните номер, название и хотя бы одну колонку");
    try {
      await api("/api/admin/journals", {
        method: "POST",
        body: JSON.stringify({ id, title, purpose, shopCode, shopGroup: shopLabel, shop: shopLabel, expectedFrequency, batchTypeCode, columns }),
      });
      toast("Журнал создан");
      renderAdminJournals();
    } catch (e) {
      toast(e.message);
    }
  }

  // ---------- COMPLIANCE DASHBOARD ----------
  async function renderAdminCompliance() {
    const wrap = document.getElementById("adminContent");
    wrap.innerHTML = `<div class="empty-state">Загрузка…</div>`;
    const data = await api("/api/dashboard/compliance?days=14");
    if (data.length === 0) {
      wrap.innerHTML = `<div class="empty-state">Нет журналов с ежедневной/посменной периодичностью. Задайте периодичность при создании/редактировании журнала.</div>`;
      return;
    }
    let html = `<p class="auth-hint">Последние 14 дней. Красная точка — день без ни одной записи.</p>`;
    data.forEach((j) => {
      html += `<div class="compliance-row">
        <div class="cr-title"><b>${escapeHtml(j.id)}</b> ${escapeHtml(titleCase(j.title))}<div class="elr">${escapeHtml(j.shop)}</div></div>
        <div class="cr-days">${j.days.map((d) => `<span class="day-dot ${d.filled ? "ok" : "bad"}" title="${d.date}"></span>`).join("")}</div>
        <div class="cr-stats">${j.missingCount > 0 ? `<span class="badge-bad">${j.missingCount} дней пропущено</span>` : `<span class="badge-ok">Всё заполнено</span>`}${j.notOkCount > 0 ? ` <span class="badge-warn">${j.notOkCount} с отклонением</span>` : ""}</div>
      </div>`;
    });
    wrap.innerHTML = html;
  }

  // ---------- BACKUPS ----------
  async function renderAdminBackups() {
    const wrap = document.getElementById("adminContent");
    const data = await api("/api/admin/backups");
    const list = data.files || data;
    let html = `<p class="auth-hint">Автокопия — при каждом запуске сервера и каждые 12 часов, с проверкой целостности. Хранение: все копии моложе 3 дней, дальше одна в сутки (до 30 дней), затем одна в неделю (до года) — место не кончается за первую же неделю.</p>`;
    html += `<div class="field"><label>Копировать бэкапы ещё и сюда (внешний диск / сетевая папка на этом ПК)</label><input type="text" id="mirrorPath" value="${escapeHtml(data.mirrorPath || "")}" placeholder="например, D:\\Бэкапы или /media/backup"><button class="secondary" id="btnSaveMirror" style="margin-top:6px;">Сохранить путь</button></div>`;
    html += `<button class="primary" id="btnMakeBackup" style="margin:14px 0;">Создать резервную копию сейчас</button>`;
    html += `<div class="admin-list">`;
    list.forEach((b) => {
      const sizeKb = Math.round(b.size / 1024);
      html += `<div class="emp-list-row"><div><div class="eln">${escapeHtml(b.name)}</div><div class="elr">${new Date(b.mtime).toLocaleString("ru-RU")} · ${sizeKb} КБ</div></div><div style="display:flex;gap:6px;align-items:center;"><a href="/api/admin/backups/${encodeURIComponent(b.name)}/download" class="dl-link">⇩ Скачать</a>${session.user.role === "superadmin" ? `<button class="danger" data-restore="${escapeHtml(b.name)}">Восстановить</button>` : ""}</div></div>`;
    });
    html += `</div>`;
    if (list.length === 0) html += `<div class="empty-state">Пока нет резервных копий</div>`;
    wrap.innerHTML = html;
    document.getElementById("btnMakeBackup").addEventListener("click", async () => {
      try { await api("/api/admin/backups/create", { method: "POST" }); toast("Резервная копия создана"); renderAdminBackups(); }
      catch (e) { toast(e.message); }
    });
    document.getElementById("btnSaveMirror").addEventListener("click", async () => {
      await api("/api/admin/backups/mirror", { method: "PUT", body: JSON.stringify({ path: document.getElementById("mirrorPath").value }) });
      toast("Путь сохранён");
    });
    wrap.querySelectorAll("[data-restore]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm(`Восстановить базу из «${b.dataset.restore}»?\n\nТекущая база будет сохранена отдельной копией. Сервер перезапустится, все сейчас выйдут из системы.`)) return;
      try { const r = await api(`/api/admin/backups/${encodeURIComponent(b.dataset.restore)}/restore`, { method: "POST" }); toast(r.message); }
      catch (e) { toast(e.message); }
    }));
  }

  // ---------- SENSORS (future hardware) ----------
  async function renderAdminSensors() {
    const wrap = document.getElementById("adminContent");
    const tokens = await api("/api/admin/sensor-tokens");
    const journals = await api("/api/admin/journals-all");
    let html = `<p class="auth-hint">Задел на будущее: когда появятся датчики температуры/влажности с контроллером, создайте здесь токен для каждого датчика и укажите, в какой журнал и в какие колонки писать показания. Контроллер должен присылать POST-запрос на адрес вида <code>http://[адрес-сервера]:3000/api/sensors/[токен]/reading</code> с телом <code>{"readings": {"temp": 4.2, "humidity": 55}}</code> — ключи слева придумывает тот, кто настраивает контроллер, справа сопоставляются с названиями колонок журнала.</p>`;
    html += `<button class="primary" id="btnNewSensor" style="margin-bottom:14px;">+ Новый токен датчика</button><div id="sensorForm"></div><div class="admin-list">`;
    tokens.forEach((t) => {
      html += `<div class="emp-list-row"><div><div class="eln">${escapeHtml(t.label || "без имени")} → ${escapeHtml(t.journal_id)}</div><div class="elr">токен: ${t.token.slice(0, 12)}… ${t.last_seen_at ? "· последние данные: " + new Date(t.last_seen_at).toLocaleString("ru-RU") : "· данных ещё не было"}</div></div><button class="entry-del" data-token="${t.token}">✕</button></div>`;
    });
    html += `</div>`;
    if (tokens.length === 0) html += `<div class="empty-state">Пока нет настроенных датчиков</div>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-token]").forEach((b) => b.addEventListener("click", async () => { await api(`/api/admin/sensor-tokens/${b.dataset.token}`, { method: "DELETE" }); renderAdminSensors(); }));
    document.getElementById("btnNewSensor").addEventListener("click", () => {
      document.getElementById("sensorForm").innerHTML = `<div class="section-card">
        <div class="field"><label>Название датчика</label><input type="text" id="sn-label" placeholder="например: Камера №1"></div>
        <div class="field"><label>Журнал-получатель</label><select id="sn-journal">${journals.map((j) => `<option value="${j.id}">${j.id} — ${escapeHtml(j.title)}</option>`).join("")}</select></div>
        <div class="field"><label>Сопоставление полей (JSON: ключ датчика → название колонки журнала)</label><textarea id="sn-mapping" placeholder='{"temp":"Температура утро, °C","humidity":"Относительная влажность, %"}'></textarea></div>
        <button class="primary" id="btnCreateSensor">Создать токен</button>
      </div>`;
      document.getElementById("btnCreateSensor").addEventListener("click", async () => {
        let mapping;
        try { mapping = JSON.parse(document.getElementById("sn-mapping").value); } catch (e) { return toast("Некорректный JSON сопоставления"); }
        const label = document.getElementById("sn-label").value.trim();
        const journalId = document.getElementById("sn-journal").value;
        const res = await api("/api/admin/sensor-tokens", { method: "POST", body: JSON.stringify({ label, journalId, fieldMapping: mapping }) });
        toast("Токен создан: " + res.token.slice(0, 16) + "…");
        renderAdminSensors();
      });
    });
  }

  async function renderAdminLog() {
    const wrap = document.getElementById("adminContent");
    const log = await api("/api/audit-log");
    let html = `<div class="entries-wrap"><table class="entries"><thead><tr><th>Время</th><th>Пользователь</th><th>Действие</th><th>Детали</th></tr></thead><tbody>`;
    log.forEach((l) => {
      const dt = new Date(l.ts);
      html += `<tr><td>${dt.toLocaleDateString("ru-RU")} ${dt.toLocaleTimeString("ru-RU")}</td><td>${escapeHtml(l.userName)} (${escapeHtml(l.role)})</td><td><b>${escapeHtml(l.action)}</b></td><td>${escapeHtml(l.details)}</td></tr>`;
    });
    html += `</tbody></table></div>`;
    if (log.length === 0) html = `<div class="empty-state">Пока нет действий</div>`;
    wrap.innerHTML = html;
  }

  async function renderAdminSettings() {
    const wrap = document.getElementById("adminContent");
    const settings = await api("/api/settings");
    const shops = await api("/api/shops");
    wrap.innerHTML = `
      <div class="field-check"><label><input type="checkbox" id="anonToggle" ${settings.anonymousAccessEnabled ? "checked" : ""}> Разрешить вход без пароля («Аноним») для цехов</label></div>
      <div class="field"><label>Цеха, где разрешён анонимный вход (если ни один не отмечен — разрешено во всех)</label>
        ${shops.map((s) => `<label style="display:block;margin-bottom:6px;"><input type="checkbox" class="anonShopCk" value="${s.code}" ${settings.anonymousShops.includes(s.code) ? "checked" : ""}> ${escapeHtml(s.name)}</label>`).join("")}
      </div>
      <button class="primary" id="btnSaveSettings">Сохранить настройки</button>`;
    document.getElementById("btnSaveSettings").addEventListener("click", async () => {
      const anonymousAccessEnabled = document.getElementById("anonToggle").checked;
      const anonymousShops = Array.from(document.querySelectorAll(".anonShopCk:checked")).map((c) => c.value);
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ anonymousAccessEnabled, anonymousShops }) });
      toast("Настройки сохранены");
    });
  }

  let refTab = "suppliers";
  async function renderAdminRef() {
    const wrap = document.getElementById("adminContent");
    const labels = { suppliers: "Поставщики", rawMaterials: "Сырьё и материалы", assortment: "Ассортимент", employees: "Сотрудники" };
    let html = `<div class="tabs">${Object.keys(labels).map((k) => `<button class="tab-btn ${refTab === k ? "active" : ""}" data-rt="${k}">${labels[k]}</button>`).join("")}</div><div id="refListWrap"></div>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-rt]").forEach((b) => b.addEventListener("click", () => { refTab = b.dataset.rt; renderAdminRef(); }));
    const listWrap = document.getElementById("refListWrap");
    const isEmployees = refTab === "employees";
    const list = isEmployees ? await api("/api/employees") : await api(`/api/reference/${refTab}`);
    let lh = `<div class="admin-list">`;
    list.forEach((item) => {
      lh += `<div class="emp-list-row"><div class="eln">${escapeHtml(item.name)}${item.role ? " · " + escapeHtml(item.role) : ""}</div><button class="entry-del" data-id="${item.id}">✕</button></div>`;
    });
    lh += `</div>`;
    lh += `<div class="add-emp-form">
      <input type="text" id="refNewName" placeholder="${isEmployees ? "ФИО сотрудника" : "Название"}">
      ${isEmployees ? `<input type="text" id="refNewRole" placeholder="Должность"><input type="text" id="refNewShop" placeholder="Цех">` : ""}
      <button class="primary" id="btnRefAdd">Добавить</button>
      <div style="margin-top:10px;font-size:11.5px;color:#8a8577;">Массовая загрузка (JSON-массив):</div>
      <textarea id="refJsonImport" placeholder='${isEmployees ? '[{"name":"Иванов И.И.","role":"Оператор","shop":"Цех соусов"}]' : '["Название 1","Название 2"]'}' style="min-height:70px;"></textarea>
      <button class="secondary" id="btnRefImport">Импортировать JSON</button>
    </div>`;
    listWrap.innerHTML = lh;

    listWrap.querySelectorAll(".entry-del").forEach((b) =>
      b.addEventListener("click", async () => {
        const endpoint = isEmployees ? `/api/employees/${b.dataset.id}` : `/api/reference/${refTab}/${b.dataset.id}`;
        await api(endpoint, { method: "DELETE" });
        renderAdminRef();
      })
    );
    document.getElementById("btnRefAdd").addEventListener("click", async () => {
      const name = document.getElementById("refNewName").value.trim();
      if (!name) return toast("Введите название");
      if (isEmployees) {
        const role = document.getElementById("refNewRole").value.trim();
        const shop = document.getElementById("refNewShop").value.trim();
        await api("/api/employees", { method: "POST", body: JSON.stringify({ name, role, shop }) });
      } else {
        await api(`/api/reference/${refTab}`, { method: "POST", body: JSON.stringify({ name }) });
      }
      toast("Добавлено");
      renderAdminRef();
    });
    document.getElementById("btnRefImport").addEventListener("click", async () => {
      let parsed;
      try {
        parsed = JSON.parse(document.getElementById("refJsonImport").value);
      } catch (e) {
        return toast("Некорректный JSON");
      }
      if (!Array.isArray(parsed)) return toast("Ожидается JSON-массив");
      try {
        if (isEmployees) {
          await api("/api/employees/import", { method: "POST", body: JSON.stringify({ employees: parsed }) });
        } else {
          await api(`/api/reference/${refTab}/import`, { method: "POST", body: JSON.stringify({ items: parsed }) });
        }
        toast("Импортировано");
        renderAdminRef();
      } catch (e) {
        toast(e.message);
      }
    });
  }

  function renderAdminMe() {
    const wrap = document.getElementById("adminContent");
    wrap.innerHTML = `
      <div class="field"><label>Новый логин (оставьте пустым, чтобы не менять)</label><input type="text" id="meLogin" placeholder="${escapeHtml(session.user.login)}"></div>
      <div class="field"><label>Новый пароль (оставьте пустым, чтобы не менять)</label><input type="password" id="mePass"></div>
      <button class="primary" id="btnMeSave">Сохранить</button>`;
    document.getElementById("btnMeSave").addEventListener("click", async () => {
      const login = document.getElementById("meLogin").value.trim();
      const password = document.getElementById("mePass").value;
      await api("/api/users/me/credentials", { method: "POST", body: JSON.stringify({ login: login || undefined, password: password || undefined }) });
      toast("Учётные данные обновлены");
      if (login) session.user.login = login;
      updateTopbar();
    });
  }

  // ---------- INIT ----------
  async function init() {
    const s = await fetch("/api/auth/session").then((r) => r.json());
    session = s;
    if (session.user) {
      updateTopbar();
      const hc = await api("/api/health-checkin/status");
      const m = /^#journal=(.+)$/.exec(location.hash);
      if (hc.needed) renderHealthCheck();
      else if (m) { history.replaceState(null, "", location.pathname); openJournal(decodeURIComponent(m[1]), "history"); }
      else renderOverview();
    } else {
      renderLogin();
    }
  }

  init();
})();
