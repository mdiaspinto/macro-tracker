const test = require("node:test"); const assert = require("node:assert/strict");
const Coach = require("../coach.js");
const Brain = require("../brain.js");
const meal = (name, o = {}) => ({ id: name, name, eaten: true, ap: 0, ac: 0, af: 0, brain: [], ...o });
const TODAY = "2026-11-11"; // Wednesday; week starts Mon 2026-11-09

function fixture() {
  return {
    lang: "es", goal: "lean",
    targets: { lean: { p: 100, c: 200, f: 50 }, bulk: { p: 1, c: 1, f: 1 } },
    days: {
      "2026-11-08": [meal("Steak", { ap: 50, ac: 0, af: 20, brain: ["redMeat"] })],
      "2026-11-09": [meal("Salmon salad", { ap: 40, ac: 10, af: 20, brain: ["fish", "oilyFish", "greens"] }),
                     meal("Oats", { ap: 10, ac: 50, af: 5, brain: ["grains"] })],
      "2026-11-10": [meal("Lentil soup", { ap: 20, ac: 40, af: 10, brain: ["beans"] }),
                     meal("Cake", { eaten: false, ap: 5, ac: 50, af: 20 })],
    },
    habits: { "2026-11-09": { walk: true, social: true }, "2026-11-10": { social: true }, "2026-11-11": { social: true } },
    profile: { age: 60, sex: "female", heightCm: 160, activity: "light", goals: ["brainHealth"], likes: "fish", avoids: "",
               familyHistory: false, tone: "cheer", notes: "" },
  };
}

test("summary: shape and values for a fixture user", () => {
  const u = fixture(), s = Coach.summary(u, TODAY, u.profile);
  assert.deepEqual(Object.keys(s).sort(), ["lang", "level", "macros", "name", "profile", "recentDays", "streak", "toNext", "today", "week", "weights", "yesterday"]);
  assert.equal(s.lang, "es");
  assert.equal(s.week.bar, Math.round(Brain.weekScore(u, TODAY).bar * 100) / 100);
  assert.equal(s.week.missing.length, 12);
  assert.ok(!s.week.missing.some(m => m.id === "social"));
  assert.deepEqual(s.week.missing.find(m => m.id === "fish"), { id: "fish", remaining: 1 });
  assert.deepEqual(s.week.missing.find(m => m.id === "walk"), { id: "walk", remaining: 4 });
  assert.deepEqual(s.week.missing.find(m => m.id === "greens"), { id: "greens", remaining: 5 });
  assert.equal(s.streak, 3);
  const lv = Brain.levelFor(Brain.lifetimePoints(u, TODAY));
  assert.equal(s.level, lv.level.id);
  assert.equal(s.toNext, lv.toNext);
  // Mon 665 kcal / 50P / 60C / 25F, Tue 330 kcal / 20P / 40C / 10F (what-if cake and last week's steak excluded from Mon..Tue avg)
  assert.deepEqual(s.macros, { goal: "lean", avgKcal: 498, kcalTarget: 1650, avgProtein: 35, avgCarbs: 50, avgFat: 18, proteinTarget: 100, carbsTarget: 200, fatTarget: 50, weightKg: null });
  assert.deepEqual(s.yesterday, ["Lentil soup"]);
  assert.deepEqual(s.today, { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: [] });
  assert.equal(s.recentDays.length, 3); // Sun (Steak), Mon, Tue
  assert.deepEqual(s.weights, []);
});

test("summary: weekly averages cover Monday..yesterday; today's partial day is separate", () => {
  const u = fixture();
  u.weights = { "2026-11-08": 64.2, "2026-11-10": 63.8, "2026-11-12": 62.0 };
  u.days[TODAY] = [meal("Toast", { ap: 10, ac: 30, af: 5 }), meal("What if", { eaten: false, ap: 99 })];
  const s = Coach.summary(u, TODAY, u.profile);
  // still Mon 665/50 and Tue 330/20 only; today's 205 kcal / 10 g reported on its own with meals
  assert.deepEqual(s.macros, { goal: "lean", avgKcal: 498, kcalTarget: 1650, avgProtein: 35, avgCarbs: 50, avgFat: 18, proteinTarget: 100, carbsTarget: 200, fatTarget: 50, weightKg: 63.8 });
  assert.deepEqual(s.today, { kcal: 205, protein: 10, carbs: 30, fat: 5, meals: ["Toast"] });
  assert.deepEqual(s.weights, [{ date: "2026-11-08", kg: 64.2 }, { date: "2026-11-10", kg: 63.8 }]);
});

