// =====================================================================
// Part 3 of 3: DASHBOARD, PROJECTS, SETUP (departments and locations),
// ACCESS MANAGEMENT (levels) and AUDIT LOG.
// =====================================================================

const PROJECT_STATUSES = ["planned", "active", "completed", "cancelled"];
const LOCATION_LEVELS = ["province", "district", "community"];
const AUDIT_TABLES = ["training_sessions", "attendance_records", "session_files",
                      "projects", "departments", "locations", "staff_profiles"];


// =====================================================================
// 1. DASHBOARD (RPC: get_dashboard, get_training_sessions)
// =====================================================================

const dashFrom = byId("dashFrom");
const dashTo = byId("dashTo");
const dashDepartment = byId("dashDepartment");
const dashTiles = byId("dashTiles");
const dashRecent = byId("dashRecent");
const dashPendingBody = byId("dashPending");
const dashTabRecent = byId("dashTabRecent");
const dashTabPending = byId("dashTabPending");

let dashboardData = null;
let dashSessions = [];
let dashAnimate = true;          // animate the first drawing, not every redraw

const REDUCED_MOTION = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

lookupHooks.push(function() {
    fillDepartmentSelect(dashDepartment, "allDepartments");
});

[dashFrom, dashTo, dashDepartment].forEach(function(input) {
    input.addEventListener("change", function() {
        dashAnimate = true;
        loadDashboard();
    });
});

async function loadDashboard() {

    dashTiles.classList.add("loading");

    const [summary, sessions] = await Promise.all([
        supabaseClient.rpc("get_dashboard", {
            p_from: textOrNull(dashFrom.value),
            p_to: textOrNull(dashTo.value),
            p_department_id: numberOrNull(dashDepartment.value)
        }),
        supabaseClient.rpc("get_training_sessions")
    ]);

    dashTiles.classList.remove("loading");

    if (summary.error) {
        showError(pageMessage, summary.error);
        return;
    }

    dashboardData = summary.data;
    dashSessions = sessions.error ? [] : (sessions.data || []);
    drawDashboard();
    dashAnimate = false;
}

// ---------- Small helpers ----------

// A number that counts up from 0 (or appears at once without animation)
function countUp(element, target, format) {
    const show = format || function(n) { return String(Math.round(n)); };
    if (!dashAnimate || REDUCED_MOTION || !target) {
        element.textContent = show(target || 0);
        return;
    }
    const start = performance.now();
    const duration = 1100;
    function step(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        element.textContent = show(target * eased);
        if (p < 1) {
            requestAnimationFrame(step);
        }
    }
    requestAnimationFrame(step);
}

// Set a size after the first frame, so the CSS transition plays
function grow(element, property, value) {
    if (!dashAnimate || REDUCED_MOTION) {
        element.style[property] = value;
        return;
    }
    requestAnimationFrame(function() {
        requestAnimationFrame(function() {
            element.style[property] = value;
        });
    });
}

function firstName() {
    const name = (currentProfile && currentProfile.display_name) || "";
    return name.trim().split(/\s+/)[0] || "";
}

// ---------- Welcome ----------

function drawWelcome() {
    const name = firstName();
    byId("dashWelcome").textContent = name ? fill("welcomeBack", { name: name }) : t("welcome");
    try {
        byId("dashDate").textContent = new Date().toLocaleDateString(LANGUAGE_CODES[currentLanguage], {
            weekday: "long", day: "numeric", month: "long", year: "numeric"
        });
    } catch (e) {
        byId("dashDate").textContent = "";
    }

    // A small floating scene of 3D icons
    const art = byId("dashArt");
    if (!art.childElementCount) {
        [["calendar", "blue", 96, "a1"], ["people", "green", 72, "a2"],
         ["photo", "amber", 64, "a3"], ["chart", "navy", 60, "a4"], ["check", "teal", 46, "a5"]
        ].forEach(function(spec) {
            const icon = icon3d(spec[0], spec[1], spec[2]);
            icon.classList.add("float", spec[3]);
            art.appendChild(icon);
        });
    }
}

// ---------- Quick actions ----------

function quickAction(iconName, tone, labelKey, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "quick";
    button.appendChild(icon3d(iconName, tone, 54));
    button.appendChild(makeText("span", "quick-label", t(labelKey)));
    button.addEventListener("click", onClick);
    return button;
}

function goToActivityForm(tab) {
    showView("activities");
    (tab === "attendance" ? attendanceTab : sessionTab).click();
    const field = byId(tab === "attendance" ? "attendanceSession" : "sessionName");
    if (field && !field.closest("[hidden]")) {
        field.focus();
    }
}

