// =====================================================================
// IMS Assistant — the chatbot's server part (Supabase Edge Function).
//
//  * Two kinds of login are accepted:
//      - the IMS website's own login: every lookup uses THE PERSON'S OWN
//        token, through the same database functions the website uses;
//      - a TCMS Portal login: the session is checked against the Portal
//        exactly like Fernando's gateway "portal-bridge" does, and every
//        lookup goes through his ims_portal_dispatch with the person's
//        IMS role (chats through ims_chat_portal).
//    Either way the assistant never sees or does more than that person's
//    access level allows.
//  * The AI (Google Gemini) never receives participant names: the tools
//    below only pass counts, activities, places, dates and staff names.
//  * The AI can only PROPOSE submit / verify / approve. The action runs
//    only after the person clicks Confirm, again with their own login.
//  * The Gemini key is read from the secret GEMINI_API_KEY; it never
//    leaves the server.
// =====================================================================

export type Env = {
    url: string;            // SUPABASE_URL
    anon: string;           // SUPABASE_ANON_KEY
    serviceKey: string;     // SUPABASE_SERVICE_ROLE_KEY (only for Portal users, after checking them)
    geminiKey: string;      // GEMINI_API_KEY
    model?: string;         // GEMINI_MODEL (optional)
    portalUrl: string;      // TCMS Portal project
    portalKey: string;      // TCMS Portal publishable key (public)
    origins: string[];
};

type Fetch = typeof fetch;

// Fast model first (tested 16 Dec 2026: about 1–3 s per step); the others only if Google retires it
const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"];
let workingModel: string | null = null;

class HttpError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

// ---------------------------------------------------------------------
// Database calls
// ---------------------------------------------------------------------
async function rpcAt(f: Fetch, base: string, apikey: string, bearer: string, name: string, args: Record<string, unknown> = {}) {
    const res = await f(`${base}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
            apikey,
            Authorization: `Bearer ${bearer}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
    });
    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
        const message = (data && data.message) || String(text).slice(0, 300);
        if (res.status === 401) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in again");
        if (/DAILY_LIMIT/.test(message)) throw new HttpError(429, "DAILY_LIMIT", message.replace("DAILY_LIMIT: ", ""));
        if (/not approved/i.test(message)) throw new HttpError(403, "ACCESS_PENDING", "Your account is waiting for access");
        throw new HttpError(res.status === 404 ? 404 : 400, "DATABASE", message);
    }
    return data;
}

// As the person, with their own IMS login
function rpc(f: Fetch, env: Env, token: string, name: string, args: Record<string, unknown> = {}) {
    return rpcAt(f, env.url, env.anon, token, name, args);
}

// ---------------------------------------------------------------------
// Where the data comes from: the same questions, two kinds of login
// ---------------------------------------------------------------------
type Profile = { display_name: string; access_level: string | null; is_admin: boolean };
type DataName = "dashboard" | "list" | "projects" | "departments" | "submit" | "verify" | "approve";

type Backend = {
    profile(): Promise<Profile>;
    chat(name: string, args: Record<string, unknown>): Promise<any>;
    data(name: DataName, payload?: Record<string, unknown>): Promise<any>;
};

const LOCAL_DATA: Record<DataName, (p: any) => [string, Record<string, unknown>]> = {
    dashboard: (p) => ["get_dashboard", { p_from: p.from || null, p_to: p.to || null, p_department_id: p.department_id || null }],
    list: () => ["get_training_sessions", {}],
    projects: () => ["get_projects", {}],
    departments: () => ["get_departments", {}],
    submit: (p) => ["submit_activity", { p_id: p.id }],
    verify: (p) => ["verify_activity", { p_id: p.id }],
    approve: (p) => ["approve_activity", { p_id: p.id }],
};

function localBackend(f: Fetch, env: Env, token: string): Backend {
    return {
        async profile() {
            const p = ((await rpc(f, env, token, "get_my_profile")) || [])[0];
            return { display_name: p?.display_name || "", access_level: p?.access_level || null, is_admin: !!p?.is_admin };
        },
        chat: (name, args) => rpc(f, env, token, name, args),
        data: (name, payload = {}) => {
            const [fn, args] = LOCAL_DATA[name](payload);
            return rpc(f, env, token, fn, args);
        },
    };
}

