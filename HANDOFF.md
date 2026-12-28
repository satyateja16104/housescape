# Housescape: handoff

Updated 28 December 2026, at the end of build step 3. Read this first, then `REQUIREMENTS.md` (scope and build order). `REQUIREMENTS-v1.md` is an older, larger scope: ignore it.

## The project in short

A resume project for **full-stack roles with AI**. A user describes their home needs and budget, gets a furnished 3D design with an itemised cost, then changes it by chat or by dragging furniture. The AI proposes, code checks, and the AI fixes what fails.

## Decisions made by the user

- Name: **Housescape**, tagline "Visualize your home".
- Budget covers interiors and furniture; not appliances, flooring or civil work.
- Spending as close to ₹0 as possible: free hosting, prepaid AI credit with a hard stop.
- Any Indian city: one base price list and a city factor.
- No designer listings, sponsorship or photo-quality rendering.
- **Floor-plan upload is required**, built last (step 6). Users pick a sample home until then.
- **AI provider: start with the Gemini free tier, and keep it swappable** (`backend/app/ai_provider.py`).
- The app will be hosted publicly, so a local Ollama model is for development only.
- Realistic look with warm colours matters to the user.

## Status

| Step (see REQUIREMENTS.md, section 11) | State |
|---|---|
| 1. One room, catalogue, 3D editor, live cost | Built and working; open points below |
| 2. Design agent and checks for that room | Done; part 4 of step 3 replaced its briefs with flat briefs |
| 3. Whole flat and chat editing | Done: 5 of 5 flat briefs and 5 of 5 chat requests pass |
| 4. Login, versions, sharing, background jobs | **Next** |
| 5 and 6 | Not started |

### What works
- An invented 2BHK: living room, dining area, kitchen and two bedrooms, furnished. Two bathrooms are shown but not furnished.
- Three views: the whole flat with low walls, one room, and walking through every room (WASD or arrows, drag to look, blocked by furniture).
- 19 item types at 3 price levels, each level with its own look.
- Drag, turn, recolour, change level, add, remove, undo, redo, start over. Shortcuts: R, Shift+R, Delete, Esc, Ctrl+Z, Ctrl+Y.
- Live total, budget bar, city factor, wall paint cost, wall and floor finishes.
- Chat edits: ask for a change, see each change with its cost, then accept or reject.
- Warnings for items that overlap, block the door or block the way through.
- The design is saved in the browser (localStorage).

### Checked
- 36 frontend tests and 125 backend tests pass; the production build passes.
- In the browser: armchair drag, undo, redo, walking, city change, over-budget message, level change, remove, add, start over; a brief for the whole flat; chat edits with accept, reject and undo. No console errors.

### Not checked, or open
1. **Speed** on the Iris Xe, everything Premium, measured per frame on 28 December 2026: 17 ms for one room, 23 ms for the whole flat, 23 to 27 ms walking (the target of 30 fps allows 33 ms). Shadows are only worked out when the design changes; keep that.
2. The red warning outline, phone layout and keyboard shortcuts have not been looked at in the browser.
3. **Furniture prices are placeholders.** Only the paint rate has a source (Livspace, from ₹18 per sq ft). Real prices need a source and date.
4. Lint shows 6 warnings about changing the camera and renderer directly. That is normal for React Three Fiber.
5. The app is one 1.6 MB bundle (525 KB gzipped). Fine for now.

## Code map (`frontend/src`)

| File | Purpose |
|---|---|
| `data/flat.ts`, `data/catalogue.ts` | The JSON in `housescape/shared`, which the backend reads too, with types and values worked out from it |
| `data/starterDesign.ts` | The flat a new visitor sees, from `shared/starter-design.json`, which the backend's tests use too |
| `lib/cost.ts` | City factor, and totals per room and for the flat |
| `lib/changes.ts` | What differs between two designs, in words and rupees |
| `lib/api.ts` | Requests to the backend |
| `lib/walking.ts` | Where you can stand in the walk view |
| `lib/layout.ts` | Overlap, fit and 700 mm walkway checks, snapping, finding a free spot |
| `store.ts` | Design state, undo history, drag (Zustand) |
| `scene/Scene.tsx` | Canvas, lights, which rooms to draw |
| `scene/Room.tsx` | Walls, windows, doors and furniture of one room |
| `scene/FurnitureItem.tsx` | Selecting and dragging an item |
| `scene/OverviewCamera.tsx`, `scene/WalkCamera.tsx` | The two ways to look |
| `scene/*Models.tsx`, `scene/ModelParts.tsx` | Furniture drawn in code, by room, and the shapes they share |
| `ui/Panel.tsx`, `ui/Brief.tsx`, `ui/Chat.tsx`, `App.tsx`, `index.css` | Panel, brief form, chat edits, header, styles |
| `housescape.test.ts` | Logic tests |

## Code map (`backend`)