function drawQuickActions() {
    const row = byId("dashQuick");
    row.innerHTML = "";
    if (can("write")) {
        row.appendChild(quickAction("plus", "blue", "qaNewActivity", function() { goToActivityForm("session"); }));
        row.appendChild(quickAction("people", "green", "qaAttendance", function() { goToActivityForm("attendance"); }));
        row.appendChild(quickAction("photo", "amber", "qaPhotos", function() { showView("activities"); }));
    } else {
        row.appendChild(quickAction("calendar", "blue", "qaActivities", function() { showView("activities"); }));
    }
    if (can("projects")) {
        row.appendChild(quickAction("folder", "navy", "qaProject", function() {
            showView("projects");
            const field = byId("projectName");
            if (field) {
                field.focus();
            }
        }));
    } else {
        row.appendChild(quickAction("folder", "navy", "qaProjects", function() { showView("projects"); }));
    }
    if (can("verify")) {
        row.appendChild(quickAction("clock", "teal", "qaReview", function() {
            showDashTab("pending");
            dashTabPending.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "center" });
        }));
    }
    if (can("audit")) {
        row.appendChild(quickAction("file", "rose", "qaAudit", function() { showView("audit"); }));
    }
}

// ---------- Overview figures ----------

function statCard(iconName, tone, label, value, format, note, chip, chipTone) {
    const card = document.createElement("div");
    card.className = "stat";
    card.appendChild(icon3d(iconName, tone, 52));
    const body = document.createElement("div");
    body.className = "stat-body";
    body.appendChild(makeText("p", "stat-label", label));
    const number = makeText("p", "stat-value", "0");
    body.appendChild(number);
    if (note) {
        body.appendChild(makeText("p", "stat-note", note));
    }
    if (chip) {
        body.appendChild(makeText("span", "chip chip-" + (chipTone || "ok"), chip));
    }
    card.appendChild(body);
    countUp(number, value, format);
    return card;
}

// ---------- Charts ----------

// Horizontal bars: rows = [{ label, n, tone }]
function drawBars(container, rows, emptyKey) {
    container.innerHTML = "";
    if (rows.length === 0) {
        container.appendChild(emptyText(emptyKey || "noData"));
        return;
    }
    const max = Math.max.apply(null, rows.map(function(r) { return r.n; })) || 1;
    rows.forEach(function(row) {
        const line = document.createElement("div");
        line.className = "bar-row";
        line.appendChild(makeText("span", "bar-label", row.label));
        const track = document.createElement("span");
        track.className = "bar-track";
        const fillBar = document.createElement("span");
        fillBar.className = "bar-fill" + (row.tone ? " wf-" + row.tone : "");
        track.appendChild(fillBar);
        line.appendChild(track);
        line.appendChild(makeText("span", "bar-value", String(row.n)));
        container.appendChild(line);
        grow(fillBar, "width", Math.max(2, Math.round(100 * row.n / max)) + "%");
    });
}

const DONUT_COLOURS = { planned: "#9aa7b8", submitted: "#d89a2b", verified: "#2f6fb3", approved: "#2f8a5f" };

function drawDonut(container, status, total) {
    container.innerHTML = "";
    if (!total) {
        container.appendChild(emptyText("noData"));
        return;
    }
    const r = 46;
    const length = 2 * Math.PI * r;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 120 120");
    svg.setAttribute("class", "donut");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("dashByStatus"));

    const base = document.createElementNS(ns, "circle");
    base.setAttribute("cx", 60); base.setAttribute("cy", 60); base.setAttribute("r", r);
    base.setAttribute("class", "donut-base");
    svg.appendChild(base);

    let offset = 0;
    WORKFLOW.forEach(function(k) {
        const n = status[k] || 0;
        if (!n) {
            return;
        }
        const part = length * n / total;
        const arc = document.createElementNS(ns, "circle");
        arc.setAttribute("cx", 60); arc.setAttribute("cy", 60); arc.setAttribute("r", r);
        arc.setAttribute("class", "donut-arc");
        arc.setAttribute("stroke", DONUT_COLOURS[k]);
        arc.setAttribute("stroke-dashoffset", String(-offset));
        arc.style.strokeDasharray = "0 " + length;
        svg.appendChild(arc);
        grow(arc, "strokeDasharray", Math.max(0, part - 1.5) + " " + length);
        offset += part;
    });

    const centre = document.createElement("div");
    centre.className = "donut-centre";
    const big = makeText("strong", "", "0");
    centre.appendChild(big);
    centre.appendChild(makeText("span", "", t("tileActivities")));
    countUp(big, total);

    const chart = document.createElement("div");
    chart.className = "donut-wrap";
    chart.appendChild(svg);
    chart.appendChild(centre);
    container.appendChild(chart);

    const legend = document.createElement("ul");
    legend.className = "donut-legend";
    WORKFLOW.forEach(function(k) {
        const li = document.createElement("li");
        const dot = makeText("span", "dot", "");
        dot.style.backgroundColor = DONUT_COLOURS[k];
        li.appendChild(dot);
        li.appendChild(makeText("span", "", t("wf_" + k)));
        li.appendChild(makeText("strong", "", String(status[k] || 0)));
        legend.appendChild(li);
    });
    container.appendChild(legend);
}