// Portal login: check it like portal-bridge does, then act through the
// service-only functions that apply this person's IMS role.
async function portalBackend(f: Fetch, env: Env, token: string): Promise<Backend> {
    if (!env.serviceKey || !env.portalUrl) throw new HttpError(503, "SERVICE_UNAVAILABLE", "Portal sign-in is not available");
    const userRes = await f(`${env.portalUrl}/auth/v1/user`, {
        headers: { apikey: env.portalKey, Authorization: `Bearer ${token}` },
    });
    const user: any = await userRes.json().catch(() => null);
    if (!userRes.ok || !user?.id) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in to the Portal again");
    const context: any = await rpcAt(f, env.portalUrl, env.portalKey, token, "core_module_session_context", { p_module: "foundation" })
        .catch(() => null);
    if (!context || context.user_id !== user.id || context.can_enter !== true) {
        throw new HttpError(403, "ACCESS_DENIED", "The Portal does not allow access to this module");
    }
    const portalId = user.id as string;
    const service = (name: string, args: Record<string, unknown>) => rpcAt(f, env.url, env.serviceKey, env.serviceKey, name, args);
    return {
        async profile() {
            const p = await service("ims_chat_portal", { p_portal_id: portalId, p_action: "profile", p_payload: {} });
            return {
                display_name: p?.display_name || context.display_name || "",
                access_level: p?.access_level || null,
                is_admin: !!p?.is_admin,
            };
        },
        chat: (name, args) => service("ims_chat_portal", { p_portal_id: portalId, p_action: name, p_payload: args }),
        data: (name, payload = {}) => service("ims_portal_dispatch", { p_portal_id: portalId, p_action: name, p_payload: payload }),
    };
}

// ---------------------------------------------------------------------
// Tools the AI may use
// ---------------------------------------------------------------------
const LEVEL_RANK: Record<string, number> = { viewer: 0, operator: 1, manager: 2, administrator: 3 };

const TOOL_DECLARATIONS = [
    {
        name: "dashboard_summary",
        description: "Totals for a period: number of activities, by status, by type, by department, by province, by month, attendance (present/absent), unique participants, planned participants, files, projects and active budget, and activities waiting for verification or approval.",
        parameters: {
            type: "OBJECT",
            properties: {
                from: { type: "STRING", description: "Start date YYYY-MM-DD (optional)" },
                to: { type: "STRING", description: "End date YYYY-MM-DD (optional)" },
                department_id: { type: "INTEGER", description: "Only this department (optional, from list_departments)" },
            },
        },
    },
    {
        name: "list_activities",
        description: "Search activities (not archived). Returns id, name, date, type, department, project, place, province, workflow status, planned participants, present and absent counts, number of files, who submitted/verified/approved, last edit. Newest first.",
        parameters: {
            type: "OBJECT",
            properties: {
                from: { type: "STRING", description: "Start date YYYY-MM-DD" },
                to: { type: "STRING", description: "End date YYYY-MM-DD" },
                status: { type: "STRING", description: "planned, submitted, verified or approved" },
                activity_type: { type: "STRING", description: "training, distribution, health, education, relief, environment, volunteer, meeting or other" },
                department_id: { type: "INTEGER" },
                province: { type: "STRING", description: "Province name, e.g. Sofala" },
                search: { type: "STRING", description: "Words in the activity name or place" },
                limit: { type: "INTEGER", description: "Maximum activities to return (default 30, max 60)" },
            },
        },
    },
    {
        name: "activity_details",
        description: "Everything about one activity: objectives, results, attendance counts, files count, workflow history and return note. Participant names are never included.",
        parameters: {
            type: "OBJECT",
            properties: { activity_id: { type: "INTEGER" } },
            required: ["activity_id"],
        },
    },
    {
        name: "list_projects",
        description: "Projects with code, department, place, dates, budget, status, responsible person and number of activities.",
        parameters: {
            type: "OBJECT",
            properties: { status: { type: "STRING", description: "planned, active, completed or cancelled (optional)" } },
        },
    },
    {
        name: "list_departments",
        description: "Departments with their ids and names (use to find a department_id).",
    },
    {
        name: "propose_action",
        description: "Prepare ONE workflow action on an activity for the person to confirm with a button: submit (planned → submitted), verify (submitted → verified) or approve (verified → approved). It does NOT run the action. Never say the action is done.",
        parameters: {
            type: "OBJECT",
            properties: {
                action: { type: "STRING", description: "submit, verify or approve" },
                activity_id: { type: "INTEGER" },
            },
            required: ["action", "activity_id"],
        },
    },
];

