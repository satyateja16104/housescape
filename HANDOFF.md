# Housescape: handoff

Written 27 December 2026, at the end of build step 2. Read this first, then `REQUIREMENTS.md` (scope and build order). `REQUIREMENTS-v1.md` is an older, larger scope: ignore it.

## The project in short

A resume project for **full-stack roles with AI**. A user describes their home needs and budget, gets a furnished 3D design with an itemised cost, then changes it by chat or by dragging furniture. The AI proposes, code checks, and the AI fixes what fails.

## Decisions made by the user

- Name: **Housescape**, tagline "Visualize your home".
- Budget covers interiors and furniture; not appliances, flooring or civil work.
- Spending as close to ₹0 as possible: free hosting, prepaid AI credit with a hard stop.
- Any Indian city: one base price list and a city factor.
- No designer listings, sponsorship or photo-quality rendering.
- **Floor-plan upload is required**, built last (step 6). Users pick a sample home until then.
- **AI provider: start with the Gemini free tier, and keep it swappable** (see "Next").
- The app will be hosted publicly, so a local Ollama model is for development only.
- Realistic look with warm colours matters to the user.

## Status

| Step (see REQUIREMENTS.md, section 11) | State |
|---|---|
| 1. One room, catalogue, 3D editor, live cost | Built and working; open points below |
| 2. Design agent and checks for that room | Done: 5 of 5 test briefs pass |
| 3. Whole flat and chat editing | **Next** |
| 4 to 6 | Not started |

### What works
- Living room at its measured size, 3675 × 4060 mm, with window, main door and the opening to the dining area.
- View from above (orbit) and walk inside (WASD or arrows, drag to look, blocked by furniture).
- 10 item types at 3 price levels, each level with its own look.
- Drag, turn, recolour, change level, add, remove, undo, redo, start over. Shortcuts: R, Shift+R, Delete, Esc, Ctrl+Z, Ctrl+Y.
- Live total, budget bar, city factor, wall paint cost, wall and floor finishes.
- Warnings for items that overlap, block the door or block the way through.
- The design is saved in the browser (localStorage).

### Checked
- 24 frontend tests and 40 backend tests pass; the production build passes.
- In the browser: armchair drag, undo, redo, walking, city change, over-budget message, level change, remove, add, start over. No console errors.

### Not checked, or open
1. **Speed is not confirmed.** Walking measured 24–28 fps, but the browser pane was throttled at the time. Target is 30. Measure in a normal Chrome window. If it is slow, lower `dpr` or remove `N8AO` in `Scene.tsx`.
2. Basic and Premium looks, the red warning outline, phone layout and keyboard shortcuts have not been looked at in the browser.
3. **Furniture prices are placeholders.** Only the paint rate has a source (Livspace, from ₹18 per sq ft). Real prices need a source and date.
4. Lint shows 5 warnings in `Scene.tsx` about changing the camera directly. That is normal for React Three Fiber.
5. The app is one 1.6 MB bundle (525 KB gzipped). Fine for now.

## Code map (`frontend/src`)

| File | Purpose |
|---|---|
| `data/room.ts`, `data/catalogue.ts` | Types for the JSON in `housescape/shared`, which the backend reads too |
| `lib/cost.ts` | City factor and totals |
| `lib/layout.ts` | Overlap, fit and 700 mm walkway checks, snapping, finding a free spot |
| `store.ts` | Design state, undo history, drag (Zustand) |
| `scene/` | Three.js: `Scene` (lights, camera, controls), `Room`, `Furniture`, `materials` |
| `ui/Panel.tsx`, `ui/Brief.tsx`, `App.tsx`, `index.css` | Panel, brief form, header, styles |
| `housescape.test.ts` | Logic tests |

## Code map (`backend`)

| File | Purpose |
|---|---|
| `app/ai_provider.py` | The only file that uses a provider SDK. `AI_PROVIDER` and `AI_MODEL` choose |
| `app/design_agent.py` | Prompt, answer format, and the propose, place, check, fix loop (3 tries) |
| `app/placement_solver.py` | OR-Tools placement, with style rules such as sofa facing TV |
| `app/design_checks.py` | The rules in REQUIREMENTS.md, section 6 |
| `app/catalogue.py` | Shared JSON and prices |
| `app/main.py` | `POST /api/design` with brief, budget, city |
| `run_test_briefs.py`, `test_briefs.json` | The 5 test briefs, run against the real AI |
| `tests/` | Tests with a scripted AI; no key needed |

The layout rules exist in TypeScript and Python. `shared/layout-cases.json` runs against both: add a case there when a rule changes.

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
```

For Claude's browser pane, `Satya/.claude/launch.json` has `housescape` (port 5173) and `housescape-api` (port 8000).

## Git

- Repo: https://github.com/satyateja16104/housescape (private), branch `main`. The repository root is `Satya/housescape`.
- Commits use the GitHub no-reply address, set in this repo only.
- Git is at `C:\Program Files\Git\cmd\git.exe`; Node.js is in `C:\Program Files\nodejs`. A shell that was already open may not have them on its PATH.
- Ask the user before pushing. If a push needs a sign-in, run it in the Terminal panel, because background shells cannot open the sign-in window.
- Keep `CLAUDE.md` and the flat's own files (`index.html`, `layout.html`, `Satya_Flat.skp`) out of the repo. They sit one folder up. `layout.html` has the measurements for the other rooms, needed in step 3.
- This room uses the user's real flat measurements. Check with them before making the repo public.

## Next: step 3, whole flat and chat editing

See REQUIREMENTS.md, sections 5 and 11. `layout.html`, one folder up, has the measurements of the other rooms. The solver, checks and prompt handle one room today.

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
- All 5 briefs passed on the first try, so the fix loop has only been tested with a scripted AI.

How it works, and choices made:
- OR-Tools 9.15 crashed on this PC with Visual C++ runtime 14.29. Updating the Microsoft Visual C++ Redistributable x64 to 14.52 fixed it. If it crashes on another Windows PC, check that first.
- One request per try: needs and items come in the same answer. The must-haves from the first answer are locked, so the AI cannot drop one to pass.
- The solver may leave items out, must-haves last. What had no room goes back to the AI.
- If the must-haves cost too much even at Basic, the loop stops and says the least amount needed.
- The city is not sent to the AI, only the prices for it. Requests use `store=False`.
- `solverWalkway` in `room.json` is a hand-set strip that the solver keeps empty. Step 3 needs one per room, or a general method.
- There is no limit per user yet (AC-5, step 4). Do not host the endpoint publicly before that.