function drawMonths(d) {
    const months = byId("dashByMonth");
    months.innerHTML = "";
    if (d.by_month.length === 0) {
        months.appendChild(emptyText("noData"));
        return;
    }
    const max = Math.max.apply(null, d.by_month.map(function(m) { return m.n; })) || 1;
    d.by_month.slice(-12).forEach(function(m, i) {
        const col = document.createElement("div");
        col.className = "month-col";
        col.appendChild(makeText("span", "month-value", String(m.n)));
        const bar = document.createElement("span");
        bar.className = "month-bar";
        bar.style.transitionDelay = (i * 60) + "ms";
        col.appendChild(bar);
        col.appendChild(makeText("span", "month-label", m.month.slice(2)));
        months.appendChild(col);
        grow(bar, "height", Math.max(6, Math.round(150 * m.n / max)) + "px");
    });
}

// ---------- Activities table (recent / waiting) ----------

function activityRow(a) {
    const row = document.createElement("tr");
    row.tabIndex = 0;
    const kind = TYPE_ICON[a.activity_type] || TYPE_ICON.other;

    const nameCell = document.createElement("td");
    const nameBox = document.createElement("div");
    nameBox.className = "row-name";
    nameBox.appendChild(icon3d(kind[0], kind[1], 38));
    const text = document.createElement("div");
    text.appendChild(makeText("strong", "", a.session_name || a.name));
    if (a.activity_type) {
        text.appendChild(makeText("span", "", t("type_" + a.activity_type)));
    }
    nameBox.appendChild(text);
    nameCell.appendChild(nameBox);
    row.appendChild(nameCell);

    row.appendChild(makeText("td", "row-date", a.session_date || a.date));
    row.appendChild(makeText("td", "hide-sm", departmentName(a, "department_") || "—"));
    const statusCell = document.createElement("td");
    statusCell.appendChild(statusBadge(a.workflow_status || a.status));
    row.appendChild(statusCell);

    function open() {
        openActivity(a.id);
    }
    row.addEventListener("click", open);
    row.addEventListener("keydown", function(event) {
        if (event.key === "Enter") {
            open();
        }
    });
    return row;
}

function emptyRow(key) {
    const row = document.createElement("tr");
    const cell = makeText("td", "empty-cell", t(key));
    cell.colSpan = 4;
    row.appendChild(cell);
    return row;
}

function drawActivityTables(d) {
    const from = dashFrom.value;
    const to = dashTo.value;
    const dept = numberOrNull(dashDepartment.value);
    const recent = dashSessions.filter(function(s) {
        return (!from || s.session_date >= from) && (!to || s.session_date <= to) &&
               (!dept || s.department_id === dept);
    }).slice(0, 6);

    dashRecent.innerHTML = "";
    recent.forEach(function(s) { dashRecent.appendChild(activityRow(s)); });
    if (!recent.length) {
        dashRecent.appendChild(emptyRow("noData"));
    }

    // Waiting for verification or approval: use the full rows when we have them
    dashPendingBody.innerHTML = "";
    d.pending.forEach(function(p) {
        const full = dashSessions.find(function(s) { return s.id === p.id; });
        dashPendingBody.appendChild(activityRow(full || p));
    });
    if (!d.pending.length) {
        dashPendingBody.appendChild(emptyRow("noPending"));
    }
    byId("dashPendingCount").textContent = d.pending.length ? String(d.pending.length) : "";
}

function showDashTab(which) {
    const pending = which === "pending";
    dashTabRecent.classList.toggle("active", !pending);
    dashTabPending.classList.toggle("active", pending);
    dashTabRecent.setAttribute("aria-selected", String(!pending));
    dashTabPending.setAttribute("aria-selected", String(pending));
    dashRecent.hidden = pending;
    dashPendingBody.hidden = !pending;
}

dashTabRecent.addEventListener("click", function() { showDashTab("recent"); });
dashTabPending.addEventListener("click", function() { showDashTab("pending"); });
byId("dashSeeAll").addEventListener("click", function() { showView("activities"); });

// ---------- Everything together ----------