function deptName(row: any, lang: string) {
    const key = lang === "zh" ? "department_zh" : lang === "en" ? "department_en" : "department_pt";
    return row[key] || row.department_pt || null;
}

function compactActivity(s: any, lang: string, full = false) {
    const text = (v: any, n: number) => (v ? String(v).slice(0, full ? 4000 : n) : null);
    return {
        id: s.id,
        name: s.session_name,
        date: s.session_date,
        type: s.activity_type,
        department: deptName(s, lang),
        project: s.project_name,
        place: s.location || s.location_path,
        province: s.province,
        status: s.workflow_status,
        planned_participants: s.planned_participants,
        present: Number(s.present_count),
        absent: Number(s.absent_count),
        files: Number(s.file_count),
        objectives: text(s.objectives, 200),
        results: text(s.results, 200),
        submitted_by: s.submitted_by, submitted_at: s.submitted_at,
        verified_by: s.verified_by, verified_at: s.verified_at,
        approved_by: s.approved_by, approved_at: s.approved_at,
        return_note: s.return_note,
        last_edited_by: s.last_edited_by, last_edited_at: s.last_edited_at,
    };
}

type Ctx = {
    f: Fetch; env: Env; backend: Backend; lang: string; level: string;
    sessions?: any[]; proposed?: any;
};

async function sessions(ctx: Ctx) {
    if (!ctx.sessions) {
        ctx.sessions = (await ctx.backend.data("list")) || [];
    }
    return ctx.sessions!;
}

const NEXT: Record<string, [string, number]> = {
    submit: ["planned", 1],
    verify: ["submitted", 2],
    approve: ["verified", 2],
};

async function runTool(ctx: Ctx, name: string, args: any): Promise<unknown> {
    args = args || {};
    switch (name) {
        case "dashboard_summary":
            return await ctx.backend.data("dashboard", {
                from: args.from || null,
                to: args.to || null,
                department_id: args.department_id || null,
            });

        case "list_activities": {
            const all = await sessions(ctx);
            const search = String(args.search || "").toLowerCase();
            const rows = all.filter((s: any) =>
                (!args.from || s.session_date >= args.from) &&
                (!args.to || s.session_date <= args.to) &&
                (!args.status || s.workflow_status === args.status) &&
                (!args.activity_type || s.activity_type === args.activity_type) &&
                (!args.department_id || s.department_id === Number(args.department_id)) &&
                (!args.province || String(s.province || "").toLowerCase() === String(args.province).toLowerCase()) &&
                (!search || `${s.session_name} ${s.location || ""} ${s.location_path || ""}`.toLowerCase().includes(search))
            );
            const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 60);
            return {
                total_matching: rows.length,
                shown: Math.min(rows.length, limit),
                activities: rows.slice(0, limit).map((s: any) => compactActivity(s, ctx.lang)),
            };
        }

        case "activity_details": {
            const s = (await sessions(ctx)).find((x: any) => x.id === Number(args.activity_id));
            if (!s) return { error: "Activity not found or archived" };
            return { ...compactActivity(s, ctx.lang, true), note: "Participant names are private and not shared with the assistant." };
        }

        case "list_projects": {
            const rows = (await ctx.backend.data("projects")) || [];
            return rows
                .filter((p: any) => !args.status || p.status === args.status)
                .slice(0, 60)
                .map((p: any) => ({
                    id: p.id, code: p.code, name: p.name, department: deptName({
                        department_pt: p.department_pt, department_en: p.department_en, department_zh: p.department_zh,
                    }, ctx.lang),
                    place: p.location_path, start: p.start_date, end: p.end_date, budget_mzn: p.budget,
                    status: p.status, responsible: p.responsible_name,
                    activities: Number(p.activity_count), approved_activities: Number(p.approved_count),
                }));
        }

        case "list_departments": {
            const rows = (await ctx.backend.data("departments")) || [];
            return rows.map((d: any) => ({
                id: d.id, code: d.code,
                name: (ctx.lang === "zh" ? d.name_zh : ctx.lang === "en" ? d.name_en : d.name_pt) || d.name_pt,
                active: d.active,
            }));
        }

        case "propose_action": {
            const action = String(args.action || "");
            const rule = NEXT[action];
            if (!rule) return { error: "Only submit, verify or approve can be proposed" };
            if ((LEVEL_RANK[ctx.level] ?? -1) < rule[1]) {
                return { error: `This person's access level (${ctx.level}) cannot ${action} activities` };
            }
            const s = (await sessions(ctx)).find((x: any) => x.id === Number(args.activity_id));
            if (!s) return { error: "Activity not found or archived" };
            if (s.workflow_status !== rule[0]) {
                return { error: `The activity is "${s.workflow_status}"; ${action} needs "${rule[0]}"` };
            }
            ctx.proposed = {
                type: action, activity_id: s.id, activity_name: s.session_name,
                activity_date: s.session_date, from_status: s.workflow_status, state: "proposed",
            };
            return { proposed: true, message: "A Confirm button is now shown to the person. The action is NOT done yet." };
        }
    }
    return { error: "Unknown tool" };
}

