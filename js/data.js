// ChatFlow demo data — four fictional small businesses.
// Each preset carries its own services, prices and FAQs so the assistant
// answers like it was trained on that business's own website.
window.CHATFLOW_DATA = {
  presets: [
    {
      id: "dental",
      name: "SmileCare Dental",
      industry: "Dental clinic",
      tagline: "Gentle, modern dentistry in the heart of town.",
      url: "smilecare-dental.example",
      accent: "#0e7c86",
      hours: "Mon–Fri 9:00–17:30 · Sat 9:00–13:00 · Sun closed",
      location: "14 High Street, next to the library. Free parking behind the clinic.",
      phone: "01632 960 214",
      greeting: "Hi, I'm the SmileCare assistant. I can help with prices, opening hours and booking an appointment. What do you need today?",
      services: [
        { name: "New patient check-up", price: 49, duration: "30 min", keywords: ["check up", "checkup", "check-up", "examination", "new patient"] },
        { name: "Teeth whitening", price: 249, duration: "60 min", keywords: ["whitening", "white teeth", "bleaching"] },
        { name: "Hygiene clean & polish", price: 75, duration: "45 min", keywords: ["hygiene", "clean", "polish", "scale"] },
        { name: "Emergency appointment", price: 95, duration: "30 min", keywords: ["emergency", "toothache", "pain", "broken tooth", "urgent"] },
        { name: "Invisalign consultation", price: 0, duration: "45 min", keywords: ["invisalign", "braces", "straighten", "aligner", "aligners"] }
      ],
      faqs: [
        { intent: "parking", keywords: ["park", "parking", "car"], answer: "There is free parking directly behind the clinic on Mill Lane, plus a pay-and-display car park two minutes away." },
        { intent: "nhs", keywords: ["nhs", "insurance", "plan", "denplan"], answer: "We are a private practice, and we accept most dental insurance plans. Monthly care plans start at £18 and include two check-ups and two hygiene visits a year." },
        { intent: "kids", keywords: ["child", "children", "kids", "son", "daughter"], answer: "Children under 16 are seen free with a registered adult, and our Saturday morning slots are reserved for families." },
        { intent: "nervous", keywords: ["nervous", "scared", "anxious", "afraid", "phobia"], answer: "You are not alone — about a third of our patients feel nervous. We offer longer, slower appointments, noise-cancelling headphones and sedation on request." }
      ],
      tryAsking: ["How much is teeth whitening?", "Are you open on Saturday?", "I have toothache, can I be seen today?", "Where are you based?", "Do you see children?"]
    },
    {
      id: "cleaning",
      name: "BrightClean Homes",
      industry: "Cleaning company",
      tagline: "Trusted local cleaners, same friendly face every visit.",
      url: "brightclean-homes.example",
      accent: "#2563eb",
      hours: "Mon–Sat 8:00–18:00 · Sun closed",
      location: "We cover homes within 10 miles of the town centre.",
      phone: "01632 960 882",
      greeting: "Hello from BrightClean! Ask me about prices, regular cleans or a one-off deep clean — or tap below and I'll get you a quote.",
      services: [
        { name: "Regular weekly clean (2 hrs)", price: 36, duration: "2 hrs", keywords: ["weekly", "regular", "cleaning", "fortnightly", "every week"] },
        { name: "Deep clean", price: 149, duration: "half day", keywords: ["deep clean", "spring clean", "one off", "one-off"] },
        { name: "End of tenancy clean", price: 199, duration: "full day", keywords: ["end of tenancy", "moving", "move out", "landlord"] },
        { name: "Oven clean", price: 55, duration: "90 min", keywords: ["oven"] },
        { name: "Carpet clean (per room)", price: 40, duration: "45 min", keywords: ["carpet", "rug"] }
      ],
      faqs: [
        { intent: "products", keywords: ["products", "equipment", "supplies", "bring"], answer: "Our cleaners bring all products and equipment, including eco-friendly options at no extra cost. You only need to provide a working vacuum if you prefer yours used." },
        { intent: "keys", keywords: ["key", "keys", "access", "not home", "out"], answer: "Most customers give us a key, held in a coded key safe system. Every cleaner is DBS-checked and insured, and you get a text when we arrive and leave." },
        { intent: "pets", keywords: ["dog", "cat", "pet", "pets"], answer: "We love pets. Tell us their names in the booking notes and we will work around them — no extra charge." },
        { intent: "cancel", keywords: ["cancel", "cancellation", "reschedule", "skip", "holiday"], answer: "You can skip or reschedule any visit free of charge with 24 hours' notice from your customer link — no contract, no cancellation fee." }
      ],
      tryAsking: ["How much is a deep clean?", "Do you bring your own products?", "I need an end of tenancy clean this week", "What areas do you cover?", "Can I skip a week when I'm on holiday?"]
    },
    {
      id: "salon",
      name: "Lumière Hair Studio",
      industry: "Hair salon",
      tagline: "Colour specialists and calm, unhurried appointments.",
      url: "lumiere-hair.example",
      accent: "#b04a7a",
      hours: "Tue–Sat 9:00–18:00 · Late night Thu until 20:00 · Sun–Mon closed",
      location: "3 Market Square, above the flower shop — ring the studio bell.",
      phone: "01632 960 517",
      greeting: "Welcome to Lumière! I can share prices, stylist availability and booking details. What are you thinking of having done?",
      services: [
        { name: "Cut & blow-dry", price: 55, duration: "60 min", keywords: ["cut", "haircut", "trim", "blow dry", "blow-dry"] },
        { name: "Full head colour", price: 95, duration: "2 hrs", keywords: ["colour", "color", "dye", "tint", "roots"] },
        { name: "Balayage", price: 145, duration: "3 hrs", keywords: ["balayage", "highlights", "foils", "blonde"] },
        { name: "Keratin smoothing", price: 160, duration: "2.5 hrs", keywords: ["keratin", "smoothing", "frizz", "straightening"] },
        { name: "Bridal hair trial", price: 65, duration: "90 min", keywords: ["bridal", "wedding", "married", "marriage", "bride", "trial"] }
      ],
      faqs: [
        { intent: "patch", keywords: ["patch test", "allergy", "allergic", "skin test"], answer: "New colour clients need a free patch test at least 48 hours before the appointment — it takes two minutes and you can just pop in." },
        { intent: "products", keywords: ["products", "shampoo", "brand", "olaplex", "vegan"], answer: "We use Olaplex and vegan, cruelty-free colour lines. Everything we use on your hair is available to take home, with 10% off on the day." },
        { intent: "walkin", keywords: ["walk in", "walk-in", "today", "now", "without booking"], answer: "We are appointment-only so nobody waits, but same-day cancellations do come up — leave your details and we will text you if a slot opens." },
        { intent: "students", keywords: ["student", "discount", "offer", "deal"], answer: "Students get 15% off cuts Tuesday to Thursday with a valid student card, and new clients get a free conditioning treatment with any colour." }
      ],
      tryAsking: ["How much is balayage?", "Do I need a patch test?", "Are you open late any day?", "I'm getting married in June", "Any student discount?"]
    },
    {
      id: "plumbing",
      name: "RapidFlow Plumbing",
      industry: "Plumbing & heating",
      tagline: "Local plumbers, fixed prices agreed before we start.",
      url: "rapidflow-plumbing.example",
      accent: "#c2410c",
      hours: "Mon–Fri 7:30–18:00 · Sat 8:00–14:00 · 24/7 emergency line",
      location: "Based on Station Road, covering a 15-mile radius.",
      phone: "01632 960 339",
      greeting: "Hi, RapidFlow here. Tell me what's wrong — leak, boiler, blocked drain — and I'll give you a fixed-price guide and get an engineer booked.",
      services: [
        { name: "Emergency call-out (first hour)", price: 89, duration: "same day", keywords: ["emergency", "burst", "flooding", "leak", "urgent", "call out", "call-out"] },
        { name: "Boiler service", price: 79, duration: "60 min", keywords: ["boiler service", "boiler", "service", "annual"] },
        { name: "Blocked drain clearance", price: 110, duration: "60–90 min", keywords: ["blocked", "drain", "blockage", "toilet"] },
        { name: "Tap repair / replacement", price: 65, duration: "45 min", keywords: ["tap", "dripping", "faucet"] },
        { name: "New boiler installation", price: 1899, duration: "1–2 days", keywords: ["new boiler", "replace boiler", "installation", "quote"] }
      ],
      faqs: [
        { intent: "guarantee", keywords: ["guarantee", "warranty", "insured", "gas safe"], answer: "All work carries a 12-month guarantee, our engineers are Gas Safe registered, and the business is fully insured — certificates are on the website footer." },
        { intent: "payment", keywords: ["pay", "card", "cash", "invoice", "finance"], answer: "We take card, bank transfer and cash, and new boilers can be spread over 12 months interest-free. You only pay when the job is finished and you are happy." },
        { intent: "quote", keywords: ["free quote", "estimate", "survey"], answer: "Quotes for planned work are free and fixed — the price we agree before starting is the price you pay, even if the job takes longer." },
        { intent: "landlord", keywords: ["landlord", "tenant", "rental", "certificate", "cp12"], answer: "We look after 40+ local landlords with gas safety certificates (CP12), annual servicing and priority tenant call-outs, all invoiced monthly." }
      ],
      tryAsking: ["My boiler has stopped working", "How much is a boiler service?", "Are you Gas Safe registered?", "I need a quote for a new boiler", "Do you cover my area?"]
    }
  ],
  seedLeads: [
    { name: "Emma Wilson", contact: "07700 900 461", business: "SmileCare Dental", service: "Teeth whitening", urgency: "This week", budget: "£200+", preferred: "Morning", status: "New", score: 88, when: "Today 09:12" },
    { name: "James Carter", contact: "james.carter@example.com", business: "RapidFlow Plumbing", service: "Emergency call-out (first hour)", urgency: "Today", budget: "£100+", preferred: "Any time", status: "Contacted", score: 92, when: "Today 08:47" },
    { name: "Priya Shah", contact: "07700 900 238", business: "BrightClean Homes", service: "End of tenancy clean", urgency: "This week", budget: "£150–£200", preferred: "Afternoon", status: "New", score: 76, when: "Yesterday 19:03" },
    { name: "Sophie Lane", contact: "sophie.lane@example.com", business: "Lumière Hair Studio", service: "Balayage", urgency: "This month", budget: "£100–£150", preferred: "Evening", status: "Booked", score: 58, when: "Yesterday 15:26" },
    { name: "Tom Baker", contact: "07700 900 815", business: "BrightClean Homes", service: "Regular weekly clean (2 hrs)", urgency: "Just researching", budget: "Under £50", preferred: "Morning", status: "Lost", score: 34, when: "Yesterday 11:40" }
  ],
  seedIntents: { Price: 14, Booking: 11, "Opening hours": 8, Location: 6, Services: 9, Other: 4 }
};