function drawDashboard() {

    drawWelcome();
    drawQuickActions();

    const d = dashboardData;
    if (!d) {
        return;
    }

    const status = d.by_status || {};
    const present = Number(d.present);
    const total = present + Number(d.absent);
    const projects = d.projects || {};
    const activities = Number(d.activities) || 0;
    const waiting = (status.submitted || 0) + (status.verified || 0);
    const approvedShare = activities ? Math.round(100 * (status.approved || 0) / activities) : 0;
    const rate = total ? Math.round(100 * present / total) : 0;

    dashTiles.innerHTML = "";
    dashTiles.appendChild(statCard("calendar", "blue", t("tileActivities"), activities, null,
        fill("tileApprovedNote", { n: status.approved || 0 }),
        activities ? fill("approvedChip", { n: approvedShare }) : "", "ok"));
    dashTiles.appendChild(statCard("clock", "amber", t("tileWaiting"), waiting, null,
        fill("tileWaitingNote", { s: status.submitted || 0, v: status.verified || 0 }),
        waiting ? t("needsAction") : "", "warn"));
    dashTiles.appendChild(statCard("people", "green", t("tileParticipants"), Number(d.participants), null,
        fill("tileAttendanceNote", { p: present, t: total })));
    dashTiles.appendChild(statCard("target", "teal", t("tileRate"), rate,
        function(n) { return total ? Math.round(n) + "%" : "—"; },
        d.planned_participants ? fill("tilePlannedNote", { n: d.planned_participants }) : ""));
    dashTiles.appendChild(statCard("coins", "navy", t("tileProjects"), Number(projects.active || 0), null,
        formatMoney(d.active_budget)));
    dashTiles.appendChild(statCard("photo", "rose", t("tileFiles"), Number(d.files), null, ""));

    drawMonths(d);
    drawDonut(byId("dashByStatus"), status, activities);

    drawBars(byId("dashByDepartment"), d.by_department.map(function(row) {
        return { label: row.name_pt ? departmentName(row) : t("noDepartment"), n: row.n };
    }));
    drawBars(byId("dashByProvince"), d.by_province.map(function(row) {
        return { label: row.name || t("noProvince"), n: row.n };
    }));
    drawBars(byId("dashByType"), d.by_type.map(function(row) {
        return { label: t("type_" + row.key), n: row.n };
    }));

    drawActivityTables(d);
}

viewLoaders.dashboard = function() {
    dashAnimate = true;
    showDashTab("recent");
    loadDashboard();
};
languageHooks.push(drawDashboard);


// =====================================================================
// 2. PROJECTS (RPC: get_projects, save_project)
// =====================================================================

const projectForm = byId("projectForm");
const projectFormTitle = byId("projectFormTitle");
const projectNoRights = byId("projectNoRights");
const projectName = byId("projectName");
const projectCode = byId("projectCode");
const projectStatus = byId("projectStatus");
const projectDepartment = byId("projectDepartment");
const projectLocation = byId("projectLocation");
const projectStart = byId("projectStart");
const projectEnd = byId("projectEnd");
const projectBudget = byId("projectBudget");
const projectResponsible = byId("projectResponsible");
const projectDescription = byId("projectDescription");
const projectSubmit = byId("projectSubmit");
const projectCancel = byId("projectCancel");
const projectMessage = byId("projectMessage");
const projectSearch = byId("projectSearch");
const projectFilterStatus = byId("projectFilterStatus");
const projectList = byId("projectList");

let editingProjectId = null;

lookupHooks.push(function() {
    fillSelect(projectStatus, PROJECT_STATUSES, {
        value: function(k) { return k; },
        label: function(k) { return t("pstatus_" + k); }
    });
    fillSelect(projectFilterStatus, PROJECT_STATUSES, {
        empty: t("all"),
        value: function(k) { return k; },
        label: function(k) { return t("pstatus_" + k); }
    });
    fillDepartmentSelect(projectDepartment);
    fillLocationSelect(projectLocation);
    fillSelect(projectResponsible, lookups.staff, {
        empty: t("noneChosen"),
        value: function(s) { return s.id; },
        label: function(s) { return s.display_name; }
    });
    drawProjects();
});

[projectSearch, projectFilterStatus].forEach(function(input) {
    input.addEventListener("input", drawProjects);
});

function updateProjectFormText() {
    const editing = editingProjectId !== null;
    projectFormTitle.textContent = editing ? t("projectEditTitle") : t("projectAddTitle");
    projectSubmit.textContent = editing ? t("update") : t("save");
    projectCancel.hidden = !editing;
}