test("summary: on Monday there are no completed days, so averages are null (not 0)", () => {
  const u = fixture();
  u.days["2026-11-09"].push(meal("Lunch", { ap: 30, ac: 10, af: 0 }));
  const s = Coach.summary(u, "2026-11-09", u.profile);
  assert.equal(s.macros.avgKcal, null);
  assert.equal(s.macros.avgProtein, null);
  assert.equal(s.macros.kcalTarget, 1650);
  assert.deepEqual(s.today, { kcal: 825, protein: 80, carbs: 70, fat: 25, meals: ["Salmon salad", "Oats", "Lunch"] });
});

test("summary: yesterday capped at 8 and excludes what-if meals", () => {
  const u = fixture();
  u.days["2026-11-10"] = Array.from({ length: 10 }, (_, i) => meal("Meal " + i))
    .concat([meal("What if A", { eaten: false }), meal("What if B", { eaten: false })]);
  const s = Coach.summary(u, TODAY, u.profile);
  assert.equal(s.yesterday.length, 8);
  assert.ok(s.yesterday.every(n => n.startsWith("Meal ")));
});

test("summary: empty notes and false familyHistory are omitted; filled ones kept", () => {
  const u = fixture();
  const s = Coach.summary(u, TODAY, u.profile);
  assert.ok(!("familyHistory" in s.profile));
  assert.ok(!("notes" in s.profile));
  assert.equal(s.profile.age, 60);
  assert.equal(u.profile.notes, "", "input profile not mutated");
  const s2 = Coach.summary(u, TODAY, { ...u.profile, familyHistory: true, notes: "Knee pain" });
  assert.equal(s2.profile.familyHistory, true);
  assert.equal(s2.profile.notes, "Knee pain");
});

test("summary: profile argument defaults to user.profile", () => {
  const u = fixture();
  assert.equal(Coach.summary(u, TODAY).profile.likes, "fish");
});

test("summary: empty user doesn't throw", () => {
  for (const u of [{}, null, { days: { "2026-11-10": "junk" }, habits: null, targets: {} }]) {
    const s = Coach.summary(u, TODAY);
    assert.equal(s.lang, "en");
    assert.deepEqual(s.profile, {});
    assert.equal(s.streak, 0);
    assert.equal(s.level, "sprout");
    assert.deepEqual(s.yesterday, []);
    assert.deepEqual(s.macros, { goal: "lean", avgKcal: null, kcalTarget: null, avgProtein: null, avgCarbs: null, avgFat: null, proteinTarget: null, carbsTarget: null, fatTarget: null, weightKg: null });
    assert.deepEqual(s.today, { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: [] });
    assert.deepEqual(s.recentDays, []);
    assert.deepEqual(s.weights, []);
    assert.equal(s.week.missing.length, 13);
  }
});

test("mergeCoach: notes by date with primary winning; chat keeps richer history and respects resetAt", () => {
  const a = { notes: { "2026-11-10": { note: "A10", tip: "" }, "2026-11-11": { note: "A11", tip: "" } },
              chat: { date: "2026-11-10", messages: [{ role: "user", text: "a" }] } };
  const b = { notes: { "2026-11-09": { note: "B9", tip: "" }, "2026-11-11": { note: "B11", tip: "" } },
              chat: { date: "2026-11-11", messages: [{ role: "user", text: "b" }] } };
  const m = Coach.mergeCoach(a, b);
  assert.deepEqual(Object.keys(m.notes).sort(), ["2026-11-09", "2026-11-10", "2026-11-11"]);
  assert.equal(m.notes["2026-11-11"].note, "A11");
  assert.equal(m.chat.date, "2026-11-11");
  assert.equal(Coach.mergeCoach(b, { chat: { date: "2026-11-11", messages: [] } }).chat.messages[0].text, "b");
  assert.equal(Coach.mergeCoach(undefined, b).chat.messages[0].text, "b");
  assert.deepEqual(Coach.mergeCoach(undefined, undefined), { notes: {} });
  // Same-day tie: longer history wins even when it lives on secondary (prevents refresh/login loss)
  const shortLocal = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "q1" }] } };
  const longerRemote = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "q1" }, { role: "assistant", text: "a1", action: { type: "set_goal", goal: "bulk" } }] } };
  assert.equal(Coach.mergeCoach(shortLocal, longerRemote).chat.messages.length, 2);
  // Answered actionState on prefix side survives when merged with longer side
  const answeredShort = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "q1" }, { role: "assistant", text: "a1", remember: "Tea", rememberState: "saved" }] } };
  const longerUnanswered = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "q1" }, { role: "assistant", text: "a1", remember: "Tea" }, { role: "user", text: "q2" }] } };
  const mergedPrefix = Coach.mergeCoach(answeredShort, longerUnanswered);
  assert.equal(mergedPrefix.chat.messages.length, 3);
  assert.equal(mergedPrefix.chat.messages[1].rememberState, "saved");
  // Newer explicit New chat reset clears older thread; newer message after reset wins
  const reset = { chat: { date: "2026-11-11", messages: [], updatedAt: 2000, resetAt: 2000 } };
  const oldChat = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "old" }], updatedAt: 1000 } };
  assert.deepEqual(Coach.mergeCoach(oldChat, reset).chat.messages, []);
  const newerChat = { chat: { date: "2026-11-11", messages: [{ role: "user", text: "new" }], updatedAt: 3000 } };
  assert.equal(Coach.mergeCoach(reset, newerChat).chat.messages[0].text, "new");
});

