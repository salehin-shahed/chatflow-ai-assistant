# ChatFlow — AI Website Assistant & Lead Capture

A website assistant demo for small businesses: it answers the questions
customers actually ask (price, opening hours, location, services), then runs a
short qualification flow — **service → urgency → preferred time → budget → name → contact** —
and scores every captured lead **hot / warm / cold** so the owner calls the
best leads first.

**Live demo:** https://salehin-shahed.github.io/chatflow-ai-assistant/

## What it does

- **Four demo businesses** (dental clinic, cleaning company, hair salon,
  plumbing & heating), each with its own services, prices and FAQs — the
  assistant answers like it was trained on that business's own website.
- **Intent matching, not exact keywords** — “I have toothache, can I be seen
  today?” and “how much is whitening?” both land on the right answer.
- **Lead qualification flow** with quick-reply chips, validation (real email
  or phone required), and a transparent 0–100 score: urgency (40) + budget
  fit against the service price (35) + valid contact (25).
- **Owner dashboard** — captured leads with score badges, search/filter, a
  New → Contacted → Booked → Lost status pipeline, tap-to-call/email contacts,
  questions answered, answer rate, a HiDPI canvas chart of what customers ask
  most, CSV export, and an **unanswered-questions log** (tap one to teach the
  answer) so nothing a customer asks is silently lost.
- **Human handoff + after-hours mode** — complex questions route to a real
  person with context; after hours the assistant stays honest, keeps answering
  and still captures the lead.
- **Customise panel** — business name, greeting, accent colour, lead-capture
  and after-hours toggles, plus teach-it-a-new-FAQ (the assistant answers it
  immediately, and matching unanswered questions clear from the log).
- **Embed snippet generator** — one script tag configured from your settings,
  ready to copy onto any website.
- Everything persists in `localStorage`; no account, no server, no API key.

## Tech

Pure **HTML, CSS and JavaScript** — no framework, no build step, no
dependencies and no external images (Google Fonts with system-font fallback). The answer engine
is rule-based intent matching; in production the same widget connects to an
LLM trained on the business's own pages (RAG), with this flow as the safe
fallback and the lead-scoring/dashboard layer unchanged.

## Run it

Open `index.html` in any browser, or serve the folder:

```bash
npx serve .
```

Then pick a business, ask “How much is it?” or tap **Book / get a quote** and
complete the flow — your lead appears, scored, in the owner dashboard.

## Why I built it

Part of my daily GitHub project series, and a working demo of the “AI website
assistant” service I offer small businesses through FlowCraft Agency: most
local businesses lose enquiries that arrive after hours or while they're busy
with customers. An assistant that answers instantly and hands over scored,
ready-to-call leads turns a brochure website into a member of staff.

— Salehin Shahed, Freelance Webflow Developer · Founder & CEO, FlowCraft Agency