function drawProjects() {

    const allowed = can("projects");
    projectForm.hidden = !allowed;
    projectNoRights.hidden = allowed;
    updateProjectFormText();

    projectList.innerHTML = "";

    const search = projectSearch.value.trim().toLowerCase();
    const shown = lookups.projects.filter(function(p) {
        if (projectFilterStatus.value && p.status !== projectFilterStatus.value) {
            return false;
        }
        if (search) {
            const text = [p.code, p.name, p.description, p.location_path,
                          departmentName(p, "department_")].join(" ").toLowerCase();
            return text.indexOf(search) !== -1;
        }
        return true;
    });

    if (shown.length === 0) {
        projectList.appendChild(emptyText("noProjects"));
    }

    shown.forEach(function(p) {

        const item = document.createElement("div");
        item.className = "item";

        const main = document.createElement("div");
        main.className = "item-main";

        const title = makeText("p", "item-title", (p.code ? p.code + " · " : "") + p.name);
        title.appendChild(makeText("span", "wf-badge ps-" + p.status, t("pstatus_" + p.status)));
        main.appendChild(title);

        const dates = [p.start_date, p.end_date].filter(Boolean).join(" → ");
        main.appendChild(makeText("p", "item-sub",
            [departmentName(p, "department_"), p.location_path, dates].filter(Boolean).join(" · ")));

        main.appendChild(makeText("p", "item-sub",
            [p.budget !== null ? t("budget") + ": " + formatMoney(p.budget) : "",
             p.responsible_name ? t("responsible") + ": " + p.responsible_name : "",
             fill("projectActivities", { n: p.activity_count, a: p.approved_count })]
                .filter(Boolean).join(" · ")));

        if (p.description) {
            main.appendChild(makeText("p", "item-desc", p.description));
        }
        main.appendChild(makeText("p", "item-meta", editedText(p.last_edited_by, p.last_edited_at)));

        const actions = document.createElement("div");
        actions.className = "item-actions";
        if (can("projects")) {
            actions.appendChild(makeButton(t("edit"), function() { startEditProject(p); }));
        }

        item.appendChild(main);
        item.appendChild(actions);
        projectList.appendChild(item);
    });
}

function startEditProject(p) {
    editingProjectId = p.id;
    projectName.value = p.name;
    projectCode.value = p.code || "";
    projectStatus.value = p.status;
    projectDepartment.value = p.department_id || "";
    projectLocation.value = p.location_id || "";
    projectStart.value = p.start_date || "";
    projectEnd.value = p.end_date || "";
    projectBudget.value = p.budget === null ? "" : p.budget;
    projectResponsible.value = p.responsible_id || "";
    projectDescription.value = p.description || "";
    updateProjectFormText();
    projectMessage.textContent = "";
    projectForm.scrollIntoView({ behavior: "smooth", block: "start" });
    projectName.focus();
}

function stopEditProject() {
    editingProjectId = null;
    projectForm.reset();
    updateProjectFormText();
}

projectCancel.addEventListener("click", function() {
    stopEditProject();
    projectMessage.textContent = "";
});

projectForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const { error } = await supabaseClient.rpc("save_project", {
        p_id: editingProjectId,
        p_code: projectCode.value,
        p_name: projectName.value,
        p_department_id: numberOrNull(projectDepartment.value),
        p_location_id: numberOrNull(projectLocation.value),
        p_start_date: textOrNull(projectStart.value),
        p_end_date: textOrNull(projectEnd.value),
        p_budget: numberOrNull(projectBudget.value),
        p_status: projectStatus.value,
        p_responsible_id: textOrNull(projectResponsible.value),
        p_description: projectDescription.value
    });

    if (error) {
        showError(projectMessage, error);
        return;
    }

    const wasEditing = editingProjectId !== null;
    stopEditProject();
    await loadLookups();
    showMessage(projectMessage, wasEditing ? t("updated") : t("saved"), "success");
});

viewLoaders.projects = loadLookups;
languageHooks.push(drawProjects);


// =====================================================================
// 3. SETUP: departments and locations (IM team, administrators)
// =====================================================================

const departmentForm = byId("departmentForm");
const departmentFormTitle = byId("departmentFormTitle");
const deptCode = byId("deptCode");
const deptActive = byId("deptActive");
const deptNamePt = byId("deptNamePt");
const deptNameEn = byId("deptNameEn");
const deptNameZh = byId("deptNameZh");
const deptSubmit = byId("deptSubmit");
const deptCancel = byId("deptCancel");
const deptMessage = byId("deptMessage");
const departmentList = byId("departmentList");

const locationForm = byId("locationForm");
const locationFormTitle = byId("locationFormTitle");
const locName = byId("locName");
const locLevel = byId("locLevel");
const locActive = byId("locActive");
const locParent = byId("locParent");
const locSubmit = byId("locSubmit");
const locCancel = byId("locCancel");
const locMessage = byId("locMessage");
const locationList = byId("locationList");

let editingDepartmentId = null;
let editingLocationId = null;

function updateSetupFormText() {
    departmentFormTitle.textContent = editingDepartmentId ? t("deptEditTitle") : t("deptAddTitle");
    deptSubmit.textContent = editingDepartmentId ? t("update") : t("save");
    deptCancel.hidden = !editingDepartmentId;
    locationFormTitle.textContent = editingLocationId ? t("locEditTitle") : t("locAddTitle");
    locSubmit.textContent = editingLocationId ? t("update") : t("save");
    locCancel.hidden = !editingLocationId;
}