// ---------------------------------------------------------------------
// Instructions for the AI
// ---------------------------------------------------------------------
const LANG_NAME: Record<string, string> = {
    pt: "Portuguese (as written in Mozambique)",
    en: "English",
    zh: "Traditional Chinese (繁體中文)",
};

const LEVEL_TEXT: Record<string, string> = {
    viewer: "Viewer: can see everything but cannot record or change anything.",
    operator: "Operator: can record and edit activities, attendance and files, and submit activities.",
    manager: "Manager: Operator rights plus verify, approve and send back activities, manage projects and read the audit log.",
    administrator: "Administrator: everything, including reopening, archiving, setup (departments, locations) and access management.",
};

function systemPrompt(name: string, level: string, lang: string) {
    const today = new Date().toISOString().slice(0, 10);
    return `You are the IMS Assistant of the Information Management System (IMS) of the Tzu Chi Foundation Mozambique.
Today is ${today}. You are talking to ${name || "a staff member"}, access level ${LEVEL_TEXT[level] || level}.

ALWAYS answer in ${LANG_NAME[lang] || LANG_NAME.pt}, even if the question uses another language, unless the person asks for another language.

WHAT YOU DO
1. Answer questions about the system's data. ALWAYS use the tools to get numbers; never invent or guess figures, names or dates. If the tools do not have the information, say so plainly.
2. Summarise activities and write reports (for example a monthly report, a report on one activity, a project summary). Use the tools first, then write a clear report with a title, short sections and bullet points. Mention the period and that figures come from the IMS.
3. Explain how to use the system (see GUIDE below).
4. Workflow actions: you may only PROPOSE "submit", "verify" or "approve" with the propose_action tool, one per answer. The person must click the Confirm button; never say that the action is done. For anything else (create, edit, archive, attendance, projects, access) explain where to do it in the website.

PRIVACY
- Participant (beneficiary) names are private and are never given to you. If asked about a specific participant, explain politely that names stay in the system and the person can see them by opening the activity.
- Never ask for or repeat passwords or keys.

STYLE
- Warm, short and practical. Use **bold**, "- " bullet lists, numbered lists and "### " headings when helpful. No tables.
- Dates as in the data (YYYY-MM-DD) or written out in the answer language. Money is in MZN.
- When you mention an activity, include its name and date.

GUIDE (how the website works)
- Menu on the left: Painel/Dashboard, Actividades/Activities, Projectos/Projects; administrators also see Configuração/Setup, Acessos/Access, Auditoria/Audit. The « button at the bottom shrinks the menu.
- Dashboard: totals, quick actions, charts, recent activities and the "waiting" tab. Filters by dates and department.
- Activities page: tab "Actividade" to create (name, date, type, department, project, place, planned participants, objectives, results); tab "Presença" to add attendance (choose the activity, participant name, Present/Absent). Click an activity in the list to see details, attendance, photos and documents, and the workflow buttons.
- Workflow: planned → submitted (Submit, operators and up) → verified (Verify, managers) → approved (Approve, managers; not the same person who verified). Managers can Send back with a note (returns to planned). Only planned activities can be edited; approved ones are locked (administrators can reopen).
- Photos and documents: inside an activity, upload files up to 10 MB (photos, PDF, Word, Excel, PowerPoint, text).
- Projects page: managers create projects (code, department, place, dates, budget, status, responsible).
- Archive: only administrators archive and restore; nothing is deleted by normal users.
- Access page (administrators): give each person a level: Viewer, Operator, Manager, Administrator. New accounts wait there.
- Languages: PT / EN / 中文 buttons at the top right.
- If something does not work: reload the page (Ctrl+F5); the first load after a quiet period can be slow.
- Staff who open the IMS from the TCMS Portal may see a different layout; for them explain the steps in general terms (which action, which information) rather than exact menu positions.`;
}

