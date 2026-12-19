// AI coach: the compact summary the Worker sees (pure), standardized action validation, daily note, and chat requests. No DOM.
const Coach = (() => {
  const B = typeof require !== "undefined" ? require("./brain.js") : window.Brain;
  const G = typeof require !== "undefined" ? require("./game.js") : window.Game;
  const A = typeof require !== "undefined" ? require("./adapt.js") : (typeof window !== "undefined" ? window.Adapt : null);
  const LIMITS = (A && A.LIMITS) || { FLOOR_KCAL: 1200, CARB_MIN: 60, FAT_MIN: 0.6, P_MIN: 1.6 };
  const parseDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDate = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return fmtDate(d); };
  const eatenMeals = (user, date) => { const v = user && user.days && user.days[date]; return Array.isArray(v) ? v.filter(m => m && m.eaten === true) : []; };
  const langOf = user => (user && user.lang === "es" ? "es" : "en");
  const goalOf = user => (user && user.goal === "bulk" ? "bulk" : "lean");
  const NOTE_DAYS = 14, CHAT_SENT = 10, MEMORY_MAX = 15, DECLINED_MAX = 30, FACT_LEN = 80, FETCH_MS = 45000;
  const TONES = ["cheer", "straight"], ACTIVITIES = ["sedentary", "light", "moderate", "active", "very"];

  function latestWeight(user, today) {
    const w = user && user.weights;
    if (!w || typeof w !== "object") return null;
    const keys = Object.keys(w).filter(d => (!today || d <= today) && Number(w[d]) > 0).sort();
    return keys.length ? Number(w[keys[keys.length - 1]]) : null;
  }
  function recentWeights(user, today) {
    const w = user && user.weights;
    if (!w || typeof w !== "object") return [];
    return Object.keys(w).filter(d => (!today || d <= today) && Number(w[d]) > 0).sort().slice(-6).map(d => ({ date: d, kg: Number(w[d]) }));
  }

  // Remembered facts (profile.memory) and ones the person said no to (profile.memoryDeclined).
  const list = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim()) : []);
  const normFact = text => String(text == null ? "" : text).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim().replace(/^[\s¡¿"']+/, "").replace(/[\s.,;:!?…"'¡¿]+$/, "");
  const cleanFact = text => String(text == null ? "" : text).replace(/\s+/g, " ").trim().slice(0, FACT_LEN).trim();
  const cleanText = (text, max) => String(text == null ? "" : text).replace(/\s+/g, " ").trim().slice(0, max).trim();
  const has = (arr, text) => { const n = normFact(text); return arr.some(x => normFact(x) === n); };
  function canSuggest(profile, text) {
    const p = profile || {}, mem = list(p.memory);
    return !!normFact(text) && mem.length < MEMORY_MAX && !has(mem, text) && !has(list(p.memoryDeclined), text);
  }
  function addMemory(profile, text) {
    const mem = list((profile || {}).memory), fact = cleanFact(text);
    return !fact || has(mem, fact) || mem.length >= MEMORY_MAX ? mem : mem.concat(fact);
  }
  function removeMemory(profile, which) {
    const mem = list((profile || {}).memory);
    if (typeof which === "number") return mem.filter((_, i) => i !== which);
    const n = normFact(which);
    return mem.filter(x => normFact(x) !== n);
  }
  function declineMemory(profile, text) {
    const d = list((profile || {}).memoryDeclined), fact = cleanFact(text);
    return !fact || has(d, fact) ? d : d.concat(fact).slice(-DECLINED_MAX);
  }
  // Save a (possibly edited) fact: also drops it from the declined list, so a fact is never in both.
  function saveFact(profile, text) {
    const p = profile || {}, mem = list(p.memory), declined = list(p.memoryDeclined), fact = cleanFact(text);
    const n = normFact(fact), left = declined.filter(x => normFact(x) !== n);
    if (!n) return { status: "empty", memory: mem, memoryDeclined: declined };
    if (has(mem, fact)) return { status: "duplicate", memory: mem, memoryDeclined: left };
    if (mem.length >= MEMORY_MAX) return { status: "full", memory: mem, memoryDeclined: declined };
    return { status: "added", memory: mem.concat(fact), memoryDeclined: left };
  }
  // Remove a remembered fact by text and keep it from being proposed again.
  function forgetFact(profile, text) {
    const p = profile || {}, n = normFact(text), stored = list(p.memory).filter(x => normFact(x) === n)[0];
    return { memory: removeMemory(p, text), memoryDeclined: declineMemory(p, stored || text) };
  }
  // A card's half-edited draft survives a re-render only for the same user, day, message and action.
  const draftKey = (user, today, i, fact) => [user && user.id, today, i, normFact(fact)].join("|");
  const actionDraftKey = (user, i, action) => {
    const a = action || {};
    const sig = a.type === "remember_fact" ? normFact(a.fact)
      : a.type === "set_targets" ? [a.goal, a.p, a.c, a.f].join(",")
      : a.type === "set_goal" ? a.goal
      : a.type === "update_profile" ? [a.field, normFact(a.value)].join(":") : "";
    return [user && user.id, i, a.type || "", sig].join("|");
  };
  const keepDraft = (prev, next) => typeof prev === "string" && typeof next === "string" && prev === next;
  const canRemember = draft => !!cleanFact(draft);

  // Standardized coach action contract: the model proposes, deterministic code validates against safety rules.
  function actionOf(msg) {
    if (!msg || typeof msg !== "object") return null;
    if (msg.action && typeof msg.action === "object" && typeof msg.action.type === "string") return msg.action;
    if (typeof msg.remember === "string" && msg.remember.trim()) return { type: "remember_fact", fact: msg.remember };
    return null;
  }
  const isAnswered = m => !!(m && (m.actionState || m.rememberState));

  function validateAction(user, raw, prof) {
    if (!raw || typeof raw !== "object") return { ok: false, reason: "missing" };
    const u = user || {}, p = prof || u.profile || {};
    if (raw.type === "remember_fact") {
      const fact = cleanFact(raw.fact);
      if (!canSuggest(p, fact)) return { ok: false, reason: "cannot_suggest" };
      return { ok: true, action: { type: "remember_fact", fact } };
    }
    if (raw.type === "set_targets") {
      const goal = raw.goal === "bulk" ? "bulk" : raw.goal === "lean" ? "lean" : goalOf(u);
      const pr = Math.round(Number(raw.p)), c = Math.round(Number(raw.c)), f = Math.round(Number(raw.f));
      if (!Number.isFinite(pr) || !Number.isFinite(c) || !Number.isFinite(f)) return { ok: false, reason: "nan" };
      const kg = latestWeight(u);
      const fatMin = Math.max(30, kg ? Math.ceil(kg * LIMITS.FAT_MIN) : 30);
      const kcal = pr * 4 + c * 4 + f * 9;
      if (pr < 50 || pr > 350) return { ok: false, reason: "protein_bounds" };
      if (c < LIMITS.CARB_MIN || c > 700) return { ok: false, reason: "carb_bounds" };
      if (f < fatMin || f > 200) return { ok: false, reason: "fat_bounds" };
      if (kcal < LIMITS.FLOOR_KCAL || kcal > 4500) return { ok: false, reason: "kcal_bounds" };
      const cur = u.targets && u.targets[goal];
      if (cur && Number(cur.p) === pr && Number(cur.c) === c && Number(cur.f) === f) return { ok: false, reason: "unchanged" };
      return { ok: true, action: { type: "set_targets", goal, p: pr, c, f } };
    }
    if (raw.type === "set_goal") {
      const goal = raw.goal === "bulk" || raw.goal === "lean" ? raw.goal : "";
      if (!goal) return { ok: false, reason: "bad_goal" };
      if (goal === goalOf(u)) return { ok: false, reason: "unchanged" };
      return { ok: true, action: { type: "set_goal", goal } };
    }
    if (raw.type === "update_profile") {
      const field = typeof raw.field === "string" ? raw.field.trim() : "";
      if (field === "tone") {
        const value = String(raw.value || "").trim();
        if (TONES.indexOf(value) < 0) return { ok: false, reason: "bad_tone" };
        if ((p.tone || "cheer") === value) return { ok: false, reason: "unchanged" };
        return { ok: true, action: { type: "update_profile", field, value } };
      }
      if (field === "activity") {
        const value = String(raw.value || "").trim();
        if (ACTIVITIES.indexOf(value) < 0) return { ok: false, reason: "bad_activity" };
        if (p.activity === value) return { ok: false, reason: "unchanged" };
        return { ok: true, action: { type: "update_profile", field, value } };
      }
      if (field === "likes" || field === "avoids") {
        const value = cleanText(raw.value, 200);
        if (!value) return { ok: false, reason: "empty" };
        if (normFact(p[field]) === normFact(value)) return { ok: false, reason: "unchanged" };
        return { ok: true, action: { type: "update_profile", field, value } };
      }
      return { ok: false, reason: "bad_field" };
    }
    return { ok: false, reason: "unknown_type" };
  }

  function applyAction(user, raw, prof, now) {
    const v = validateAction(user, raw, prof);
    if (!v.ok) return { status: "invalid", reason: v.reason };
    const a = v.action, p = prof || (user && user.profile) || {};
    if (a.type === "set_targets") {
      if (!user.targets || typeof user.targets !== "object") user.targets = {};
      const cur = user.targets[a.goal];
      const prev = cur ? { p: Number(cur.p), c: Number(cur.c), f: Number(cur.f) } : null;
      user.targets[a.goal] = { p: a.p, c: a.c, f: a.f };
      // Bump adaptive.at so cross-device mergeUser keeps the new targets.
      user.adaptive = Object.assign({}, user.adaptive, { at: now || Date.now() });
      return { status: "applied", action: a, undo: prev ? { type: "set_targets", goal: a.goal, prev } : null };
    }
    if (a.type === "set_goal") {
      const prev = goalOf(user);
      user.goal = a.goal;
      return { status: "applied", action: a, undo: { type: "set_goal", prev } };
    }
    if (a.type === "remember_fact") {
      const r = saveFact(p, a.fact);
      return {
        status: r.status,
        action: a,
        profilePatch: { memory: r.memory, memoryDeclined: r.memoryDeclined },
        undo: r.status === "added" ? { type: "remember_fact", fact: a.fact } : null,
      };
    }
    if (a.type === "update_profile") {
      const prev = p[a.field] == null ? "" : p[a.field];
      return { status: "applied", action: a, profilePatch: { [a.field]: a.value }, undo: { type: "update_profile", field: a.field, prev } };
    }
    return { status: "invalid", reason: "unknown_type" };
  }

  // Rewind chat to just before message `index` and revert any coach actions applied after it.
  function undoTo(user, index, prof, now) {
    const c = user && user.coach && user.coach.chat;
    if (!c || !Array.isArray(c.messages) || typeof index !== "number" || index < 0 || index >= c.messages.length) {
      return { undone: false, text: "", revertedCount: 0, profilePatch: null };
    }
    const ts = now || Date.now();
    const removed = c.messages.slice(index);
    c.messages = c.messages.slice(0, index);
    c.updatedAt = ts;
    c.resetAt = ts;
    const p = prof || (user && user.profile) || {};
    let mem = list(p.memory), memChanged = false, revertedCount = 0;
    const patch = {};
    for (let i = removed.length - 1; i >= 0; i--) {
      const m = removed[i], u = m && m.actionUndo;
      const wasApplied = m && (m.actionState === "applied" || m.actionState === "saved" || m.rememberState === "saved");
      if (!u || !wasApplied) continue;
      if (u.type === "set_targets" && u.prev && (u.goal === "lean" || u.goal === "bulk")) {
        if (!user.targets || typeof user.targets !== "object") user.targets = {};
        user.targets[u.goal] = { p: Number(u.prev.p), c: Number(u.prev.c), f: Number(u.prev.f) };
        user.adaptive = Object.assign({}, user.adaptive, { at: ts });
        revertedCount++;
      } else if (u.type === "set_goal" && (u.prev === "lean" || u.prev === "bulk")) {
        user.goal = u.prev;
        revertedCount++;
      } else if (u.type === "update_profile" && typeof u.field === "string") {
        patch[u.field] = u.prev;
        revertedCount++;
      } else if (u.type === "remember_fact" && typeof u.fact === "string") {
        const next = removeMemory({ memory: mem }, u.fact);
        if (next.length !== mem.length) { mem = next; memChanged = true; revertedCount++; }
      }
    }
    if (memChanged) patch.memory = mem;
    const first = removed[0];
    return {
      undone: true,
      text: first && first.role === "user" && typeof first.text === "string" ? first.text : "",
      revertedCount,
      profilePatch: Object.keys(patch).length ? patch : null,
    };
  }

  // Index of the latest suggestion if nobody has answered it yet, else -1 (older suggestions are never revived).
  function pendingRemember(messages) {
    const ms = Array.isArray(messages) ? messages : [];
    for (let i = ms.length - 1; i >= 0; i--) {   // no findLastIndex: older iPhones
      const m = ms[i];
      if (m && m.role === "assistant" && m.remember) return isAnswered(m) ? -1 : i;
    }
    return -1;
  }
  function pendingAction(messages) {
    const ms = Array.isArray(messages) ? messages : [];
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      if (m && m.role === "assistant" && actionOf(m)) return isAnswered(m) ? -1 : i;
    }
    return -1;
  }
  function hasUnanswered(messages) {
    return Array.isArray(messages) && messages.length > 0 && messages[messages.length - 1] && messages[messages.length - 1].role === "user";
  }

  // prof defaults to user.profile; familyHistory (when false) and notes (when empty) are left out.
  function summary(user, today, prof) {
    const u = user || {}, p = Object.assign({}, prof || u.profile || {});
    if (!p.familyHistory) delete p.familyHistory;
    if (!String(p.notes || "").trim()) delete p.notes;
    const mem = list(p.memory);
    if (mem.length) p.memory = mem; else delete p.memory;
    delete p.memoryDeclined;   // stays on the device: it only keeps the app from re-proposing, the model never needs it
    const ws = B.weekScore(u, today), lv = B.levelFor(B.lifetimePoints(u, today));
    const totals = d => {
      const ms = eatenMeals(u, d), sum = k => ms.reduce((a, m) => a + (Number(m[k]) || 0), 0);
      const p0 = sum("ap"), c0 = sum("ac"), f0 = sum("af");
      return { n: ms.length, kcal: p0 * 4 + c0 * 4 + f0 * 9, protein: p0, carbs: c0, fat: f0, meals: ms.map(m => String(m.name || "").trim()).filter(Boolean).slice(0, 8) };
    };
    // Weekly averages cover completed days only (Monday..yesterday); today's partial day is reported separately.
    let days = 0, kcal = 0, protein = 0, carbs = 0, fat = 0;
    for (let d = ws.start; d < today; d = addDays(d, 1)) {
      const x = totals(d);
      if (x.n) { days++; kcal += x.kcal; protein += x.protein; carbs += x.carbs; fat += x.fat; }
    }
    // Last 7 completed days (so Monday morning or sparse weeks still give real nutrition history).
    const recentDays = [];
    for (let d = addDays(today, -7); d < today; d = addDays(d, 1)) {
      const x = totals(d);
      if (x.n) recentDays.push({ date: d, kcal: Math.round(x.kcal), p: Math.round(x.protein), c: Math.round(x.carbs), f: Math.round(x.fat) });
    }
    const now = totals(today);
    const goal = goalOf(u), t = u.targets && u.targets[goal];
    return {
      name: typeof u.name === "string" ? u.name : "",
      profile: p,
      lang: langOf(u),
      week: {
        bar: Math.round(ws.bar * 100) / 100,
        missing: B.CATEGORIES.filter(c => ws.fill[c.id] < 1).map(c => ({ id: c.id, remaining: c.target - ws.counts[c.id] })),
      },
      streak: G.streak(u, today),
      level: lv.level.id,
      toNext: lv.toNext,
      macros: {
        goal,
        avgKcal: days ? Math.round(kcal / days) : null,
        kcalTarget: t ? Math.round((Number(t.p) || 0) * 4 + (Number(t.c) || 0) * 4 + (Number(t.f) || 0) * 9) : null,
        avgProtein: days ? Math.round(protein / days) : null,
        avgCarbs: days ? Math.round(carbs / days) : null,
        avgFat: days ? Math.round(fat / days) : null,
        proteinTarget: t ? Number(t.p) || 0 : null,
        carbsTarget: t ? Number(t.c) || 0 : null,
        fatTarget: t ? Number(t.f) || 0 : null,
        weightKg: latestWeight(u, today),
      },
      today: { kcal: Math.round(now.kcal), protein: Math.round(now.protein), carbs: Math.round(now.carbs), fat: Math.round(now.fat), meals: now.meals },
      yesterday: eatenMeals(u, addDays(today, -1)).map(m => String(m.name || "").trim()).filter(Boolean).slice(0, 8),
      recentDays,
      weights: recentWeights(u, today),
    };
  }

  function isPrefix(shorter, longer) {
    if (shorter.length > longer.length) return false;
    for (let i = 0; i < shorter.length; i++) {
      const a = shorter[i], b = longer[i];
      if (!a || !b || a.role !== b.role || a.text !== b.text) return false;
    }
    return true;
  }
  function mergePrefixStates(winner, other) {
    const wm = Array.isArray(winner.messages) ? winner.messages : [];
    const om = Array.isArray(other.messages) ? other.messages : [];
    if (!om.length || !isPrefix(om, wm)) return winner;
    const msgs = wm.map((m, i) => {
      const o = om[i];
      if (!o) return m;
      const patch = {};
      if (!m.actionState && o.actionState) patch.actionState = o.actionState;
      if (!m.actionUndo && o.actionUndo) patch.actionUndo = o.actionUndo;
      if (!m.rememberState && o.rememberState) patch.rememberState = o.rememberState;
      return Object.keys(patch).length ? Object.assign({}, m, patch) : m;
    });
    return Object.assign({}, winner, { messages: msgs });
  }

  // Device merge: notes by date (primary wins per date); chat respects explicit resetAt and keeps the richer history on tie.
  // Firebase drops empty objects/arrays, so anything missing counts as empty.
  function mergeCoach(primary, secondary) {
    const P = primary || {}, S = secondary || {}, out = { notes: Object.assign({}, S.notes, P.notes) };
    let chat;
    if (!P.chat) chat = S.chat;
    else if (!S.chat) chat = P.chat;
    else {
      const pr = Number(P.chat.resetAt) || 0, sr = Number(S.chat.resetAt) || 0;
      const pu = Number(P.chat.updatedAt) || 0, su = Number(S.chat.updatedAt) || 0;
      if (sr > pu && sr >= pr) chat = S.chat;
      else if (pr > su && pr >= sr) chat = P.chat;
      else {
        const pd = String(P.chat.date || ""), sd = String(S.chat.date || "");
        const pm = Array.isArray(P.chat.messages) ? P.chat.messages : [];
        const sm = Array.isArray(S.chat.messages) ? S.chat.messages : [];
        if (sd > pd) chat = mergePrefixStates(S.chat, P.chat);
        else if (pd > sd) chat = mergePrefixStates(P.chat, S.chat);
        else if (sm.length > pm.length) chat = mergePrefixStates(S.chat, P.chat);
        else chat = mergePrefixStates(P.chat, S.chat);
      }
    }
    if (chat) out.chat = chat;
    return out;
  }

  // Maps a Worker response to "ok" | "unavailable" (old Worker without coach kinds) | "capped" | "error".
  function classify(kind, status, body) {
    const b = body || {};
    if (status === 200) {
      if (kind === "note") return typeof b.note === "string" && b.note.trim() ? "ok" : "error";
      if (kind === "transcribe") return typeof b.text === "string" ? "ok" : "error";
      return typeof b.reply === "string" && b.reply.trim() ? "ok" : "error";
    }
    if (status === 400 && b.error === "no_facts") return "unavailable";
    if (status === 429 && b.error === "daily_limit") return "capped";
    return "error";
  }

  const AUDIO_MIMES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  function pickAudioMime(isSupported) {
    if (typeof isSupported !== "function") return "";
    for (let i = 0; i < AUDIO_MIMES.length; i++) {
      try { if (isSupported(AUDIO_MIMES[i])) return AUDIO_MIMES[i]; } catch (e) {}
    }
    return "";
  }
  function appendTranscript(draft, text) {
    const a = String(draft == null ? "" : draft).trim();
    const b = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!b) return a.slice(0, 500);
    return (a ? a + " " + b : b).slice(0, 500);
  }
  // Encodes Float32 mono PCM samples (at srcRate Hz) into a 16 kHz 16-bit mono RIFF/WAVE Uint8Array.
  function encodeWav16k(samples, srcRate) {
    const targetRate = 16000;
    const ratio = srcRate > 0 ? srcRate / targetRate : 1;
    const len = samples && samples.length ? Math.max(1, Math.round(samples.length / ratio)) : 0;
    const buf = new ArrayBuffer(44 + len * 2);
    const dv = new DataView(buf);
    const wr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    wr(0, "RIFF"); dv.setUint32(4, 36 + len * 2, true); wr(8, "WAVE");
    wr(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, targetRate, true); dv.setUint32(28, targetRate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    wr(36, "data"); dv.setUint32(40, len * 2, true);
    const last = samples ? samples.length - 1 : 0;
    for (let i = 0; i < len; i++) {
      const pos = i * ratio, idx = Math.floor(pos), frac = pos - idx;
      const a = samples[Math.min(idx, last)] || 0, b = samples[Math.min(idx + 1, last)] || a;
      const v = Math.max(-1, Math.min(1, a + (b - a) * frac));
      dv.setInt16(44 + i * 2, v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff), true);
    }
    return new Uint8Array(buf);
  }
  function audioPeak(samples) {
    let peak = 0;
    if (!samples || !samples.length) return 0;
    for (let i = 0; i < samples.length; i++) {
      const v = Math.abs(samples[i]);
      if (v > peak) peak = v;
    }
    return peak;
  }
  // Detects dead/silent mics, trims leading/trailing silence, and normalizes quiet speech up for Whisper.
  function prepareSpeech(samples, srcRate) {
    const peak = audioPeak(samples);
    if (peak < 0.005) return { silent: true, peak, samples };
    const thresh = Math.max(0.004, peak * 0.08);
    const pad = Math.round((srcRate || 16000) * 0.15);
    let start = 0, end = samples.length - 1;
    while (start < samples.length && Math.abs(samples[start]) < thresh) start++;
    while (end > start && Math.abs(samples[end]) < thresh) end--;
    start = Math.max(0, start - pad);
    end = Math.min(samples.length, end + pad + 1);
    const slice = samples.slice(start, end);
    const gain = peak < 0.5 ? Math.min(12, 0.75 / peak) : 1;
    if (gain > 1.05) {
      const out = new Float32Array(slice.length);
      for (let i = 0; i < slice.length; i++) out[i] = Math.max(-0.98, Math.min(0.98, slice[i] * gain));
      return { silent: false, peak, samples: out };
    }
    return { silent: false, peak, samples: slice };
  }

  /* ---- network glue (browser) ---- */
  // cfg: {url, getToken, hasSession, getProfile(user), getUser(id), onChange}
  let cfg = {}, unavailable = false, activeChatReq = null;
  const tried = new Set(), capped = new Set(), left = {};
  const keyOf = (user, today) => user.id + ":" + today;
  const changed = () => { if (cfg.onChange) cfg.onChange(); };
  const fresh = user => (cfg.getUser && cfg.getUser(user.id)) || user;   // a cloud pull may have replaced the object
  const profOf = user => (cfg.getProfile ? cfg.getProfile(user) : undefined);
  const ready = () => !!(cfg.url && !unavailable && (!cfg.hasSession || cfg.hasSession()));

  function init(options) { cfg = options || {}; unavailable = false; activeChatReq = null; capped.clear(); }
  function cancel() {
    if (!activeChatReq || !activeChatReq.ctrl) return false;
    activeChatReq.aborted = true;
    activeChatReq.ctrl.abort();
    return true;
  }
  function coachOf(user) {
    if (!user.coach || typeof user.coach !== "object") user.coach = {};
    if (!user.coach.notes || typeof user.coach.notes !== "object") user.coach.notes = {};
    return user.coach;
  }
  function noteFor(user, today) { return (user && user.coach && user.coach.notes && user.coach.notes[today]) || null; }
  // Conversation persists across midnight until the user starts a New chat.
  function chatFor(user) {
    const c = user && user.coach && user.coach.chat;
    return c && Array.isArray(c.messages) ? c.messages : [];
  }
  function clearChat(user, today, now) {
    const ts = now || Date.now();
    coachOf(user).chat = { date: today, messages: [], updatedAt: ts, resetAt: ts };
  }

  async function post(kind, payload, streamOpts) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const req = kind === "chat" && ctrl ? { ctrl, aborted: false } : null;
    if (req) activeChatReq = req;
    let timer = null;
    const armTimer = () => {
      if (!ctrl) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => ctrl.abort(), FETCH_MS);
    };
    armTimer();
    try {
      const opts = {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + await cfg.getToken() },
        body: JSON.stringify(payload),
      };
      if (ctrl) opts.signal = ctrl.signal;
      const r = await fetch(cfg.url, opts);
      if (req && req.aborted) return { status: "aborted", body: {} };
      const ct = (r.headers && typeof r.headers.get === "function" && r.headers.get("content-type")) || "";
      if (streamOpts && r.status === 200 && ct.indexOf("text/event-stream") >= 0 && r.body && typeof r.body.getReader === "function") {
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "", acc = "", doneBody = null, errBody = null;
        try {
          while (true) {
            armTimer();
            const chunk = await reader.read();
            if (req && req.aborted) { try { reader.cancel(); } catch (e) {} return { status: "aborted", body: {} }; }
            if (chunk.done) break;
            buf += dec.decode(chunk.value, { stream: true });
            let nl;
            while ((nl = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, nl).trim();
              buf = buf.slice(nl + 1);
              if (line.indexOf("data:") !== 0) continue;
              const raw = line.slice(5).trim();
              if (!raw || raw === "[DONE]") continue;
              let ev;
              try { ev = JSON.parse(raw); } catch (e) { continue; }
              if (ev.phase && streamOpts.onPhase) streamOpts.onPhase(ev.phase);
              if (typeof ev.delta === "string" && ev.delta) {
                acc += ev.delta;
                if (streamOpts.onDelta) streamOpts.onDelta(acc);
              }
              if (ev.done) doneBody = ev;
              if (ev.error) errBody = ev;
            }
          }
        } finally {
          try { reader.releaseLock(); } catch (e) {}
        }
        if (req && req.aborted) return { status: "aborted", body: {} };
        if (doneBody) return { status: classify(kind, 200, doneBody), body: doneBody };
        return { status: "error", body: errBody || {} };
      }
      const body = await r.json().catch(() => ({}));
      if (req && req.aborted) return { status: "aborted", body: {} };
      return { status: classify(kind, r.status, body), body };
    } catch (e) {
      return { status: req && req.aborted ? "aborted" : "error", body: {} };
    } finally {
      if (timer) clearTimeout(timer);
      if (req && activeChatReq === req) activeChatReq = null;
    }
  }

  // At most one request per user per day per page load; failures fall back to the rule-based hint silently.
  async function ensureNote(user, today) {
    if (!user || !ready() || noteFor(user, today) || tried.has(keyOf(user, today))) return;
    tried.add(keyOf(user, today));
    const res = await post("note", { kind: "note", lang: langOf(user), summary: summary(user, today, profOf(user)) });
    if (res.status === "unavailable") { unavailable = true; changed(); return; }
    if (res.status !== "ok") return;
    const notes = coachOf(fresh(user)).notes, cutoff = addDays(today, -NOTE_DAYS);
    notes[today] = { note: res.body.note, tip: typeof res.body.tip === "string" ? res.body.tip : "" };
    Object.keys(notes).forEach(d => { if (d < cutoff) delete notes[d]; });
    changed();
  }

  function todayChat(user, today) {
    const c = coachOf(user);
    if (!c.chat || typeof c.chat !== "object") c.chat = { date: today, messages: [], updatedAt: Date.now() };
    if (!Array.isArray(c.chat.messages)) c.chat.messages = [];
    c.chat.date = today;
    c.chat.updatedAt = Date.now();
    return c.chat;
  }

  // Adds `text` (if any) as the user's message and asks for a reply; without text it retries the current history.
  // Optional opts: { onDelta(partialText), onPhase(phase) } enables SSE token streaming.
  // Rejects with err.kind = "capped" | "unavailable" | "aborted" | "error".
  async function send(user, today, text, opts) {
    const fail = kind => Object.assign(new Error(kind), { kind });
    if (!ready()) throw fail(unavailable ? "unavailable" : "error");
    if (capped.has(keyOf(user, today))) throw fail("capped");
    const chat = todayChat(user, today);
    if (text) { chat.messages.push({ role: "user", text }); chat.updatedAt = Date.now(); changed(); }
    const wantStream = !!(opts && (opts.onDelta || opts.onPhase));
    const payload = { kind: "chat", lang: langOf(user), summary: summary(user, today, profOf(user)), messages: chat.messages.slice(-CHAT_SENT) };
    if (wantStream) payload.stream = true;
    const res = await post("chat", payload, wantStream ? opts : null);
    if (res.status !== "ok") {
      if (res.status === "aborted") throw fail("aborted");
      if (res.status === "unavailable") unavailable = true;
      if (res.status === "capped") capped.add(keyOf(user, today));
      // No answer will ever come today: drop the question so a reload doesn't show it unanswered.
      if (text && (res.status === "capped" || res.status === "unavailable"))
        new Set([chat, todayChat(fresh(user), today)]).forEach(c => {
          for (let i = c.messages.length - 1; i >= 0; i--) {   // no findLastIndex: older iPhones (iOS < 15.4)
            const m = c.messages[i];
            if (m && m.role === "user" && m.text === text) { c.messages.splice(i, 1); break; }
          }
        });
      changed();
      throw fail(res.status);
    }
    const remaining = typeof res.body.remaining === "number" ? res.body.remaining : null;
    const msg = { role: "assistant", text: res.body.reply }, fu = fresh(user), fp = profOf(fu) || fu.profile;
    if (res.body.action && typeof res.body.action === "object") {
      const v = validateAction(fu, res.body.action, fp);
      if (v.ok) msg.action = v.action;
    } else if (typeof res.body.remember === "string") {
      const fact = cleanFact(res.body.remember);
      if (fact && canSuggest(fp, fact)) msg.remember = fact;
    }
    const targetChat = todayChat(fu, today);
    targetChat.messages.push(msg);
    targetChat.updatedAt = Date.now();
    left[keyOf(user, today)] = remaining;
    if (opts && opts.onFinish) opts.onFinish();
    changed();
    return { reply: res.body.reply, remaining };
  }

  const warmedAt = {};
  function warm(user) {
    if (!user || !ready()) return;
    const now = Date.now(), id = user.id || "default";
    if (warmedAt[id] && now - warmedAt[id] < 300000) return;
    warmedAt[id] = now;
    post("warm", { kind: "warm", lang: langOf(user) }).catch(() => {});
  }

  async function transcribe(user, base64Audio) {
    const fail = kind => Object.assign(new Error(kind), { kind });
    if (!ready()) throw fail(unavailable ? "unavailable" : "error");
    const res = await post("transcribe", { kind: "transcribe", lang: langOf(user), audio: base64Audio });
    if (res.status !== "ok") throw fail(res.status);
    return { text: String(res.body.text || "").trim() };
  }

  const available = () => !unavailable;
  const isCapped = (user, today) => capped.has(keyOf(user, today));
  const remainingFor = (user, today) => { const n = left[keyOf(user, today)]; return typeof n === "number" ? n : null; };

  return {
    summary, normFact, canSuggest, addMemory, removeMemory, declineMemory, saveFact, forgetFact,
    memoryOf: p => list((p || {}).memory), draftKey, actionDraftKey, keepDraft, canRemember,
    actionOf, validateAction, applyAction, undoTo, pendingRemember, pendingAction, hasUnanswered,
    mergeCoach, classify, pickAudioMime, appendTranscript, encodeWav16k, audioPeak, prepareSpeech, init, cancel, warm, noteFor, chatFor, clearChat, ensureNote, send, transcribe, available, isCapped, remainingFor,
  };
})();
if (typeof module !== "undefined") module.exports = Coach; else window.Coach = Coach;