test("classify: maps Worker responses to ok / unavailable / capped / error", () => {
  const c = Coach.classify;
  assert.equal(c("note", 200, { note: "Nice week", tip: "" }), "ok");
  assert.equal(c("note", 200, { note: "  " }), "error");
  assert.equal(c("chat", 200, { reply: "Sure", remaining: 3 }), "ok");
  assert.equal(c("chat", 200, {}), "error");
  assert.equal(c("note", 400, { error: "no_facts" }), "unavailable");
  assert.equal(c("chat", 401, { error: "unauthorized" }), "error");
  assert.equal(c("chat", 429, { error: "daily_limit" }), "capped");
  assert.equal(c("chat", 429, { error: "rate_limited" }), "error");
  assert.equal(c("note", 502, { error: "upstream" }), "error");
  assert.equal(c("note", 500, null), "error");
});

// Network glue with a stubbed fetch. Order matters: "unavailable" sticks for the module's lifetime.
const stubFetch = fn => { globalThis.fetch = fn; };
const reply = (status, body) => async () => ({ status, json: async () => body });
const initCoach = () => Coach.init({ url: "https://w.test", getToken: async () => "tok" });
initCoach();

test("send: network throw rejects with kind 'error' and keeps the question for retry", async () => {
  const u = fixture();
  stubFetch(async () => { throw new TypeError("offline"); });
  await assert.rejects(Coach.send(u, TODAY, "Hi?"), e => e.kind === "error");
  assert.deepEqual(Coach.chatFor(u, TODAY), [{ role: "user", text: "Hi?" }]);
});

test("send: capped drops the just-sent question", async () => {
  const u = fixture();
  u.coach = { notes: {}, chat: { date: TODAY, messages: [{ role: "user", text: "a" }, { role: "assistant", text: "b" }] } };
  stubFetch(reply(429, { error: "daily_limit" }));
  await assert.rejects(Coach.send(u, TODAY, "One more?"), e => e.kind === "capped");
  assert.deepEqual(Coach.chatFor(u, TODAY).map(m => m.text), ["a", "b"]);
  assert.equal(Coach.isCapped(u, TODAY), true);
});

// ---- coach memory ----
test("summary: memory passes through when non-empty; memoryDeclined is never sent", () => {
  const u = fixture();
  const s = Coach.summary(u, TODAY, { ...u.profile, memory: ["Struggles to sleep"], memoryDeclined: ["Likes tea"] });
  assert.deepEqual(s.profile.memory, ["Struggles to sleep"]);
  assert.ok(!("memoryDeclined" in s.profile));
  const e = Coach.summary(u, TODAY, { ...u.profile, memory: [], memoryDeclined: [] });
  assert.ok(!("memory" in e.profile) && !("memoryDeclined" in e.profile));
  const m = Coach.summary(u, TODAY, { ...u.profile, memory: "junk" });
  assert.ok(!("memory" in m.profile));
});

test("normFact: case, accents, spacing and trailing punctuation are ignored", () => {
  assert.equal(Coach.normFact("  Le  CUESTA dormir. "), Coach.normFact("le cuesta dormir"));
  assert.equal(Coach.normFact("Duerme mal!!"), "duerme mal");
  assert.equal(Coach.normFact("Está EMBARAZADA…"), Coach.normFact("esta embarazada"));
  assert.equal(Coach.normFact(null), "");
  assert.equal(Coach.normFact("¿Duerme mal?"), "duerme mal");
  assert.equal(Coach.normFact(" ¡\"Le cuesta dormir\"! "), "le cuesta dormir");
});

test("saveFact: reports added / duplicate / full / empty and drops the fact from declined", () => {
  let r = Coach.saveFact({ memory: ["A"], memoryDeclined: ["Likes tea", "B"] }, "  likes TEA. ");
  assert.equal(r.status, "added");
  assert.deepEqual(r.memory, ["A", "likes TEA."]);
  assert.deepEqual(r.memoryDeclined, ["B"]);
  r = Coach.saveFact({ memory: ["Struggles to sleep"] }, "struggles to sleep!");
  assert.equal(r.status, "duplicate");
  assert.deepEqual(r.memory, ["Struggles to sleep"]);
  r = Coach.saveFact({ memory: Array.from({ length: 15 }, (_, i) => "F" + i) }, "New");
  assert.equal(r.status, "full");
  assert.equal(r.memory.length, 15);
  assert.equal(Coach.saveFact({}, "   ").status, "empty");
});

