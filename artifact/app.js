/* QORGAN in-browser app: scanner, Academy, simulator, radar, help.
 * The detection engine (engine.js) and all content run in this page. Message text never leaves
 * the browser and is not stored. Learning progress is saved in the viewer's private store
 * (claude db, data/users/<id>/progress) when available, otherwise kept for this visit only. */
{
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeUrl = (u) => (/^https:\/\//i.test(u || "") ? esc(u) : "");
  const LANGS = ["kk", "ru", "en"];
  const HTML_LANG = { kk: "kk", ru: "ru", en: "en" };

  let lang = "ru";
  try { const l = localStorage.getItem("qorgan.lang"); if (LANGS.includes(l)) lang = l; } catch { /* storage unavailable */ }

  let UI = {}, ENG = null, INTEL = null, AC = null;
  const t = (k, vars) => {
    const e = UI[k];
    let s = e ? e[lang] || e.en : k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replaceAll("{" + a + "}", b);
    return s;
  };
  const pick = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x[lang] ?? x.en ?? x.ru : x);
  const main = $("#main");
  const status = $("#status");

  // ------------------------------------------------------------------ icons
  const ICON = {
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6z"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.6 6.7"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2"/>',
    book: '<path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z"/><path d="M12 5.5V19"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    radar: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r="4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.4M12 17v.1"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 1 5.6-5.1-2.7-5 2.7 1-5.6-4-4 5.5-.8z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  };
  const icon = (n, cls = "ico") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ""}</svg>`;

  // ------------------------------------------------------------------ progress store
  const blank = () => ({ v: 1, comps: {}, done: {}, seen: {}, diag: null, xp: {}, badges: {}, sim: {}, days: [] });
  let P = blank();
  const store = { kind: "memory", doc: null, saving: Promise.resolve(), dirty: false };
  function persist() {
    if (store.kind !== "db") return;
    const body = JSON.parse(JSON.stringify(P));
    store.saving = store.saving.then(() => store.doc.set(body)).catch(() => { store.kind = "memory"; renderStoreNote(); });
  }
  async function connectStore() {
    const c = typeof window.claude !== "undefined" && window.claude && typeof window.claude.use === "function" ? window.claude : null;
    if (!c) { renderStoreNote(); return; }
    try {
      const [db, user] = await Promise.all([c.use("db"), c.use("user")]);
      const uid = user ? await user.id() : null;
      if (!db || !uid) { renderStoreNote(); return; }
      store.doc = db.doc("data/users/" + uid + "/progress");
      const snap = await Promise.race([store.doc.get(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 10000))]);
      if (snap.exists) {
        const saved = snap.data();
        // keep anything earned in this visit before the store answered
        P = mergeProgress(saved, P);
      }
      store.kind = "db";
      if (Object.keys(P.xp).length || Object.keys(P.comps).length) persist();
    } catch { store.kind = "memory"; }
    renderStoreNote();
    route();
  }
  function mergeProgress(a, b) {
    const out = { ...blank(), ...JSON.parse(JSON.stringify(a)) };
    for (const k of ["done", "seen", "xp", "badges", "sim"]) out[k] = { ...(out[k] || {}), ...(b[k] || {}) };
    for (const [c, s] of Object.entries(b.comps || {})) if (!out.comps[c] || (s.attempts || 0) > (out.comps[c].attempts || 0)) out.comps[c] = s;
    out.days = [...new Set([...(out.days || []), ...(b.days || [])])].sort();
    out.diag = out.diag || b.diag;
    return out;
  }
  function renderStoreNote() {
    const el = $("#store-note");
    if (el) el.textContent = store.kind === "db" ? t("a.store.db") : t("a.store.memory");
  }

  // ------------------------------------------------------------------ learner model (port of learning/service.py)
  const now = () => new Date();
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const COOLDOWN_MS = 20 * 3600 * 1000;
  function comp(id) {
    if (!P.comps[id]) P.comps[id] = { p: AC.bkt.p_init, attempts: 0, correct: 0, cf: 0, tc: 0, mastered: false, tags: {}, next: null, interval: null, ease: null };
    return P.comps[id];
  }
  function bktUpdate(p, correct, learning) {
    const { p_slip: s, p_guess: g, p_transit: tr } = AC.bkt;
    const num = correct ? p * (1 - s) : p * s;
    const den = correct ? num + (1 - p) * g : num + (1 - p) * (1 - g);
    let q = den > 0 ? num / den : p;
    if (learning) q = q + (1 - q) * tr;
    return Math.min(Math.max(q, 0.001), 0.999);
  }
  function awardXp(reason, ref) {
    const key = reason + "|" + ref;
    if (P.xp[key]) return 0;
    P.xp[key] = AC.xp[reason];
    return AC.xp[reason];
  }
  function grantBadge(b) { if (P.badges[b]) return false; P.badges[b] = today(); return true; }
  function recordDay() { const d = today(); if (!P.days.includes(d)) P.days.push(d); }
  function observe(compId, context, itemKey, correct) {
    const st = comp(compId);
    const ev = { xp: 0, badges: [], mastered: false, demastered: false, remediation: false, counted: true };
    const last = P.seen[itemKey];
    if (["lesson", "transfer", "simulator"].includes(context) && last && Date.now() - Date.parse(last) < COOLDOWN_MS) {
      return { ...ev, counted: false };
    }
    st.p = bktUpdate(st.p, correct, context !== "diagnostic");
    st.attempts += 1;
    if (correct) {
      st.correct += 1; st.cf = 0;
      if (context === "transfer") st.tc += 1;
      if (st.tags[itemKey]) { delete st.tags[itemKey]; ev.xp += awardXp("mistake_corrected", itemKey); }
    } else {
      st.cf += 1;
      st.tags[itemKey] = (st.tags[itemKey] || 0) + 1;
      if (st.cf >= AC.bkt.remediation_after) ev.remediation = true;
    }
    if (!st.mastered && st.p >= AC.bkt.mastery && st.tc >= 1) {
      st.mastered = true; ev.mastered = true;
      ev.xp += awardXp("competency_mastered", compId);
      if (grantBadge("mastery_" + compId)) ev.badges.push("mastery_" + compId);
      if (AC.competencies.every((c) => P.comps[c.id]?.mastered) && grantBadge("all_mastered")) ev.badges.push("all_mastered");
    } else if (st.mastered && st.p < AC.bkt.demastery) { st.mastered = false; ev.demastered = true; }
    P.seen[itemKey] = now().toISOString();
    return ev;
  }
  const correctOption = (opts) => opts.find((o) => o.correct).id;
  const totalXp = () => Object.values(P.xp).reduce((a, b) => a + b, 0);
  const xpForLevel = (l) => 25 * (l - 1) * (l + 2);
  function levelInfo() {
    const xp = totalXp();
    let l = 1;
    while (xp >= xpForLevel(l + 1)) l++;
    const lo = xpForLevel(l), hi = xpForLevel(l + 1);
    return { level: l, xp, next: hi, progress: (xp - lo) / (hi - lo) };
  }
  function streak() {
    const set = new Set(P.days);
    let n = 0;
    const d = new Date();
    if (!set.has(today())) d.setDate(d.getDate() - 1);
    for (;;) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (!set.has(k)) break;
      n++; d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function targetDifficulty(p) { return p < 0.5 ? 1 : p < 0.85 ? 2 : 3; }
  function recommend(limit = 3) {
    const order = Object.fromEntries(AC.competencies.map((c) => [c.id, c.order]));
    const recs = [];
    for (const les of AC.lessons) {
      const st = P.comps[les.competency] || { p: AC.bkt.p_init, attempts: 0, cf: 0, mastered: false };
      const gap = 1 - st.p, target = targetDifficulty(st.p), done = !!P.done[les.key];
      if (st.cf >= AC.bkt.remediation_after && les.difficulty === 1) { recs.push({ les, reason: "remediation", score: 10 + gap }); continue; }
      if (done) { if (!st.mastered) recs.push({ les, reason: "refresh", score: 0.1 * gap }); continue; }
      let score, reason;
      if (st.mastered) { score = 0.05; reason = "next_level"; }
      else {
        const mismatch = les.difficulty - Math.min(target, 2);
        const penalty = mismatch > 0 ? 0.6 * mismatch : 0.25 * -mismatch;
        score = 1 + gap - penalty;
        reason = st.attempts === 0 ? "not_started" : gap > 0.5 ? "weakest" : "next_level";
      }
      recs.push({ les, reason, score: score - (order[les.competency] || 0) * 1e-3 });
    }
    return recs.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  function reviewPool(compId) {
    return [...AC.diagnostic.filter((d) => d.competency === compId).map((d) => ["dx:" + d.key, d]),
      ...AC.lessons.filter((l) => l.competency === compId).map((l) => [l.key + ":transfer", { ...l.transfer, competency: compId }])];
  }
  function dueReviews(limit = 5) {
    const due = Object.entries(P.comps).filter(([, s]) => s.next && Date.parse(s.next) <= Date.now()).sort((a, b) => Date.parse(a[1].next) - Date.parse(b[1].next));
    const out = [];
    for (const [cid, st] of due.slice(0, limit)) {
      const pool = reviewPool(cid);
      if (!pool.length) continue;
      const rank = ([k]) => [(st.tags[k] || st.tags[k.replace(/^dx:/, "")]) ? 0 : 1, P.seen[k] || P.seen[k.replace(/^dx:/, "")] || ""];
      pool.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0); });
      out.push({ key: pool[0][0], data: pool[0][1], competency: cid });
    }
    return out;
  }
  function scheduleFirst(st) { if (!st.next) { st.interval = 1; st.ease = 2.3; st.next = new Date(Date.now() + 86400000).toISOString(); } }
  function scheduleAfterReview(st, ok) {
    const S = AC.scheduler;
    let ease = st.ease || 2.3, interval;
    if (ok) { interval = Math.min(Math.max(1, (st.interval || 1) * ease), S.max_interval); ease += 0.1; }
    else { ease -= 0.2; interval = 1; }
    st.ease = Math.round(Math.min(Math.max(ease, S.min_ease), S.max_ease) * 100) / 100;
    st.interval = Math.round(interval * 100) / 100;
    st.next = new Date(Date.now() + st.interval * 86400000).toISOString();
  }

  // ------------------------------------------------------------------ shell
  const NAV = [["check", "nav.check", "msg"], ["call", "call.nav", "phone"], ["academy", "nav.academy", "book"], ["simulator", "nav.simulator", "target"], ["radar", "nav.radar", "radar"], ["help", "a.nav.help", "help"]];
  function shell() {
    document.documentElement.lang = HTML_LANG[lang];
    document.title = "QORGAN — " + t("brand.slogan");
    $("#nav").innerHTML = NAV.map(([h, k, i]) => `<a href="#${h}" data-nav="${h}">${icon(i)}<span>${esc(t(k))}</span></a>`).join("");
    $("#tabbar").innerHTML = NAV.map(([h, k, i]) => `<a href="#${h}" data-nav="${h}">${icon(i)}<span>${esc(t(k))}</span></a>`).join("");
    $("#langs").innerHTML = LANGS.map((l) => `<button type="button" data-lang="${l}" aria-pressed="${l === lang}" lang="${l}">${{ kk: "Қаз", ru: "Рус", en: "Eng" }[l]}</button>`).join("");
    $("#langs").setAttribute("aria-label", t("a.lang"));
    $("#nav").setAttribute("aria-label", t("a.nav.main"));
    $("#tabbar").setAttribute("aria-label", t("a.nav.main"));
    $("#skip").textContent = t("common.skip");
    $("#foot").innerHTML = `<p>${esc(t("a.foot.privacy"))}</p><p id="store-note"></p><p>${esc(t("a.foot.engine", { engine: ENG.version, model: ENG.modelVersion }))}</p>`;
    renderStoreNote();
  }
  function setActive(section) {
    for (const a of $$("[data-nav]")) { if (a.dataset.nav === section) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (b) {
      lang = b.dataset.lang;
      try { localStorage.setItem("qorgan.lang", lang); } catch { /* ignore */ }
      shell(); route(true);
    }
  });

  // ------------------------------------------------------------------ router
  let current = "";
  function route(keep) {
    const h = (location.hash || "#check").slice(1) || "check";
    const prev = current;
    current = h;
    let section = h.split("-")[0];
    if (h.startsWith("lesson-") || h === "diagnostic" || h === "review") section = "academy";
    if (h.startsWith("sim-") || h === "inbox" || h === "mastery") section = "simulator";
    if (h.startsWith("threat-")) section = "radar";
    setActive(section);
    if (h === "check" || h === "check-link" || h === "check-qr") viewCheck(h);
    else if (h === "academy") viewAcademy();
    else if (h === "diagnostic") viewDiagnostic();
    else if (h === "review") viewReview();
    else if (h.startsWith("lesson-")) viewLesson(h.slice(7));
    else if (h === "simulator") viewSimulator();
    else if (h === "inbox" || h === "mastery") viewInbox(h === "mastery");
    else if (h.startsWith("sim-")) viewScenario(h.slice(4));
    else if (h === "radar") viewRadar();
    else if (h.startsWith("threat-")) viewThreat(h.slice(7));
    else if (h === "help") viewHelp();
    else if (h === "call" || h === "call-unknown") viewCall(h);
    else { location.hash = "#check"; return; }
    if (!keep && prev !== h) {
      window.scrollTo(0, 0);
      const h1 = $("h1", main);
      if (h1 && prev) { h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true }); }
    }
  }
  window.addEventListener("hashchange", () => route());
  const say = (msg) => { status.textContent = ""; setTimeout(() => { status.textContent = msg; }, 30); };

  // ------------------------------------------------------------------ scanner
  const S = { text: "", url: "", result: null, session: [] };
  const EXAMPLES = [
    { key: "a.ex.bank", text: { ru: "Здравствуйте! Это служба безопасности Dala Bank. С вашей карты пытаются списать 148 000 ₸. Чтобы отменить операцию, сообщите код из СМС в течение 10 минут или перейдите на dala-bank-secure.top", kk: "Сәлеметсіз бе! Бұл Dala Bank қауіпсіздік қызметі. Картаңыздан 148 000 ₸ шешуге тырысуда. Операцияны тоқтату үшін 10 минут ішінде СМС-тегі кодты айтыңыз немесе dala-bank-secure.top сайтына өтіңіз", en: "Hello! This is Dala Bank security. Someone is trying to charge 148,000 ₸ to your card. To cancel it, tell us the SMS code within 10 minutes or go to dala-bank-secure.top" } },
    { key: "a.ex.fine", text: { ru: "Уведомление eGov: у вас неоплаченный штраф 15 300 тг. Оплатите сегодня, чтобы избежать ограничения выезда: egov-tolem.site/pay", kk: "eGov хабарламасы: сізде төленбеген 15 300 тг айыппұл бар. Шетке шығуға шектеу қойылмас үшін бүгін төлеңіз: egov-tolem.site/pay", en: "eGov notice: you have an unpaid fine of 15,300 tg. Pay today to avoid a travel ban: egov-tolem.site/pay" } },
    { key: "a.ex.parcel", text: { ru: "Ваш заказ из Bazar24 передан курьеру. Курьер позвонит за час до доставки. Отслеживать заказ можно в приложении магазина.", kk: "Bazar24 тапсырысыңыз курьерге берілді. Курьер жеткізуден бір сағат бұрын қоңырау шалады. Тапсырысты дүкен қосымшасынан бақылай аласыз.", en: "Your Bazar24 order has been handed to the courier. The courier will call an hour before delivery. You can track the order in the shop’s app." } },
  ];
  function viewCheck(h) {
    const tab = h === "check-link" ? "link" : h === "check-qr" ? "qr" : "text";
    const tabs = [["check", "text", "check.mode.text", "msg"], ["check-link", "link", "check.mode.link", "link"], ["check-qr", "qr", "check.mode.qr", "qr"]];
    main.innerHTML = `
      <section class="scan-hero">
        <div class="wrap">
          <h1>${esc(t("check.title"))}</h1>
          <p class="lede">${esc(t("a.check.lede"))}</p>
          <nav class="modes" aria-label="${esc(t("a.modes"))}">
            ${tabs.map(([href, id, k, i]) => `<a href="#${href}" class="mode" ${tab === id ? 'aria-current="page"' : ""}>${icon(i)}${esc(t(k))}</a>`).join("")}
          </nav>
          <div class="desk">${tab === "text" ? formText() : tab === "link" ? formLink() : formQr()}</div>
          <p class="never">${icon("lock")}<span>${esc(t("check.never"))}</span></p>
        </div>
      </section>
      <div class="wrap"><div id="result" tabindex="-1"></div>${sessionList()}</div>`;
    if (tab === "text") bindText();
    else if (tab === "link") bindLink();
    else bindQr();
    if (S.result && S.result._tab === tab) showResult(S.result, false);
  }
  function formText() {
    return `<form id="f-text" novalidate>
      <label for="msg" class="lbl">${esc(t("a.check.label"))}</label>
      <textarea id="msg" rows="6" maxlength="8000" placeholder="${esc(t("check.placeholder"))}" aria-describedby="msg-h msg-err">${esc(S.text)}</textarea>
      <div class="row between">
        <p id="msg-h" class="hint"><span id="count">${S.text.length}</span> / 8000 ${esc(t("scan2.chars"))}</p>
        <button type="button" class="btn btn-link" id="clear" ${S.text ? "" : "hidden"}>${esc(t("scan2.clear"))}</button>
      </div>
      <p id="msg-err" class="err" role="alert"></p>
      <div class="row wrap-gap">
        <button class="btn btn-primary btn-lg" type="submit">${icon("shield")}${esc(t("check.submit"))}</button>
        <span class="hint">${esc(t("check.example"))}:</span>
        ${EXAMPLES.map((x, i) => `<button type="button" class="chip-btn" data-ex="${i}">${esc(t(x.key))}</button>`).join("")}
      </div>
      <p class="hint shot-note">${icon("info")}<span>${esc(t("a.check.shot"))}</span></p>
    </form>`;
  }
  function bindText() {
    const ta = $("#msg"), count = $("#count"), clear = $("#clear"), err = $("#msg-err");
    ta.addEventListener("input", () => { S.text = ta.value; count.textContent = ta.value.length; clear.hidden = !ta.value; err.textContent = ""; });
    clear.addEventListener("click", () => { S.text = ""; ta.value = ""; count.textContent = "0"; clear.hidden = true; ta.focus(); });
    for (const b of $$("[data-ex]")) b.addEventListener("click", () => {
      S.text = pick(EXAMPLES[+b.dataset.ex].text); ta.value = S.text; count.textContent = S.text.length; clear.hidden = false; ta.focus();
    });
    $("#f-text").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!ta.value.trim()) { err.textContent = t("scan2.empty"); ta.setAttribute("aria-invalid", "true"); ta.focus(); return; }
      ta.removeAttribute("aria-invalid");
      run(() => ENG.analyzeText(ta.value, { lang }), "text");
    });
  }
  function formLink() {
    return `<form id="f-link" novalidate>
      <label for="url" class="lbl">${esc(t("check.link.label"))}</label>
      <input id="url" type="text" inputmode="url" autocomplete="off" spellcheck="false" maxlength="2048" value="${esc(S.url)}" placeholder="example.kz/page" aria-describedby="url-h url-err">
      <p id="url-h" class="hint">${esc(t("scan2.url.warn"))}</p>
      <p id="url-err" class="err" role="alert"></p>
      <button class="btn btn-primary btn-lg" type="submit">${icon("link")}${esc(t("check.link.submit"))}</button>
    </form>`;
  }
  function bindLink() {
    const inp = $("#url"), err = $("#url-err");
    inp.addEventListener("input", () => { S.url = inp.value; err.textContent = ""; });
    $("#f-link").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      if (!/^(?:[a-z][a-z0-9+.\-]*:\/\/|hxxps?:\/\/)?[^\s/?#]+\.[^\s/?#]{2,}|^(?:javascript|data|vbscript|file):/i.test(v)) { err.textContent = t("scan2.url.bad"); inp.setAttribute("aria-invalid", "true"); inp.focus(); return; }
      inp.removeAttribute("aria-invalid");
      run(() => ENG.analyzeSingleUrl(v, { lang }), "link");
    });
  }
  function formQr() {
    return `<form id="f-qr" novalidate>
      <p class="lbl" id="qr-l">${esc(t("check.qr.upload"))}</p>
      <label class="drop" id="drop">
        ${icon("upload", "ico ico-lg")}
        <span class="drop-t">${esc(t("scan2.drop"))}</span>
        <span class="hint">${esc(t("a.qr.formats"))}</span>
        <input id="qrfile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-labelledby="qr-l">
      </label>
      <p class="hint">${esc(t("a.qr.note"))}</p>
      <p id="qr-err" class="err" role="alert"></p>
    </form>`;
  }
  let jsqrLoading = null;
  function loadJsQr() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrLoading) jsqrLoading = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "vendor/jsQR.js"; s.onload = () => (window.jsQR ? res(window.jsQR) : rej(new Error("jsqr"))); s.onerror = rej;
      document.head.appendChild(s);
    });
    return jsqrLoading;
  }
  function bindQr() {
    const inp = $("#qrfile"), drop = $("#drop"), err = $("#qr-err");
    loadJsQr().catch(() => {});
    const handle = async (file) => {
      err.textContent = "";
      if (!file) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { err.textContent = t("scan2.badtype"); return; }
      if (file.size > 8 * 1024 * 1024) { err.textContent = t("scan2.toobig", { mb: "8" }); return; }
      say(t("scan2.busy"));
      try {
        const [jsQR, bmp] = await Promise.all([loadJsQr(), createImageBitmap(file)]);
        const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        const img = ctx.getImageData(0, 0, c.width, c.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
        if (!code || !code.data) { err.textContent = t("err.no_qr_found"); return; }
        run(() => ENG.analyzeQrPayload(code.data, { lang }), "qr");
      } catch { err.textContent = t("a.qr.fail"); }
      finally { inp.value = ""; }
    };
    inp.addEventListener("change", () => handle(inp.files[0]));
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); handle(e.dataTransfer.files[0]); });
  }
  function run(fn, tab) {
    let r;
    try { r = fn(); } catch { say(t("err.generic")); return; }
    r._tab = tab;
    r._lang = lang;
    S.result = r;
    S.session.unshift({ at: new Date(), r });
    S.session = S.session.slice(0, 8);
    showResult(r, true);
    const list = $("#session");
    if (list) list.outerHTML = sessionList();
    else $("#result").insertAdjacentHTML("afterend", sessionList());
  }
  const TONE = { DANGEROUS: "danger", SUSPICIOUS: "caution", INSUFFICIENT_INFORMATION: "unknown", NO_OBVIOUS_THREAT_INDICATORS: "clear" };
  const TONE_ICON = { DANGEROUS: "alert", SUSPICIOUS: "alert", INSUFFICIENT_INFORMATION: "info", NO_OBVIOUS_THREAT_INDICATORS: "check" };
  function highlight(r) {
    const spans = [];
    r.reasons.forEach((x, i) => x.spans.forEach((s) => spans.push({ ...s, n: i + 1, ok: x.kind === "benign" })));
    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    let out = "", pos = 0;
    for (const s of spans) {
      if (s.start < pos) continue;
      out += esc(r.text.slice(pos, s.start)) + `<mark class="${s.ok ? "mark-ok" : "mark"}">${esc(r.text.slice(s.start, s.end))}</mark><sup class="ref">${s.n}</sup>`;
      pos = s.end;
    }
    return out + esc(r.text.slice(pos));
  }
  function relabel(r) {
    // re-render in the current language without re-running the check
    if (r._lang === lang) return r;
    const fresh = r.source === "url" ? ENG.analyzeSingleUrl(r.text, { lang }) : r.source === "qr" ? ENG.analyzeQrPayload(r.text, { lang }) : ENG.analyzeText(r.text, { lang });
    return Object.assign(fresh, { _tab: r._tab, _lang: lang });
  }
  function showResult(r0, announce) {
    const r = relabel(r0);
    S.result = r;
    const box = $("#result");
    const tone = TONE[r.verdict];
    const lessonFor = AC.lessons.find((l) => l.competency === r.academy.competency);
    const piiNames = r.pii_found.map((k) => t("a.pii." + k)).join(", ");
    box.innerHTML = `<article class="res res-${tone}" aria-labelledby="verdict-title">
      <header class="band">
        ${icon(TONE_ICON[r.verdict], "ico ico-lg")}
        <div><h2 id="verdict-title">${esc(r.verdict_label)}</h2>${r.category_label ? `<p class="band-sub">${esc(r.category_label)}</p>` : ""}</div>
      </header>
      <dl class="meta">
        <div><dt>${esc(t("result.confidence"))}</dt><dd>${esc(r.uncertainty.text)}</dd></div>
        <div><dt>${esc(t("result.index"))}</dt><dd><b>${r.risk_index}/100</b> — ${esc(t("result.index.note"))}</dd></div>
      </dl>
      ${r.qr_payload ? `<p class="note">${icon("qr")}<span>${esc(t("a.qr.found", { kind: t("a.qr.kind." + r.qr_payload.kind) }))}</span></p>` : ""}
      ${r.pii_found.length ? `<p class="note">${icon("lock")}<span>${esc(t("a.pii.note", { what: piiNames }))}</span></p>` : ""}
      <div class="res-grid">
        <div class="msgbox"><p class="msgtext">${highlight(r)}</p></div>
        <div>
          ${r.reasons.length ? `<h3>${esc(t("result.why"))}</h3><ol class="why">${r.reasons.map((x, i) => `<li class="${x.kind === "benign" ? "ok" : ""}"><span class="num">${i + 1}</span><div><b>${esc(x.title)}</b>${x.why ? `<p>${esc(x.why)}</p>` : ""}${x.spans[0] ? `<p class="quote">«${esc(x.spans[0].text)}»</p>` : ""}</div></li>`).join("")}</ol>`
            : `<p class="none">${esc(t("result.none"))}</p>`}
        </div>
      </div>
      ${r.manipulation_patterns.length ? `<h3>${esc(t("result.tactics"))}</h3><ul class="chips">${r.manipulation_patterns.map((m) => `<li class="chip">${esc(m.label)}</li>`).join("")}</ul>` : ""}
      ${r.urls.length ? `<h3>${esc(t("result.links"))}</h3><p class="hint">${esc(t("result.links.note"))}</p>${r.urls.map((u) => `<div class="url url-${TONE[u.verdict]}">
          <p class="defanged">${esc(u.defanged)}</p>
          ${u.registrable_domain ? `<p>${esc(t("result.owner"))}: <b>${esc(u.registrable_domain)}</b>${u.host_unicode && u.host_unicode !== u.host ? ` (${esc(u.host_unicode)})` : ""}</p>` : ""}
          ${u.is_official ? `<p class="ok-line">${icon("check")}${esc(t("result.official"))} ${esc(u.official_organization || "")}</p>` : ""}
          ${u.signals.length ? `<ul>${u.signals.map((s) => `<li>${esc(s.label)}${s.detail && !/^[a-z ]+$/i.test(s.detail) ? ` <span class="hint">(${esc(s.detail)})</span>` : ""}</li>`).join("")}</ul>` : ""}
        </div>`).join("")}` : ""}
      ${r.threat_matches.map((m) => `<div class="known"><h3>${esc(t("result.known"))}: ${esc(pick(m.title))}</h3>
          ${(m.sources || []).slice(0, 2).map((s) => `<p class="src">${esc(t("common.source"))}: ${safeUrl(s.url) ? `<a href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}</p>`).join("")}
          <p><a href="#threat-${esc(m.id.toLowerCase())}">${esc(t("rad2.open"))}</a></p></div>`).join("")}
      <section class="todo" aria-labelledby="todo-h"><h3 id="todo-h">${esc(t("result.do"))}</h3>
        <ol>${r.actions.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>
        ${r.contacts.length ? `<h4>${esc(t("result.contacts"))}</h4><ul class="contacts-mini">${r.contacts.map(contactMini).join("")}</ul>` : ""}
      </section>
      ${r.uncertainty.notes.length ? `<ul class="notes">${r.uncertainty.notes.map((n) => `<li>${esc(n.text)}</li>`).join("")}</ul>` : ""}
      <div class="row wrap-gap">
        ${lessonFor ? `<a class="btn btn-quiet" href="#lesson-${esc(lessonFor.key)}">${icon("book")}${esc(t("result.learn"))}</a>` : ""}
        <button type="button" class="btn btn-quiet" id="again">${esc(t("result.again"))}</button>
      </div>
    </article>`;
    $("#again").addEventListener("click", () => { S.result = null; box.innerHTML = ""; const f = $("#msg") || $("#url") || $("#qrfile"); if (f) f.focus(); window.scrollTo(0, 0); });
    if (announce) { say(r.verdict_label + ". " + r.uncertainty.text); box.focus({ preventScroll: true }); box.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }
  }
  function contactValue(c, cls = "cval") {
    if (c.kind === "phone") return `<b class="${cls}">${esc(c.value)}</b>`;
    if (c.kind === "url" && safeUrl(c.value)) return `<a class="${cls}" href="${safeUrl(c.value)}" target="_blank" rel="noopener noreferrer">${esc(c.value.replace(/^https:\/\//, ""))}</a>`;
    if (c.kind === "email") return `<b class="${cls} small">${esc(c.value)}</b>`;
    return "";
  }
  const contactSource = (c) => `<span class="src">${esc(t("result.source"))}: ${safeUrl(c.source_url) ? `<a href="${safeUrl(c.source_url)}" target="_blank" rel="noopener noreferrer">${esc(c.source_title)}</a>` : esc(c.source_title)}, ${esc(t("result.checked"))} ${esc(fmtDate(c.retrieved_on))}</span>`;
  function contactMini(c) {
    return `<li>${contactValue(c)} <span><b>${esc(pick(c.organization))}</b> — ${esc(pick(c.purpose))}</span>${contactSource(c)}</li>`;
  }
  function sessionList() {
    if (!S.session.length) return "";
    return `<section id="session" class="session" aria-labelledby="ses-h"><h2 id="ses-h">${esc(t("a.session.title"))}</h2><p class="hint">${esc(t("a.session.note"))}</p>
      <ul>${S.session.map((s, i) => `<li><button type="button" data-ses="${i}"><span class="dot dot-${TONE[s.r.verdict]}"></span><b>${esc(ENG_TEXT_VERDICT(s.r.verdict))}</b><span class="ex">${esc(s.r.masked_text.slice(0, 90))}${s.r.masked_text.length > 90 ? "…" : ""}</span><time>${s.at.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}</time></button></li>`).join("")}</ul></section>`;
  }
  const ENG_TEXT_VERDICT = (v) => ENG_DATA.texts.verdict[v][lang];
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ses]");
    if (!b) return;
    const s = S.session[+b.dataset.ses];
    const href = s.r._tab === "link" ? "#check-link" : s.r._tab === "qr" ? "#check-qr" : "#check";
    S.result = s.r;
    if (location.hash !== href) location.hash = href; else showResult(s.r, true);
    setTimeout(() => showResult(s.r, true), 0);
  });
  const fmtDate = (iso) => { if (!iso) return ""; const d = new Date(iso + "T00:00:00"); return isNaN(d) ? iso : d.toLocaleDateString(lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric" }); };

  // ------------------------------------------------------------------ academy
  const compName = (id) => pick(AC.competencies.find((c) => c.id === id)?.name) || id;
  const levelName = (d) => t("ac.level" + d);
  function viewAcademy() {
    const L = levelInfo();
    const lessonsDone = Object.keys(P.done).length;
    const mastered = AC.competencies.filter((c) => P.comps[c.id]?.mastered).length;
    const recs = recommend(3);
    const due = dueReviews();
    const badges = Object.keys(P.badges);
    main.innerHTML = `<div class="wrap page">
      <header class="page-head"><h1>${esc(t("ac.title"))}</h1><p class="lede">${esc(t("ac.lede"))}</p></header>
      <section class="stats" aria-label="${esc(t("ac.progress"))}">
        <div class="stat"><b>${L.xp}</b><span>${esc(t("dash2.xp"))}</span></div>
        <div class="stat"><b>${esc(t("a.level", { n: L.level }))}</b><span><span class="bar"><i style="width:${Math.round(L.progress * 100)}%"></i></span>${L.next - L.xp} XP ${esc(t("dash2.tonext"))}</span></div>
        <div class="stat"><b>${lessonsDone}/${AC.lessons.length}</b><span>${esc(t("dash2.lessons"))}</span></div>
        <div class="stat"><b>${mastered}/${AC.competencies.length}</b><span>${esc(t("dash2.mastered"))}</span></div>
        <div class="stat"><b>${streak()}</b><span>${esc(t("a.streak"))}</span></div>
      </section>
      <p class="hint">${esc(t("dash2.progress.note"))}</p>
      ${!P.diag ? `<section class="cta-band"><div><h2>${esc(t("ac2.diag.title"))}</h2><p>${esc(t("ac2.diag.text"))}</p></div><a class="btn btn-mint btn-lg" href="#diagnostic">${esc(t("ac2.diag.cta"))}</a></section>` : ""}
      ${due.length ? `<section class="cta-band cta-soft"><div><h2>${esc(t("rev.title"))}</h2><p>${esc(t("rev.lede"))}</p></div><a class="btn btn-primary btn-lg" href="#review">${esc(t("a.rev.start", { n: due.length }))}</a></section>` : ""}
      <section aria-labelledby="rec-h"><h2 id="rec-h" class="h2">${esc(t("ac.path"))}</h2>
        <ul class="cards cards-3">${recs.map(({ les, reason }) => lessonCard(les, t("ac.reason." + reason))).join("")}</ul></section>
      <section aria-labelledby="skills-h"><h2 id="skills-h" class="h2">${esc(t("a.skills"))}</h2>
        <ul class="skills">${AC.competencies.slice().sort((a, b) => a.order - b.order).map((c) => {
          const st = P.comps[c.id]; const p = st ? st.p : AC.bkt.p_init;
          return `<li class="skill"><div class="row between"><h3>${esc(pick(c.name))}</h3>${st?.mastered ? `<span class="chip chip-ok">${icon("star")}${esc(t("ac.mastered"))}</span>` : ""}</div>
            <p>${esc(pick(c.summary))}</p>
            <div class="meter" role="img" aria-label="${esc(t("ac.knowledge"))}: ${Math.round(p * 100)}%"><i style="width:${Math.round(p * 100)}%"></i></div>
            <p class="hint">${Math.round(p * 100)}% · ${esc(t("ac.knowledge"))}</p></li>`;
        }).join("")}</ul></section>
      <section aria-labelledby="all-h"><h2 id="all-h" class="h2">${esc(t("ac.all"))}</h2>
        <ul class="cards cards-2">${AC.lessons.map((l) => lessonCard(l)).join("")}</ul></section>
      <section aria-labelledby="badges-h"><h2 id="badges-h" class="h2">${esc(t("chal.badges"))}</h2>
        ${badges.length ? `<ul class="chips">${badges.map((b) => `<li class="chip chip-ok">${icon("star")}${esc(badgeName(b))}</li>`).join("")}</ul>` : `<p class="hint">${esc(t("a.badges.none"))}</p>`}</section>
    </div>`;
  }
  const badgeName = (b) => (b.startsWith("mastery_") && b !== "mastery_challenge" ? `${pick(AC.badges[b])}: ${compName(b.slice(8))}` : pick(AC.badges[b]) || b);
  function lessonCard(l, reason) {
    const done = P.done[l.key];
    return `<li><a class="card lesson-card" href="#lesson-${esc(l.key)}">
      ${reason ? `<span class="chip">${esc(reason)}</span>` : ""}
      <span class="card-k">${esc(compName(l.competency))} · ${esc(levelName(l.difficulty))} · ${l.minutes} ${esc(t("ac.min"))}</span>
      <span class="card-t">${esc(pick(l.title))}</span>
      <span class="card-d">${esc(pick(l.objective))}</span>
      ${done ? `<span class="done">${icon("check")}${esc(t("ac.done"))}</span>` : ""}
    </a></li>`;
  }
  function eventsNote(ev) {
    const bits = [];
    if (ev.xp) bits.push(`+${ev.xp} XP`);
    if (ev.mastered) bits.push(t("ac.mastered"));
    for (const b of ev.badges || []) bits.push(badgeName(b));
    if (ev.counted === false) bits.push(t("a.cooldown"));
    return bits.length ? `<p class="events">${icon("star")}<span>${esc(bits.join(" · "))}</span></p>` : "";
  }

  // lesson
  const LS = {};
  function viewLesson(key) {
    const l = AC.lessons.find((x) => x.key === key);
    if (!l) { location.hash = "#academy"; return; }
    const st = LS[key] || (LS[key] = { step: 0, dec: null, trn: null, ev: {} });
    const steps = [t("ac2.step.learn"), t("ac2.step.decide"), t("ac2.step.transfer")];
    main.innerHTML = `<div class="wrap page narrow">
      <a class="back" href="#academy">${icon("back")}${esc(t("lesson.back"))}</a>
      <p class="card-k">${esc(compName(l.competency))} · ${esc(levelName(l.difficulty))} · ${l.minutes} ${esc(t("ac.min"))}</p>
      <h1>${esc(pick(l.title))}</h1>
      <ol class="steps" aria-label="${esc(t("ac2.steps"))}">${steps.map((s, i) => `<li class="${i < st.step ? "past" : i === st.step ? "now" : ""}" ${i === Math.min(st.step, 2) ? 'aria-current="step"' : ""}><span>${i + 1}</span>${esc(s)}</li>`).join("")}</ol>
      <div id="lesson-body"></div></div>`;
    const body = $("#lesson-body");
    if (st.step === 0) {
      body.innerHTML = `<section class="panel"><h2>${esc(t("lesson.objective"))}</h2><p class="lede">${esc(pick(l.objective))}</p><p class="prose">${esc(pick(l.explanation))}</p>
        <button class="btn btn-primary btn-lg" id="go">${esc(t("lesson.continue"))}</button></section>`;
      $("#go").addEventListener("click", () => { st.step = 1; viewLesson(key); });
    } else if (st.step === 1) {
      body.innerHTML = `<section class="panel"><h2>${esc(t("lesson.situation"))}</h2><p class="hint">${esc(t("lesson.fictional"))}</p>
        <div class="phone"><p class="sender">${esc(l.scenario.sender || "")} · ${esc(chLabel(l.scenario.channel))}</p><p class="bubble">${esc(pick(l.scenario.message))}</p></div>
        ${choiceForm("dec", pick(l.decision.prompt), l.decision.options, st.dec)}
        <div id="fb"></div></section>`;
      bindChoice("dec", l.decision.options, st.dec, (chosen) => {
        const ok = chosen === correctOption(l.decision.options);
        st.dec = chosen;
        st.ev.dec = observe(l.competency, "lesson", key + ":decision", ok);
        recordDay(); persist(); viewLesson(key);
      });
      if (st.dec) {
        const ok = st.dec === correctOption(l.decision.options);
        $("#fb").innerHTML = `<div class="feedback ${ok ? "good" : "bad"}" role="status"><h3>${icon(ok ? "check" : "x")}${esc(t(ok ? "lesson.correct" : "lesson.incorrect"))}</h3>
          <p>${esc(pick(l.decision.options.find((o) => o.id === st.dec).feedback))}</p>
          ${ok ? "" : `<p><b>${esc(pick(l.decision.options.find((o) => o.correct).text))}</b> — ${esc(pick(l.decision.options.find((o) => o.correct).feedback))}</p>`}
          <h4>${esc(t("lesson.debrief"))}</h4><p>${esc(pick(l.debrief))}</p>${eventsNote(st.ev.dec || {})}</div>
          <button class="btn btn-primary btn-lg" id="go">${esc(t("lesson.continue"))}</button>`;
        $("#go").addEventListener("click", () => { st.step = 2; viewLesson(key); });
      }
    } else {
      body.innerHTML = `<section class="panel"><h2>${esc(t("lesson.transfer"))}</h2><p class="bubble plain">${esc(pick(l.transfer.context))}</p>
        ${choiceForm("trn", pick(l.transfer.prompt), l.transfer.options, st.trn)}<div id="fb"></div></section>`;
      bindChoice("trn", l.transfer.options, st.trn, (chosen) => {
        const ok = chosen === correctOption(l.transfer.options);
        st.trn = chosen;
        const ev = observe(l.competency, "transfer", key + ":transfer", ok);
        const first = !P.done[key];
        P.done[key] = { date: today(), d: st.dec === correctOption(l.decision.options), t: ok };
        scheduleFirst(comp(l.competency));
        if (first) { ev.xp += awardXp("lesson_complete", key); if (grantBadge("first_lesson")) ev.badges.push("first_lesson"); }
        recordDay(); st.ev.trn = ev; persist(); viewLesson(key);
      });
      if (st.trn) {
        const ok = st.trn === correctOption(l.transfer.options);
        const next = recommend(1)[0];
        $("#fb").innerHTML = `<div class="feedback ${ok ? "good" : "bad"}" role="status"><h3>${icon(ok ? "check" : "x")}${esc(t(ok ? "lesson.correct" : "lesson.incorrect"))}</h3>
          ${ok ? "" : `<p>${esc(t("a.correct.was"))} <b>${esc(pick(l.transfer.options.find((o) => o.correct).text))}</b></p>`}
          <h4>${esc(t("lesson.complete"))}</h4><p>${esc(t("lesson.review"))}</p>${eventsNote(st.ev.trn || {})}</div>
          <div class="row wrap-gap">${next && next.les.key !== key ? `<a class="btn btn-primary btn-lg" href="#lesson-${esc(next.les.key)}">${esc(t("a.next.lesson"))}: ${esc(pick(next.les.title))}</a>` : ""}
          <a class="btn btn-quiet" href="#academy">${esc(t("lesson.back"))}</a></div>`;
      }
    }
  }
  function choiceForm(id, prompt, options, chosen) {
    const right = options.find((o) => o.correct).id;
    return `<fieldset class="choices" ${chosen ? "disabled" : ""}><legend>${esc(prompt)}</legend>
      ${options.map((o) => `<label class="choice ${chosen ? (o.id === right ? "is-right" : o.id === chosen ? "is-wrong" : "") : ""}"><input type="radio" name="${id}" value="${esc(o.id)}" ${chosen === o.id ? "checked" : ""}><span>${esc(pick(o.text))}</span></label>`).join("")}
      ${chosen ? "" : `<button type="button" class="btn btn-primary" id="${id}-go" disabled>${esc(t("lesson.confirm"))}</button>`}</fieldset>`;
  }
  function bindChoice(id, options, chosen, onPick) {
    if (chosen) return;
    const go = $("#" + id + "-go");
    for (const r of $$(`input[name="${id}"]`)) r.addEventListener("change", () => { go.disabled = false; });
    go.addEventListener("click", () => { const c = $(`input[name="${id}"]:checked`); if (c) onPick(c.value); });
  }

  // diagnostic
  const DX = { i: 0, answers: {}, done: false };
  function viewDiagnostic() {
    const items = AC.diagnostic;
    if (P.diag && !DX.done) {
      main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#academy">${icon("back")}${esc(t("ac2.back"))}</a><h1>${esc(t("diag.title"))}</h1><p class="lede">${esc(t("diag.taken"))}</p>${diagSummary()}</div>`;
      return;
    }
    if (DX.done) {
      main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#academy">${icon("back")}${esc(t("ac2.back"))}</a><h1>${esc(t("diag.done"))}</h1>${eventsNote(DX.ev || {})}${diagSummary()}
        <h2 class="h2">${esc(t("a.diag.review"))}</h2><ol class="review-list">${items.map((d) => {
          const ok = DX.answers[d.key] === correctOption(d.options);
          return `<li class="${ok ? "good" : "bad"}"><p class="card-k">${esc(compName(d.competency))} · ${icon(ok ? "check" : "x")}${esc(t(ok ? "lesson.correct" : "lesson.incorrect"))}</p><p><b>${esc(pick(d.prompt))}</b></p><p>${esc(pick(d.options.find((o) => o.correct).text))}</p><p class="hint">${esc(pick(d.explanation))}</p></li>`;
        }).join("")}</ol><a class="btn btn-primary btn-lg" href="#academy">${esc(t("ac.path"))}</a></div>`;
      return;
    }
    const d = items[DX.i];
    main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#academy">${icon("back")}${esc(t("ac2.back"))}</a>
      <h1>${esc(t("diag.title"))}</h1><p class="lede">${esc(t("diag.lede"))}</p>
      <p class="card-k">${esc(t("diag.question"))} ${DX.i + 1} ${esc(t("diag.of"))} ${items.length} · ${esc(compName(d.competency))}</p>
      <div class="meter" aria-hidden="true"><i style="width:${(DX.i / items.length) * 100}%"></i></div>
      <section class="panel">${d.context ? `<p class="bubble plain">${esc(pick(d.context))}</p>` : ""}
        <fieldset class="choices"><legend>${esc(pick(d.prompt))}</legend>
        ${d.options.map((o) => `<label class="choice"><input type="radio" name="dx" value="${esc(o.id)}" ${DX.answers[d.key] === o.id ? "checked" : ""}><span>${esc(pick(o.text))}</span></label>`).join("")}</fieldset>
        <div class="row wrap-gap">${DX.i > 0 ? `<button class="btn btn-quiet" id="prev">${esc(t("common.back"))}</button>` : ""}
        <button class="btn btn-primary btn-lg" id="next" ${DX.answers[d.key] ? "" : "disabled"}>${esc(DX.i === items.length - 1 ? t("diag.finish") : t("lesson.continue"))}</button></div></section></div>`;
    for (const r of $$('input[name="dx"]')) r.addEventListener("change", () => { DX.answers[d.key] = r.value; $("#next").disabled = false; });
    $("#prev")?.addEventListener("click", () => { DX.i--; viewDiagnostic(); });
    $("#next").addEventListener("click", () => {
      if (DX.i < items.length - 1) { DX.i++; viewDiagnostic(); $("legend", main)?.scrollIntoView({ block: "center" }); return; }
      const ev = { xp: 0, badges: [] };
      for (const it of items) {
        const e = observe(it.competency, "diagnostic", it.key, DX.answers[it.key] === correctOption(it.options));
        ev.xp += e.xp; ev.badges.push(...e.badges);
      }
      ev.xp += awardXp("diagnostic_complete", "diagnostic");
      if (grantBadge("diagnostic_done")) ev.badges.push("diagnostic_done");
      P.diag = { date: today() };
      recordDay(); persist();
      DX.done = true; DX.ev = ev;
      viewDiagnostic();
      window.scrollTo(0, 0);
    });
  }
  function diagSummary() {
    return `<h2 class="h2">${esc(t("a.skills"))}</h2><ul class="skills compact">${AC.competencies.slice().sort((a, b) => a.order - b.order).map((c) => {
      const p = P.comps[c.id]?.p ?? AC.bkt.p_init;
      return `<li class="skill"><h3>${esc(pick(c.name))}</h3><div class="meter"><i style="width:${Math.round(p * 100)}%"></i></div><p class="hint">${Math.round(p * 100)}% · ${esc(t("ac.knowledge"))}</p></li>`;
    }).join("")}</ul>`;
  }

  // reviews
  const RV = { list: null, i: 0, chosen: null, res: null };
  function viewReview() {
    if (!RV.list) { RV.list = dueReviews(); RV.i = 0; }
    const it = RV.list[RV.i];
    if (!it) {
      main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#academy">${icon("back")}${esc(t("ac2.back"))}</a><h1>${esc(t("rev.title"))}</h1><p class="lede">${esc(t("rev.empty"))}</p></div>`;
      RV.list = null; return;
    }
    const d = it.data;
    main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#academy">${icon("back")}${esc(t("ac2.back"))}</a>
      <h1>${esc(t("rev.title"))}</h1><p class="lede">${esc(t("rev.lede"))}</p><p class="card-k">${RV.i + 1} / ${RV.list.length} · ${esc(compName(it.competency))}</p>
      <section class="panel">${d.context ? `<p class="bubble plain">${esc(pick(d.context))}</p>` : ""}${choiceForm("rv", pick(d.prompt), d.options, RV.chosen)}<div id="fb"></div></section></div>`;
    bindChoice("rv", d.options, RV.chosen, (chosen) => {
      const ok = chosen === correctOption(d.options);
      const ev = observe(it.competency, "review", it.key, ok);
      scheduleAfterReview(comp(it.competency), ok);
      if (ok) ev.xp += awardXp("review_correct", `${it.key}@${today()}`);
      recordDay(); persist();
      RV.chosen = chosen; RV.res = { ok, ev, days: comp(it.competency).interval };
      viewReview();
    });
    if (RV.chosen) {
      $("#fb").innerHTML = `<div class="feedback ${RV.res.ok ? "good" : "bad"}" role="status"><h3>${icon(RV.res.ok ? "check" : "x")}${esc(t(RV.res.ok ? "lesson.correct" : "lesson.incorrect"))}</h3>
        ${d.explanation ? `<p>${esc(pick(d.explanation))}</p>` : ""}<p>${esc(t("rev.next"))} ${RV.res.days} ${esc(t("rev.days"))}</p>${eventsNote(RV.res.ev)}</div>
        <button class="btn btn-primary btn-lg" id="go">${esc(t("lesson.continue"))}</button>`;
      $("#go").addEventListener("click", () => { RV.i++; RV.chosen = null; RV.res = null; viewReview(); });
    }
  }

  // ------------------------------------------------------------------ simulator
  let SIM = null;
  const fillSlots = (s, chosen) => s.replace(/\{(\w+)\}/g, (_, k) => (chosen[k] ??= (SIM.slots[k] || ["?"])[Math.floor(Math.random() * (SIM.slots[k] || ["?"]).length)]));
  function masteryUnlocked() { return Object.values(P.comps).filter((s) => s.p >= 0.8).length >= AC.sim.unlock_competent; }
  function viewSimulator() {
    const passed = Object.values(P.sim).filter((s) => s.passed).length;
    const modes = ["spot_red_flag", "decision", "conversation", "multi_stage"];
    main.innerHTML = `<div class="wrap page">
      <header class="page-head"><h1>${esc(t("sim.title"))}</h1><p class="lede">${esc(t("sim.lede"))}</p></header>
      <p class="hint">${passed} ${esc(t("chal.sim.done"))}</p>
      <ul class="cards cards-2">
        <li><a class="card sim-card feature" href="#inbox"><span class="card-k">${icon("msg")}${esc(t("sim.mode.inbox"))}</span><span class="card-t">${esc(t("sim.mode.inbox.d"))}</span>${simDone("inbox")}</a></li>
        <li>${masteryUnlocked() ? `<a class="card sim-card" href="#mastery"><span class="card-k">${icon("star")}${esc(t("sim.mode.advanced_mastery"))}</span><span class="card-t">${esc(t("a.mastery.d"))}</span>${simDone("advanced_mastery")}</a>`
          : `<div class="card sim-card locked" aria-disabled="true"><span class="card-k">${icon("lock")}${esc(t("sim.mode.advanced_mastery"))}</span><span class="card-t">${esc(t("sim.locked"))}</span></div>`}</li>
      </ul>
      ${modes.map((m) => `<section aria-labelledby="m-${m}"><h2 class="h2" id="m-${m}">${esc(t("sim.mode." + m))}</h2><ul class="cards cards-2">
        ${SIM.scenarios.filter((s) => s.mode === m).map((s) => `<li><a class="card sim-card" href="#sim-${esc(s.key)}"><span class="card-k">${esc(compName(s.competency))} · ${esc(levelName(s.difficulty))}</span><span class="card-t">${esc(pick(s.title))}</span>${simDone(s.key)}</a></li>`).join("")}
      </ul></section>`).join("")}
    </div>`;
  }
  const simDone = (k) => (P.sim[k]?.passed ? `<span class="done">${icon("check")}${esc(t("sim.passed"))}</span>` : P.sim[k] ? `<span class="hint">${esc(t("sim.score"))}: ${Math.round(P.sim[k].best * 100)}%</span>` : "");
  function recordSim(key, mode, score, compId) {
    const pass = score >= AC.sim.pass[mode];
    const prev = P.sim[key];
    const ev = { xp: 0, badges: [] };
    P.sim[key] = { best: Math.max(score, prev?.best || 0), passed: pass || !!prev?.passed };
    if (compId) { const e = observe(compId, "simulator", "sim:" + key, pass); ev.xp += e.xp; ev.badges.push(...e.badges); ev.counted = e.counted; ev.mastered = e.mastered; }
    if (pass) {
      if (!prev?.passed) ev.xp += awardXp("simulator_new_pass", key);
      recordDay();
      const distinct = Object.values(P.sim).filter((s) => s.passed).length;
      for (const [cond, b] of [[distinct >= 5, "simulator_5"], [mode === "advanced_mastery", "mastery_challenge"], [mode === "spot_red_flag" && score >= 1, "red_flag_hunter"]]) if (cond && grantBadge(b)) ev.badges.push(b);
    }
    persist();
    return { pass, score, ev };
  }
  function resultBox(res, extra = "") {
    return `<div class="feedback ${res.pass ? "good" : "bad"}" role="status"><h2 class="fb-h">${icon(res.pass ? "check" : "x")}${esc(res.pass ? t("sim.passed") : t("sim.notpassed"))}</h2>
      <p>${esc(t("sim.score"))}: ${Math.round(res.score * 100)}%</p>${extra}${eventsNote(res.ev)}</div>`;
  }
  const IB = {};
  function viewInbox(mastery) {
    const mode = mastery ? "advanced_mastery" : "inbox";
    if (mastery && !masteryUnlocked()) { location.hash = "#simulator"; return; }
    let round = IB[mode];
    if (!round) {
      const size = mastery ? AC.sim.mastery_size : AC.sim.inbox_size;
      const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const scams = SIM.inbox_bank.filter((b) => b.label === "scam"), legit = SIM.inbox_bank.filter((b) => b.label === "legit");
      const nScam = Math.min(scams.length, Math.floor(size / 2) + Math.floor(Math.random() * 3) - 1);
      const picked = shuffle([...shuffle(scams).slice(0, nScam), ...shuffle(legit).slice(0, Math.min(legit.length, size - nScam))]);
      round = IB[mode] = { items: picked.map((b) => { const ch = {}; return { b, sender: fillSlots(b.sender, ch), text: Object.fromEntries(Object.entries(b.text).map(([l, s]) => [l, fillSlots(s, { ...ch })])) }; }), labels: {}, res: null };
    }
    const graded = !!round.res;
    main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#simulator">${icon("back")}${esc(t("sim.title"))}</a>
      <h1>${esc(t(mastery ? "sim.mode.advanced_mastery" : "sim.mode.inbox"))}</h1><p class="lede">${esc(t(mastery ? "a.mastery.d" : "sim.mode.inbox.d"))}</p><p class="hint">${esc(t("lesson.fictional"))}</p>
      <ol class="inbox">${round.items.map((it, i) => {
        const lab = round.labels[it.b.id], ok = graded ? lab === it.b.label : null;
        return `<li class="mail ${graded ? (ok ? "good" : "bad") : ""}"><p class="sender">${esc(it.sender)}</p><p>${esc(pick(it.text))}</p>
          <fieldset class="seg" ${graded ? "disabled" : ""}><legend class="sr">${esc(t("a.inbox.item", { n: i + 1 }))}</legend>
            ${["scam", "legit"].map((v) => `<label><input type="radio" name="ib-${i}" value="${v}" ${lab === v ? "checked" : ""}><span>${esc(t("sim." + v))}</span></label>`).join("")}</fieldset>
          ${graded ? `<p class="why-line">${icon(ok ? "check" : "x")}<b>${esc(t("sim." + it.b.label))}.</b> ${esc(pick(it.b.why))}</p>` : ""}</li>`;
      }).join("")}</ol>
      <div id="fb">${graded ? resultBox(round.res) : ""}</div>
      <div class="row wrap-gap">${graded ? `<button class="btn btn-primary btn-lg" id="again">${esc(t("sim.again"))}</button>` : `<button class="btn btn-primary btn-lg" id="check" disabled>${esc(t("sim.check"))}</button>`}</div></div>`;
    if (!graded) {
      const btn = $("#check");
      const upd = () => { btn.disabled = Object.keys(round.labels).length < round.items.length; };
      round.items.forEach((it, i) => $$(`input[name="ib-${i}"]`).forEach((r) => r.addEventListener("change", () => { round.labels[it.b.id] = r.value; upd(); })));
      upd();
      btn.addEventListener("click", () => {
        let correct = 0;
        const ev = { xp: 0, badges: [] };
        for (const it of round.items) {
          const ok = round.labels[it.b.id] === it.b.label;
          correct += ok;
          const e = observe(it.b.competency, "simulator", "inbox:" + it.b.id, ok);
          ev.xp += e.xp; ev.badges.push(...e.badges);
        }
        const score = correct / round.items.length;
        const r = recordSim(mode, mode, score, null);
        r.ev.xp += ev.xp; r.ev.badges.push(...ev.badges);
        if (score === 1 && grantBadge("inbox_perfect")) r.ev.badges.push("inbox_perfect");
        persist();
        round.res = r;
        viewInbox(mastery);
        $("#fb").scrollIntoView({ block: "center" });
      });
    } else $("#again").addEventListener("click", () => { delete IB[mode]; viewInbox(mastery); window.scrollTo(0, 0); });
  }
  const SC = {};
  function viewScenario(key) {
    const s = SIM.scenarios.find((x) => x.key === key);
    if (!s) { location.hash = "#simulator"; return; }
    const st = SC[key] || (SC[key] = { sel: new Set(), choice: null, idx: null, stage: 0, choices: [], res: null });
    const head = `<div class="wrap page narrow"><a class="back" href="#simulator">${icon("back")}${esc(t("sim.title"))}</a>
      <p class="card-k">${esc(t("sim.mode." + s.mode))} · ${esc(compName(s.competency))}</p><h1>${esc(pick(s.title))}</h1><p class="hint">${esc(t("lesson.fictional"))}</p>`;
    const debrief = `<h3 class="fb-sub">${esc(t("lesson.debrief"))}</h3><p>${esc(pick(s.debrief))}</p>`;
    const again = `<button class="btn btn-quiet" id="again">${esc(t("sim.again"))}</button>`;
    const bindAgain = () => $("#again")?.addEventListener("click", () => { delete SC[key]; viewScenario(key); });
    if (s.mode === "spot_red_flag") {
      const segs = s.segments[lang] || s.segments.en;
      const flagged = segs.map((x, i) => (x[1] ? i : -1)).filter((i) => i >= 0);
      main.innerHTML = head + `<p class="lede">${esc(t("sim.tapflags"))} <b>${flagged.length}</b> ${esc(t("sim.flags"))}.</p>
        <div class="phone"><p class="bubble spot">${segs.map(([txt], i) => {
          if (!txt.trim()) return esc(txt);
          const on = st.sel.has(i);
          let cls = on ? "on" : "";
          if (st.res) cls = flagged.includes(i) ? (on ? "hit" : "missed") : on ? "false" : "";
          return `<button type="button" class="seg-btn ${cls}" data-i="${i}" aria-pressed="${on}" ${st.res ? "disabled" : ""}>${esc(txt)}</button>`;
        }).join("")}</p></div>
        ${st.res ? `<p class="legend-line"><span class="seg-btn hit">${esc(t("a.spot.hit"))}</span> <span class="seg-btn missed">${esc(t("sim.missed"))}</span> <span class="seg-btn false">${esc(t("sim.falsealarm"))}</span></p>` : ""}
        <div id="fb">${st.res ? resultBox(st.res, debrief) : ""}</div>
        <div class="row wrap-gap">${st.res ? again : `<button class="btn btn-primary btn-lg" id="check" ${st.sel.size ? "" : "disabled"}>${esc(t("sim.check"))}</button>`}</div></div>`;
      if (!st.res) {
        for (const b of $$(".seg-btn[data-i]")) b.addEventListener("click", () => { const i = +b.dataset.i; st.sel.has(i) ? st.sel.delete(i) : st.sel.add(i); viewScenario(key); $(`.seg-btn[data-i="${i}"]`)?.focus(); });
        $("#check").addEventListener("click", () => {
          const tp = [...st.sel].filter((i) => flagged.includes(i)).length;
          const prec = st.sel.size ? tp / st.sel.size : 0, rec = tp / flagged.length;
          const score = tp ? (2 * prec * rec) / (prec + rec) : 0;
          st.res = recordSim(key, s.mode, score, s.competency);
          viewScenario(key); $("#fb").scrollIntoView({ block: "center" });
        });
      } else bindAgain();
    } else if (s.mode === "decision") {
      const right = correctOption(s.options);
      main.innerHTML = head + `<section class="panel"><p class="bubble plain">${esc(pick(s.situation))}</p>
        ${choiceForm("sd", t("lesson.decide"), s.options, st.choice)}
        ${st.choice ? `<ul class="outcomes">${s.options.map((o) => `<li class="${o.id === right ? "good" : o.id === st.choice ? "bad" : ""}"><b>${esc(pick(o.text))}</b><p>${esc(pick(o.outcome))}</p></li>`).join("")}</ul>` : ""}
        <div id="fb">${st.res ? resultBox(st.res, debrief) : ""}</div>${st.res ? again : ""}</section></div>`;
      bindChoice("sd", s.options, st.choice, (c) => { st.choice = c; st.res = recordSim(key, s.mode, c === right ? 1 : 0, s.competency); viewScenario(key); });
      bindAgain();
    } else if (s.mode === "conversation") {
      main.innerHTML = head + `<p class="lede">${esc(pick(s.question))}</p><p class="hint">${esc(t("sim.whichmsg"))}</p>
        <ol class="chat">${s.messages.map((m, i) => {
          let cls = m.from === "me" ? "me" : "them";
          if (st.res) cls += i === s.answer_index ? " right" : i === st.idx ? " wrong" : "";
          return `<li class="${cls}">${m.from === "me" ? `<p class="bubble">${esc(pick(m.text))}</p>` : `<button type="button" class="bubble" data-m="${i}" ${st.res ? "disabled" : ""}><span class="sr">${esc(t("a.msg.n", { n: i + 1 }))}</span>${esc(pick(m.text))}</button>`}</li>`;
        }).join("")}</ol>
        <div id="fb">${st.res ? resultBox(st.res, debrief) : ""}</div>${st.res ? again : ""}</div>`;
      if (!st.res) for (const b of $$("[data-m]")) b.addEventListener("click", () => { st.idx = +b.dataset.m; st.res = recordSim(key, s.mode, st.idx === s.answer_index ? 1 : 0, s.competency); viewScenario(key); $("#fb").scrollIntoView({ block: "center" }); });
      bindAgain();
    } else if (s.mode === "multi_stage") {
      const stage = s.stages[st.stage];
      const right = s.stages.map((x) => correctOption(x.options));
      main.innerHTML = head + (st.res ? `<ol class="stages-done">${s.stages.map((x, i) => `<li class="${st.choices[i] === right[i] ? "good" : "bad"}"><p class="card-k">${esc(t("sim.stage"))} ${i + 1}</p><p>${esc(pick(x.situation))}</p><p>${icon(st.choices[i] === right[i] ? "check" : "x")}<b>${esc(pick(x.options.find((o) => o.correct).text))}</b></p></li>`).join("")}</ol>
          <div id="fb">${resultBox(st.res, debrief)}</div>${again}</div>`
        : `<p class="card-k">${esc(t("sim.stage"))} ${st.stage + 1} / ${s.stages.length}</p><section class="panel"><p class="bubble plain">${esc(pick(stage.situation))}</p>${choiceForm("ms", t("lesson.decide"), stage.options, null)}</section></div>`);
      if (!st.res) bindChoice("ms", stage.options, null, (c) => {
        st.choices.push(c);
        if (st.stage < s.stages.length - 1) { st.stage++; viewScenario(key); return; }
        const score = st.choices.filter((c2, i) => c2 === right[i]).length / s.stages.length;
        st.res = recordSim(key, s.mode, score, s.competency); viewScenario(key);
      });
      else bindAgain();
    }
  }

  // ------------------------------------------------------------------ radar
  const RF = { q: "", cat: "all", ch: "all" };
  function viewRadar() {
    const cats = [...new Set(INTEL.threats.map((x) => x.category))];
    const chans = [...new Set(INTEL.threats.flatMap((x) => x.channels || []))];
    main.innerHTML = `<div class="wrap page"><header class="page-head"><h1>${esc(t("radar.title"))}</h1><p class="lede">${esc(t("a.radar.lede"))}</p></header>
      <div class="filters-row">
        <div><label class="lbl" for="rq">${esc(t("rad2.search"))}</label><input id="rq" type="search" value="${esc(RF.q)}" autocomplete="off"></div>
        <div><label class="lbl" for="rc">${esc(t("a.category"))}</label><select id="rc"><option value="all">${esc(t("a.all"))}</option>${cats.map((c) => `<option value="${esc(c)}" ${RF.cat === c ? "selected" : ""}>${esc(catLabel(c))}</option>`).join("")}</select></div>
        <div><label class="lbl" for="rh">${esc(t("rad2.channel"))}</label><select id="rh"><option value="all">${esc(t("rad2.anych"))}</option>${chans.map((c) => `<option value="${esc(c)}" ${RF.ch === c ? "selected" : ""}>${esc(chLabel(c))}</option>`).join("")}</select></div>
      </div>
      <p class="hint" id="rcount" aria-live="polite"></p>
      <ul class="cards cards-2" id="threats"></ul>
      <p class="hint disclaimer">${esc(t("rad2.disclaimer"))}</p></div>`;
    const draw = () => {
      const q = RF.q.trim().toLowerCase();
      const list = INTEL.threats.filter((x) => (RF.cat === "all" || x.category === RF.cat) && (RF.ch === "all" || (x.channels || []).includes(RF.ch))
        && (!q || [pick(x.title), pick(x.description)].join(" ").toLowerCase().includes(q)));
      $("#rcount").textContent = list.length ? t("a.radar.count", { n: list.length }) : t("rad2.none");
      $("#threats").innerHTML = list.map((x) => `<li><article class="card threat"><div class="chips"><span class="chip chip-cat">${esc(catLabel(x.category))}</span>${(x.channels || []).map((c) => `<span class="chip">${esc(chLabel(c))}</span>`).join("")}</div>
        <h2 class="card-t">${esc(pick(x.title))}</h2><p class="card-d">${esc(pick(x.description))}</p>
        <p class="hint">${esc(t("radar.confirmed"))}: ${esc(fmtDate(x.last_confirmed))} · ${esc(t("radar.status." + x.verification_status))}</p>
        <a class="more" href="#threat-${esc(x.id.toLowerCase())}">${esc(t("rad2.open"))}${icon("arrow")}</a></article></li>`).join("");
    };
    $("#rq").addEventListener("input", (e) => { RF.q = e.target.value; draw(); });
    $("#rc").addEventListener("change", (e) => { RF.cat = e.target.value; draw(); });
    $("#rh").addEventListener("change", (e) => { RF.ch = e.target.value; draw(); });
    draw();
  }
  const catLabel = (c) => (ENG_DATA.texts.category[c] ? ENG_DATA.texts.category[c][lang] : c);
  const chLabel = (c) => (UI["ch." + c] ? t("ch." + c) : c);
  function viewThreat(id) {
    const x = INTEL.threats.find((r) => r.id.toLowerCase() === id);
    if (!x) { main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#radar">${icon("back")}${esc(t("rad2.back"))}</a><h1>${esc(t("rad2.notfound"))}</h1></div>`; return; }
    const acts = pick(x.recommended_actions) || [];
    main.innerHTML = `<div class="wrap page narrow"><a class="back" href="#radar">${icon("back")}${esc(t("rad2.back"))}</a>
      <div class="chips"><span class="chip chip-cat">${esc(catLabel(x.category))}</span><span class="chip">${esc(t("radar.status." + x.verification_status))}</span></div>
      <h1>${esc(pick(x.title))}</h1>
      <section class="panel"><h2>${esc(t("rad2.what"))}</h2><p class="prose">${esc(pick(x.description))}</p>
        <dl class="facts"><div><dt>${esc(t("rad2.channels"))}</dt><dd>${esc((x.channels || []).map(chLabel).join(", "))}</dd></div>
        <div><dt>${esc(t("rad2.langs"))}</dt><dd>${esc((x.languages || []).map((l) => ({ kk: "Қазақша", ru: "Русский", en: "English" })[l] || l).join(", "))}</dd></div>
        <div><dt>${esc(t("radar.confirmed"))}</dt><dd>${esc(fmtDate(x.last_confirmed))}</dd></div></dl></section>
      ${acts.length ? `<section class="panel todo"><h2>${esc(t("rad2.do"))}</h2><ol>${(Array.isArray(acts) ? acts : [acts]).map((a) => `<li>${esc(a)}</li>`).join("")}</ol></section>` : ""}
      <section class="panel"><h2>${esc(t("rad2.sources"))}</h2><ul class="sources">${(x.sources || []).map((s) => `<li>${safeUrl(s.url) ? `<a href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}<span class="hint">${esc(s.publisher || "")}${s.retrieved ? ` · ${esc(t("rad2.retrieved"))} ${esc(fmtDate(s.retrieved))}` : ""}</span></li>`).join("")}</ul></section>
      <p class="hint">${esc(t("rad2.disclaimer"))}</p>
      <a class="btn btn-primary btn-lg" href="#check">${esc(t("rad2.check"))}</a></div>`;
  }

  // ------------------------------------------------------------------ call companion
  // The same eight questions, four steps and advice as the web page /app/call. Answers and the number typed in
  // stay in this tab; nothing is saved. "#call-unknown" opens it in quick mode with the unknown-number banner.
  const CALL_Q = [
    { id: "authority", stage: "contact", q: "call.q.authority", s: "call.s.authority" },
    { id: "story", stage: "trust", q: "call.q.story", s: "call.s.story" },
    { id: "account", stage: "pressure", q: "call.q.account", s: "call.s.account" },
    { id: "hurry", stage: "pressure", q: "call.q.hurry", s: "call.s.hurry" },
    { id: "switch", stage: "pressure", q: "call.q.switch", s: "call.s.switch" },
    { id: "code", stage: "extraction", q: "call.q.code", s: "call.s.code" },
    { id: "money", stage: "extraction", q: "call.q.money", s: "call.s.money" },
    { id: "app", stage: "extraction", q: "call.q.app", s: "call.s.app" },
  ];
  const STAGE_KEYS = [["contact", "an.contact"], ["trust", "an.trust"], ["pressure", "an.pressure"], ["extraction", "an.extraction"]];
  const LEVEL_KEYS = { danger: ["call.v.danger", "call.v.danger.why", "call.end.danger"], caution: ["call.v.caution", "call.v.caution.why", "call.end.caution"],
    clear: ["call.v.clear", "call.v.clear.why", "call.end.clear"], start: ["call.v.start", "", "call.end.start"] };
  const NUM_KEYS = { official: "call.num.official", foreign: "call.num.foreign", ru: "call.num.ru", kz: "call.num.kz", unclear: "call.num.unclear" };
  const C = { a: {}, quick: false, i: 0, stop: false, ended: false, num: "", unknown: false };
  const crit = (q) => q.stage === "extraction";
  function callLevel() {
    const yes = CALL_Q.filter((q) => C.a[q.id] === "yes");
    return yes.some(crit) ? "danger" : yes.length ? "caution" : Object.keys(C.a).length ? "clear" : "start";
  }
  function numberNote(raw) {
    const d = String(raw || "").replace(/[^\d+]/g, "");
    if (!d.replace(/\+/g, "")) return { note: "empty" };
    const plain = d.replace(/^\+/, "");
    const official = INTEL.contacts.filter((c) => c.kind === "phone").map((c) => String(c.value).replace(/\D/g, ""));
    if (official.includes(plain)) return { note: "official", n: plain };
    const m = /^(?:\+7|8|7)(\d{10})$/.exec(d);
    if (m) return { note: /^[67]/.test(m[1]) ? "kz" : "ru" };
    if (d.startsWith("+") || d.startsWith("00")) return { note: "foreign" };
    return { note: "unclear" };
  }
  function numberOut() {
    const r = numberNote(C.num);
    const el = $("#num-out");
    if (!el) return;
    el.className = "numout " + (r.note === "empty" ? "sr" : ["official", "foreign", "ru"].includes(r.note) ? "warn" : "plain");
    el.textContent = r.note === "empty" ? "" : t(NUM_KEYS[r.note], { n: r.n || "" });
  }
  function trackHtml() {
    return `<ol class="track" aria-label="${esc(t("an.title"))}">${STAGE_KEYS.map(([st, k], i) => {
      const items = CALL_Q.filter((q) => q.stage === st && C.a[q.id] === "yes").map((q) => t(q.s));
      return `<li data-stage="${st}" data-reached="${items.length > 0}" class="${items.length ? "on" : ""}"><span class="dot" aria-hidden="true">${i + 1}</span>
        <div><b>${esc(t(k))}<span class="sr">: ${esc(t(items.length ? "an.seen" : "an.notseen"))}</span></b>
        ${items.length ? `<ul class="chips">${items.map((x) => `<li class="chip">${esc(x)}</li>`).join("")}</ul>` : `<span class="hint" aria-hidden="true">${esc(t("an.notseen"))}</span>`}</div></li>`;
    }).join("")}</ol>`;
  }
  function ynHtml(q, small) {
    const v = C.a[q.id];
    return `<div class="yn${small ? " small" : ""}" role="group" aria-labelledby="${small ? "cq-" + q.id : "qq-text"}">${["yes", "no"].map((x) =>
      `<button type="button" data-cq="${q.id}" data-x="${x}" ${crit(q) ? "data-crit" : ""} aria-pressed="${v === x}">${esc(t(x === "yes" ? "call.yes" : "call.no"))}</button>`).join("")}</div>`;
  }
  function questionsHtml() {
    if (!C.quick) {
      return `<ol class="q-list">${CALL_Q.map((q, i) => `<li data-q="${q.id}" class="${C.a[q.id] === "yes" ? "yes" + (crit(q) ? " crit" : "") : ""}">
        <p id="cq-${q.id}"><b class="hint">${i + 1}</b>&nbsp; ${esc(t(q.q))}</p>${ynHtml(q, true)}
        ${C.a[q.id] === "yes" && crit(q) ? `<p class="stopline">${esc(t("call.stop"))}</p>` : ""}</li>`).join("")}</ol>`;
    }
    if (C.stop) {
      return `<div class="stop" role="alert" data-testid="call-stop"><h3>${icon("alert", "ico ico-lg")}${esc(t("call.stop.title"))}</h3><p>${esc(t("call.stop.d"))}</p>
        <button type="button" id="cq-continue">${esc(t("call.stop.continue"))}</button></div>`;
    }
    const done = C.i >= CALL_Q.length;
    const q = CALL_Q[Math.min(C.i, CALL_Q.length - 1)];
    return `<div class="q-card" data-testid="call-quick">${done ? `<p class="lede">${esc(t("call.quick.done"))}</p>` : `
        <div class="q-meta"><span>${esc(t("call.quick.of", { n: C.i + 1, m: CALL_Q.length }))}</span><span>${esc(t(STAGE_KEYS.find((s) => s[0] === q.stage)[1]))}</span></div>
        <div class="q-bar" aria-hidden="true"><i style="width:${(C.i / CALL_Q.length) * 100}%"></i></div>
        <p class="q-text" id="qq-text" aria-live="polite">${esc(t(q.q))}</p>${ynHtml(q, false)}`}
        <div class="q-nav"><button type="button" class="btn btn-link" id="cq-back" ${C.i === 0 ? "disabled" : ""}>${icon("back")}${esc(t("call.quick.back"))}</button>
        ${done ? "" : `<button type="button" class="btn btn-link" id="cq-skip">${esc(t("call.quick.skip"))}${icon("arrow")}</button>`}</div></div>`;
  }
  function viewCall(h) {
    if (h === "call-unknown" && !C.unknown) { C.unknown = true; C.quick = true; }
    const lv = callLevel();
    const [vTitle, vWhy, vEnd] = LEVEL_KEYS[lv];
    const risky = lv === "danger" || lv === "caution";
    const left = C.ended ? `<section class="q-card" aria-labelledby="end-h" data-testid="call-end"><h2 id="end-h">${esc(t("call.end.title"))}</h2>
        <p class="lede" style="margin-top:8px">${esc(t(vEnd))}</p>${risky ? trackHtml() : ""}
        <ul class="ticks" style="margin-top:14px">${risky ? `<li>${icon("alert")}<span>${esc(t("call.do.help"))} <a href="#help">${esc(t("call.do.help.cta"))}</a></span></li>` : ""}
          <li>${icon("msg")}<a href="#check">${esc(t("call.end.sms"))}</a></li>${risky ? `<li>${icon("x")}<span>${esc(t("call.end.block"))}</span></li>` : ""}</ul>
        <button type="button" class="btn btn-primary" style="margin-top:18px" id="cq-new">${icon("phone")}${esc(t("call.end.again"))}</button></section>`
      : `<section aria-labelledby="cq-h"><div class="row between wrap-gap" style="margin-top:0"><h2 id="cq-h">${esc(t("call.questions"))}</h2>
          <div class="call-controls"><div class="seg" role="group" aria-label="${esc(t("call.mode.label"))}">
            <button type="button" data-cmode="quick" aria-pressed="${C.quick}">${esc(t("call.mode.quick"))}</button><button type="button" data-cmode="full" aria-pressed="${!C.quick}">${esc(t("call.mode.full"))}</button></div>
          ${Object.keys(C.a).length ? `<button type="button" class="btn btn-link" id="cq-reset">${esc(t("call.reset"))}</button>` : ""}</div></div>
          ${questionsHtml()}</section>
        <section class="say" aria-labelledby="say-h"><h2 id="say-h">${esc(t("call.say.title"))}</h2><ul>${["call.say.1", "call.say.2", "call.say.3"].map((k) => `<li>${esc(t(k))}</li>`).join("")}</ul></section>
        <section class="panel numbox" aria-labelledby="num-h"><h2 id="num-h">${esc(t("call.num.title"))}</h2>
          <label for="callnum"><b>${esc(t("call.num.label"))}</b></label><br><input id="callnum" type="tel" inputmode="tel" autocomplete="off" maxlength="24" placeholder="+7 7__ ___ __ __" value="${esc(C.num)}" aria-describedby="num-note num-out">
          <p class="hint" id="num-note" style="margin-top:6px">${esc(t("call.num.private"))}</p><p id="num-out" aria-live="polite"></p></section>`;
    main.innerHTML = `<div class="wrap page"><header class="page-head"><h1>${esc(t("call.title"))}</h1><p class="lede">${esc(t("call.lede"))}</p>
        <p class="hint row" style="margin-top:10px">${icon("lock")}<span>${esc(t("call.private"))}</span></p></header>
      ${C.unknown && !C.ended ? `<div class="unknown" role="status">${icon("phone")}<p><b>${esc(t("call.unknown"))}</b><span>${esc(t("call.unknown.d"))}</span></p></div>` : ""}
      <div class="call-grid"><div style="display:grid;gap:24px;min-width:0">${left}</div>
        <aside class="call-aside" aria-labelledby="cv-h"><div class="verdict v-${lv}"><h2 id="cv-h" class="hint">${esc(t("call.v.title"))}</h2>
          <div id="cv-body" aria-live="polite" aria-atomic="true">${lv === "start" ? `<p class="lede">${esc(t(vTitle))}</p>` : `<p class="big">${esc(t(vTitle))}</p><p style="margin-top:6px">${esc(t(vWhy))}</p>`}</div>
          ${lv === "danger" ? `<ul><li class="row">${icon("x")}<span>${esc(t("call.do.nothing"))}</span></li><li class="row">${icon("phone")}<span>${esc(t("call.do.callback"))}</span></li></ul>` : ""}
          ${risky ? `<p class="hint" style="margin-top:14px">${esc(t("call.do.help"))} <a href="#help">${esc(t("call.do.help.cta"))}</a></p>` : ""}
          ${C.ended ? "" : `<button type="button" class="btn btn-quiet" style="width:100%;margin-top:16px" id="cq-end">${icon("check")}${esc(t("call.end"))}</button>`}</div>
          <section class="panel" aria-labelledby="ct-h"><h2 id="ct-h" class="hint">${esc(t("an.title"))}</h2>${trackHtml()}</section></aside></div></div>
      ${!C.ended && risky ? `<button type="button" id="cq-bar" class="callbar show" style="background:var(${lv === "danger" ? "--danger" : "--caution"});border:0;cursor:pointer;font:inherit;font-weight:700;text-align:left">${icon(lv === "danger" ? "alert" : "phone")}<span style="flex:1">${esc(t(vTitle))}</span></button>` : ""}`;
    numberOut();
  }
  function callRender(focusSel) {
    viewCall(current);
    const f = focusSel && $(focusSel);
    if (f) f.focus({ preventScroll: true });
  }
  document.addEventListener("click", (e) => {
    if (!current.startsWith("call")) return;
    const yn = e.target.closest("[data-cq]");
    if (yn) {
      const id = yn.dataset.cq, x = yn.dataset.x, q = CALL_Q.find((z) => z.id === id);
      if (C.quick) {
        C.a[id] = x;
        if (x === "yes" && crit(q)) C.stop = true; else C.i++;
        return callRender(C.stop ? "#cq-continue" : "#qq-text");
      }
      if (C.a[id] === x) delete C.a[id]; else C.a[id] = x;
      return callRender(`[data-cq="${id}"][data-x="${x}"]`);
    }
    const m = e.target.closest("[data-cmode]");
    if (m) { C.quick = m.dataset.cmode === "quick"; C.stop = false; const k = CALL_Q.findIndex((q) => !C.a[q.id]); C.i = k < 0 ? CALL_Q.length : k; return callRender(`[data-cmode="${m.dataset.cmode}"]`); }
    const b = e.target.closest("button[id^='cq-']");
    if (!b) return;
    if (b.id === "cq-bar") { $(".call-aside").scrollIntoView({ block: "start" }); $("#cv-h").setAttribute("tabindex", "-1"); return $("#cv-h").focus({ preventScroll: true }); }
    if (b.id === "cq-continue") { C.stop = false; C.i++; return callRender("#qq-text"); }
    if (b.id === "cq-back") { C.i = Math.max(0, C.i - 1); return callRender("#qq-text"); }
    if (b.id === "cq-skip") { C.i++; return callRender("#qq-text"); }
    if (b.id === "cq-end") { C.ended = true; window.scrollTo(0, 0); return callRender("#end-h"); }
    if (b.id === "cq-reset" || b.id === "cq-new") { C.a = {}; C.i = 0; C.stop = false; C.ended = false; window.scrollTo(0, 0); return callRender(); }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "callnum") { C.num = e.target.value.slice(0, 24); numberOut(); } });

  // ------------------------------------------------------------------ help
  function viewHelp() {
    main.innerHTML = `<div class="wrap page"><header class="page-head"><h1>${esc(t("a.help.title"))}</h1><p class="lede">${esc(t("a.help.lede"))}</p></header>
      <section class="panel urgent" aria-labelledby="h-now"><h2 id="h-now">${icon("alert")}${esc(t("a.help.now"))}</h2>
        <ol class="big-steps">${["1", "2", "3", "4"].map((n) => `<li><b>${esc(t("a.help.s" + n))}</b><p>${esc(t("a.help.s" + n + ".d"))}</p></li>`).join("")}</ol></section>
      <section aria-labelledby="h-c"><h2 class="h2" id="h-c">${esc(t("radar.contacts"))}</h2>
        <ul class="contacts">${INTEL.contacts.map((c) => `<li class="card contact">${contactValue(c, "cval big")}<h3>${esc(pick(c.organization))}</h3><p>${esc(pick(c.purpose))}</p><p>${contactSource(c)}</p></li>`).join("")}</ul>
        <p class="warn">${icon("alert")}<span>${esc(t("check.never"))}</span></p></section>
      <section class="panel" aria-labelledby="h-p"><h2 id="h-p">${icon("lock")}${esc(t("a.help.privacy"))}</h2>
        <ul class="ticks">${["1", "2", "3", "4"].map((n) => `<li>${icon("check")}<span>${esc(t("a.help.p" + n))}</span></li>`).join("")}</ul></section>
      <section class="panel" aria-labelledby="h-a"><h2 id="h-a">${esc(t("a.help.about"))}</h2><p class="prose">${esc(t("a.help.about.d"))}</p>
        <p class="prose">${esc(t("a.help.model", { model: ENG.modelVersion }))}</p></section></div>`;
  }

  // ------------------------------------------------------------------ boot
  let ENG_DATA = null;
  async function boot() {
    const files = ["data/ui.json", "data/engine.json", "data/intel.json", "data/academy.json"];
    let done = 0;
    const prog = $("#boot-progress");
    const get = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }).then((j) => { done++; if (prog) prog.value = done; return j; });
    try {
      const [ui, eng, intel, ac] = await Promise.all(files.map(get));
      UI = ui; ENG_DATA = eng; INTEL = intel; AC = ac; SIM = ac.simulator;
      ENG = window.QorganEngine.create(eng, intel);
    } catch {
      main.innerHTML = `<div class="wrap page"><h1>QORGAN</h1><p class="err" role="alert">Не удалось загрузить данные страницы. Обновите её. · Could not load the page data. Reload it.</p></div>`;
      return;
    }
    shell();
    route(true);
    connectStore();
  }
  boot();
}
