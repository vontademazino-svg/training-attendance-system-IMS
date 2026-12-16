// =====================================================================
// IMS ASSISTANT (chatbot): the round button at the bottom right and its
// chat panel. The answers come from the Edge Function "ims-assistant",
// which uses the person's own login, so it never sees more than they can.
// Participant names are never sent to the AI.
// =====================================================================

const imsChat = (function() {

    const MAX_LENGTH = 2000;

    let conversationId = null;     // the conversation on screen
    let readOnly = false;          // an administrator reading someone else's chat
    let busy = false;
    let showAll = false;           // administrators: history of everyone

    // ---------- Build the bubble and the panel ----------
    const bubble = document.createElement("button");
    bubble.type = "button";
    bubble.className = "chat-bubble";
    bubble.id = "chatBubble";
    bubble.hidden = true;
    bubble.setAttribute("aria-controls", "chatPanel");
    bubble.setAttribute("aria-expanded", "false");
    bubble.innerHTML =
        '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<defs><linearGradient id="chatG" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#6aa6e8"/><stop offset="1" stop-color="#2f6fb3"/></linearGradient></defs>' +
        '<path d="M14 16h36a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H30l-10 8v-8h-6a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8z" fill="url(#chatG)"/>' +
        '<path d="M14 16h36a8 8 0 0 1 8 8v4H6v-4a8 8 0 0 1 8-8z" fill="#fff" opacity=".18"/>' +
        '<circle cx="22" cy="32" r="3.2" fill="#fff"/><circle cx="32" cy="32" r="3.2" fill="#fff"/>' +
        '<circle cx="42" cy="32" r="3.2" fill="#fff"/></svg>' +
        '<span class="sr-only" data-chat-i18n="chatOpen"></span>';

    const panel = document.createElement("section");
    panel.className = "chat-panel";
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

    document.body.appendChild(panel);
    document.body.appendChild(bubble);

    const body = panel.querySelector("#chatBody");
    const form = panel.querySelector("#chatForm");
    const input = panel.querySelector("#chatText");
    const sendButton = panel.querySelector("#chatSend");
    const historyBox = panel.querySelector("#chatHistory");
    const historyList = panel.querySelector("#chatHistoryList");
    const allBox = panel.querySelector("#chatAll");

    // ---------- Texts ----------
    function applyTexts() {
        panel.querySelectorAll("[data-chat-i18n]").forEach(function(el) {
            el.textContent = t(el.dataset.chatI18n);
        });
        bubble.querySelector("[data-chat-i18n]").textContent = t("chatOpen");
        bubble.title = t("chatOpen");
        input.placeholder = t("chatPlaceholder");
        sendButton.title = t("chatSend");
        sendButton.setAttribute("aria-label", t("chatSend"));
        [["#chatHistoryBtn", "chatHistory"], ["#chatNewBtn", "chatNew"], ["#chatCloseBtn", "chatClose"]].forEach(function(pair) {
            const b = panel.querySelector(pair[0]);
            b.title = t(pair[1]);
            b.setAttribute("aria-label", t(pair[1]));
        });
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

    // ---------- Messages on screen ----------
    function scrollDown() {
        body.scrollTop = body.scrollHeight;
    }

    function addMessage(role, content) {
        const row = document.createElement("div");
        row.className = "chat-msg " + (role === "user" ? "me" : "bot");
        const bubbleText = document.createElement("div");
        bubbleText.className = "chat-text";
        if (role === "user") {
            bubbleText.textContent = content;
        } else {
            bubbleText.innerHTML = renderMarkdown(content);
        }
        row.appendChild(bubbleText);
        body.appendChild(row);
        scrollDown();
        return row;
    }

    function addError(text) {
        const row = makeText("div", "chat-error", text);
        body.appendChild(row);
        scrollDown();
    }

    const ACTION_KEYS = { submit: "chatActSubmit", verify: "chatActVerify", approve: "chatActApprove" };

    function actionCard(message) {
        const a = message.action;
        const card = document.createElement("div");
        card.className = "chat-action";
        card.appendChild(icon3d(a.type === "submit" ? "file" : a.type === "verify" ? "shield" : "check",
            a.type === "approve" ? "green" : "blue", 40));
        const text = document.createElement("div");
        text.className = "chat-action-text";
        text.appendChild(makeText("strong", "", t(ACTION_KEYS[a.type] || "chatActApprove")));
        text.appendChild(makeText("span", "", a.activity_name + " · " + a.activity_date));
        card.appendChild(text);

        const state = a.state || "proposed";
        const buttons = document.createElement("div");
        buttons.className = "chat-action-buttons";
        if (state === "proposed" && !readOnly) {
            const yes = makeButton(t("chatConfirm"), function() { decide(message, "confirm", card); }, "strong");
            const no = makeButton(t("chatCancel"), function() { decide(message, "cancel", card); }, "muted-button");
            buttons.appendChild(yes);
            buttons.appendChild(no);
        } else {
            const label = state === "done" ? t("chatDone") : state === "cancelled" ? t("chatCancelled")
                : state === "failed" ? t("chatFailed") + (a.note ? ": " + a.note : "") : t("chatWaiting");
            buttons.appendChild(makeText("span", "chat-state chat-state-" + state, label));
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
        const row = document.createElement("div");
        row.className = "chat-msg bot";
        row.innerHTML = '<div class="chat-text chat-typing" aria-label="…"><span></span><span></span><span></span></div>';
        body.appendChild(row);
        scrollDown();
        return row;
    }

    // ---------- Welcome screen with suggestions ----------
    function welcome() {
        body.innerHTML = "";
        const box = document.createElement("div");
        box.className = "chat-welcome";
        box.appendChild(icon3d("people", "blue", 64));
        const name = (currentProfile && currentProfile.display_name || "").split(/\s+/)[0];
        box.appendChild(makeText("h3", "", name ? fill("chatHello", { name: name }) : t("chatHelloAll")));
        box.appendChild(makeText("p", "", t("chatIntro")));
        const chips = document.createElement("div");
        chips.className = "chat-chips";
        const keys = ["chatQ1", "chatQ2", "chatQ3"];
        if (can("verify")) {
            keys.push("chatQ4");
        } else if (can("write")) {
            keys.push("chatQ5");
        } else {
            keys.push("chatQ6");
        }
        keys.forEach(function(key) {
            chips.appendChild(makeButton(t(key), function() {
                input.value = t(key);
                send();
            }, "chat-chip"));
        });
        box.appendChild(chips);
        body.appendChild(box);
    }

    // ---------- Talking to the server ----------
    async function callAssistant(payload) {
        const { data, error } = await supabaseClient.functions.invoke("ims-assistant", {
            body: Object.assign({ lang: currentLanguage }, payload)
        });
        if (!error) {
            return data;
        }
        let info = { code: "SERVICE_UNAVAILABLE", message: error.message };
        try {
            if (error.context && typeof error.context.json === "function") {
                info = await error.context.json();
            }
        } catch (e) {}
        const err = new Error(info.message || "error");
        err.code = info.code;
        err.conversation_id = info.conversation_id;
        throw err;
    }

    function errorText(err) {
        const known = {
            DAILY_LIMIT: "chatErrLimit",
            AI_BUSY: "chatErrBusy",
            AI_NOT_CONFIGURED: "chatErrSetup",
            ACCESS_PENDING: "chatErrAccess",
            UNAUTHENTICATED: "chatErrLogin"
        };
        return known[err.code] ? t(known[err.code]) : t("chatErrGeneral");
    }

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
            const data = await callAssistant({ text: text, conversation_id: conversationId });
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
            const data = await callAssistant({
                mode: "confirm",
                conversation_id: conversationId,
                message_id: message.id,
                decision: decision
            });
            message.action = Object.assign({}, message.action, { state: data.state, note: data.note });
            card.replaceWith(actionCard(message));
            if (data.state === "done" && currentView && viewLoaders[currentView]) {
                viewLoaders[currentView]();       // show the new status on the page too
            }
        } catch (err) {
            card.querySelectorAll("button").forEach(function(b) { b.disabled = false; });
            addError(err.code === "CONFLICT" ? t("chatErrConflict") : errorText(err));
        }
    }

    // ---------- Conversations (history) ----------
    async function openHistory() {
        const show = historyBox.hidden;
        historyBox.hidden = !show;
        if (!show) {
            return;
        }
        panel.querySelector("#chatAllWrap").hidden = !isAdmin;
        historyList.innerHTML = "";
        historyList.appendChild(makeText("p", "chat-muted", "…"));
        const { data, error } = await supabaseClient.rpc("get_chat_conversations", { p_all: showAll && isAdmin });
        historyList.innerHTML = "";
        if (error) {
            historyList.appendChild(makeText("p", "chat-muted", t("chatErrGeneral")));
            return;
        }
        if (!data.length) {
            historyList.appendChild(makeText("p", "chat-muted", t("chatNoHistory")));
            return;
        }
        data.forEach(function(c) {
            const item = document.createElement("div");
            item.className = "chat-conv" + (c.id === conversationId ? " active" : "");
            const open = document.createElement("button");
            open.type = "button";
            open.className = "chat-conv-open";
            open.appendChild(makeText("strong", "", c.title || "…"));
            open.appendChild(makeText("span", "", formatTime(c.updated_at) + (c.is_mine ? "" : " · " + (c.owner || "?"))));
            open.addEventListener("click", function() { loadConversation(c.id, !c.is_mine); });
            item.appendChild(open);
            if (c.is_mine) {
                const del = makeButton("", async function() {
                    if (!window.confirm(t("chatDeleteConfirm"))) {
                        return;
                    }
                    const res = await supabaseClient.rpc("delete_chat_conversation", { p_conversation: c.id });
                    if (!res.error) {
                        if (c.id === conversationId) {
                            newChat();
                        }
                        historyBox.hidden = true;
                        openHistory();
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
        const { data, error } = await supabaseClient.rpc("get_chat_messages", { p_conversation: id });
        if (error) {
            addError(t("chatErrGeneral"));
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
            body.appendChild(makeText("p", "chat-muted chat-readonly", t("chatReadOnly")));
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

    // ---------- Open / close ----------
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

    bubble.addEventListener("click", function() { setOpen(panel.hidden); });
    panel.querySelector("#chatCloseBtn").addEventListener("click", function() { setOpen(false); bubble.focus(); });
    panel.querySelector("#chatNewBtn").addEventListener("click", newChat);
    panel.querySelector("#chatHistoryBtn").addEventListener("click", openHistory);
    allBox.addEventListener("change", function() {
        showAll = allBox.checked;
        historyBox.hidden = true;
        openHistory();
    });
    form.addEventListener("submit", function(event) {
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
        if (event.key === "Escape" && !panel.hidden) {
            setOpen(false);
            bubble.focus();
        }
    });

    languageHooks.push(function() {
        applyTexts();
        if (body.querySelector(".chat-welcome")) {
            welcome();
        }
    });
    applyTexts();

    // If the person was already signed in before this file loaded
    if (document.body.classList.contains("app-on")) {
        bubble.hidden = false;
    }

    return {
        // after sign-in, for approved staff
        show: function() {
            applyTexts();
            bubble.hidden = false;
        },
        // after sign-out: forget everything on screen
        hide: function() {
            bubble.hidden = true;
            setOpen(false);
            conversationId = null;
            showAll = false;
            allBox.checked = false;
            setReadOnly(false);
            body.innerHTML = "";
            historyList.innerHTML = "";
            historyBox.hidden = true;
        }
    };
})();