test("forgetFact: removes from memory (by text) and adds it to declined, never in both", () => {
  const p = { memory: ["A", "Has hot flushes"], memoryDeclined: ["Z"] };
  const r = Coach.forgetFact(p, "has hot flushes.");
  assert.deepEqual(r.memory, ["A"]);
  assert.deepEqual(r.memoryDeclined, ["Z", "Has hot flushes"]);
  assert.deepEqual(p.memory, ["A", "Has hot flushes"], "input not mutated");
  assert.deepEqual(Coach.forgetFact({ memory: ["A"] }, "missing").memory, ["A"]);
});

test("memoryOf: the filtered list the UI shows; tolerates junk", () => {
  assert.deepEqual(Coach.memoryOf({ memory: ["A", "", 3, " B "] }), ["A", " B "]);
  assert.deepEqual(Coach.memoryOf(null), []);
});

test("draft helpers: a card's draft is kept only for the same user, day, message and fact", () => {
  const k = Coach.draftKey({ id: "u1" }, TODAY, 3, "Has hot flushes");
  assert.equal(Coach.keepDraft(k, Coach.draftKey({ id: "u1" }, TODAY, 3, "has hot flushes.")), true);
  assert.equal(Coach.keepDraft(k, Coach.draftKey({ id: "u1" }, TODAY, 5, "Allergic to nuts")), false);
  assert.equal(Coach.keepDraft(k, Coach.draftKey({ id: "u1" }, TODAY, 3, "Allergic to nuts")), false);
  assert.equal(Coach.keepDraft(k, Coach.draftKey({ id: "u2" }, TODAY, 3, "Has hot flushes")), false);
  assert.equal(Coach.keepDraft(k, Coach.draftKey({ id: "u1" }, "2026-11-12", 3, "Has hot flushes")), false);
  assert.equal(Coach.keepDraft(null, k), false);
  assert.equal(Coach.keepDraft(undefined, undefined), false);
});

test("canRemember: an empty or blank draft can never be saved", () => {
  assert.equal(Coach.canRemember("Takes iron"), true);
  for (const v of ["", "   ", null, undefined, "\n"]) assert.equal(Coach.canRemember(v), false);
});

test("canSuggest: false for empty, duplicate, declined, or a full list", () => {
  const p = { memory: ["Struggles to sleep"], memoryDeclined: ["Likes tea"] };
  assert.equal(Coach.canSuggest(p, "Has hot flushes"), true);
  assert.equal(Coach.canSuggest(p, "   "), false);
  assert.equal(Coach.canSuggest(p, undefined), false);
  assert.equal(Coach.canSuggest(p, "struggles to SLEEP."), false);
  assert.equal(Coach.canSuggest(p, "Likes tea"), false);
  assert.equal(Coach.canSuggest({}, "Anything"), true);
  assert.equal(Coach.canSuggest(null, "Anything"), true);
  const full = { memory: Array.from({ length: 15 }, (_, i) => "Fact " + i) };
  assert.equal(Coach.canSuggest(full, "One more"), false);
});

test("addMemory: dedups, trims to 80, caps at 15, doesn't mutate", () => {
  const p = { memory: ["A"] };
  const r = Coach.addMemory(p, "  B  ");
  assert.deepEqual(r, ["A", "B"]);
  assert.deepEqual(p.memory, ["A"]);
  assert.deepEqual(Coach.addMemory({ memory: ["Struggles to sleep"] }, "struggles to sleep."), ["Struggles to sleep"]);
  assert.deepEqual(Coach.addMemory({}, "   "), []);
  assert.equal(Coach.addMemory({}, "x".repeat(200))[0].length, 80);
  let m = [];
  for (let i = 0; i < 20; i++) m = Coach.addMemory({ memory: m }, "Fact " + i);
  assert.equal(m.length, 15);
  assert.equal(m[14], "Fact 14");
});

test("removeMemory: by index or by text", () => {
  const p = { memory: ["A", "B", "C"] };
  assert.deepEqual(Coach.removeMemory(p, 1), ["A", "C"]);
  assert.deepEqual(Coach.removeMemory(p, "c"), ["A", "B"]);
  assert.deepEqual(Coach.removeMemory(p, 9), ["A", "B", "C"]);
  assert.deepEqual(Coach.removeMemory({}, 0), []);
  assert.deepEqual(p.memory, ["A", "B", "C"]);
});