// The "belongs to" list shows only possible parents for the chosen level
function fillParentSelect() {
    const parentLevel = { district: "province", community: "district" }[locLevel.value];
    fillSelect(locParent, parentLevel ? lookups.locations.filter(function(l) {
        return l.level === parentLevel && l.id !== editingLocationId;
    }) : [], {
        empty: parentLevel ? t("chooseParent") : t("noParent"),
        value: function(l) { return l.id; },
        label: function(l) { return l.path; }
    });
    locParent.disabled = !parentLevel;
    locParent.required = !!parentLevel;
}

locLevel.addEventListener("change", fillParentSelect);

function drawSetup() {

    fillSelect(locLevel, LOCATION_LEVELS, {
        value: function(k) { return k; },
        label: function(k) { return t("level_" + k); }
    });
    fillParentSelect();
    updateSetupFormText();

    departmentList.innerHTML = "";
    lookups.departments.forEach(function(d) {
        const item = document.createElement("div");
        item.className = "item compact" + (d.active ? "" : " inactive");
        const main = document.createElement("div");
        main.className = "item-main";
        main.appendChild(makeText("p", "item-title", (d.code ? d.code + " · " : "") + departmentName(d)));
        main.appendChild(makeText("p", "item-sub",
            [d.name_pt, d.name_en, d.name_zh].filter(Boolean).join(" / ") +
            " · " + fill("activitiesCount", { n: d.activity_count }) +
            (d.active ? "" : " · " + t("inactive"))));
        item.appendChild(main);
        const actions = document.createElement("div");
        actions.className = "item-actions";
        actions.appendChild(makeButton(t("edit"), function() {
            editingDepartmentId = d.id;
            deptCode.value = d.code || "";
            deptActive.checked = d.active;
            deptNamePt.value = d.name_pt || "";
            deptNameEn.value = d.name_en || "";
            deptNameZh.value = d.name_zh || "";
            updateSetupFormText();
            departmentForm.scrollIntoView({ behavior: "smooth", block: "start" });
        }));
        item.appendChild(actions);
        departmentList.appendChild(item);
    });

    locationList.innerHTML = "";
    lookups.locations.forEach(function(l) {
        const item = document.createElement("div");
        item.className = "item compact level-" + l.level + (l.active ? "" : " inactive");
        const main = document.createElement("div");
        main.className = "item-main";
        main.appendChild(makeText("p", "item-title", l.name));
        main.appendChild(makeText("p", "item-sub",
            t("level_" + l.level) + (l.parent_id ? " · " + l.path : "") +
            (l.active ? "" : " · " + t("inactive"))));
        item.appendChild(main);
        const actions = document.createElement("div");
        actions.className = "item-actions";
        actions.appendChild(makeButton(t("edit"), function() {
            editingLocationId = l.id;
            locName.value = l.name;
            locLevel.value = l.level;
            locActive.checked = l.active;
            fillParentSelect();
            locParent.value = l.parent_id || "";
            updateSetupFormText();
            locationForm.scrollIntoView({ behavior: "smooth", block: "start" });
        }));
        item.appendChild(actions);
        locationList.appendChild(item);
    });
}

deptCancel.addEventListener("click", function() {
    editingDepartmentId = null;
    departmentForm.reset();
    updateSetupFormText();
});

locCancel.addEventListener("click", function() {
    editingLocationId = null;
    locationForm.reset();
    fillParentSelect();
    updateSetupFormText();
});

departmentForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    const { error } = await supabaseClient.rpc("save_department", {
        p_id: editingDepartmentId,
        p_code: deptCode.value,
        p_name_pt: deptNamePt.value,
        p_name_en: deptNameEn.value,
        p_name_zh: deptNameZh.value,
        p_active: deptActive.checked
    });
    if (error) {
        showError(deptMessage, error);
        return;
    }
    const wasEditing = editingDepartmentId !== null;
    editingDepartmentId = null;
    departmentForm.reset();
    await loadLookups();
    showMessage(deptMessage, wasEditing ? t("updated") : t("saved"), "success");
});

locationForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    const level = locLevel.value;
    const { error } = await supabaseClient.rpc("save_location", {
        p_id: editingLocationId,
        p_name: locName.value,
        p_level: level,
        p_parent_id: numberOrNull(locParent.value),
        p_active: locActive.checked
    });
    if (error) {
        showError(locMessage, error);
        return;
    }
    const wasEditing = editingLocationId !== null;
    editingLocationId = null;
    locationForm.reset();
    locLevel.value = level;          // keep the level, to add several in a row
    await loadLookups();
    showMessage(locMessage, wasEditing ? t("updated") : t("saved"), "success");
});

lookupHooks.push(drawSetup);
viewLoaders.setup = loadLookups;


// =====================================================================
// 4. ACCESS MANAGEMENT (administrators only)
//    Give each person an access level, a department, and see who
//    changed what. The database checks every rule again.
//    (RPC: get_access_admin, set_access_level, get_access_history)
// =====================================================================

