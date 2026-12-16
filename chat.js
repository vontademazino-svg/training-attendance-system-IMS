// =====================================================================
// IMS ASSISTANT — chat widget (Tzu Chi Mozambique IMS, SDS-TCMS1-IMS v0.4.1)
//
// One self-contained file. It works on the IMS website AND inside the
// TCMS Portal: it only needs where the assistant is, which login to use
// and how to get that login's token.
//
//   IMSChat.mount({
//       endpoint: "https://dstzkaygqvxhzmefirdr.supabase.co/functions/v1/ims-assistant",
//       source: "portal",                       // "ims" on the IMS website
//       getToken: async () => "<the session's access token>",
//       lang: "pt",                             // "pt", "en" or "zh"
//       onActionDone: () => {}                  // optional: refresh the page's data
//   });
//   IMSChat.setLanguage("en");
//   IMSChat.unmount();                          // on sign-out
//
// The server checks the login and the person's IMS access level on every
// request. Participant names are never sent to the AI.
// =====================================================================

(function() {

    const MAX_LENGTH = 2000;
    const CSS = "/* =====================================================================\n   IMS ASSISTANT (chatbot)\n   ===================================================================== */\n.chat-bubble {\n    position: fixed;\n    right: 24px;\n    bottom: 24px;\n    z-index: 60;\n    width: 64px;\n    height: 64px;\n    padding: 8px;\n    border: none;\n    border-radius: 50%;\n    background: #fff;\n    box-shadow: 0 10px 28px rgba(19, 42, 82, 0.28), 0 2px 6px rgba(19, 42, 82, 0.18);\n    cursor: pointer;\n    transition: transform 0.3s var(--imsc-ease), box-shadow 0.3s;\n    animation: imsc-pop 0.6s var(--imsc-ease) both;\n}\n\n.chat-bubble[hidden],\n.chat-panel[hidden] {\n    display: none;\n}\n\n.chat-bubble svg {\n    width: 100%;\n    height: 100%;\n    filter: drop-shadow(0 3px 4px rgba(31, 85, 146, 0.35));\n}\n\n.chat-bubble:hover {\n    transform: translateY(-3px) scale(1.05);\n}\n\n.chat-bubble::after {          /* soft pulse so people notice it */\n    content: \"\";\n    position: absolute;\n    inset: 0;\n    border-radius: 50%;\n    box-shadow: 0 0 0 0 rgba(47, 111, 179, 0.45);\n    animation: imsc-pulse 2.8s ease-out 1s 3;\n}\n\n.chat-bubble.open {\n    transform: scale(0.9);\n}\n\n.chat-panel {\n    position: fixed;\n    right: 24px;\n    bottom: 100px;\n    z-index: 61;\n    display: flex;\n    flex-direction: column;\n    width: 400px;\n    height: min(640px, calc(100vh - 130px));\n    overflow: hidden;\n    border-radius: 20px;\n    background: #f6f9fd;\n    box-shadow: 0 24px 60px rgba(19, 42, 82, 0.3), 0 4px 12px rgba(19, 42, 82, 0.12);\n    animation: imsc-open 0.35s var(--imsc-ease) both;\n    transform-origin: bottom right;\n}\n\n.chat-head {\n    display: flex;\n    align-items: center;\n    gap: 10px;\n    padding: 14px 12px 14px 16px;\n    background: linear-gradient(135deg, var(--imsc-navy) 0%, var(--imsc-navy-dark) 100%);\n    color: #fff;\n}\n\n.chat-avatar {\n    flex-shrink: 0;\n    width: 38px;\n    height: 38px;\n    border-radius: 12px;\n    background: rgba(255, 255, 255, 0.14) var(--imsc-logo) center / 30px auto no-repeat;\n}\n\n.chat-head-text {\n    flex: 1;\n    min-width: 0;\n}\n\n.chat-head h2 {\n    margin: 0;\n    font-size: 16px;\n    font-weight: 700;\n    color: #fff;\n}\n\n.chat-head p {\n    margin: 1px 0 0;\n    font-size: 11px;\n    color: rgba(255, 255, 255, 0.65);\n}\n\n.chat-icon-btn {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    width: 34px;\n    height: 34px;\n    padding: 0;\n    border: none;\n    border-radius: 10px;\n    background: transparent;\n    color: rgba(255, 255, 255, 0.8);\n    cursor: pointer;\n    transition: background-color 0.2s, color 0.2s;\n}\n\n.chat-icon-btn:hover,\n.chat-icon-btn:focus-visible {\n    background-color: rgba(255, 255, 255, 0.12);\n    color: #fff;\n}\n\n.chat-icon-btn svg,\n.chat-send svg,\n.chat-conv-del svg {\n    width: 19px;\n    height: 19px;\n    fill: none;\n    stroke: currentColor;\n    stroke-width: 2;\n    stroke-linecap: round;\n    stroke-linejoin: round;\n}\n\n/* history drawer */\n.chat-history {\n    max-height: 55%;\n    overflow-y: auto;\n    padding: 12px;\n    border-bottom: 1px solid var(--imsc-line);\n    background: #fff;\n    animation: imsc-fade 0.2s ease both;\n}\n\n.chat-history-head {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    margin-bottom: 8px;\n    font-size: 13px;\n}\n\n.chat-all {\n    display: flex;\n    align-items: center;\n    gap: 6px;\n    font-size: 12px;\n    color: var(--imsc-soft);\n}\n\n.chat-all[hidden] {\n    display: none;\n}\n\n.chat-conv {\n    display: flex;\n    align-items: center;\n    border-radius: 10px;\n}\n\n.chat-conv:hover,\n.chat-conv.active {\n    background-color: #eef3fa;\n}\n\n.chat-conv-open {\n    flex: 1;\n    min-width: 0;\n    padding: 8px 10px;\n    border: none;\n    background: none;\n    text-align: left;\n    font-family: var(--imsc-font);\n    cursor: pointer;\n}\n\n.chat-conv-open strong {\n    display: block;\n    overflow: hidden;\n    font-size: 13px;\n    color: var(--imsc-ink);\n    white-space: nowrap;\n    text-overflow: ellipsis;\n}\n\n.chat-conv-open span {\n    font-size: 11px;\n    color: var(--imsc-soft);\n}\n\n.chat-conv-del {\n    flex-shrink: 0;\n    width: 32px;\n    height: 32px;\n    padding: 0;\n    border: none;\n    border-radius: 8px;\n    background: none;\n    color: #a3adbb;\n    cursor: pointer;\n}\n\n.chat-conv-del:hover {\n    color: var(--imsc-bad);\n}\n\n/* messages */\n.chat-body {\n    flex: 1;\n    overflow-y: auto;\n    padding: 16px 14px;\n    scroll-behavior: smooth;\n}\n\n.chat-msg {\n    display: flex;\n    flex-direction: column;\n    margin-bottom: 12px;\n    animation: imsc-rise 0.35s var(--imsc-ease) both;\n}\n\n.chat-msg.me {\n    align-items: flex-end;\n}\n\n.chat-text {\n    max-width: 88%;\n    padding: 10px 13px;\n    border-radius: 16px;\n    font-size: 14px;\n    line-height: 1.5;\n    overflow-wrap: anywhere;\n}\n\n.chat-msg.me .chat-text {\n    border-bottom-right-radius: 5px;\n    background: linear-gradient(135deg, #4b8fd9 0%, var(--imsc-accent) 100%);\n    color: #fff;\n    white-space: pre-wrap;\n}\n\n.chat-msg.bot .chat-text {\n    border-bottom-left-radius: 5px;\n    background: #fff;\n    color: var(--imsc-ink);\n    box-shadow: 0 1px 3px rgba(20, 36, 61, 0.08);\n}\n\n.chat-text p,\n.chat-text ul,\n.chat-text ol {\n    margin: 0 0 6px;\n}\n\n.chat-text p:last-child,\n.chat-text ul:last-child,\n.chat-text ol:last-child {\n    margin-bottom: 0;\n}\n\n.chat-text ul,\n.chat-text ol {\n    padding-left: 20px;\n}\n\n.chat-text h4 {\n    margin: 8px 0 4px;\n    font-size: 14px;\n    color: var(--imsc-navy);\n}\n\n.chat-text code {\n    padding: 1px 4px;\n    border-radius: 4px;\n    background: #eef2f7;\n    font-size: 12px;\n}\n\n.chat-typing {\n    display: inline-flex;\n    gap: 5px;\n    padding: 14px 16px;\n}\n\n.chat-typing span {\n    width: 7px;\n    height: 7px;\n    border-radius: 50%;\n    background: #9aaecb;\n    animation: imsc-dot 1.2s ease-in-out infinite;\n}\n\n.chat-typing span:nth-child(2) { animation-delay: 0.15s; }\n.chat-typing span:nth-child(3) { animation-delay: 0.3s; }\n\n.chat-error {\n    margin: 0 0 12px;\n    padding: 9px 12px;\n    border-radius: 12px;\n    background: #fdecec;\n    color: #9b3434;\n    font-size: 13px;\n}\n\n.chat-muted {\n    margin: 6px 0;\n    font-size: 12px;\n    color: var(--imsc-soft);\n    text-align: center;\n}\n\n/* action card (Confirm / Cancel) */\n.chat-action {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 10px;\n    max-width: 88%;\n    margin-top: 8px;\n    padding: 12px;\n    border: 1px solid #cfe0f3;\n    border-radius: 14px;\n    background: #fff;\n}\n\n.chat-action-text {\n    flex: 1;\n    min-width: 140px;\n}\n\n.chat-action-text strong {\n    display: block;\n    font-size: 13px;\n    color: var(--imsc-navy);\n}\n\n.chat-action-text span {\n    font-size: 12px;\n    color: var(--imsc-soft);\n}\n\n.chat-action-buttons {\n    display: flex;\n    gap: 8px;\n    width: 100%;\n}\n\n.chat-action-buttons button {\n    flex: 1;\n    padding: 8px 10px;\n    border-radius: 10px;\n    font-size: 13px;\n}\n\n.chat-action-buttons .muted-button {\n    border: 1px solid var(--imsc-line);\n    background: #fff;\n    color: var(--imsc-soft);\n}\n\n.chat-state {\n    font-size: 13px;\n    font-weight: 700;\n}\n\n.chat-state-done      { color: var(--imsc-ok); }\n.chat-state-cancelled { color: var(--imsc-soft); }\n.chat-state-failed    { color: var(--imsc-bad); }\n\n/* welcome */\n.chat-welcome {\n    padding: 10px 6px;\n    text-align: center;\n    animation: imsc-rise 0.5s var(--imsc-ease) both;\n}\n\n.chat-welcome .icon3d {\n    animation: imsc-float 5s ease-in-out infinite;\n}\n\n.chat-welcome h3 {\n    margin: 10px 0 4px;\n    font-size: 18px;\n    color: var(--imsc-navy-dark);\n}\n\n.chat-welcome p {\n    margin: 0 0 14px;\n    font-size: 13px;\n    line-height: 1.5;\n    color: var(--imsc-soft);\n}\n\n.chat-chips {\n    display: flex;\n    flex-direction: column;\n    gap: 8px;\n}\n\n.chat-chip {\n    padding: 9px 12px;\n    border: 1px solid #d6e3f3;\n    border-radius: 12px;\n    background: #fff;\n    font-family: var(--imsc-font);\n    font-size: 13px;\n    color: var(--imsc-navy);\n    text-align: left;\n    cursor: pointer;\n    transition: border-color 0.2s, transform 0.2s var(--imsc-ease), background-color 0.2s;\n}\n\n.chat-chip:hover {\n    border-color: var(--imsc-accent);\n    background-color: #f3f8fe;\n    transform: translateX(3px);\n}\n\n/* input */\n.chat-input {\n    display: flex;\n    align-items: flex-end;\n    gap: 8px;\n    padding: 10px 12px 6px;\n    border-top: 1px solid var(--imsc-line);\n    background: #fff;\n}\n\n.chat-input textarea {\n    flex: 1;\n    max-height: 140px;\n    padding: 10px 12px;\n    border: 1px solid var(--imsc-line);\n    border-radius: 14px;\n    font-family: var(--imsc-font);\n    font-size: 14px;\n    line-height: 1.4;\n    resize: none;\n}\n\n.chat-input textarea:focus {\n    border-color: var(--imsc-accent);\n    outline: 2px solid rgba(47, 111, 179, 0.18);\n}\n\n.chat-send {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    flex-shrink: 0;\n    width: 42px;\n    height: 42px;\n    padding: 0;\n    border: none;\n    border-radius: 13px;\n    background: linear-gradient(135deg, #4b8fd9 0%, var(--imsc-accent) 100%);\n    color: #fff;\n    cursor: pointer;\n    box-shadow: 0 4px 10px rgba(47, 111, 179, 0.35);\n}\n\n.chat-send:disabled {\n    opacity: 0.5;\n    cursor: default;\n}\n\n.chat-foot {\n    margin: 0;\n    padding: 0 14px 10px;\n    background: #fff;\n    font-size: 11px;\n    color: var(--imsc-soft);\n    text-align: center;\n}\n\n@keyframes imsc-open {\n    from { opacity: 0; transform: translateY(12px) scale(0.96); }\n    to   { opacity: 1; transform: none; }\n}\n\n@keyframes imsc-pop {\n    from { opacity: 0; transform: scale(0.4); }\n    to   { opacity: 1; transform: none; }\n}\n\n@keyframes imsc-pulse {\n    0%   { box-shadow: 0 0 0 0 rgba(47, 111, 179, 0.45); }\n    100% { box-shadow: 0 0 0 18px rgba(47, 111, 179, 0); }\n}\n\n@keyframes imsc-dot {\n    0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }\n    40%           { transform: translateY(-5px); opacity: 1; }\n}\n\n@media (max-width: 600px) {\n    .chat-panel {\n        inset: 0;\n        width: auto;\n        height: auto;\n        border-radius: 0;\n    }\n\n    .chat-bubble {\n        right: 16px;\n        bottom: 16px;\n        width: 58px;\n        height: 58px;\n    }\n\n    .chat-bubble.open {\n        display: none;\n    }\n}\n\n@media (prefers-reduced-motion: reduce) {\n    .chat-bubble,\n    .chat-bubble::after,\n    .chat-panel,\n    .chat-msg,\n    .chat-welcome,\n    .chat-welcome .icon3d,\n    .chat-typing span {\n        animation: none;\n    }\n}\n\n.chat-action-buttons .strong {\n    border: none;\n    background: linear-gradient(135deg, #4b8fd9 0%, var(--imsc-accent) 100%);\n    color: #fff;\n    font-weight: 700;\n    box-shadow: 0 4px 10px rgba(47, 111, 179, 0.3);\n    cursor: pointer;\n}\n\n.chat-action-buttons .muted-button {\n    cursor: pointer;\n}\n\n@keyframes imsc-rise {\n    from { opacity: 0; transform: translateY(10px); }\n    to   { opacity: 1; transform: none; }\n}\n\n@keyframes imsc-float {\n    0%, 100% { transform: translateY(0); }\n    50%      { transform: translateY(-6px); }\n}\n\n@keyframes imsc-fade {\n    from { opacity: 0; }\n    to   { opacity: 1; }\n}\n\n.imsc {\n    --imsc-logo: url(\"https://vontademazino-svg.github.io/training-attendance-system/logo.png\");\n    --imsc-navy: #1d3a6e;\n    --imsc-navy-dark: #132a52;\n    --imsc-accent: #2f6fb3;\n    --imsc-line: #d6dfea;\n    --imsc-ink: #14243d;\n    --imsc-soft: #55657a;\n    --imsc-ok: #2f6b4f;\n    --imsc-bad: #9a3b32;\n    --imsc-font: \"Noto Sans TC\", \"Helvetica Neue\", Arial, \"PingFang TC\", \"Microsoft JhengHei\", sans-serif;\n    --imsc-ease: cubic-bezier(0.22, 1, 0.36, 1);\n    font-family: var(--imsc-font);\n    box-sizing: border-box;\n}\n\n.imsc *,\n.imsc *::before,\n.imsc *::after {\n    box-sizing: border-box;\n}\n\n.imsc .sr-only {\n    position: absolute;\n    width: 1px;\n    height: 1px;\n    overflow: hidden;\n    clip: rect(0 0 0 0);\n    white-space: nowrap;\n}\n\n.imsc button:disabled {\n    opacity: 0.6;\n}\n";
    const TEXTS = {
        "pt": {
            "chatOpen": "Abrir o assistente",
            "chatTitle": "Assistente IMS",
            "chatSubtitle": "Com IA · confirme sempre os números importantes",
            "chatHistory": "Conversas anteriores",
            "chatAllStaff": "Todo o pessoal",
            "chatPlaceholder": "Escreva a sua pergunta…",
            "chatSend": "Enviar",
            "chatNew": "Nova conversa",
            "chatClose": "Fechar",
            "chatPrivacy": "Os nomes dos participantes nunca são enviados à IA.",
            "chatActSubmit": "Submeter esta actividade?",
            "chatActVerify": "Verificar esta actividade?",
            "chatActApprove": "Aprovar esta actividade?",
            "chatConfirm": "Confirmar",
            "chatCancel": "Cancelar",
            "chatDone": "✓ Feito",
            "chatCancelled": "Cancelado",
            "chatFailed": "Não foi possível",
            "chatWaiting": "À espera de confirmação",
            "chatHello": "Olá, {name}!",
            "chatHelloAll": "Olá!",
            "chatIntro": "Posso responder sobre actividades, presenças e projectos, escrever relatórios e explicar como usar o sistema.",
            "chatQ1": "Quantas actividades fizemos este mês?",
            "chatQ2": "Escreve um resumo das actividades do mês passado",
            "chatQ3": "Como registo a presença numa actividade?",
            "chatQ4": "Que actividades estão à espera de verificação ou aprovação?",
            "chatQ5": "Que actividades minhas ainda estão planeadas?",
            "chatQ6": "Que projectos estão activos?",
            "chatErrLimit": "Atingiu o limite de 50 perguntas por hoje. Volte amanhã.",
            "chatErrBusy": "O assistente está ocupado neste momento. Tente de novo dentro de um minuto.",
            "chatErrSetup": "O assistente ainda não está configurado. Fale com o administrador.",
            "chatErrAccess": "A sua conta ainda está à espera de acesso.",
            "chatErrLogin": "A sua sessão terminou. Entre de novo.",
            "chatErrGeneral": "Algo correu mal. Tente de novo.",
            "chatErrConflict": "Esta acção já foi tratada.",
            "chatNoHistory": "Ainda não há conversas.",
            "chatDelete": "Apagar conversa",
            "chatDeleteConfirm": "Apagar esta conversa?",
            "chatReadOnly": "Está a ler a conversa de outra pessoa (só leitura)."
        },
        "en": {
            "chatOpen": "Open the assistant",
            "chatTitle": "IMS Assistant",
            "chatSubtitle": "AI-powered · always check important numbers",
            "chatHistory": "Previous chats",
            "chatAllStaff": "All staff",
            "chatPlaceholder": "Type your question…",
            "chatSend": "Send",
            "chatNew": "New chat",
            "chatClose": "Close",
            "chatPrivacy": "Participant names are never sent to the AI.",
            "chatActSubmit": "Submit this activity?",
            "chatActVerify": "Verify this activity?",
            "chatActApprove": "Approve this activity?",
            "chatConfirm": "Confirm",
            "chatCancel": "Cancel",
            "chatDone": "✓ Done",
            "chatCancelled": "Cancelled",
            "chatFailed": "Could not be done",
            "chatWaiting": "Waiting for confirmation",
            "chatHello": "Hello, {name}!",
            "chatHelloAll": "Hello!",
            "chatIntro": "I can answer questions about activities, attendance and projects, write reports and explain how to use the system.",
            "chatQ1": "How many activities did we do this month?",
            "chatQ2": "Write a summary of last month's activities",
            "chatQ3": "How do I record attendance for an activity?",
            "chatQ4": "Which activities are waiting for verification or approval?",
            "chatQ5": "Which of my activities are still planned?",
            "chatQ6": "Which projects are active?",
            "chatErrLimit": "You have reached the limit of 50 questions for today. Come back tomorrow.",
            "chatErrBusy": "The assistant is busy right now. Please try again in a minute.",
            "chatErrSetup": "The assistant is not set up yet. Please talk to the administrator.",
            "chatErrAccess": "Your account is still waiting for access.",
            "chatErrLogin": "Your session has ended. Please sign in again.",
            "chatErrGeneral": "Something went wrong. Please try again.",
            "chatErrConflict": "This action was already handled.",
            "chatNoHistory": "No chats yet.",
            "chatDelete": "Delete chat",
            "chatDeleteConfirm": "Delete this chat?",
            "chatReadOnly": "You are reading another person's chat (read only)."
        },
        "zh": {
            "chatOpen": "開啟助理",
            "chatTitle": "IMS 助理",
            "chatSubtitle": "AI 協助 · 重要數字請再次確認",
            "chatHistory": "先前的對話",
            "chatAllStaff": "所有同仁",
            "chatPlaceholder": "請輸入您的問題…",
            "chatSend": "送出",
            "chatNew": "新對話",
            "chatClose": "關閉",
            "chatPrivacy": "參與者姓名絕不會傳送給 AI。",
            "chatActSubmit": "要送出這個活動嗎？",
            "chatActVerify": "要查核這個活動嗎？",
            "chatActApprove": "要核准這個活動嗎？",
            "chatConfirm": "確認",
            "chatCancel": "取消",
            "chatDone": "✓ 已完成",
            "chatCancelled": "已取消",
            "chatFailed": "無法完成",
            "chatWaiting": "等待確認",
            "chatHello": "{name}，您好！",
            "chatHelloAll": "您好！",
            "chatIntro": "我可以回答活動、出席與專案的問題，撰寫報告，並說明如何使用系統。",
            "chatQ1": "這個月我們辦了幾場活動？",
            "chatQ2": "請寫一份上個月的活動摘要",
            "chatQ3": "如何登錄活動的出席？",
            "chatQ4": "哪些活動正在等待查核或核准？",
            "chatQ5": "我的哪些活動還在規劃中？",
            "chatQ6": "目前有哪些進行中的專案？",
            "chatErrLimit": "您今天已達 50 個問題的上限，請明天再試。",
            "chatErrBusy": "助理目前忙碌中，請一分鐘後再試。",
            "chatErrSetup": "助理尚未設定，請聯絡管理員。",
            "chatErrAccess": "您的帳號仍在等待開通。",
            "chatErrLogin": "您的登入已過期，請重新登入。",
            "chatErrGeneral": "發生錯誤，請再試一次。",
            "chatErrConflict": "這個操作已經處理過了。",
            "chatNoHistory": "目前還沒有對話。",
            "chatDelete": "刪除對話",
            "chatDeleteConfirm": "要刪除這段對話嗎？",
            "chatReadOnly": "您正在閱讀其他同仁的對話（唯讀）。"
        }
    };

    let options = null;
    let profile = null;            // { display_name, access_level, is_admin }
    let lang = "pt";
    let conversationId = null;
    let readOnly = false;
    let busy = false;
    let showAll = false;
    let built = false;
    let bubble, panel, body, input, sendButton, historyBox, historyList, allBox;

    // ---------- Small helpers ----------
    function t(key) {
        return (TEXTS[lang] && TEXTS[lang][key]) || TEXTS.en[key] || key;
    }

    function fill(key, values) {
        return t(key).replace(/\{(\w+)\}/g, function(_, k) { return values[k] == null ? "" : values[k]; });
    }

    function el(tag, className, text) {
        const e = document.createElement(tag);
        if (className) {
            e.className = className;
        }
        if (text != null) {
            e.textContent = text;
        }
        return e;
    }

    function button(text, onClick, className) {
        const b = el("button", className, text);
        b.type = "button";
        b.addEventListener("click", onClick);
        return b;
    }

    function two(n) {
        return String(n).padStart(2, "0");
    }

    function formatTime(ts) {
        if (!ts) {
            return "";
        }
        const d = new Date(ts);
        return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes());
    }

    const RANK = { viewer: 0, operator: 1, manager: 2, administrator: 3 };
    function rank() {
        return profile ? (RANK[profile.access_level] ?? -1) : -1;
    }

    // A 3D icon: the IMS website's own when present, otherwise a simple one
    const ICON_COLOURS = { blue: ["#6aa6e8", "#2f6fb3"], green: ["#6cc59a", "#2f8a5f"] };
    const ICON_GLYPHS = {
        people: '<circle cx="26" cy="26" r="5.5" fill="#fff"/><path d="M16 44c0-6.5 4.5-10 10-10s10 3.5 10 10z" fill="#fff"/><circle cx="39.5" cy="28" r="4.5" fill="#dbe8f7"/><path d="M33 44c.6-5.6 3.2-8.4 6.5-8.4 4.2 0 8.5 2.8 8.5 8.4z" fill="#dbe8f7"/>',
        check: '<circle cx="32" cy="32" r="13" fill="#fff"/><path d="M25.5 32.5l4.5 4.5 8.5-9" fill="none" stroke="#2f6fb3" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>',
        file: '<path d="M22 17h14l8 8v20a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3z" fill="#fff"/><path d="M36 17v6a2 2 0 0 0 2 2h6z" fill="#dbe8f7"/>',
        shield: '<path d="M32 17l12 4.5v9c0 8-5.4 13.6-12 16-6.6-2.4-12-8-12-16v-9z" fill="#fff"/>'
    };
    let iconCount = 0;
    function icon(name, tone, size) {
        if (typeof window.icon3d === "function") {
            return window.icon3d(name, tone, size);
        }
        const c = ICON_COLOURS[tone] || ICON_COLOURS.blue;
        const id = "imscg" + (++iconCount);
        const span = el("span", "icon3d");
        span.setAttribute("aria-hidden", "true");
        span.innerHTML = '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '">' +
            '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c[0] + '"/>' +
            '<stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs>' +
            '<rect x="6" y="9" width="52" height="47" rx="15" fill="' + c[1] + '" opacity=".7"/>' +
            '<rect x="6" y="5" width="52" height="47" rx="15" fill="url(#' + id + ')"/>' +
            '<g transform="translate(0 -3.5)">' + (ICON_GLYPHS[name] || ICON_GLYPHS.check) + '</g></svg>';
        return span;
    }

    // ---------- Talking to the assistant ----------
    async function call(payload) {
        const token = await options.getToken();
        if (!token) {
            const err = new Error("no session");
            err.code = "UNAUTHENTICATED";
            throw err;
        }
        let res;
        try {
            res = await fetch(options.endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
                body: JSON.stringify(Object.assign({ source: options.source || "ims", lang: lang }, payload))
            });
        } catch (e) {
            const err = new Error("network");
            err.code = "SERVICE_UNAVAILABLE";
            throw err;
        }
        const data = await res.json().catch(function() { return null; });
        if (!res.ok) {
            const err = new Error((data && data.message) || "error");
            err.code = data && data.code;
            err.conversation_id = data && data.conversation_id;
            throw err;
        }
        return data;
    }

    function errorText(err) {
        const known = {
            DAILY_LIMIT: "chatErrLimit",
            AI_BUSY: "chatErrBusy",
            AI_NOT_CONFIGURED: "chatErrSetup",
            ACCESS_PENDING: "chatErrAccess",
            ACCESS_DENIED: "chatErrAccess",
            UNAUTHENTICATED: "chatErrLogin",
            CONFLICT: "chatErrConflict"
        };
        return t(known[err.code] || "chatErrGeneral");
    }

    // ---------- Safe, simple formatting of the answers ----------
    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, function(c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }

    function inline(text) {
        return escapeHtml(text)
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<em>$2</em>")
            .replace(/`([^`]+)`/g, "<code>$1</code>");
    }

    function renderMarkdown(text) {
        const lines = String(text || "").replace(/\r/g, "").split("\n");
        let html = "";
        let list = null;
        function closeList() {
            if (list) {
                html += "</" + list + ">";
                list = null;
            }
        }
        lines.forEach(function(raw) {
            const line = raw.trimEnd();
            let m;
            if (!line.trim()) {
                closeList();
            } else if ((m = line.match(/^#{1,6}\s+(.*)$/))) {
                closeList();
                html += "<h4>" + inline(m[1]) + "</h4>";
            } else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
                if (list !== "ul") { closeList(); html += "<ul>"; list = "ul"; }
                html += "<li>" + inline(m[1]) + "</li>";
            } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
                if (list !== "ol") { closeList(); html += "<ol>"; list = "ol"; }
                html += "<li>" + inline(m[1]) + "</li>";
            } else {
                closeList();
                html += "<p>" + inline(line) + "</p>";
            }
        });
        closeList();
        return html;
    }

    // ---------- Building the bubble and the panel ----------
    function build() {
        if (built) {
            return;
        }
        built = true;

        if (!document.getElementById("imsc-style")) {
            const style = document.createElement("style");
            style.id = "imsc-style";
            style.textContent = CSS;
            document.head.appendChild(style);
        }

        bubble = el("button", "chat-bubble imsc");
        bubble.type = "button";
        bubble.id = "chatBubble";
        bubble.hidden = true;
        bubble.setAttribute("aria-controls", "chatPanel");
        bubble.setAttribute("aria-expanded", "false");
        bubble.innerHTML =
            '<svg viewBox="0 0 64 64" aria-hidden="true">' +
            '<defs><linearGradient id="imscChatG" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="#6aa6e8"/><stop offset="1" stop-color="#2f6fb3"/></linearGradient></defs>' +
            '<path d="M14 16h36a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H30l-10 8v-8h-6a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8z" fill="url(#imscChatG)"/>' +
            '<path d="M14 16h36a8 8 0 0 1 8 8v4H6v-4a8 8 0 0 1 8-8z" fill="#fff" opacity=".18"/>' +
            '<circle cx="22" cy="32" r="3.2" fill="#fff"/><circle cx="32" cy="32" r="3.2" fill="#fff"/>' +
            '<circle cx="42" cy="32" r="3.2" fill="#fff"/></svg>' +
            '<span class="sr-only" data-chat-i18n="chatOpen"></span>';

        panel = el("section", "chat-panel imsc");
        panel.id = "chatPanel";
        panel.hidden = true;
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-labelledby", "chatTitle");
        panel.innerHTML =
            '<header class="chat-head">' +
            '  <div class="chat-avatar" aria-hidden="true"></div>' +
            '  <div class="chat-head-text"><h2 id="chatTitle" data-chat-i18n="chatTitle"></h2>' +
            '    <p data-chat-i18n="chatSubtitle"></p></div>' +
            '  <button type="button" class="chat-icon-btn" id="chatHistoryBtn"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2"/></svg></button>' +
            '  <button type="button" class="chat-icon-btn" id="chatNewBtn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>' +
            '  <button type="button" class="chat-icon-btn" id="chatCloseBtn"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
            '</header>' +
            '<div class="chat-history" id="chatHistory" hidden>' +
            '  <div class="chat-history-head"><strong data-chat-i18n="chatHistory"></strong>' +
            '    <label class="chat-all" id="chatAllWrap" hidden><input type="checkbox" id="chatAll"> <span data-chat-i18n="chatAllStaff"></span></label></div>' +
            '  <div id="chatHistoryList"></div>' +
            '</div>' +
            '<div class="chat-body" id="chatBody" aria-live="polite"></div>' +
            '<form class="chat-input" id="chatForm">' +
            '  <textarea id="chatText" rows="1" maxlength="' + MAX_LENGTH + '"></textarea>' +
            '  <button type="submit" class="chat-send" id="chatSend"><svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg></button>' +
            '</form>' +
            '<p class="chat-foot" data-chat-i18n="chatPrivacy"></p>';

        if (options.logo) {
            panel.style.setProperty("--imsc-logo", 'url("' + options.logo + '")');
        }

        document.body.appendChild(panel);
        document.body.appendChild(bubble);

        body = panel.querySelector("#chatBody");
        input = panel.querySelector("#chatText");
        sendButton = panel.querySelector("#chatSend");
        historyBox = panel.querySelector("#chatHistory");
        historyList = panel.querySelector("#chatHistoryList");
        allBox = panel.querySelector("#chatAll");

        bubble.addEventListener("click", function() { setOpen(panel.hidden); });
        panel.querySelector("#chatCloseBtn").addEventListener("click", function() { setOpen(false); bubble.focus(); });
        panel.querySelector("#chatNewBtn").addEventListener("click", newChat);
        panel.querySelector("#chatHistoryBtn").addEventListener("click", openHistory);
        allBox.addEventListener("change", function() {
            showAll = allBox.checked;
            historyBox.hidden = true;
            openHistory();
        });
        panel.querySelector("#chatForm").addEventListener("submit", function(event) {
            event.preventDefault();
            send();
        });
        input.addEventListener("input", autoGrow);
        input.addEventListener("keydown", function(event) {
            if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
                event.preventDefault();
                send();
            }
        });
        document.addEventListener("keydown", function(event) {
            if (event.key === "Escape" && panel && !panel.hidden) {
                setOpen(false);
                bubble.focus();
            }
        });
    }

    function applyTexts() {
        if (!built) {
            return;
        }
        [panel, bubble].forEach(function(root) {
            root.querySelectorAll("[data-chat-i18n]").forEach(function(e) {
                e.textContent = t(e.dataset.chatI18n);
            });
        });
        bubble.title = t("chatOpen");
        input.placeholder = t("chatPlaceholder");
        sendButton.title = t("chatSend");
        sendButton.setAttribute("aria-label", t("chatSend"));
        [["#chatHistoryBtn", "chatHistory"], ["#chatNewBtn", "chatNew"], ["#chatCloseBtn", "chatClose"]].forEach(function(pair) {
            const b = panel.querySelector(pair[0]);
            b.title = t(pair[1]);
            b.setAttribute("aria-label", t(pair[1]));
        });
        if (body.querySelector(".chat-welcome")) {
            welcome();
        }
    }

    // ---------- Messages on screen ----------
    function scrollDown() {
        body.scrollTop = body.scrollHeight;
    }

    function addMessage(role, content) {
        const row = el("div", "chat-msg " + (role === "user" ? "me" : "bot"));
        const text = el("div", "chat-text");
        if (role === "user") {
            text.textContent = content;
        } else {
            text.innerHTML = renderMarkdown(content);
        }
        row.appendChild(text);
        body.appendChild(row);
        scrollDown();
        return row;
    }

    function addError(text) {
        body.appendChild(el("div", "chat-error", text));
        scrollDown();
    }

    const ACTION_KEYS = { submit: "chatActSubmit", verify: "chatActVerify", approve: "chatActApprove" };

    function actionCard(message) {
        const a = message.action;
        const card = el("div", "chat-action");
        card.appendChild(icon(a.type === "submit" ? "file" : a.type === "verify" ? "shield" : "check",
            a.type === "approve" ? "green" : "blue", 40));
        const text = el("div", "chat-action-text");
        text.appendChild(el("strong", "", t(ACTION_KEYS[a.type] || "chatActApprove")));
        text.appendChild(el("span", "", a.activity_name + " · " + a.activity_date));
        card.appendChild(text);

        const state = a.state || "proposed";
        const buttons = el("div", "chat-action-buttons");
        if (state === "proposed" && !readOnly) {
            buttons.appendChild(button(t("chatConfirm"), function() { decide(message, "confirm", card); }, "strong"));
            buttons.appendChild(button(t("chatCancel"), function() { decide(message, "cancel", card); }, "muted-button"));
        } else {
            const label = state === "done" ? t("chatDone") : state === "cancelled" ? t("chatCancelled")
                : state === "failed" ? t("chatFailed") + (a.note ? ": " + a.note : "") : t("chatWaiting");
            buttons.appendChild(el("span", "chat-state chat-state-" + state, label));
        }
        card.appendChild(buttons);
        return card;
    }

    function showAction(message, row) {
        if (message.action) {
            row.appendChild(actionCard(message));
            scrollDown();
        }
    }

    function typing() {
        const row = el("div", "chat-msg bot");
        row.innerHTML = '<div class="chat-text chat-typing" aria-label="…"><span></span><span></span><span></span></div>';
        body.appendChild(row);
        scrollDown();
        return row;
    }

    // ---------- Welcome screen with suggestions ----------
    function welcome() {
        body.innerHTML = "";
        const box = el("div", "chat-welcome");
        box.appendChild(icon("people", "blue", 64));
        const name = ((profile && profile.display_name) || "").split(/[\s—-]+/)[0];
        box.appendChild(el("h3", "", name ? fill("chatHello", { name: name }) : t("chatHelloAll")));
        box.appendChild(el("p", "", t("chatIntro")));
        const chips = el("div", "chat-chips");
        const keys = ["chatQ1", "chatQ2", "chatQ3"];
        keys.push(rank() >= 2 ? "chatQ4" : rank() >= 1 ? "chatQ5" : "chatQ6");
        keys.forEach(function(key) {
            chips.appendChild(button(t(key), function() {
                input.value = t(key);
                send();
            }, "chat-chip"));
        });
        box.appendChild(chips);
        body.appendChild(box);
    }

    // ---------- Asking and confirming ----------
    async function send() {
        const text = input.value.trim();
        if (!text || busy || readOnly) {
            return;
        }
        if (body.querySelector(".chat-welcome")) {
            body.innerHTML = "";
        }
        busy = true;
        sendButton.disabled = true;
        input.value = "";
        autoGrow();
        addMessage("user", text);
        const dots = typing();
        try {
            const data = await call({ text: text, conversation_id: conversationId });
            dots.remove();
            conversationId = data.conversation_id;
            const row = addMessage("assistant", data.message.content);
            showAction(data.message, row);
        } catch (err) {
            dots.remove();
            if (err.conversation_id) {
                conversationId = err.conversation_id;
            }
            addError(errorText(err));
        } finally {
            busy = false;
            sendButton.disabled = false;
            input.focus();
        }
    }

    async function decide(message, decision, card) {
        card.querySelectorAll("button").forEach(function(b) { b.disabled = true; });
        try {
            const data = await call({
                mode: "confirm",
                conversation_id: conversationId,
                message_id: message.id,
                decision: decision
            });
            message.action = Object.assign({}, message.action, { state: data.state, note: data.note });
            card.replaceWith(actionCard(message));
            if (data.state === "done" && typeof options.onActionDone === "function") {
                options.onActionDone(message.action);
            }
        } catch (err) {
            card.querySelectorAll("button").forEach(function(b) { b.disabled = false; });
            addError(errorText(err));
        }
    }

    // ---------- Conversations (history) ----------
    async function openHistory() {
        const show = historyBox.hidden;
        historyBox.hidden = !show;
        if (!show) {
            return;
        }
        panel.querySelector("#chatAllWrap").hidden = !(profile && profile.is_admin);
        historyList.innerHTML = "";
        historyList.appendChild(el("p", "chat-muted", "…"));
        let data;
        try {
            data = await call({ mode: "history", all: showAll && profile && profile.is_admin });
        } catch (err) {
            historyList.innerHTML = "";
            historyList.appendChild(el("p", "chat-muted", errorText(err)));
            return;
        }
        historyList.innerHTML = "";
        if (!data.length) {
            historyList.appendChild(el("p", "chat-muted", t("chatNoHistory")));
            return;
        }
        data.forEach(function(c) {
            const item = el("div", "chat-conv" + (c.id === conversationId ? " active" : ""));
            const open = el("button", "chat-conv-open");
            open.type = "button";
            open.appendChild(el("strong", "", c.title || "…"));
            open.appendChild(el("span", "", formatTime(c.updated_at) + (c.is_mine ? "" : " · " + (c.owner || "?"))));
            open.addEventListener("click", function() { loadConversation(c.id, !c.is_mine); });
            item.appendChild(open);
            if (c.is_mine) {
                const del = button("", async function() {
                    if (!window.confirm(t("chatDeleteConfirm"))) {
                        return;
                    }
                    try {
                        await call({ mode: "delete", conversation_id: c.id });
                        if (c.id === conversationId) {
                            newChat();
                        }
                        historyBox.hidden = true;
                        openHistory();
                    } catch (err) {
                        addError(errorText(err));
                    }
                }, "chat-conv-del");
                del.title = t("chatDelete");
                del.setAttribute("aria-label", t("chatDelete"));
                del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>';
                item.appendChild(del);
            }
            historyList.appendChild(item);
        });
    }

    async function loadConversation(id, othersChat) {
        historyBox.hidden = true;
        body.innerHTML = "";
        let data;
        try {
            data = await call({ mode: "messages", conversation_id: id });
        } catch (err) {
            addError(errorText(err));
            return;
        }
        conversationId = id;
        setReadOnly(othersChat);
        data.forEach(function(m) {
            const row = addMessage(m.role, m.content);
            if (m.role === "assistant") {
                showAction(m, row);
            }
        });
        if (othersChat) {
            body.appendChild(el("p", "chat-muted chat-readonly", t("chatReadOnly")));
        }
        scrollDown();
    }

    function setReadOnly(value) {
        readOnly = value;
        input.disabled = value;
        sendButton.disabled = value;
    }

    function newChat() {
        conversationId = null;
        setReadOnly(false);
        historyBox.hidden = true;
        welcome();
        input.focus();
    }

    function setOpen(open) {
        panel.hidden = !open;
        bubble.classList.toggle("open", open);
        bubble.setAttribute("aria-expanded", open ? "true" : "false");
        if (open) {
            if (!body.childElementCount) {
                welcome();
            }
            input.focus();
        }
    }

    function autoGrow() {
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 140) + "px";
    }

    function reset() {
        conversationId = null;
        showAll = false;
        allBox.checked = false;
        setReadOnly(false);
        body.innerHTML = "";
        historyList.innerHTML = "";
        historyBox.hidden = true;
    }

    // ---------- Public ----------
    window.IMSChat = {
        // Show the assistant for the signed-in person (if they have IMS access)
        mount: async function(config) {
            if (!config || !config.endpoint || typeof config.getToken !== "function") {
                throw new Error("IMSChat.mount needs endpoint and getToken");
            }
            options = config;
            lang = ["pt", "en", "zh"].includes(config.lang) ? config.lang : lang;
            build();
            applyTexts();
            try {
                profile = await call({ mode: "whoami" });
            } catch (err) {
                profile = null;
                bubble.hidden = true;       // no IMS access, or not signed in: no assistant
                return false;
            }
            bubble.hidden = false;
            if (body.querySelector(".chat-welcome")) {
                welcome();
            }
            return true;
        },
        setLanguage: function(code) {
            if (["pt", "en", "zh"].includes(code)) {
                lang = code;
                applyTexts();
            }
        },
        // On sign-out: hide and forget everything on screen
        unmount: function() {
            profile = null;
            if (!built) {
                return;
            }
            bubble.hidden = true;
            setOpen(false);
            reset();
        }
    };
})();