test("declineMemory: dedups and keeps the newest 30", () => {
  assert.deepEqual(Coach.declineMemory({ memoryDeclined: ["A"] }, "a."), ["A"]);
  assert.deepEqual(Coach.declineMemory({}, "  "), []);
  let d = [];
  for (let i = 0; i < 35; i++) d = Coach.declineMemory({ memoryDeclined: d }, "Fact " + i);
  assert.equal(d.length, 30);
  assert.equal(d[0], "Fact 5");
  assert.equal(d[29], "Fact 34");
});

test("pendingRemember: index of the latest unanswered suggestion only", () => {
  const ms = [
    { role: "assistant", text: "a", remember: "One" },
    { role: "user", text: "q" },
    { role: "assistant", text: "b", remember: "Two" },
  ];
  assert.equal(Coach.pendingRemember(ms), 2);
  assert.equal(Coach.pendingRemember(ms.slice(0, 3)), 2);
  // answering the latest must not revive an older unanswered one
  assert.equal(Coach.pendingRemember([{ role: "assistant", remember: "Old" }, { role: "assistant", remember: "New", rememberState: "declined" }]), -1);
  assert.equal(Coach.pendingRemember([{ role: "assistant", text: "x" }]), -1);
  assert.equal(Coach.pendingRemember(undefined), -1);
});

test("send: stores remember on the assistant message only when canSuggest at receive time", async () => {
  const u = fixture();
  u.id = "mem1";
  u.profile.memory = ["Struggles to sleep"];
  stubFetch(reply(200, { reply: "Hi", remaining: 5, remember: "  Has hot flushes " }));
  await Coach.send(u, TODAY, "I get hot flushes");
  assert.deepEqual(Coach.chatFor(u, TODAY)[1], { role: "assistant", text: "Hi", remember: "Has hot flushes" });
  stubFetch(reply(200, { reply: "Hi2", remaining: 4, remember: "struggles to sleep." }));
  await Coach.send(u, TODAY, "sleep again");
  assert.deepEqual(Coach.chatFor(u, TODAY)[3], { role: "assistant", text: "Hi2" });
  stubFetch(reply(200, { reply: "Hi3", remaining: 3 }));
  await Coach.send(u, TODAY, "ok");
  assert.deepEqual(Coach.chatFor(u, TODAY)[5], { role: "assistant", text: "Hi3" });
});

test("send: the request carries memory inside summary.profile", async () => {
  const u = fixture();
  u.id = "mem2";
  u.profile.memory = ["Allergic to nuts"];
  let sent;
  stubFetch(async (url, o) => { sent = JSON.parse(o.body); return { status: 200, json: async () => ({ reply: "r", remaining: 1 }) }; });
  await Coach.send(u, TODAY, "hello");
  assert.deepEqual(sent.summary.profile.memory, ["Allergic to nuts"]);
});

// ---- standardized coach actions & refresh persistence ----
test("chatFor persists across midnight; clearChat resets with resetAt; hasUnanswered detects mid-flight reload", () => {
  const u = fixture();
  u.coach = { notes: {}, chat: { date: "2026-11-10", updatedAt: 100, messages: [{ role: "user", text: "Still here?" }] } };
  assert.equal(Coach.chatFor(u, "2026-11-11").length, 1);
  assert.equal(Coach.hasUnanswered(Coach.chatFor(u, "2026-11-11")), true);
  assert.equal(Coach.hasUnanswered([{ role: "user", text: "a" }, { role: "assistant", text: "b" }]), false);
  assert.equal(Coach.hasUnanswered([]), false);
  Coach.clearChat(u, "2026-11-11", 500);
  assert.deepEqual(Coach.chatFor(u, "2026-11-11"), []);
  assert.equal(u.coach.chat.resetAt, 500);
});

test("validateAction & applyAction: set_targets enforces Adapt safety floors and bumps adaptive.at", () => {
  const u = fixture();
  u.weights = { "2026-11-10": 65 }; // fat floor = ceil(65 * 0.6) = 39 g
  // Valid change
  const ok = Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 120, c: 170, f: 45 }, u.profile);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.action, { type: "set_targets", goal: "lean", p: 120, c: 170, f: 45 });
  // Unsafe below 1200 kcal
  assert.equal(Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 90, c: 60, f: 39 }, u.profile).ok, false);
  // Carbs below 60 g
  assert.equal(Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 150, c: 50, f: 60 }, u.profile).ok, false);
  // Fat below 0.6 g/kg (39 g for 65 kg)
  assert.equal(Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 140, c: 200, f: 35 }, u.profile).ok, false);
  // Protein below 50 g
  assert.equal(Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 40, c: 220, f: 50 }, u.profile).ok, false);
  // Unchanged target is rejected
  assert.equal(Coach.validateAction(u, { type: "set_targets", goal: "lean", p: 100, c: 200, f: 50 }, u.profile).ok, false);

  const applied = Coach.applyAction(u, ok.action, u.profile, 9999);
  assert.equal(applied.status, "applied");
  assert.deepEqual(u.targets.lean, { p: 120, c: 170, f: 45 });
  assert.equal(u.adaptive.at, 9999);
});

