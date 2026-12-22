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
  var state;
  try {
    var saved = window.localStorage.getItem(STORAGE_KEY);
    state = saved ? JSON.parse(saved) : freshState();
    if (!state.settingsMap || !state.leads) state = freshState();
  } catch (e) { state = freshState(); }

  var flow = null;        // { step, service, urgency, budget, name }
  var transcript = [];    // { who, text }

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
        '" data-preset="' + p.id + '"><strong>' + esc(p.name) + "</strong><small>" + esc(p.industry) + "</small></button>";
    }).join("");
    Array.prototype.forEach.call($("presetRow").querySelectorAll("[data-preset]"), function (btn) {
      btn.addEventListener("click", function () {
        state.presetId = btn.getAttribute("data-preset");
        save(); renderAll(); restartChat();
      });
    });
  }

  function renderMock() {
    var p = preset(), s = settings();
    document.documentElement.style.setProperty("--accent", s.accent);
    $("mockUrl").textContent = p.url;
    $("mockName").textContent = s.name;
    $("mockTagline").textContent = p.tagline;
    $("mockHours").textContent = "🕐 " + p.hours + "  ·  📍 " + p.location;
    $("mockServices").innerHTML = p.services.map(function (svc) {
      return "<li><span>" + esc(svc.name) + "</span><b>" + money(svc.price) + "</b></li>";
    }).join("");
    $("chatTitle").textContent = s.name + " Assistant";
    $("chatAvatar").textContent = s.name.charAt(0).toUpperCase();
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
    var typing = document.createElement("div");
    typing.className = "msg bot";
    typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
    $("chatLog").appendChild(typing);
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
    window.setTimeout(function () {
      typing.remove();
      addMessage("bot", text);
      renderQuick(quickReplies || defaultQuick());
    }, 480);
  }
  function defaultQuick() {
    return ["Book / get a quote", "Prices", "Opening hours", "Where are you?"];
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
    flow = null;
    transcript = [];
    $("chatLog").innerHTML = "";
    var s = settings();
    var greeting = s.greeting;
    if (s.afterHours) greeting += "\n\nWe're closed right now, but I can still answer questions and take your details — the team will reply first thing.";
    botSay(greeting);
  }

  // ---------- lead flow ----------
  var URGENCIES = ["Today", "This week", "This month", "Just researching"];
  var BUDGETS = ["Under £50", "£50–£100", "£100–£200", "£200+"];

  function startFlow(preselectedService) {
    if (!settings().leadCapture) {
      botSay("You can book by calling us on " + preset().phone + " during opening hours (" + preset().hours + "). Anything else I can help with?");
      return;
    }
    flow = { step: "service", service: null, urgency: null, budget: null, name: null };
    if (preselectedService) { chooseService(preselectedService); return; }
    var list = preset().services.map(function (svc, i) {
      return (i + 1) + ". " + svc.name + " — " + money(svc.price);
    }).join("\n");
    botSay("Great, let's get you booked in. Which service do you need?\n" + list,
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
      service: flow.service.name, urgency: flow.urgency, budget: flow.budget,
      score: score, when: "Just now"
    };
    state.leads.unshift(lead);
    countIntent("Booking");
    save(); renderDashboard(); renderHeroStats();
    var label = score >= 70 ? "🔥 Hot" : score >= 45 ? "Warm" : "Cold";
    $("lastLead").innerHTML = "<b>" + esc(lead.name) + "</b> · " + esc(lead.service) + "<br>" +
      esc(lead.urgency) + " · Budget " + esc(lead.budget) + "<br>Score <b>" + score + "/100 (" + label + ")</b> · " + esc(lead.contact);
    addMessage("system", "✅ Lead captured and scored " + score + "/100 (" + label + ") — the owner sees it in the dashboard below.");
    flow = null;
    botSay("Thank you, " + lead.name.split(" ")[0] + " — you're all set. The " + settings().name +
      " team will contact you on " + contact + " to confirm your " + lead.service.toLowerCase() +
      ". If it's urgent, call " + preset().phone + ". Anything else I can help with?");
  }
  function handleFlowInput(text) {
    var lower = normalise(text);
    if (flow.step === "service") {
      var byNumber = parseInt(text, 10);
      var service = null;
      if (byNumber >= 1 && byNumber <= preset().services.length) service = preset().services[byNumber - 1];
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
      var urgency = URGENCIES.filter(function (u) { return lower.indexOf(u.toLowerCase()) !== -1; })[0];
      if (!urgency && containsAny(lower, ["asap", "now", "urgent", "emergency"])) urgency = "Today";
      if (!urgency && containsAny(lower, ["soon", "few days"])) urgency = "This week";
      if (!urgency) { botSay("How soon do you need it? Tap an option below.", URGENCIES); return true; }
      flow.urgency = urgency;
      flow.step = "budget";
      botSay("And roughly what budget did you have in mind? It just helps the team prepare the right options.", BUDGETS);
      return true;
    }
    if (flow.step === "budget") {
      var budget = BUDGETS.filter(function (b) { return text.indexOf(b) !== -1; })[0];
      if (!budget) {
        var amount = parseFloat(text.replace(/[^0-9.]/g, ""));
        if (!isNaN(amount)) budget = amount < 50 ? BUDGETS[0] : amount <= 100 ? BUDGETS[1] : amount <= 200 ? BUDGETS[2] : BUDGETS[3];
      }
      if (!budget) { botSay("Tap a budget range below — a rough idea is fine.", BUDGETS); return true; }
      flow.budget = budget;
      flow.step = "name";
      botSay("Perfect. What's your name?", []);
      return true;
    }
    if (flow.step === "name") {
      var name = text.trim().replace(/\s+/g, " ");
      if (name.length < 2) { botSay("Could I take your name so the team knows who to ask for?", []); return true; }
      flow.name = name;
      flow.step = "contact";
      botSay("Thanks " + name.split(" ")[0] + ". What's the best phone number or email for the team to reach you on?", []);
      return true;
    }
    if (flow.step === "contact") {
      var contact = text.trim();
      var isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
      var digits = contact.replace(/\D/g, "");
      if (!isEmail && digits.length < 7) {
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
      var hits = words.filter(function (w) { return lower.indexOf(w) !== -1; }).length;
      if (words.length && hits >= Math.min(2, words.length)) {
        countIntent("Other"); save(); renderDashboard(); renderHeroStats();
        botSay(faq.answer);
        return;
      }
    }

    if (containsAny(lower, ["book", "booking", "quote", "appointment", "reserve", "get started", "sign up", "enquire", "inquiry"])) {
      startFlow(matchService(lower));
      return;
    }
    var service = matchService(lower);
    if (service && containsAny(lower, ["how much", "price", "cost", "charge", "fee", "£"])) {
      countIntent("Price"); save(); renderDashboard(); renderHeroStats();
      botSay(service.name + " is " + money(service.price) + " and takes about " + service.duration +
        ". Would you like me to take your details so the team can book you in?",
        ["Book / get a quote", "Prices", "Opening hours"]);
      return;
    }
    if (containsAny(lower, ["how much", "price", "prices", "cost", "charge", "fees", "rate", "rates"])) {
      countIntent("Price"); save(); renderDashboard(); renderHeroStats();
      botSay("Here are our prices:\n" + priceList() + "\n\nTap “Book / get a quote” and I'll take your details in under a minute.");
      return;
    }
    if (containsAny(lower, ["open", "opening", "hours", "close", "closing", "saturday", "sunday", "when are you"])) {
      countIntent("Opening hours"); save(); renderDashboard(); renderHeroStats();
      botSay("Our opening hours are " + p.hours + "." +
        (settings().afterHours ? " We're closed right now, but I can take your details and the team will reply first thing." : ""));
      return;
    }
    if (containsAny(lower, ["where", "location", "address", "based", "directions", "cover", "area", "near"])) {
      countIntent("Location"); save(); renderDashboard(); renderHeroStats();
      botSay(p.location);
      return;
    }
    if (containsAny(lower, ["service", "services", "offer", "do you do", "what do you", "treatments", "menu"])) {
      countIntent("Services"); save(); renderDashboard(); renderHeroStats();
      botSay("Here's what we offer:\n" + priceList());
      return;
    }
    for (var j = 0; j < p.faqs.length; j++) {
      if (containsAny(lower, p.faqs[j].keywords)) {
        countIntent("Other"); save(); renderDashboard(); renderHeroStats();
        botSay(p.faqs[j].answer);
        return;
      }
    }
    if (service) {
      countIntent("Services"); save(); renderDashboard(); renderHeroStats();
      botSay("Yes — " + service.name.toLowerCase() + " is " + money(service.price) + " (" + service.duration +
        "). Shall I take your details so the team can arrange it?",
        ["Book / get a quote", "Prices", "Opening hours"]);
      return;
    }
    if (containsAny(lower, ["human", "person", "call", "phone", "speak to", "talk to", "real"])) {
      countIntent("Other"); save(); renderDashboard(); renderHeroStats();
      botSay("Of course — you can call the team on " + p.phone + " (" + p.hours + "). Or leave your details with me and they'll call you back.",
        ["Book / get a quote", "Opening hours"]);
      return;
    }
    if (containsAny(lower, ["hello", "hi ", "hey", "good morning", "good afternoon", "good evening"])) {
      countIntent("Other"); save(); renderDashboard(); renderHeroStats();
      botSay("Hello! Ask me about prices, opening hours or booking — or tap “Book / get a quote” and I'll sort everything in under a minute.");
      return;
    }
    if (containsAny(lower, ["thank", "thanks", "great", "perfect", "brilliant"])) {
      countIntent("Other"); save(); renderDashboard(); renderHeroStats();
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
    if (flow && handleFlowInput(clean)) return;
    if (containsAny(normalise(clean), ["cancel", "stop", "never mind", "nevermind"]) && flow) {
      flow = null;
      botSay("No problem, I've cancelled that. Anything else I can help with?");
      return;
    }
    answer(clean);
  }

  // ---------- dashboard ----------
  function renderHeroStats() {
    $("heroAnswered").textContent = state.answered;
    $("heroLeads").textContent = state.leads.length;
  }
  function renderDashboard() {
    var hot = state.leads.filter(function (l) { return l.score >= 70; }).length;
    var total = state.answered + state.unansweredCount;
    $("statAnswered").textContent = state.answered;
    $("statLeads").textContent = state.leads.length;
    $("statHot").textContent = hot;
    $("statRate").textContent = total ? Math.round((state.answered / total) * 100) + "%" : "—";
    $("leadEmpty").style.display = state.leads.length ? "none" : "block";
    $("leadRows").innerHTML = state.leads.map(function (l) {
      var cls = l.score >= 70 ? "hot" : l.score >= 45 ? "warm" : "cold";
      var label = l.score >= 70 ? "🔥 " : "";
      return "<tr><td><b>" + esc(l.name) + "</b><small>" + esc(l.contact) + "</small><small>" + esc(l.business) + "</small></td>" +
        "<td>" + esc(l.service) + "</td><td>" + esc(l.urgency) + "</td><td>" + esc(l.budget) + "</td>" +
        '<td><span class="badge ' + cls + '">' + label + l.score + "</span></td><td>" + esc(l.when) + "</td></tr>";
    }).join("");
    $("unansweredList").innerHTML = state.unanswered.length
      ? state.unanswered.map(function (q) { return "<li><span>“" + esc(q) + "”</span></li>"; }).join("")
      : "<li>Nothing unanswered — the assistant covered everything.</li>";
    drawChart();
  }
  function drawChart() {
    var canvas = $("intentChart");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var entries = Object.keys(state.intentCounts).map(function (k) {
      return { label: k, value: state.intentCounts[k] };
    }).sort(function (a, b) { return b.value - a.value; });
    var max = Math.max.apply(null, entries.map(function (e) { return e.value; }).concat([1]));
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    var rowH = Math.min(38, (H - 10) / entries.length);
    ctx.font = "14px 'Segoe UI', system-ui, sans-serif";
    entries.forEach(function (e, i) {
      var y = 8 + i * rowH;
      ctx.fillStyle = "#33465c";
      ctx.fillText(e.label, 0, y + rowH / 2 + 5);
      var barX = 118, barW = (W - barX - 44) * (e.value / max);
      ctx.fillStyle = settings().accent;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(barX, y + 4, Math.max(barW, 4), rowH - 10, 6);
      else ctx.rect(barX, y + 4, Math.max(barW, 4), rowH - 10);
      ctx.fill();
      ctx.fillStyle = "#14202e";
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
            '</span><button type="button" data-del-faq="' + i + '">Delete</button></li>';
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
    function done() { if (msgEl) msgEl.textContent = doneText; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) { /* clipboard unavailable */ }
      ta.remove();
      done();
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
  $("chatForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var value = $("chatInput").value;
    $("chatInput").value = "";
    sendUserMessage(value);
  });
  $("restartChat").addEventListener("click", restartChat);
  $("applySettings").addEventListener("click", function () {
    var s = settings();
    s.name = $("setName").value.trim() || preset().name;
    s.greeting = $("setGreeting").value.trim() || preset().greeting;
    s.accent = $("setAccent").value;
    s.leadCapture = $("setLeadCapture").checked;
    s.afterHours = $("setAfterHours").checked;
    save(); renderAll(); restartChat();
    $("settingsMsg").textContent = "Applied — the widget above now uses these settings.";
  });
  $("addFaq").addEventListener("click", function () {
    var q = $("faqQuestion").value.trim(), a = $("faqAnswer").value.trim();
    if (q.length < 4 || a.length < 4) {
      $("faqMsg").textContent = "Please write both the question and the answer.";
      return;
    }
    state.customFaqs.unshift({ question: q, answer: a });
    state.unanswered = state.unanswered.filter(function (u) { return u !== q; });
    save(); renderCustomFaqs(); renderDashboard();
    $("faqQuestion").value = ""; $("faqAnswer").value = "";
    $("faqMsg").textContent = "FAQ added — now ask it in the chat above and the assistant will answer it.";
  });
  $("exportCsv").addEventListener("click", function () {
    var rows = [["Name", "Contact", "Business", "Service", "Urgency", "Budget", "Score", "When"]];
    state.leads.forEach(function (l) {
      rows.push([l.name, l.contact, l.business, l.service, l.urgency, l.budget, l.score, l.when]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (cell) { return '"' + String(cell).replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");
    var blob = new Blob([csv], { type: "text/csv" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "chatflow-leads.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  $("clearLeads").addEventListener("click", function () {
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
    state = freshState();
    save(); renderAll(); restartChat();
    $("lastLead").textContent = "No lead yet in this session — complete the “Book / get a quote” flow and it will appear here and in the dashboard.";
    $("embedMsg").textContent = "Demo reset to its starting state.";
  });

  renderAll();
  restartChat();
})();