// ---------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------
async function gemini(f: Fetch, env: Env, body: unknown) {
    // The last model that worked first, then the configured one, then the defaults
    const candidates = [...new Set([workingModel, env.model, ...MODELS].filter(Boolean) as string[])];
    let last = "";
    for (const model of candidates) {
        const res = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiKey },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(45000),
        }).catch((e) => {
            throw new HttpError(503, "AI_BUSY", e?.name === "TimeoutError"
                ? "The AI took too long to answer; please try again."
                : "The AI service could not be reached; please try again.");
        });
        if (res.status === 404) {
            last = `model ${model} not available`;
            if (workingModel === model) workingModel = null;
            continue;
        }
        const data: any = await res.json().catch(() => ({}));
        if (res.status === 429) throw new HttpError(503, "AI_BUSY", "The AI service limit was reached; please try again in a minute.");
        if (!res.ok) throw new HttpError(502, "AI_ERROR", data?.error?.message || `AI error ${res.status}`);
        workingModel = model;
        return data;
    }
    throw new HttpError(502, "AI_ERROR", last || "No AI model available");
}

async function answer(ctx: Ctx, name: string, history: any[]) {
    const contents: any[] = history.map((m: any) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content || " " }],
    }));
    const body: any = {
        systemInstruction: { parts: [{ text: systemPrompt(name, ctx.level, ctx.lang) }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
    };

    for (let round = 0; round < 6; round++) {
        const data = await gemini(ctx.f, ctx.env, body);
        const content = data?.candidates?.[0]?.content;
        const parts: any[] = content?.parts || [];
        const calls = parts.filter((p) => p.functionCall);
        if (!calls.length) {
            const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim();
            return text || "…";
        }
        contents.push(content);                       // keep the model's turn exactly as given
        const responses = [];
        for (const part of calls) {
            let result: unknown;
            try {
                result = await runTool(ctx, part.functionCall.name, part.functionCall.args);
            } catch (e) {
                result = { error: e instanceof Error ? e.message : String(e) };
            }
            const json = JSON.stringify(result ?? null);
            responses.push({
                functionResponse: {
                    name: part.functionCall.name,
                    response: { result: json.length > 30000 ? { truncated: true, data: json.slice(0, 30000) } : result },
                },
            });
        }
        contents.push({ role: "user", parts: responses });
    }
    return "…";
}

// ---------------------------------------------------------------------
// Request handling
// ---------------------------------------------------------------------
function cors(req: Request, env: Env) {
    const origin = req.headers.get("Origin") || "";
    return {
        "Access-Control-Allow-Origin": env.origins.includes(origin) ? origin : env.origins[0],
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
    };
}

function json(status: number, body: unknown, headers: Record<string, string>) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...headers, "Content-Type": "application/json" },
    });
}