test("validateAction & applyAction: set_goal, update_profile, and remember_fact", () => {
  const u = fixture();
  assert.equal(Coach.validateAction(u, { type: "set_goal", goal: "lean" }, u.profile).ok, false);
  const sg = Coach.validateAction(u, { type: "set_goal", goal: "bulk" }, u.profile);
  assert.equal(sg.ok, true);
  assert.equal(Coach.applyAction(u, sg.action, u.profile, 100).status, "applied");
  assert.equal(u.goal, "bulk");

  assert.equal(Coach.validateAction(u, { type: "update_profile", field: "notes", value: "hack" }, u.profile).ok, false);
  assert.equal(Coach.validateAction(u, { type: "update_profile", field: "tone", value: "rude" }, u.profile).ok, false);
  const up = Coach.validateAction(u, { type: "update_profile", field: "avoids", value: "shellfish" }, u.profile);
  assert.equal(up.ok, true);
  const resUp = Coach.applyAction(u, up.action, u.profile, 101);
  assert.equal(resUp.status, "applied");
  assert.deepEqual(resUp.profilePatch, { avoids: "shellfish" });

  const rf = Coach.validateAction(u, { type: "remember_fact", fact: "Walks every morning" }, u.profile);
  assert.equal(rf.ok, true);
  const resRf = Coach.applyAction(u, rf.action, u.profile, 102);
  assert.equal(resRf.status, "added");
  assert.deepEqual(resRf.profilePatch.memory, ["Walks every morning"]);
});

test("actionOf and pendingAction handle typed actions and legacy remember", () => {
  const ms = [
    { role: "assistant", text: "a", remember: "Old fact" },
    { role: "user", text: "q" },
    { role: "assistant", text: "b", action: { type: "set_targets", goal: "lean", p: 115, c: 190, f: 48 } },
  ];
  assert.deepEqual(Coach.actionOf(ms[0]), { type: "remember_fact", fact: "Old fact" });
  assert.equal(Coach.pendingAction(ms), 2);
  ms[2].actionState = "applied";
  assert.equal(Coach.pendingAction(ms), -1);
});

test("send: stores validated action on assistant message and drops unsafe set_targets", async () => {
  const u = fixture();
  u.id = "act1";
  stubFetch(reply(200, { reply: "Updated plan", remaining: 5, action: { type: "set_targets", goal: "lean", p: 120, c: 180, f: 45 } }));
  await Coach.send(u, TODAY, "Raise my protein");
  assert.deepEqual(Coach.chatFor(u, TODAY)[1].action, { type: "set_targets", goal: "lean", p: 120, c: 180, f: 45 });

  stubFetch(reply(200, { reply: "Very low", remaining: 4, action: { type: "set_targets", goal: "lean", p: 60, c: 40, f: 20 } }));
  await Coach.send(u, TODAY, "Crash diet");
  assert.equal(Coach.chatFor(u, TODAY)[3].action, undefined);
});

// ---- chat pause/stop & undo ----
test("cancel: aborts an in-flight chat send with kind 'aborted' and keeps the question", async () => {
  const u = fixture();
  u.id = "cancel1";
  assert.equal(Coach.cancel(), false);
  stubFetch((url, opts) => new Promise((resolve, reject) => {
    opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  }));
  const pending = Coach.send(u, TODAY, "Wait, stop this");
  await new Promise(r => setTimeout(r, 10));
  assert.equal(Coach.cancel(), true);
  await assert.rejects(pending, e => e.kind === "aborted");
  assert.deepEqual(Coach.chatFor(u, TODAY), [{ role: "user", text: "Wait, stop this" }]);
  assert.equal(Coach.hasUnanswered(Coach.chatFor(u, TODAY)), true);
  assert.equal(Coach.cancel(), false);
});