| File | Purpose |
|---|---|
| `app/ai_provider.py` | The only file that uses a provider SDK. `AI_PROVIDER` and `AI_MODEL` choose |
| `app/design_agent.py` | Prompt, answer format per room, and the propose, place, check, fix loop (3 tries) for the whole flat |
| `app/edit_agent.py` | Chat edits: prompt, answer format, applying and checking the changes (3 tries) |
| `app/placement_solver.py` | OR-Tools placement, with style rules such as sofa facing TV. Can place new items around standing ones |
| `app/design_checks.py` | The rules in REQUIREMENTS.md, section 6 |
| `app/flat.py` | Rooms, doors, and the floor to keep clear in front of them |
| `app/catalogue.py` | Items and prices |
| `app/shared_files.py` | Path of the shared JSON |
| `app/main.py` | `POST /api/design` (brief, budget, city) and `POST /api/edit` (request, design, room, budget, city) |
| `run_test_briefs.py`, `test_briefs.json` | The 5 flat briefs, run against the real AI |
| `run_test_edits.py` | The 5 chat requests, run against the real AI on the starter flat |
| `tests/` | Tests with a scripted AI; no key needed |

Rules and solver take a room as their first argument; the budget is checked for the whole flat. The layout rules exist in TypeScript and Python. `shared/layout-cases.json` runs against both: add a case there when a rule changes.

**Conventions:** metres; x runs right and z runs down the plan; an item's back faces -z at rotation 0; the design is plain data, and both the 3D view and the cost are calculated from it. Furniture models and textures are drawn in code, so there are no asset licences to track.

**Versions:** Three.js is pinned to 0.187 because `postprocessing` does not support 0.188 yet.

## Run it

From `housescape/frontend`, in a terminal opened after Node.js was installed:

```powershell
npm install
npm run dev
npm test
npm run build
```