const staffList = byId("staffList");
const staffMessage = byId("staffMessage");
const roleHelp = byId("roleHelp");
const accessSearch = byId("accessSearch");
const accessHistory = byId("accessHistory");

let staffRows = [];
let historyRows = [];

// What each level may do (the same lists as ims_roles in the database)
const LEVEL_RIGHTS = {
    viewer:        ["rightView"],
    operator:      ["rightView", "rightRecord"],
    manager:       ["rightView", "rightRecord", "rightReview", "rightProjects"],
    administrator: ["rightView", "rightRecord", "rightReview", "rightProjects", "rightAdmin"]
};

async function loadStaff() {
    const [people, history] = await Promise.all([
        supabaseClient.rpc("get_access_admin"),
        supabaseClient.rpc("get_access_history", { p_limit: 50 })
    ]);
    if (people.error) {
        showError(staffMessage, people.error);
        return;
    }
    staffRows = people.data || [];
    historyRows = history.error ? [] : (history.data || []);
    drawStaff();
}

function levelName(code) {
    return code ? t("level_" + code) : t("levelNone");
}

function drawLevelHelp() {
    roleHelp.innerHTML = "";
    const table = document.createElement("table");
    table.className = "rights-table";
    const head = document.createElement("tr");
    head.appendChild(makeText("th", "", ""));
    ACCESS_LEVELS.forEach(function(level) {
        head.appendChild(makeText("th", "", t("level_" + level)));
    });
    table.appendChild(head);
    ["rightView", "rightRecord", "rightReview", "rightProjects", "rightAdmin"].forEach(function(right) {
        const row = document.createElement("tr");
        row.appendChild(makeText("th", "", t(right)));
        ACCESS_LEVELS.forEach(function(level) {
            const yes = LEVEL_RIGHTS[level].indexOf(right) !== -1;
            const cell = makeText("td", yes ? "yes" : "no", yes ? "✓" : "—");
            cell.setAttribute("aria-label", yes ? t("yes") : t("no"));
            row.appendChild(cell);
        });
        table.appendChild(row);
    });
    roleHelp.appendChild(table);
}

function drawHistory() {
    accessHistory.innerHTML = "";
    if (!historyRows.length) {
        accessHistory.appendChild(makeText("p", "hint", t("accessHistoryEmpty")));
        return;
    }
    historyRows.forEach(function(h) {
        const item = document.createElement("div");
        item.className = "item";
        const main = document.createElement("div");
        main.className = "item-main";
        main.appendChild(makeText("p", "item-title",
            (h.target || "?") + ": " + levelName(h.old_level) + " → " + levelName(h.new_level)));
        main.appendChild(makeText("p", "item-sub",
            t("event_" + h.event) + (h.reason && h.reason !== "-" ? " · " + h.reason : "")));
        main.appendChild(makeText("p", "item-meta",
            fill("changedBy", { name: h.actor || "?", time: formatTime(h.at) })));
        item.appendChild(main);
        accessHistory.appendChild(item);
    });
}

function drawStaff() {

    staffList.innerHTML = "";
    drawLevelHelp();
    drawHistory();

    const search = (accessSearch.value || "").trim().toLowerCase();

    staffRows.forEach(function(s) {

        const name = s.display_name || s.email;
        if (search && (name + " " + s.email).toLowerCase().indexOf(search) === -1) {
            return;
        }

        const item = document.createElement("div");
        item.className = "item staff-row" + (s.access_level ? "" : " waiting");

        const main = document.createElement("div");
        main.className = "item-main";
        const title = makeText("p", "item-title", name);
        if (!s.access_level) {
            title.appendChild(makeText("span", "wf-badge wf-submitted", t("waitingApproval")));
        }
        if (s.is_owner) {
            title.appendChild(makeText("span", "wf-badge wf-approved", t("ownerBadge")));
        }
        if (s.is_portal_owner) {
            title.appendChild(makeText("span", "wf-badge wf-verified", t("portalOwnerBadge")));
        }
        if (s.is_me) {
            title.appendChild(makeText("span", "wf-badge wf-planned", t("meBadge")));
        }
        main.appendChild(title);
        main.appendChild(makeText("p", "item-sub", s.email + " · " + formatTime(s.created_at)));
        if (s.last_changed_at) {
            main.appendChild(makeText("p", "item-meta",
                fill("changedBy", { name: s.last_changed_by || "?", time: formatTime(s.last_changed_at) })));
        }
        item.appendChild(main);

        const controls = document.createElement("div");
        controls.className = "staff-controls";

        // Level: no access, viewer, operator, manager, administrator
        const levelSelect = document.createElement("select");
        fillSelect(levelSelect, [""].concat(ACCESS_LEVELS), {
            value: function(k) { return k; },
            label: function(k) { return levelName(k); }
        });
        levelSelect.value = s.access_level || "";
        levelSelect.setAttribute("aria-label", t("levelLabel"));
        // You cannot change your own level; the System Owner and the
        // Portal Owner always stay administrator
        levelSelect.disabled = s.is_me || s.is_owner || s.is_portal_owner;
        controls.appendChild(levelSelect);

        const deptSelect = document.createElement("select");
        fillDepartmentSelect(deptSelect);
        deptSelect.value = s.department_id || "";
        deptSelect.setAttribute("aria-label", t("department"));
        controls.appendChild(deptSelect);

        // A reason is needed when an existing level changes
        const reason = document.createElement("input");
        reason.type = "text";
        reason.className = "reason";
        reason.maxLength = 300;
        reason.placeholder = t("reasonPlaceholder");
        reason.setAttribute("aria-label", t("reasonPlaceholder"));
        reason.hidden = true;
        levelSelect.addEventListener("change", function() {
            reason.hidden = !s.access_level || levelSelect.value === s.access_level;
            if (!reason.hidden) {
                reason.focus();
            }
        });
        controls.appendChild(reason);

        controls.appendChild(makeButton(t("save"), async function() {
            const newLevel = levelSelect.value || null;
            if (s.access_level && newLevel !== s.access_level && !reason.value.trim()) {
                showMessage(staffMessage, t("reasonNeeded"), "error");
                reason.focus();
                return;
            }
            if (s.access_level && !newLevel && !window.confirm(fill("confirmRemove", { name: name }))) {
                return;
            }
            const { error } = await supabaseClient.rpc("set_access_level", {
                p_id: s.id,
                p_level: newLevel,
                p_department_id: numberOrNull(deptSelect.value),
                p_reason: reason.value.trim() || null
            });
            if (error) {
                showError(staffMessage, error);
                return;
            }
            await loadStaff();
            await loadLookups();
            showMessage(staffMessage, fill("staffSaved", { name: name }), "success");
        }, "strong"));

        item.appendChild(controls);
        staffList.appendChild(item);
    });
}