test("applyAction returns undo snapshots and undoTo reverts messages and applied actions in reverse order", () => {
  const u = fixture();
  u.weights = { "2026-11-10": 65 };
  u.profile.memory = ["Existing fact"];

  // Apply set_targets, set_goal, update_profile, and remember_fact
  const r1 = Coach.applyAction(u, { type: "set_targets", goal: "lean", p: 120, c: 170, f: 45 }, u.profile, 1000);
  assert.deepEqual(r1.undo, { type: "set_targets", goal: "lean", prev: { p: 100, c: 200, f: 50 } });

  const r2 = Coach.applyAction(u, { type: "set_goal", goal: "bulk" }, u.profile, 1100);
  assert.deepEqual(r2.undo, { type: "set_goal", prev: "lean" });

  const r3 = Coach.applyAction(u, { type: "update_profile", field: "avoids", value: "dairy" }, u.profile, 1200);
  assert.deepEqual(r3.undo, { type: "update_profile", field: "avoids", prev: "" });
  Object.assign(u.profile, r3.profilePatch);

  const r4 = Coach.applyAction(u, { type: "remember_fact", fact: "Walks daily" }, u.profile, 1300);
  assert.deepEqual(r4.undo, { type: "remember_fact", fact: "Walks daily" });
  Object.assign(u.profile, r4.profilePatch);

  u.coach = {
    notes: {},
    chat: {
      date: TODAY,
      updatedAt: 1300,
      messages: [
        { role: "user", text: "Keep this turn" },
        { role: "assistant", text: "Kept reply" },
        { role: "user", text: "Change my macros" },
        { role: "assistant", text: "Applied macros", action: r1.action, actionState: "applied", actionUndo: r1.undo },
        { role: "user", text: "Switch goal & profile" },
        { role: "assistant", text: "Applied goal", action: r2.action, actionState: "applied", actionUndo: r2.undo },
        { role: "assistant", text: "Applied avoids", action: r3.action, actionState: "applied", actionUndo: r3.undo },
        { role: "assistant", text: "Saved memory", action: r4.action, actionState: "saved", actionUndo: r4.undo },
      ],
    },
  };

  // Out of bounds returns undone: false
  assert.equal(Coach.undoTo(u, -1, u.profile, 2000).undone, false);
  assert.equal(Coach.undoTo(u, 99, u.profile, 2000).undone, false);

  // Undo back to index 2 ("Change my macros") -> reverts all 4 applied actions and truncates chat
  const res = Coach.undoTo(u, 2, u.profile, 2000);
  assert.equal(res.undone, true);
  assert.equal(res.text, "Change my macros");
  assert.equal(res.revertedCount, 4);
  assert.deepEqual(u.targets.lean, { p: 100, c: 200, f: 50 });
  assert.equal(u.adaptive.at, 2000);
  assert.equal(u.goal, "lean");
  assert.deepEqual(res.profilePatch.avoids, "");
  assert.deepEqual(res.profilePatch.memory, ["Existing fact"]);
  assert.equal(Coach.chatFor(u, TODAY).length, 2);
  assert.equal(u.coach.chat.resetAt, 2000);
  assert.equal(u.coach.chat.updatedAt, 2000);

  // Stale cloud copy with 8 messages at updatedAt 1300 must not resurrect undone messages
  const staleRemote = { chat: { date: TODAY, updatedAt: 1300, messages: Array.from({ length: 8 }, (_, i) => ({ role: "user", text: "x" + i })) } };
  assert.equal(Coach.mergeCoach(u.coach, staleRemote).chat.messages.length, 2);
});