Backend, from `housescape/backend` (Python 3.13). Vite passes `/api` to port 8000:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe run_test_briefs.py
.\.venv\Scripts\python.exe run_test_edits.py
```

For Claude's browser pane, `Satya/.claude/launch.json` has `housescape` (port 5173) and `housescape-api` (port 8000).

## Git

- Repo: https://github.com/satyateja16104/housescape (public when checked on 28 December 2026), branch `main`. The repository root is `Satya/housescape`.
- Commits use the GitHub no-reply address, set in this repo only.
- Git is at `C:\Program Files\Git\cmd\git.exe`; Node.js is in `C:\Program Files\nodejs`. A shell that was already open may not have them on its PATH.
- Ask the user before pushing. If a push needs a sign-in, run it in the Terminal panel, because background shells cannot open the sign-in window.
- Keep `CLAUDE.md` and the flat's own files (`index.html`, `layout.html`, `Satya_Flat.skp`) out of the repo. They sit one folder up.
- **Never put the user's real home measurements in the repo.** Use invented sizes for every room.

## Next: step 4, login, versions, sharing and background jobs

Finished when a design survives a refresh and can be shared. The requirements are JB-1 to JB-4 and AC-1 to AC-5 in `REQUIREMENTS.md`; the database and login are planned on Supabase.

- The user has to create the Supabase project and any Google login keys, and put the keys in the `.env` files. Never commit them.
- Today the design is only in the browser's localStorage, and `/api/design` and `/api/edit` answer in one request without login. Neither has a limit per user (AC-5): do not host them publicly before that.
- A design takes 5 to 40 s, and longer with retries, which is why it becomes a background job with live progress.
- The design is plain data (`Design` in `frontend/src/store.ts`), so a saved version can be that JSON with budget and city.

## Step 3, whole flat and chat editing (done)

Finished when Rs 8 lakh and Rs 18 lakh give clearly different designs for the same flat, both within budget and passing every rule, and when chat edits show the changes and the cost difference before the user accepts.

The flat is invented, about 7.5 x 9.4 m, in `shared/flat.json`: living room, dining area, kitchen, two bedrooms, two bathrooms. Bathrooms are shown but not furnished.

One pull request per part:

| # | Build | Done when | State |
|---|---|---|---|
| 1 | Flat data; rules, solver and cost work on any room | Living room behaves as before; every empty room passes the walkway check | Built |
| 2 | Whole flat in 3D: walk between rooms, pick a room, edit inside it | You can walk from the main door to every room; speed measured | Built |
| 3 | About 8 new items: double and single bed, bedside table, wardrobe, desk with chair, dining set, kitchen units, shoe cabinet | Each has 3 looks and fits its room | Built, 9 items |
| 4 | Design agent for the whole flat | 5 flat briefs pass, including Rs 8 lakh and Rs 18 lakh | Built |
| 5 | Chat editing | 5 test requests pass, including "1 lakh cheaper, but keep the sofa" | Built |
| 6 | Rerun everything, update these notes | All tests and briefs pass | Done |

Decisions:
- Each item belongs to one room, with positions measured from that room's corner.
- One AI request per design, not one per room. Rooms are solved separately; only failures go back to the AI.
- Chat: the AI returns a list of changes (add, remove, swap, level, colour), never positions. Untouched furniture stays where it is. Code checks "keep the sofa" and "1 lakh cheaper". An accepted change is one undo step.
- Not in this step: moving furniture by chat, chat that remembers earlier messages, real prices, false ceiling.

Notes from part 4, 28 December 2026, `gemini-3.5-flash-lite`:

| Flat brief | Budget | Design cost |
|---|---|---|
| Couple with a child | Rs 8 lakh | Rs 6.1 lakh, mostly Comfort |
| The same brief | Rs 18 lakh | Rs 13.1 lakh, all Premium |
| As cheap as possible | Rs 3 lakh | Rs 2.5 lakh, all Basic |
| Readers, no TV | Rs 10 lakh | Rs 6.2 lakh |
| Impossible | Rs 1.5 lakh | Says it needs at least Rs 3.2 lakh |

- All 5 passed on the first try. The Rs 3 lakh brief needed a rerun because Google returned error 503.
- A design takes 5 to 10 s, or about 40 s when Google is busy. Placing all five rooms takes under 1 s; an overfull living room took 9 s.
- One answer covers every room. Later tries ask only for the rooms that failed, or for all of them when the flat is over budget.
- Left to choose, the AI stayed at Comfort even with Rs 18 lakh. `_suggested_level` works out the best level that typical rooms can afford, and the prompt passes it on.
- When a room is too full, the solver keeps must-haves first, then larger furniture.
- A brief always replaces every room. To change one room only, use chat.

Notes from part 5, 28 December 2026, same model. All 5 requests pass on the first try, in 4 to 10 s, or about 40 s when Google is busy (it often was, with error 503, so some needed a rerun):

| Request | Result, from Rs 7.4 lakh |
|---|---|
| 1 lakh cheaper, but keep the sofa | Rs 1.2 to 1.4 lakh cheaper, by lowering levels |
| Swap the bookshelf for a shoe cabinet | Only that |
| Sofa to Premium, living room walls green | Only that |
| Everything to Premium, budget Rs 9 lakh | Stops just under Rs 9 lakh and says how many upgrades do not fit |
| A swimming pool, and move the sofa | Changes nothing and says why |

- The AI cannot add up: asked for 1 lakh, it first saved 2.5. Now it lists steps, best first, and code makes only as many as the amount needs or the budget allows.
- The steps count only when the goal is to save money or to upgrade many items. Without that rule, "make the sofa premium" once upgraded other things too.
- Problems that were in the flat before the request do not make an edit fail.
- When a request cannot be met in 3 tries, the nearest edit is offered with what is wrong, and can still be accepted.
- An edit can no longer be accepted once the flat has changed since the request.
- The local backup AI (`qwen3.5:4b`), one run each on 28 December 2026: the Rs 8 lakh flat brief passed on the first try in 153 s. **"1 lakh cheaper, but keep the sofa" failed** after 3 tries and 266 s: it lowered the sofa and removed the kitchen counter and both beds. The checks caught the sofa, so the app says so instead of hiding it, but the edit can still be accepted. Use the backup for briefs; do not rely on it for chat edits.

Part 6, the rerun on merged `main`, 28 December 2026: 125 backend and 36 frontend tests, the build, 5 of 5 flat briefs and 5 of 5 chat requests passed, each on the first try. The impossible brief was run again after a Google error 503. Rs 8 lakh gave Rs 6.4 lakh, mostly Comfort; Rs 18 lakh gave Rs 11.7 lakh, with Premium for the main furniture. The amounts change a little from run to run.

## Notes from step 2

Test briefs, one run each on 27 December 2026:

| Model | Passed | Time per design |
|---|---|---|
| `gemini-3.5-flash-lite`, low thinking (default) | 5 of 5 | 3 to 6 s |
| `gemini-helium`, medium thinking | 5 of 5 | 15 to 194 s |
| `gemini-helium`, low thinking | 3 of 5; the other 2 got errors from Google | 13 to 43 s |

- `gemini-helium` spends more of the budget and writes better summaries, but its free limit is **20 requests a day**. The daily limit of the default model is not known; see AI Studio.
- Google's free models are sometimes overloaded (error 503). The SDK retried 4 times by default, which used up the quota and caused the 194 s; `ATTEMPTS` now caps it at 2.
- The AI's summary can be wrong (it called an over-budget design "within your budget"), so the app hides it when a design fails the checks.
- All 5 briefs passed on the first try, so the fix loop has hardly been tested with the real AI.

How it works, and choices made:
- OR-Tools 9.15 crashed on this PC with Visual C++ runtime 14.29. Updating the Microsoft Visual C++ Redistributable x64 to 14.52 fixed it. If it crashes on another Windows PC, check that first.
- One request per try: needs and items come in the same answer. The must-haves from the first answer are locked, so the AI cannot drop one to pass.
- The solver may leave items out, must-haves last. What had no room goes back to the AI.
- If the must-haves cost too much even at Basic, the loop stops and says the least amount needed.
- The city is not sent to the AI, only the prices for it. Requests use `store=False`.
- The solver keeps an L-shaped path empty from a room's first entry to each other entry, and picks the L itself. `design_checks.py` still has the last word.
