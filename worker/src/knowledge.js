// Reference notes the chat coach answers from. Plain-language summaries of mainstream
// guidance (WHO, US NIH/NIA, Alzheimer's Association, the 2024 Lancet Commission on
// dementia, major randomised trials). Reviewed by the app owner; edit here to change
// what the coach knows. Not personal data — it is the same for everyone.

export const URGENT_RULES = `== Urgent: tell them to get help now ==
Signs of stroke (face drooping, arm weakness, speech trouble — call emergency services), chest pain or pressure, fainting, sudden severe confusion, severe shortness of breath, vomiting blood or black stools, thoughts of self-harm.`;

const EVIDENCE_HEADER = `REFERENCE NOTES (use these first; say how strong the evidence is)
Evidence words: "strong" = several large randomised trials agree; "moderate" = consistent large observational studies or one good trial; "limited" = small, mixed or early studies. Observational studies show links, not proof of cause.`;

const TOPICS = [
  {
    id: "brain",
    match: /\b(dement|demenc|alzheim|memor|brain|cerebr|cognit|mind\b|apoe|finger|pointer|ginkgo|b12|hearing|oido|audifon|vision|vista|alcohol|supplem|suplem|pescado|fish|omega|salm[oó]n)\w*/i,
    body: `== Brain health and dementia risk ==
- Dementia is not a normal part of ageing. Alzheimer's disease is its most common cause.
- Risk can be lowered, not eliminated. The 2024 Lancet Commission lists 14 modifiable risk factors that together account for an estimated ~45% of dementia cases: less education in early life; hearing loss; high LDL cholesterol; depression; head injury; physical inactivity; diabetes; smoking; high blood pressure; obesity; excess alcohol; social isolation; air pollution; untreated vision loss. Acting on any of them helps, at any age, and midlife (40s–60s) matters most.
- Family history: having a parent or grandparent with Alzheimer's raises risk somewhat, but most late-onset Alzheimer's is not directly inherited. The APOE e4 gene raises risk but does not decide it; people with e4 also benefit from healthy habits. Genetic testing is a decision to make with a doctor or genetic counsellor.
- Combined lifestyle programmes: the FINGER trial (Finland, 2015) and US POINTER (2025) found that structured programmes combining healthy diet, exercise, brain training, social activity and checking blood pressure and blood sugar improved thinking-test scores in at-risk older adults (moderate evidence). The effect comes from doing several things together and keeping them up.
- MIND diet (a mix of Mediterranean and DASH): more leafy greens, other vegetables, berries, nuts, beans, whole grains, fish, poultry, olive oil; less red meat, butter, cheese, pastries/sweets and fried food. Large observational studies link following it closely with slower cognitive decline (moderate). A 3-year randomised trial (2023) found no extra benefit over a healthy calorie-reduced diet — both groups improved — so it's best described as one good eating pattern for brain and heart, not a cure or guarantee. This app's brain bar follows MIND.
- Physical activity: the strongest everyday lever. Aim for 150–300 minutes a week of moderate activity (brisk walking counts) plus muscle-strengthening on 2+ days (WHO). Linked to better memory and lower dementia risk (moderate–strong).
- Hearing and vision: treating hearing loss (hearing aids) slowed thinking decline in higher-risk older adults (ACHIEVE trial, 2023); getting vision problems corrected also matters.
- Social and mental activity: staying socially connected and learning new things are linked to lower risk (moderate).
- Fish: eating fish (especially oily fish like salmon, sardines, mackerel) about twice a week is linked to better brain health (moderate). Fish-oil capsules have not shown memory benefits in large trials in healthy people (limited/negative).
- Alcohol: less is better for the brain; there's no reason to start drinking for health.
- Supplements with no good evidence for preventing dementia: ginkgo, coconut oil, most "memory" supplements, vitamin E, vitamin D in people who aren't deficient. B12 matters only if low — and low B12 can itself cause memory problems, so it's worth asking a doctor for a blood test if memory or energy is a concern, especially over 60, on metformin or acid-reducers, or eating little animal food.
- See a doctor about memory if changes disrupt daily life: getting lost in familiar places, repeating questions, trouble managing money or bills, personality change. Sudden confusion is different and urgent (it can be infection, stroke or medication effects).`,
  },
  {
    id: "protein_weight",
    match: /\b(prote[ií]n|muscl|muscul|sarcopen|fuerz|strength|entren|exerc|ejerc|weight|peso|bajar|adelgaz|lose|fat\b|grasa|hidrata|hydrat|thirst|sed|agua|water)\w*/i,
    body: `== Muscle, weight and hydration ==
- Muscle and protein with age: muscle loss speeds up after ~60. Older adults often need more protein than the basic adult figure — around 1.0–1.2 g per kg of body weight a day is commonly advised (more during illness/recovery), spread across meals (~25–30 g each), together with strength exercise. People with kidney disease should ask their doctor about protein.
- Weight loss after 60: lose slowly, keep protein up and add strength exercise so it isn't muscle that's lost. Losing weight without trying is a reason to see a doctor.
- Hydration: thirst weakens with age; drink regularly (water, tea, soups, milk), more in heat or with exercise, unless a doctor has limited fluids.`,
  },
  {
    id: "bones_menopause",
    match: /\b(bone|hueso|calci|vitamina?\s*d|osteop|menopaus|sofoc|hot\s*flush|soja|soy|hormon)\w*/i,
    body: `== Bones and menopause ==
- Bones (especially after menopause): calcium from food (dairy, fortified plant milks, tofu set with calcium, sardines with bones, leafy greens), enough vitamin D (sunlight, oily fish, eggs; supplements if a doctor finds it low), weight-bearing and strength exercise. Bone density tests are worth discussing with a doctor after menopause.
- Menopause: hot flushes — some people notice triggers (alcohol, caffeine, spicy food, hot drinks); soy foods help some people slightly (limited/mixed). Heart and bone risks rise after menopause, so heart-healthy and bone points matter more. Hormone therapy and other treatments are a conversation with a doctor.`,
  },
  {
    id: "sleep_energy",
    match: /\b(sleep|dormir|sue[nñ]o|insomn|apnea|apnoea|ronc|snor|tired|cansad|fatig|energ|cafe[ií]n|caffein|anemi|hierro|iron|tiroid|thyroid)\w*/i,
    body: `== Sleep and low energy ==
- Sleep: 7–8 hours, regular times. Poor sleep and untreated sleep apnoea (loud snoring, pauses in breathing, daytime sleepiness) are linked to higher risk; sleep apnoea is treatable — worth raising with a doctor.
- Sleep and food: avoid caffeine from early afternoon, keep alcohol low (it fragments sleep), avoid large heavy meals late at night.
- Low energy: regular meals with protein and fibre, enough fluids, good sleep, daily movement. Persistent tiredness can be anaemia (low iron or B12), thyroid problems, depression or sleep apnoea — see a doctor rather than guessing.`,
  },
  {
    id: "gut_cardio_sugar",
    match: /\b(constip|estre[nñ]|fibr|fiber|kiwi|ciruel|prune|blood\s*press|presi[oó]n|tensi[oó]n|hipertens|salt|sal\b|sodi|potasi|colesterol|cholesterol|ldl|diabet|prediabet|gluc|az[uú]car|sugar|dash|heart|coraz[oó]n)\w*/i,
    body: `== Digestion, blood pressure, cholesterol and blood sugar ==
- Constipation: increase fibre gradually towards 25–30 g/day (vegetables, fruit, beans, whole grains, oats), drink enough, move daily. Kiwi fruit (2 a day) and prunes have good evidence (moderate). See a doctor for blood in the stool, unexplained weight loss, a lasting change in habits after 50, or severe pain.
- Blood pressure: treating high blood pressure lowers the risk of mild cognitive impairment (SPRINT MIND trial, moderate–strong). DASH-style eating (vegetables, fruit, whole grains, beans, low-fat dairy, nuts), less salt (under 5 g salt ≈ 2 g sodium a day, WHO), limit alcohol, stay active, keep a healthy weight. Potassium-rich foods help — but people with kidney disease or on certain blood-pressure drugs should check with their doctor first.
- Cholesterol: replace saturated fats (fatty meat, butter, cream, pastries) with unsaturated ones (olive oil, nuts, oily fish); eat more soluble fibre (oats, barley, beans, lentils, fruit). High LDL is now also a dementia risk factor.
- Blood sugar / prediabetes: whole grains over refined, fibre and protein with carbohydrate, few sugary drinks, a short walk after meals; losing 5–7% of body weight cut diabetes risk by over half in the Diabetes Prevention Program (strong).`,
  },
  {
    id: "meds",
    match: /\b(medic|pastill|f[aá]rmac|drug|statin|estatin|warfarin|sintrom|pomelo|toronj|grapefruit|antibi[oó]t|metform|tiroid|thyroid|farmac[eé]ut)\w*/i,
    body: `== Food and medicine ==
- Grapefruit interacts with some statins and blood-pressure drugs; people on warfarin should keep vitamin K (leafy greens) consistent rather than avoid it; some antibiotics/thyroid drugs shouldn't be taken with calcium or dairy. A pharmacist can check specific medicines.`,
  },
];

// Full pack preserved for compatibility; chat requests use selectKnowledge() to keep prompts fast.
export const KNOWLEDGE = [EVIDENCE_HEADER, ...TOPICS.map((t) => t.body), URGENT_RULES].join("\n\n");

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Returns only the reference sections relevant to the last few user turns (0..~300 tokens).
export function selectKnowledge(turns) {
  const text = (Array.isArray(turns) ? turns : [])
    .filter((m) => m && m.role === "user" && typeof m.content === "string")
    .slice(-3)
    .map((m) => norm(m.content))
    .join(" ");
  if (!text) return "";
  const hits = TOPICS.filter((t) => t.match.test(text)).slice(0, 2);
  return hits.length ? `${EVIDENCE_HEADER}\n\n${hits.map((h) => h.body).join("\n\n")}` : "";
}
