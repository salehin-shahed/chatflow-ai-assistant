// ChatFlow — rule-based website assistant with lead qualification.
// Intent matching + a guided lead flow; the production version swaps the
// answer engine for an LLM trained on the business's own pages.
(function () {
  "use strict";
  var DATA = window.CHATFLOW_DATA;
  var STORAGE_KEY = "chatflow-demo-v1";
  var $ = function (id) { return document.getElementById(id); };

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function esc(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function money(n) { return n === 0 ? "Free" : "£" + n.toLocaleString("en-GB"); }
  function normalise(text) { return " " + String(text).toLowerCase().replace(/[^a-z0-9£+ ]/g, " ").replace(/\s+/g, " ") + " "; }
  function wordMatch(haystack, needle) {
    // Whole-word / whole-phrase matching, so "car" never matches "cards"
    // and "rate" never matches "separate".
    var escaped = needle.toLowerCase().trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)").test(haystack);
  }
  function containsAny(haystack, needles) {
    return needles.some(function (n) { return wordMatch(haystack, n); });
  }
  function nowLabel() {
    try {
      return "Today " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return "Just now"; }
  }

  // ---------- state ----------
  function defaultSettings(preset) {
    return { name: preset.name, greeting: preset.greeting, accent: preset.accent, leadCapture: true, afterHours: false };
  }
  function freshState() {
    var settingsMap = {};
    DATA.presets.forEach(function (p) { settingsMap[p.id] = defaultSettings(p); });
    var seedAnswered = Object.keys(DATA.seedIntents).reduce(function (sum, k) { return sum + DATA.seedIntents[k]; }, 0);
    return {
      presetId: DATA.presets[0].id,
      settingsMap: settingsMap,
      leads: clone(DATA.seedLeads),
      customFaqs: [],
      unanswered: ["Do you offer gift vouchers?"],
      intentCounts: clone(DATA.seedIntents),
      answered: seedAnswered,
      unansweredCount: 1
    };
  }
  // Harden against corrupted / older saved state so the demo never crashes.
  function sanitise(raw) {
    var base = freshState();
    if (!raw || typeof raw !== "object") return base;
    if (DATA.presets.some(function (p) { return p.id === raw.presetId; })) base.presetId = raw.presetId;
    if (raw.settingsMap && typeof raw.settingsMap === "object") {
      DATA.presets.forEach(function (p) {
        var s = raw.settingsMap[p.id];
        if (s && typeof s === "object") {
          base.settingsMap[p.id] = {
            name: typeof s.name === "string" && s.name.trim() ? s.name : p.name,
            greeting: typeof s.greeting === "string" && s.greeting.trim() ? s.greeting : p.greeting,
            accent: /^#[0-9a-f]{6}$/i.test(s.accent || "") ? s.accent : p.accent,
            leadCapture: s.leadCapture !== false,
            afterHours: s.afterHours === true
          };
        }
      });
    }
    if (Array.isArray(raw.leads)) {
      base.leads = raw.leads.filter(function (l) { return l && typeof l === "object" && l.name && l.contact; })
        .map(function (l) {
          return {
            name: String(l.name), contact: String(l.contact), business: String(l.business || ""),
            service: String(l.service || ""), urgency: String(l.urgency || ""), budget: String(l.budget || ""),
            preferred: String(l.preferred || ""), score: Math.max(0, Math.min(100, Number(l.score) || 0)),
            status: ["New", "Contacted", "Booked", "Lost"].indexOf(l.status) !== -1 ? l.status : "New",
            when: String(l.when || "")
          };
        });
    }
    if (Array.isArray(raw.customFaqs)) {
      base.customFaqs = raw.customFaqs.filter(function (f) { return f && f.question && f.answer; })
        .map(function (f) { return { question: String(f.question), answer: String(f.answer) }; });
    }
    if (Array.isArray(raw.unanswered)) base.unanswered = raw.unanswered.filter(function (q) { return typeof q === "string"; }).slice(0, 8);
    if (raw.intentCounts && typeof raw.intentCounts === "object") {
      Object.keys(base.intentCounts).forEach(function (k) {
        if (isFinite(raw.intentCounts[k])) base.intentCounts[k] = Math.max(0, Number(raw.intentCounts[k]));
      });
    }
    if (isFinite(raw.answered)) base.answered = Math.max(0, Number(raw.answered));
    if (isFinite(raw.unansweredCount)) base.unansweredCount = Math.max(0, Number(raw.unansweredCount));
    return base;
  }
  var state;
  try {
    var saved = window.localStorage.getItem(STORAGE_KEY);
    state = sanitise(saved ? JSON.parse(saved) : null);
  } catch (e) { state = freshState(); }

  var flow = null;        // { step, service, urgency, preferred, budget, name }
  var transcript = [];    // { who, text }
  var chatToken = 0;      // invalidates pending bot replies on restart/preset change

  function save() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }
  function preset() {
    return DATA.presets.filter(function (p) { return p.id === state.presetId; })[0] || DATA.presets[0];
  }
  function settings() { return state.settingsMap[state.presetId]; }

  // ---------- rendering: presets + mock site ----------
  function renderPresets() {
    $("presetRow").innerHTML = DATA.presets.map(function (p) {
      return '<button type="button" class="preset' + (p.id === state.presetId ? " active" : "") +
        '" data-preset="' + p.id + '" aria-pressed="' + (p.id === state.presetId) + '"><strong>' + esc(p.name) + "</strong><small>" + esc(p.industry) + "</small></button>";
    }).join("");
    Array.prototype.forEach.call($("presetRow").querySelectorAll("[data-preset]"), function (btn) {
      btn.addEventListener("click", function () {
        if (btn.getAttribute("data-preset") === state.presetId) return;
        state.presetId = btn.getAttribute("data-preset");
        save(); renderAll(); restartChat();
      });
    });
  }

  function renderMock() {
    var p = preset(), s = settings();
    document.documentElement.style.setProperty("--accent", s.accent);
    $("mockUrl").textContent = p.url;
    $("mockIndustry").textContent = p.industry;
    $("mockName").textContent = s.name;
    $("mockTagline").textContent = p.tagline;
    $("mockHours").textContent = "🕐 " + p.hours + "  ·  📍 " + p.location;
    $("mockServices").innerHTML = p.services.map(function (svc) {
      return "<li><span>" + esc(svc.name) + "</span><b>" + money(svc.price) + "</b></li>";
    }).join("");
    $("chatTitle").textContent = s.name + " Assistant";
    $("chatAvatar").textContent = (s.name.charAt(0) || "C").toUpperCase();
    $("tryList").innerHTML = p.tryAsking.map(function (q) {
      return '<button type="button" data-ask="' + esc(q) + '">“' + esc(q) + '”</button>';
    }).join("");
    Array.prototype.forEach.call($("tryList").querySelectorAll("[data-ask]"), function (btn) {
      btn.addEventListener("click", function () { sendUserMessage(btn.getAttribute("data-ask")); });
    });
  }

  // ---------- chat ----------
  function addMessage(who, text) {
    transcript.push({ who: who, text: text });
    var div = document.createElement("div");
    div.className = "msg " + who;
    div.textContent = text;
    $("chatLog").appendChild(div);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
    return div;
  }
  function botSay(text, quickReplies) {
    var token = chatToken;
    var typing = document.createElement("div");
    typing.className = "msg bot";
    typing.setAttribute("aria-hidden", "true");
    typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    $("chatLog").appendChild(typing);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
    window.setTimeout(function () {
      typing.remove();
      if (token !== chatToken) return; // chat was restarted meanwhile
      addMessage("bot", text);
      renderQuick(quickReplies || defaultQuick());
    }, 480);
  }
  function defaultQuick() {
    return ["Book / get a quote", "Prices", "Opening hours", "Where are you?", "Talk to a human"];
  }
  function renderQuick(items) {
    $("quickRow").innerHTML = items.map(function (item) {
      return '<button type="button" class="chip" data-chip="' + esc(item) + '">' + esc(item) + "</button>";
    }).join("");
    Array.prototype.forEach.call($("quickRow").querySelectorAll("[data-chip]"), function (btn) {
      btn.addEventListener("click", function () { sendUserMessage(btn.getAttribute("data-chip")); });
    });
  }
  function restartChat() {
    chatToken += 1;
    flow = null;
    transcript = [];
    $("chatLog").innerHTML = "";
    $("quickRow").innerHTML = "";
    var s = settings();
    var greeting = s.greeting;
    if (s.afterHours) greeting += "\n\nWe're closed right now, but I can still answer questions and take your details — the team will reply first thing.";
    botSay(greeting);
  }

  // ---------- lead flow ----------
  var URGENCIES = ["Today", "This week", "This month", "Just researching"];
  var PREFERRED = ["Morning", "Afternoon", "Evening", "Any time"];
  var BUDGETS = ["Under £50", "£50–£100", "£100–£200", "£200+"];

  function startFlow(preselectedService) {
    if (!settings().leadCapture) {
      botSay("You can book by calling us on " + preset().phone + " during opening hours (" + preset().hours + "). Anything else I can help with?");
      return;
    }
    flow = { step: "service", service: null, urgency: null, preferred: null, budget: null, name: null };
    if (preselectedService) { chooseService(preselectedService); return; }
    var list = preset().services.map(function (svc, i) {
      return (i + 1) + ". " + svc.name + " — " + money(svc.price);
    }).join("\n");
    botSay("Great, let's get you booked in. Which service do you need? (Type “cancel” any time to stop.)\n" + list,
      preset().services.map(function (svc) { return svc.name; }));
  }
  function chooseService(service) {
    flow.service = service;
    flow.step = "urgency";
    botSay(service.name + " is " + money(service.price) + " (" + service.duration + "). How soon do you need it?", URGENCIES);
  }
  function scoreLead(draft) {
    var urgencyPoints = { "Today": 40, "This week": 32, "This month": 20, "Just researching": 8 }[draft.urgency] || 8;
    var budgetCeiling = { "Under £50": 50, "£50–£100": 100, "£100–£200": 200, "£200+": 100000 }[draft.budget] || 0;
    var price = draft.service.price;
    var budgetPoints = price === 0 || budgetCeiling >= price ? 35 : (budgetCeiling >= price * 0.6 ? 22 : 10);
    return urgencyPoints + budgetPoints + 25; // +25 for a valid contact
  }
  function finishFlow(contact) {
    var score = scoreLead(flow);
    var lead = {
      name: flow.name, contact: contact, business: settings().name,
      service: flow.service.name, urgency: flow.urgency, preferred: flow.preferred || "",
      budget: flow.budget, score: score, status: "New", when: nowLabel()
    };
    state.leads.unshift(lead);
    countIntent("Booking");
    save(); renderDashboard(); renderHeroStats();
    var label = score >= 70 ? "🔥 Hot" : score >= 45 ? "Warm" : "Cold";
    $("lastLead").innerHTML = "<b>" + esc(lead.name) + "</b> · " + esc(lead.service) + "<br>" +
      esc(lead.urgency) + (lead.preferred ? " · " + esc(lead.preferred) : "") + " · Budget " + esc(lead.budget) +
      "<br>Score <b>" + score + "/100 (" + label + ")</b> · " + esc(lead.contact);
    addMessage("system", "✅ Lead captured and scored " + score + "/100 (" + label + ") — the owner sees it in the dashboard below.");
    flow = null;
    botSay("Thank you, " + lead.name.split(" ")[0] + " — you're all set. The " + settings().name +
      " team will contact you on " + contact + " to confirm your " + lead.service.toLowerCase() +
      (lead.preferred && lead.preferred !== "Any time" ? " (" + lead.preferred.toLowerCase() + " preferred)" : "") +
      ". If it's urgent, call " + preset().phone + ". Anything else I can help with?");
  }
  function handleFlowInput(text) {
    var lower = normalise(text);
    if (flow.step === "service") {
      var byNumber = parseInt(text, 10);
      var service = null;
      if (String(byNumber) === text.trim() && byNumber >= 1 && byNumber <= preset().services.length) service = preset().services[byNumber - 1];
      if (!service) service = matchService(lower);
      if (!service) {
        botSay("Sorry, I didn't catch that. Please tap one of the services below, or type its number.",
          preset().services.map(function (svc) { return svc.name; }));
        return true;
      }
      chooseService(service);
      return true;
    }
    if (flow.step === "urgency") {
      var urgency = URGENCIES.filter(function (u) { return lower.indexOf(" " + u.toLowerCase() + " ") !== -1; })[0];
      if (!urgency && containsAny(lower, ["asap", "now", "urgent", "emergency"])) urgency = "Today";
      if (!urgency && containsAny(lower, ["soon", "few days"])) urgency = "This week";
      if (!urgency && containsAny(lower, ["researching", "browsing", "just looking"])) urgency = "Just researching";
      if (!urgency) { botSay("How soon do you need it? Tap an option below.", URGENCIES); return true; }
      flow.urgency = urgency;
      flow.step = "preferred";
      botSay("And what time of day suits you best?", PREFERRED);
      return true;
    }
    if (flow.step === "preferred") {
      var preferred = PREFERRED.filter(function (t) { return lower.indexOf(t.toLowerCase()) !== -1; })[0];
      if (!preferred && containsAny(lower, ["any", "anytime", "flexible", "whenever"])) preferred = "Any time";
      if (!preferred) { botSay("Morning, afternoon, evening — or any time?", PREFERRED); return true; }
      flow.preferred = preferred;
      flow.step = "budget";
      botSay("And roughly what budget did you have in mind? It just helps the team prepare the right options.", BUDGETS);
      return true;
    }
    if (flow.step === "budget") {
      var budget = BUDGETS.filter(function (b) { return text.indexOf(b) !== -1; })[0];
      if (!budget) {
        var amount = parseFloat(text.replace(/[^0-9.]/g, ""));
        if (!isNaN(amount) && amount > 0) budget = amount < 50 ? BUDGETS[0] : amount <= 100 ? BUDGETS[1] : amount <= 200 ? BUDGETS[2] : BUDGETS[3];
      }
      if (!budget) { botSay("Tap a budget range below — a rough idea is fine.", BUDGETS); return true; }
      flow.budget = budget;
      flow.step = "name";
      botSay("Perfect. What's your name?", []);
      return true;
    }
    if (flow.step === "name") {
      var name = text.trim().replace(/\s+/g, " ");
      if (name.length < 2 || !/[a-zA-Z]/.test(name)) { botSay("Could I take your name so the team knows who to ask for?", []); return true; }
      flow.name = name.slice(0, 60);
      flow.step = "contact";
      botSay("Thanks " + flow.name.split(" ")[0] + ". What's the best phone number or email for the team to reach you on?", []);
      return true;
    }
    if (flow.step === "contact") {
      var contact = text.trim();
      var isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
      var digits = contact.replace(/\D/g, "");
      if (!isEmail && (digits.length < 7 || digits.length > 15)) {
        botSay("That doesn't look like a phone number or email — could you check it and send it again?", []);
        return true;
      }
      finishFlow(contact);
      return true;
    }
    return false;
  }

  // ---------- intent engine ----------
  function matchService(lower) {
    var best = null, bestScore = 0;
    preset().services.forEach(function (svc) {
      var score = 0;
      svc.keywords.forEach(function (kw) { if (wordMatch(lower, kw)) score += kw.length; });
      if (wordMatch(lower, svc.name)) score += 50;
      if (score > bestScore) { bestScore = score; best = svc; }
    });
    return bestScore > 0 ? best : null;
  }
  function countIntent(label) {
    state.intentCounts[label] = (state.intentCounts[label] || 0) + 1;
    state.answered += 1;
  }
  function counted(label) { countIntent(label); save(); renderDashboard(); renderHeroStats(); }
  function priceList() {
    return preset().services.map(function (svc) {
      return "• " + svc.name + " — " + money(svc.price) + " (" + svc.duration + ")";
    }).join("\n");
  }

  function answer(text) {
    var p = preset(), lower = normalise(text);

    // Custom FAQs taught by the owner win first.
    for (var i = 0; i < state.customFaqs.length; i++) {
      var faq = state.customFaqs[i];
      var words = faq.question.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
        .filter(function (w) { return w.length > 3; });
      var hits = words.filter(function (w) { return wordMatch(lower, w); }).length;
      if (words.length && hits >= Math.min(2, words.length)) {
        counted("Other");
        botSay(faq.answer);
        return;
      }
    }

    if (containsAny(lower, ["book", "booking", "quote", "appointment", "reserve", "get started", "sign up", "enquire", "enquiry", "inquiry"])) {
      startFlow(matchService(lower));
      return;
    }
    var service = matchService(lower);
    if (service && containsAny(lower, ["how much", "price", "cost", "charge", "fee", "£"])) {
      counted("Price");
      botSay(service.name + " is " + money(service.price) + " and takes about " + service.duration +
        ". Would you like me to take your details so the team can book you in?",
        ["Book / get a quote", "Prices", "Opening hours", "Talk to a human"]);
      return;
    }
    if (containsAny(lower, ["open", "opening", "hours", "close", "closing", "saturday", "sunday", "when are you"])) {
      counted("Opening hours");
      botSay("Our opening hours are " + p.hours + "." +
        (settings().afterHours ? " We're closed right now, but I can take your details and the team will reply first thing." : ""));
      return;
    }
    if (containsAny(lower, ["where", "location", "address", "based", "directions", "cover", "area", "near"])) {
      counted("Location");
      botSay(p.location);
      return;
    }
    // Specific FAQ / service matches beat the generic lists below, so
    // "Do you offer whitening?" answers about whitening, not everything.
    for (var j = 0; j < p.faqs.length; j++) {
      if (containsAny(lower, p.faqs[j].keywords)) {
        counted("Other");
        botSay(p.faqs[j].answer);
        return;
      }
    }
    if (service) {
      counted("Services");
      botSay("Yes — " + service.name.toLowerCase() + " is " + money(service.price) + " (" + service.duration +
        "). Shall I take your details so the team can arrange it?",
        ["Book / get a quote", "Prices", "Opening hours", "Talk to a human"]);
      return;
    }
    if (containsAny(lower, ["how much", "price", "prices", "cost", "charge", "fees", "rate", "rates"])) {
      counted("Price");
      botSay("Here are our prices:\n" + priceList() + "\n\nTap “Book / get a quote” and I'll take your details in under a minute.");
      return;
    }
    if (containsAny(lower, ["service", "services", "offer", "do you do", "what do you", "treatments", "menu"])) {
      counted("Services");
      botSay("Here's what we offer:\n" + priceList());
      return;
    }
    if (containsAny(lower, ["human", "person", "call", "phone", "speak to", "talk to", "real", "someone", "agent"])) {
      counted("Other");
      botSay("Of course — you can call the team on " + p.phone + " (" + p.hours + "). Or leave your details with me and they'll call you back with this conversation attached, so you won't have to repeat yourself.",
        ["Book / get a quote", "Opening hours"]);
      return;
    }
    if (containsAny(lower, ["hello", "hi", "hey", "good morning", "good afternoon", "good evening"])) {
      counted("Other");
      botSay("Hello! Ask me about prices, opening hours or booking — or tap “Book / get a quote” and I'll sort everything in under a minute.");
      return;
    }
    if (containsAny(lower, ["thank", "thanks", "great", "perfect", "brilliant"])) {
      counted("Other");
      botSay("You're very welcome. Anything else I can help with?");
      return;
    }

    // Unknown: log it for the owner instead of losing the customer.
    state.unansweredCount += 1;
    if (state.unanswered.indexOf(text) === -1) state.unanswered.unshift(text);
    state.unanswered = state.unanswered.slice(0, 8);
    save(); renderDashboard(); renderHeroStats();
    botSay("Good question — I don't have that answer yet, so I've passed it to the team (you'll see it in the owner dashboard below). " +
      "Meanwhile, I can help with prices, opening hours and booking, or the team is on " + p.phone + ".");
  }

  function sendUserMessage(text) {
    var clean = String(text || "").trim();
    if (!clean) return;
    addMessage("user", clean);
    $("quickRow").innerHTML = "";
    // Cancel must work mid-flow, so it is checked before the flow handler.
    if (flow && containsAny(normalise(clean), ["cancel", "stop", "never mind", "nevermind", "forget it"])) {
      flow = null;
      botSay("No problem, I've cancelled that. Anything else I can help with?");
      return;
    }
    if (flow && handleFlowInput(clean)) return;
    answer(clean);
  }

  // ---------- dashboard ----------
  function renderHeroStats() {
    $("heroAnswered").textContent = state.answered;
    $("heroLeads").textContent = state.leads.length;
  }
  function contactLink(contact) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact)) {
      return '<a href="mailto:' + esc(contact) + '">' + esc(contact) + "</a>";
    }
    var digits = contact.replace(/[^\d+]/g, "");
    if (digits.replace(/\D/g, "").length >= 7) {
      return '<a href="tel:' + esc(digits) + '">' + esc(contact) + "</a>";
    }
    return esc(contact);
  }
  function renderDashboard() {
    var hot = state.leads.filter(function (l) { return l.score >= 70; }).length;
    var total = state.answered + state.unansweredCount;
    $("statAnswered").textContent = state.answered;
    $("statLeads").textContent = state.leads.length;
    $("statHot").textContent = hot;
    $("statRate").textContent = total ? Math.round((state.answered / total) * 100) + "%" : "—";

    var query = ($("leadSearch").value || "").toLowerCase();
    var filter = $("leadFilter").value;
    var visible = state.leads.map(function (l, idx) { return { lead: l, idx: idx }; }).filter(function (row) {
      var l = row.lead;
      if (filter === "hot" && l.score < 70) return false;
      if (filter !== "all" && filter !== "hot" && l.status !== filter) return false;
      if (query) {
        var hay = (l.name + " " + l.contact + " " + l.business + " " + l.service).toLowerCase();
        if (hay.indexOf(query) === -1) return false;
      }
      return true;
    });
    $("leadEmpty").style.display = visible.length ? "none" : "block";
    $("leadEmpty").textContent = state.leads.length
      ? "No leads match that search/filter."
      : "No leads yet — complete the booking flow in the demo above and the lead will appear here.";
    $("leadRows").innerHTML = visible.map(function (row) {
      var l = row.lead;
      var cls = l.score >= 70 ? "hot" : l.score >= 45 ? "warm" : "cold";
      var label = l.score >= 70 ? "🔥 " : "";
      var options = ["New", "Contacted", "Booked", "Lost"].map(function (s) {
        return '<option value="' + s + '"' + (l.status === s ? " selected" : "") + ">" + s + "</option>";
      }).join("");
      return "<tr><td><b>" + esc(l.name) + "</b><small>" + contactLink(l.contact) + "</small><small>" + esc(l.business) + (l.when ? " · " + esc(l.when) : "") + "</small></td>" +
        "<td>" + esc(l.service) + (l.preferred ? "<small>Prefers: " + esc(l.preferred) + "</small>" : "") + "</td>" +
        "<td>" + esc(l.urgency) + "</td><td>" + esc(l.budget) + "</td>" +
        '<td><span class="badge ' + cls + '">' + label + l.score + "</span></td>" +
        '<td><select class="status-select" data-status="' + row.idx + '" aria-label="Status for ' + esc(l.name) + '">' + options + "</select></td>" +
        '<td><button type="button" class="icon-btn" data-del-lead="' + row.idx + '" aria-label="Delete lead ' + esc(l.name) + '" title="Delete lead">✕</button></td></tr>';
    }).join("");
    Array.prototype.forEach.call($("leadRows").querySelectorAll("[data-status]"), function (sel) {
      sel.addEventListener("change", function () {
        state.leads[parseInt(sel.getAttribute("data-status"), 10)].status = sel.value;
        save(); renderDashboard();
      });
    });
    Array.prototype.forEach.call($("leadRows").querySelectorAll("[data-del-lead]"), function (btn) {
      btn.addEventListener("click", function () {
        state.leads.splice(parseInt(btn.getAttribute("data-del-lead"), 10), 1);
        save(); renderDashboard(); renderHeroStats();
      });
    });

    $("unansweredList").innerHTML = state.unanswered.length
      ? state.unanswered.map(function (q, i) {
          return '<li><button type="button" class="teach-btn" data-teach="' + i + '" title="Teach the assistant this answer">“' + esc(q) + '”</button><span aria-hidden="true">→</span></li>';
        }).join("")
      : "<li>Nothing unanswered — the assistant covered everything.</li>";
    Array.prototype.forEach.call($("unansweredList").querySelectorAll("[data-teach]"), function (btn) {
      btn.addEventListener("click", function () {
        $("faqQuestion").value = state.unanswered[parseInt(btn.getAttribute("data-teach"), 10)] || "";
        $("teachCard").scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(function () { $("faqAnswer").focus(); }, 450);
      });
    });
    drawChart();
  }
  function drawChart() {
    var canvas = $("intentChart");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    // HiDPI + fluid width so the chart stays sharp at every screen size.
    var cssW = canvas.parentElement ? Math.min(canvas.parentElement.clientWidth - 4, 560) : 520;
    if (cssW < 240) cssW = 240;
    var cssH = 260, dpr = window.devicePixelRatio || 1;
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var entries = Object.keys(state.intentCounts).map(function (k) {
      return { label: k, value: state.intentCounts[k] };
    }).sort(function (a, b) { return b.value - a.value; });
    var max = Math.max.apply(null, entries.map(function (e) { return e.value; }).concat([1]));
    var W = cssW, H = cssH;
    ctx.clearRect(0, 0, W, H);
    var rowH = Math.min(40, (H - 12) / entries.length);
    ctx.font = "600 13.5px Inter, 'Segoe UI', system-ui, sans-serif";
    entries.forEach(function (e, i) {
      var y = 6 + i * rowH;
      ctx.fillStyle = "#54687c";
      ctx.fillText(e.label, 0, y + rowH / 2 + 5);
      var barX = 112, barW = Math.max((W - barX - 42) * (e.value / max), 4);
      ctx.fillStyle = settings().accent;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(barX, y + 5, barW, rowH - 12, 7);
      else ctx.rect(barX, y + 5, barW, rowH - 12);
      ctx.fill();
      ctx.fillStyle = "#122334";
      ctx.fillText(String(e.value), barX + barW + 8, y + rowH / 2 + 5);
    });
  }

  // ---------- customise + embed ----------
  function renderSettingsForm() {
    var s = settings();
    $("setName").value = s.name;
    $("setGreeting").value = s.greeting;
    $("setAccent").value = s.accent;
    $("setLeadCapture").checked = s.leadCapture;
    $("setAfterHours").checked = s.afterHours;
  }
  function renderCustomFaqs() {
    $("customFaqList").innerHTML = state.customFaqs.length
      ? state.customFaqs.map(function (f, i) {
          return "<li><span><b>" + esc(f.question) + "</b><br>" + esc(f.answer) +
            '</span><button type="button" class="del-btn" data-del-faq="' + i + '">Delete</button></li>';
        }).join("")
      : "<li>No custom FAQs yet — add one above, then ask it in the chat.</li>";
    Array.prototype.forEach.call($("customFaqList").querySelectorAll("[data-del-faq]"), function (btn) {
      btn.addEventListener("click", function () {
        state.customFaqs.splice(parseInt(btn.getAttribute("data-del-faq"), 10), 1);
        save(); renderCustomFaqs();
      });
    });
  }
  function renderEmbed() {
    var s = settings();
    $("embedCode").textContent =
      "<!-- ChatFlow assistant for " + s.name + " -->\n" +
      '<script src="https://cdn.chatflow.example/widget.js"\n' +
      '        data-business="' + s.name.replace(/"/g, "") + '"\n' +
      '        data-accent="' + s.accent + '"\n' +
      '        data-lead-capture="' + (s.leadCapture ? "on" : "off") + '"\n' +
      '        data-greeting="' + s.greeting.replace(/"/g, "'").slice(0, 120) + '"><\/script>';
  }
  function copyText(text, msgEl, doneText) {
    function done(ok) { if (msgEl) msgEl.textContent = ok ? doneText : "Copy failed — select the text and copy it manually."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      done(ok);
    }
  }

  function renderAll() {
    renderPresets();
    renderMock();
    renderDashboard();
    renderHeroStats();
    renderSettingsForm();
    renderCustomFaqs();
    renderEmbed();
  }

  // ---------- wiring ----------
  var menuBtn = $("menuBtn"), mainNav = $("mainNav");
  menuBtn.addEventListener("click", function () {
    var open = mainNav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  Array.prototype.forEach.call(mainNav.querySelectorAll("a"), function (a) {
    a.addEventListener("click", function () {
      mainNav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      menuBtn.setAttribute("aria-label", "Open menu");
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && mainNav.classList.contains("open")) {
      mainNav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      menuBtn.focus();
    }
  });

  $("chatForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var value = $("chatInput").value;
    $("chatInput").value = "";
    sendUserMessage(value);
  });
  $("restartChat").addEventListener("click", restartChat);
  $("leadSearch").addEventListener("input", renderDashboard);
  $("leadFilter").addEventListener("change", renderDashboard);
  var resizeTimer = null;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(drawChart, 150);
  });

  $("applySettings").addEventListener("click", function () {
    var s = settings();
    s.name = $("setName").value.trim().slice(0, 60) || preset().name;
    s.greeting = $("setGreeting").value.trim().slice(0, 240) || preset().greeting;
    s.accent = /^#[0-9a-f]{6}$/i.test($("setAccent").value) ? $("setAccent").value : preset().accent;
    s.leadCapture = $("setLeadCapture").checked;
    s.afterHours = $("setAfterHours").checked;
    save(); renderAll(); restartChat();
    $("settingsMsg").textContent = "Applied — the widget above now uses these settings.";
    $("demo").scrollIntoView({ behavior: "smooth" });
  });
  $("addFaq").addEventListener("click", function () {
    var q = $("faqQuestion").value.trim(), a = $("faqAnswer").value.trim();
    if (q.length < 4 || a.length < 4) {
      $("faqMsg").textContent = "Please write both the question and the answer.";
      return;
    }
    var normQ = q.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    var duplicate = state.customFaqs.some(function (f) {
      return f.question.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim() === normQ;
    });
    if (duplicate) {
      $("faqMsg").textContent = "That FAQ already exists — delete the old one first if you want to change the answer.";
      return;
    }
    state.customFaqs.unshift({ question: q, answer: a });
    state.unanswered = state.unanswered.filter(function (u) { return u.toLowerCase() !== q.toLowerCase(); });
    save(); renderCustomFaqs(); renderDashboard();
    $("faqQuestion").value = ""; $("faqAnswer").value = "";
    $("faqMsg").textContent = "FAQ added — now ask it in the chat above and the assistant will answer it.";
  });
  $("exportCsv").addEventListener("click", function () {
    var rows = [["Name", "Contact", "Business", "Service", "Urgency", "Preferred time", "Budget", "Score", "Status", "When"]];
    state.leads.forEach(function (l) {
      rows.push([l.name, l.contact, l.business, l.service, l.urgency, l.preferred || "", l.budget, l.score, l.status, l.when]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (cell) {
        var v = String(cell == null ? "" : cell);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // neutralise spreadsheet formula injection
        return '"' + v.replace(/"/g, '""') + '"';
      }).join(",");
    }).join("\r\n");
    var blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "chatflow-leads.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $("clearLeads").addEventListener("click", function () {
    if (!state.leads.length) return;
    if (!window.confirm("Delete all " + state.leads.length + " captured leads? This cannot be undone.")) return;
    state.leads = [];
    save(); renderDashboard(); renderHeroStats();
  });
  $("copyEmbed").addEventListener("click", function () {
    copyText($("embedCode").textContent, $("embedMsg"), "Embed snippet copied.");
  });
  $("copyTranscript").addEventListener("click", function () {
    var text = transcript.map(function (m) {
      return (m.who === "user" ? "Customer: " : m.who === "bot" ? "Assistant: " : "") + m.text;
    }).join("\n\n");
    copyText(text || "No conversation yet.", $("embedMsg"), "Chat transcript copied.");
  });
  $("resetDemo").addEventListener("click", function () {
    if (!window.confirm("Reset the whole demo? Leads, custom FAQs and settings will return to the starting state.")) return;
    state = freshState();
    $("leadSearch").value = "";
    $("leadFilter").value = "all";
    save(); renderAll(); restartChat();
    $("lastLead").textContent = "No lead yet in this session — complete the “Book / get a quote” flow and it will appear here and in the dashboard.";
    $("embedMsg").textContent = "Demo reset to its starting state.";
  });

  renderAll();
  restartChat();
})();