// ---- streaming chat (SSE) ----
test("send: streams SSE deltas and phases, stores validated action, and falls back to JSON for older Worker", async () => {
  const u = fixture();
  u.id = "stream1";
  const enc = new TextEncoder();
  let sentBody;
  stubFetch(async (url, opts) => {
    sentBody = JSON.parse(opts.body);
    return {
      status: 200,
      headers: { get: k => (k.toLowerCase() === "content-type" ? "text/event-stream; charset=utf-8" : null) },
      body: new ReadableStream({
        start(c) {
          c.enqueue(enc.encode('data: {"phase":"thinking"}\n\n'));
          c.enqueue(enc.encode('data: {"delta":"Hola "}\n\n'));
          c.enqueue(enc.encode('data: {"delta":"Leonor."}\n\n'));
          c.enqueue(enc.encode('data: {"done":true,"reply":"Hola Leonor.","remaining":24,"action":{"type":"set_targets","goal":"lean","p":120,"c":180,"f":45}}\n\n'));
          c.close();
        },
      }),
    };
  });
  const phases = [], deltas = [];
  const res = await Coach.send(u, TODAY, "Sube mi proteína", { onPhase: p => phases.push(p), onDelta: d => deltas.push(d) });
  assert.equal(sentBody.stream, true);
  assert.deepEqual(phases, ["thinking"]);
  assert.deepEqual(deltas, ["Hola ", "Hola Leonor."]);
  assert.deepEqual(res, { reply: "Hola Leonor.", remaining: 24 });
  assert.deepEqual(Coach.chatFor(u, TODAY)[1], {
    role: "assistant",
    text: "Hola Leonor.",
    action: { type: "set_targets", goal: "lean", p: 120, c: 180, f: 45 },
  });

  // Older deployed Worker returning plain JSON still works seamlessly when callbacks are passed
  stubFetch(async () => ({
    status: 200,
    headers: { get: k => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => ({ reply: "Plain json ok", remaining: 23 }),
  }));
  const res2 = await Coach.send(u, TODAY, "Second?", { onDelta: () => {} });
  assert.deepEqual(res2, { reply: "Plain json ok", remaining: 23 });
  assert.equal(Coach.chatFor(u, TODAY)[3].text, "Plain json ok");
});

// ---- voice-to-text ----
test("voice helpers: pickAudioMime, appendTranscript, classify transcribe, and Coach.transcribe", async () => {
  assert.equal(Coach.pickAudioMime(m => m === "audio/mp4"), "audio/mp4");
  assert.equal(Coach.pickAudioMime(m => m === "audio/webm;codecs=opus" || m === "audio/mp4"), "audio/webm;codecs=opus");
  assert.equal(Coach.pickAudioMime(() => false), "");

  assert.equal(Coach.appendTranscript("", "  Hola coach  "), "Hola coach");
  assert.equal(Coach.appendTranscript("Hola", "qué ceno hoy"), "Hola qué ceno hoy");
  assert.equal(Coach.appendTranscript("x".repeat(495), "1234567890").length, 500);

  assert.equal(Coach.classify("transcribe", 200, { text: "Hola" }), "ok");
  assert.equal(Coach.classify("transcribe", 200, { text: "" }), "ok");
  assert.equal(Coach.classify("transcribe", 400, { error: "no_facts" }), "unavailable");
  assert.equal(Coach.classify("transcribe", 429, { error: "daily_limit" }), "capped");

  const u = fixture();
  let sent;
  stubFetch(async (url, opts) => {
    sent = JSON.parse(opts.body);
    return { status: 200, json: async () => ({ text: "  Ceno salmón  " }) };
  });
  const out = await Coach.transcribe(u, "AAAA");
  assert.deepEqual(sent, { kind: "transcribe", lang: "es", audio: "AAAA" });
  assert.deepEqual(out, { text: "Ceno salmón" });

  // 16 kHz mono 16-bit PCM WAV encoder (resamples 48 kHz -> 16 kHz)
  const samples = new Float32Array(480); // 10 ms at 48 kHz -> 160 samples at 16 kHz
  samples[0] = 0.5; samples[3] = -0.5;
  const wav = Coach.encodeWav16k(samples, 48000);
  assert.equal(wav instanceof Uint8Array, true);
  assert.equal(wav.length, 44 + 160 * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), "RIFF");
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), "WAVE");
  const dv = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(dv.getUint16(22, true), 1);     // mono
  assert.equal(dv.getUint32(24, true), 16000); // 16 kHz
  assert.equal(dv.getUint16(34, true), 16);    // 16-bit PCM
  assert.ok(dv.getInt16(44, true) > 15000);
  assert.ok(dv.getInt16(46, true) < -15000);

  // Silence detection, trimming, and quiet-mic normalization
  assert.equal(Coach.audioPeak(new Float32Array(100)), 0);
  assert.equal(Coach.prepareSpeech(new Float32Array(1600), 16000).silent, true);
  const quiet = new Float32Array(16000); // 1 s at 16 kHz: 0.4 s silence + 0.2 s quiet speech (0.04) + 0.4 s silence
  for (let i = 6400; i < 9600; i++) quiet[i] = i % 2 ? 0.04 : -0.04;
  const prep = Coach.prepareSpeech(quiet, 16000);
  assert.equal(prep.silent, false);
  assert.ok(prep.samples.length < quiet.length, "leading/trailing silence trimmed");
  assert.ok(Coach.audioPeak(prep.samples) > 0.4, "quiet speech normalized up");
  assert.ok(Coach.audioPeak(prep.samples) <= 0.85, "never clipped");
});

// "unavailable" sticks until the next init(), so this test re-inits when done and can sit anywhere.
test("send: unavailable (old Worker) drops the just-sent question", async () => {
  initCoach();
  const u = fixture();
  u.id = "other";
  stubFetch(reply(400, { error: "no_facts" }));
  await assert.rejects(Coach.send(u, TODAY, "Hello?"), e => e.kind === "unavailable");
  assert.deepEqual(Coach.chatFor(u, TODAY), []);
  assert.equal(Coach.available(), false);
  initCoach();
  assert.equal(Coach.available(), true);
});