export async function handle(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
    const headers = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "POST") return json(405, { code: "METHOD", message: "POST only" }, headers);

    try {
        const body: any = await req.json().catch(() => ({}));

        // Health check: is the AI key set and does a model answer? (no data involved)
        if (body.mode === "health") {
            if (!env.geminiKey) return json(200, { ok: false, key: false }, headers);
            const res = await f("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
                headers: { "x-goog-api-key": env.geminiKey },
            });
            const data: any = await res.json().catch(() => ({}));
            const names = (data.models || []).map((m: any) => String(m.name).replace("models/", ""));
            const usable = [env.model, ...MODELS].filter((m) => m && names.includes(m as string));
            return json(200, { ok: res.ok && usable.length > 0, key: true, status: res.status, usable }, headers);
        }

        const auth = req.headers.get("Authorization") || "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in");
        if (!env.geminiKey) throw new HttpError(503, "AI_NOT_CONFIGURED", "The AI key is not set yet");

        // Who is asking? (also proves the login is valid)
        const backend = body.source === "portal" ? await portalBackend(f, env, token) : localBackend(f, env, token);
        const profile = await backend.profile();
        if (!profile.access_level) throw new HttpError(403, "ACCESS_PENDING", "Your account is waiting for access");
        const lang = ["pt", "en", "zh"].includes(body.lang) ? body.lang : "pt";
        const ctx: Ctx = { f, env, backend, lang, level: profile.access_level };

        switch (body.mode) {
            case "whoami":
                return json(200, profile, headers);

            case "history":
                return json(200, (await backend.chat("get_chat_conversations", { p_all: !!body.all && profile.is_admin })) || [], headers);

            case "messages":
                return json(200, (await backend.chat("get_chat_messages", { p_conversation: String(body.conversation_id || "") })) || [], headers);

            case "delete":
                await backend.chat("delete_chat_conversation", { p_conversation: String(body.conversation_id || "") });
                return json(200, { deleted: true }, headers);

            case "confirm": {
                const conv = String(body.conversation_id || "");
                const messages: any[] = (await backend.chat("get_chat_messages", { p_conversation: conv })) || [];
                const msg = messages.find((m) => m.id === Number(body.message_id));
                const action = msg?.action;
                if (!action || (action.state || "proposed") !== "proposed" || !NEXT[action.type]) {
                    throw new HttpError(409, "CONFLICT", "This action is no longer waiting for confirmation");
                }
                if (body.decision !== "confirm") {
                    await backend.chat("chat_set_action_state", { p_message: msg.id, p_state: "cancelled" });
                    return json(200, { state: "cancelled" }, headers);
                }
                try {
                    await backend.data(action.type as DataName, { id: action.activity_id });
                    await backend.chat("chat_set_action_state", { p_message: msg.id, p_state: "done" });
                    return json(200, { state: "done" }, headers);
                } catch (e) {
                    const note = e instanceof Error ? e.message : String(e);
                    await backend.chat("chat_set_action_state", { p_message: msg.id, p_state: "failed", p_note: note });
                    return json(200, { state: "failed", note }, headers);
                }
            }
        }

        // Ask a question
        const text = String(body.text || "").trim();
        const conversation = await backend.chat("chat_add_question", {
            p_conversation: body.conversation_id || null,
            p_text: text,
        });
        const history: any[] = (await backend.chat("get_chat_messages", { p_conversation: conversation })) || [];
        let reply: string;
        try {
            reply = await answer(ctx, profile.display_name, history.slice(-16));
        } catch (e) {
            if (e instanceof HttpError) {
                return json(e.status, { code: e.code, message: e.message, conversation_id: conversation }, headers);
            }
            throw e;
        }
        const id = await backend.chat("chat_add_answer", {
            p_conversation: conversation,
            p_text: reply,
            p_action: ctx.proposed || null,
        });
        return json(200, {
            conversation_id: conversation,
            message: { id, role: "assistant", content: reply, action: ctx.proposed || null },
        }, headers);
    } catch (e) {
        if (e instanceof HttpError) return json(e.status, { code: e.code, message: e.message }, headers);
        console.error(e);
        return json(500, { code: "SERVICE_UNAVAILABLE", message: "Something went wrong; please try again" }, headers);
    }
}