accessSearch.addEventListener("input", function() {
    if (staffRows.length) {
        drawStaff();
    }
});

viewLoaders.staff = loadStaff;
languageHooks.push(function() {
    if (staffRows.length) {
        drawStaff();
    }
});


// =====================================================================
// 5. AUDIT LOG (RPC: get_audit_log) — leadership, IM team, admins
// =====================================================================

const auditTable = byId("auditTable");
const auditList = byId("auditList");
const auditMessage = byId("auditMessage");

let auditRows = [];

lookupHooks.push(function() {
    fillSelect(auditTable, AUDIT_TABLES, {
        empty: t("all"),
        value: function(k) { return k; },
        label: function(k) { return t("tbl_" + k); }
    });
});

auditTable.addEventListener("change", loadAudit);

async function loadAudit() {
    const { data, error } = await supabaseClient.rpc("get_audit_log", {
        p_table: textOrNull(auditTable.value),
        p_record_id: null,
        p_limit: 300
    });
    if (error) {
        showError(auditMessage, error);
        return;
    }
    auditRows = data;
    drawAudit();
}

function shortValue(value) {
    if (value === null || value === undefined) {
        return "—";
    }
    const text = typeof value === "object" ? JSON.stringify(value) : String(value);
    return text.length > 60 ? text.slice(0, 57) + "…" : text;
}

function drawAudit() {

    auditList.innerHTML = "";

    if (auditRows.length === 0) {
        auditList.appendChild(emptyText("noData"));
    }

    auditRows.forEach(function(row) {
        const item = document.createElement("div");
        item.className = "item compact audit-" + row.action;

        const main = document.createElement("div");
        main.className = "item-main";
        main.appendChild(makeText("p", "item-title",
            t("act_" + row.action) + " · " + t("tbl_" + row.table_name) +
            (row.label ? " · " + row.label : "")));
        main.appendChild(makeText("p", "item-sub",
            formatTime(row.at) + " · " + row.user_name + " · #" + row.record_id));

        if (row.changes) {
            const list = document.createElement("ul");
            list.className = "changes";
            Object.keys(row.changes).forEach(function(key) {
                const c = row.changes[key];
                list.appendChild(makeText("li", "",
                    key + ": " + shortValue(c.old) + " → " + shortValue(c.new)));
            });
            main.appendChild(list);
        }

        item.appendChild(main);
        auditList.appendChild(item);
    });
}

viewLoaders.audit = loadAudit;
languageHooks.push(function() {
    if (auditRows.length) {
        drawAudit();
    }
});


// ---------- Forget everything on sign-out ----------
signOutHooks.push(function() {
    dashboardData = null;
    dashSessions = [];
    byId("dashArt").innerHTML = "";
    staffRows = [];
    historyRows = [];
    auditRows = [];
    lookups.departments = [];
    lookups.locations = [];
    lookups.projects = [];
    lookups.staff = [];
});


// ---------- Start ----------
setLanguage(startingLanguage());
