# Housescape: handoff

Updated 1 January 2027, after step 4 and the new pages. Read this first, then `REQUIREMENTS.md` (scope and build order). `REQUIREMENTS-v1.md` is an older, larger scope: ignore it.

## The project in short

A resume project for **full-stack roles with AI**. A user describes their home needs and budget, gets a furnished 3D design with an itemised cost, then changes it by chat or by dragging furniture. The AI proposes, code checks, and the AI fixes what fails.

## Decisions made by the user

- Name: **Housescape**, tagline "Visualize your home".
- Budget covers interiors and furniture; not appliances, flooring or civil work.
- Spending as close to ₹0 as possible: free hosting, prepaid AI credit with a hard stop.
- Any Indian city: one base price list and a city factor.
- No designer listings, sponsorship or photo-quality rendering.
- **Floor-plan upload is the core feature**, built before deployment. The sample flat stays for trying the app without a plan.
- **Visitors get a demo:** the sample home in 3D with the tools that need no AI, and links to generate their own. AI, saving, sharing and estimates need a login. After it there is a navbar with Home, Saved and Estimate.
- **The 3D design comes first, prices later.** The price estimate has its own page and covers interior work only (false ceiling, painting, kitchen, wardrobes and so on), not furniture that people buy themselves.
- **AI provider: start with the Gemini free tier, and keep it swappable** (`backend/app/ai_provider.py`).
- The app will be hosted publicly, so a local Ollama model is for development only.
- Realistic look with warm colours matters to the user.

## Status

| Step (see REQUIREMENTS.md, section 11) | State |
|---|---|
| 1. One room, catalogue, 3D editor, live cost | Built and working; open points below |
| 2. Design agent and checks for that room | Done; part 4 of step 3 replaced its briefs with flat briefs |
| 3. Whole flat and chat editing | Done: 5 of 5 flat briefs and 5 of 5 chat requests pass |
| 4. Login, versions, sharing, background jobs | Done; checked with a real login and the real database |
| Navbar, home, Saved and Estimate pages, login for everything | Done; see below |
| 6. Floor-plan upload | Done: 6 of 6 parts, see below |
| 5. Evaluation, deployment, demo video | Started: tests on GitHub, the evaluation and the code for two addresses are done; the rest is open |

### What works
- An invented 2BHK: living room, dining area, kitchen and two bedrooms, furnished. Two bathrooms are shown but not furnished.
- Three views: the whole flat with low walls, one room, and walking through every room (WASD or arrows, drag to look, blocked by furniture).
- 20 item types at 3 price levels, each level with its own look.
- Drag, turn, recolour, change level, add, remove, undo, redo, start over. Shortcuts: R, Shift+R, Delete, Esc, Ctrl+Z, Ctrl+Y.
- Furniture total, budget bar, city factor and wall paint cost, in a closed part at the end of the panel. Wall and floor finishes.
- Chat edits: ask for a change, see each change with its cost, then accept or reject.
- Warnings for items that overlap, block the door or block the way through.
- The design on screen is kept in the browser (localStorage) and can be saved as a project with versions.
- Interior work estimate for a saved design, at three price ranges.

### Checked
- 75 frontend tests and 316 backend tests pass; the production build passes.
- In the browser: armchair drag, undo, redo, walking, city change, over-budget message, level change, remove, add, start over; a brief for the whole flat; chat edits with accept, reject and undo; Google login, a brief and a chat edit while logged in, a refresh, and logout; saving, opening and deleting projects; a brief that finishes with the page closed, the daily limit, and trying again; live steps, a refresh in the middle of a brief and of a chat edit, and a server that is killed in the middle of a brief; a view-only link, opened, tried to change, and turned off. No console errors.

### Not checked, or open
1. **Speed** on the Iris Xe, everything Premium, measured per frame on 28 December 2026: 17 ms for one room, 23 ms for the whole flat, 23 to 27 ms walking (the target of 30 fps allows 33 ms). Shadows are only worked out when the design changes; keep that.
2. The red warning outline and keyboard shortcuts have not been looked at in the browser. On a phone the buttons cover part of the 3D view.
3. **Furniture prices get old.** They were read on 2 January 2027; read them again every few months, see "Furniture prices" below.
4. Lint shows 6 warnings about changing the camera and renderer directly. That is normal for React Three Fiber.
5. Pages without 3D load about 140 KB (gzipped) of code; the 3D view adds about 460 KB. Visitors load both, because the demo is their first page.

## Code map (`frontend/src`)

| File | Purpose |
|---|---|
| `data/flat.ts` | Floor plans: types, and what follows from a list of rooms. Also the sample flat |
| `data/catalogue.ts`, `ui/PriceNote.tsx` | Items, prices and colours, from the JSON in `housescape/shared` that the backend reads too, and the text about where the prices come from |
| `data/starterDesign.ts` | The flat that a new design starts from, from `shared/starter-design.json`, which the backend's tests use too |
| `lib/cost.ts` | City factor, and totals per room and for the flat |
| `lib/changes.ts` | What differs between two designs, in words and rupees |
| `lib/api.ts` | Requests to the backend, with the login token |
| `lib/jobs.ts`, `ui/JobError.tsx` | Start an AI request, follow its steps, go on after a refresh, try it again |
| `lib/draft.ts` | Typed text that survives leaving the page to log in |
| `App.tsx`, `lib/route.ts`, `ui/NavBar.tsx`, `ui/PageLink.tsx` | The pages, their addresses, the login that they need, and the bar on top |
| `pages/` | One file per page: demo (for visitors), home, design (the 3D editor), saved, estimate, sign-in |
| `ui/Workspace.tsx`, `ui/RoomTools.tsx` | The 3D view with its buttons, and the tools for changing rooms by hand. The demo and the editor share them |
| `ui/GenerateHome.tsx`, `ui/UploadPlan.tsx`, `lib/planPicture.ts` | The block on the home page that starts an AI design for a home, and the upload in it, which makes the picture smaller first |
| `lib/estimate.ts`, `data/interiorRates.json` | Interior work: how much a design needs, and market rates with their sources |
| `lib/action.ts` | Busy, message and error of one request |
| `SharedApp.tsx`, `lib/share.ts`, `ui/ShareLink.tsx` | The view-only page, its address, and the buttons that make and end a link |
| `lib/projects.ts`, `ui/SaveDesign.tsx`, `ui/DesignCard.tsx`, `ui/SavedDetails.tsx` | Save, list, open and delete projects and versions |
| `lib/homes.ts`, `ui/HomeDesigns.tsx` | Saved homes, each with its designs, on the Saved page |
| `pages/PlanPage.tsx`, `ui/PlanEditor.tsx`, `ui/PlanTools.tsx`, `ui/ConfirmPlan.tsx` | Correcting a plan: the page, the drawing with its handles, the panel, and the check with the confirm button |
| `lib/planEdits.ts`, `lib/planDraft.ts` | The corrections as plain functions, and the plan being corrected with its undo |
| `ui/PlanDrawing.tsx` | A design from above in 2D, for the cards |
| `lib/login.ts` | Google login through Supabase |
| `lib/walking.ts` | Where you can stand in the walk view |
| `lib/layout.ts` | Overlap, fit and 700 mm walkway checks, snapping, finding a free spot |
| `store.ts` | Design state, undo history, drag (Zustand) |
| `scene/Scene.tsx` | Canvas, lights, which rooms to draw |
| `scene/Room.tsx` | Walls, windows, doors and furniture of one room |
| `scene/FurnitureItem.tsx` | Selecting and dragging an item |
| `scene/OverviewCamera.tsx`, `scene/WalkCamera.tsx` | The two ways to look |
| `scene/*Models.tsx`, `scene/ModelParts.tsx` | Furniture drawn in code, by room, and the shapes they share |
| `ui/Brief.tsx`, `ui/Chat.tsx`, `ui/FurnitureBudget.tsx`, `index.css` | Brief form, chat edits, budget, styles |
| `housescape.test.ts`, `browserStorage.test.ts` | Logic tests, and what the browser keeps and for whom |

## Code map (`backend`)

| File | Purpose |
|---|---|
| `app/ai_provider.py` | The only file that uses a provider SDK. `AI_PROVIDER` and `AI_MODEL` choose |
| `app/design_agent.py` | Prompt, answer format per room, and the propose, place, check, fix loop (3 tries) for the whole flat |
| `app/edit_agent.py` | Chat edits: prompt, answer format, applying and checking the changes (3 tries) |
| `app/placement_solver.py` | OR-Tools placement, with style rules such as sofa facing TV. Can place new items around standing ones |
| `app/design_checks.py` | The rules in REQUIREMENTS.md, section 6 |
| `app/flat.py` | A home and its rooms, doors, and the floor to keep clear in front of them |
| `app/plan_checks.py` | Which floor plans can be used |
| `app/plan_reader.py` | Prompt and answer format for reading a picture of a floor plan. `AI_PLAN_MODEL` chooses the model |
| `app/plan_picture.py` | Whether an uploaded file can be read as a plan |
| `app/plan_builder.py` | From that answer to a plan: scale, straight walls, doors and windows |
| `app/catalogue.py` | Items and prices |
| `app/shared_files.py` | Path of the shared JSON |
| `app/jobs.py` | Add, follow and retry AI requests, and the daily limit |
| `app/worker.py` | Does the waiting jobs, in threads of the service |
| `app/sharing.py` | Turn a view-only link on and off, and open it without a login |
| `app/homes.py` | Homes: list, save, delete, and which one a design belongs to |
| `app/projects.py` | Projects and versions: list, save, open, delete |
| `app/database.py` | The connections to the database |
| `app/design_format.py` | A design as the frontend sends it, checked before it is used or saved |
| `app/login.py` | Checks the login token with Supabase's public keys |
| `migrate.py`, `migrations/` | The tables, as numbered SQL files, and the script that runs them |
| `app/main.py` | Puts the endpoints together and starts the worker |
| `run_test_briefs.py`, `test_briefs.json` | The 20 briefs, run against the real AI; `--alone` leaves out the solver and the checks, to compare |
| `run_test_edits.py` | The 5 chat requests, run against the real AI on the starter flat |
| `run_test_plans.py`, `test_plans/` | Reads 5 invented plans with the real AI and scores them; `--saved` uses the answers of the last run |
| `tests/` | Tests with a scripted AI; no key needed |

Rules and solver take a room as their first argument; prices and agents take the home. The budget is checked for the whole flat. The layout rules exist in TypeScript and Python. `shared/layout-cases.json` runs against both: add a case there when a rule changes.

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
.\.venv\Scripts\python.exe run_test_plans.py
```

For Claude's browser pane, `Satya/.claude/launch.json` has `housescape` (port 5173) and `housescape-api` (port 8000).

## Git

- Repo: https://github.com/satyateja16104/housescape (public when checked on 28 December 2026), branch `main`. The repository root is `Satya/housescape`.
- Commits use the GitHub no-reply address, set in this repo only.
- Git is at `C:\Program Files\Git\cmd\git.exe`; Node.js is in `C:\Program Files\nodejs`. A shell that was already open may not have them on its PATH.
- Ask the user before pushing. If a push needs a sign-in, run it in the Terminal panel, because background shells cannot open the sign-in window.
- Keep `CLAUDE.md` and the flat's own files (`index.html`, `layout.html`, `Satya_Flat.skp`) out of the repo. They sit one folder up.
- **Never put the user's real home measurements in the repo.** Use invented sizes for every room.

## Pages, login and price estimate (built 1 January 2027)

- Pages: `/` the demo for visitors and the home page for users, `/design` the 3D editor, `/saved`, `/estimate`, `/privacy` for everyone. The host has to answer every address with `index.html`. View-only links (`/#view=`) still need no login.
- The demo starts from the sample home and stores nothing (`showDemo` in `store.ts`), so a user's own design in the same browser stays safe. Changes made in the demo are lost on a refresh or a login.
- The home page starts the AI design itself (`startJob`); the editor picks the running job up.
- Without a login, every other page shows one sign-in page. Google sends the user back to the page they wanted, so the redirect URLs in Supabase must end in `/**`, for the live address too.
- `GET /api/projects` also returns the latest design of each project, for the drawings on the cards and the estimate.
- **The estimate uses no AI.** Quantities come from the rooms and the fitted furniture of the saved design; rates are [low, high] per unit at three levels in `interiorRates.json`, each with a link. An AI would invent prices that nobody can check.
- The rates are guide prices from Studio Matrx, AapkaPainter and HouseYog, read on 1 January 2027. Sources differ: gypsum ceiling is 78 at Design Cafe, 75 to 85 plus GST at NoBroker and 110 to 190 at Studio Matrx. Read them again every few months and change `checked`.
- HouseYog gives kitchen rates by "kitchen size" without saying what is measured; the floor area is our reading.
- The sample flat in Hyderabad comes to about Rs 3.0 to 4.9 lakh (Basic), 5.1 to 7.4 (Comfort) and 7.7 to 12.4 (Premium), without new flooring.
- The picture on the home page, `assets/home-3d.webp`, is the starter flat drawn by the app itself.

## Review of everything since step 4, 2 January 2027

All changes that were not committed yet were reviewed, and 12 problems were fixed, each with a test where the logic allows one. What to remember from it:
- `room` in `store.ts` is empty until someone picks a room: always use `currentRoom`. Chat edits failed because of this.
- Two homes may have the same room sizes, so `samePlan` compares names and openings too.
- The picture that is being read waits in `setNext` (`planDraft.ts`) until its plan is there. The plan from before is not touched until then.
- A small wardrobe counts for a wardrobe that was asked for (`check_room`), not the other way round.
- **The AI says which rooms should get better and to what level; code does the rest** (`_upgrades` in `edit_agent.py`). It used to stop its list at the budget in 1 of 6 runs and still say that everything was upgraded. Now all other items of those rooms are tried after its own list, so what does not fit is counted and said. Checked with the real AI: 7 of 7 runs over the budget, 2 with enough money, 2 for one room, 1 for named items.

## Furniture prices (read on 2 January 2027)

- `shared/furniture-prices.json` has every price as a list of parts, each with a name, a price and the page it was read from. Both sides add the parts up, so there is no price without a source. The editor shows them under the picked item.
- 15 items are IKEA India products and the plant is from Ugaoo: about as large as our item, at the regular price, not the offer, with tax. Beds include slats and a mattress, desks a chair, curtains no rod. One shop keeps the three levels comparable, but it means that Premium is the top of IKEA, not a designer brand.
- Wardrobes and kitchen cabinets are the middle of a published rate times the size of the front, without GST: Studio Matrx (the same rates as on the estimate page) and HeyBuddy (a second firm, Greenbox, comes to about the same).
- **The TV unit is a shop product now**, so the city factor does not apply to it any more.
- A typical flat costs about Rs 3.6 lakh at Basic, 5.3 at Comfort and 8.2 at Premium. The placeholders were too high for kitchen counters, TV units and curtains, and too low for wardrobes.
- **To read them again:** the shop's category and product pages have the prices as JSON-LD (`application/ld+json`); take the higher price when there are two, and change `checked`. The backend tests use their own round prices (`tests/fixed_prices.py`), so they do not break; `test_catalogue.py` checks that the file is complete.
- The names of saved versions contain the total from the day they were saved. The app itself works out old designs with the new prices.

## Step 6, floor-plan upload (done)

One pull request per part:

| # | Build | Done when | State |
|---|---|---|---|
| 1 | The app works with any plan | A second invented flat works in 3D, walking, AI design, chat and estimate | Built |
| 2 | Homes saved to the account, each with its own designs | A design reopens and shares with the right plan | Built |
| 3 | AI reading, then code that straightens walls, sets the scale and attaches doors to walls | 5 invented plans are scored by a repeatable test | Built |
| 4 | Correction screen | Confirm stays off until the plan passes `plan_checks.py` | Built |
| 5 | Upload block on the home page | Upload to furnished 3D works in one go | Built |
| 6 | Rerun everything, update these notes | One new, clear plan works after correction | Done |

Notes from part 1, 1 January 2027:
- **A design carries its own plan** (`rooms`, in the format of `shared/flat.json`), so undo, versions, links and AI requests always have the right one. No table changed: what was saved without a plan belongs to the sample flat (`with_plan` in `flat.py`, and `migrate` in `store.ts` for the browser).
- `backend/app/plan_checks.py` says which plans can be used, in words for the user. The backend refuses others. The rest of the app relies on these rules: rooms are rectangles 12 cm apart, each door is listed in both rooms, one main door, and the first opening of a room is its way in.
- New kinds of rooms: `livingDining` (takes the items of both), `passage`, `balcony` and `other`. `furnishedKinds` in `shared/flat.json` says which get furniture. A room's id is its kind and a number, because the AI's answer has a field per room.
- The solver first keeps an L-shaped way free and, if items are left out, tries again with a Z-shaped one. Kitchens with a second door, to a utility room, needed it.
- `shared/second-flat.json` is for the tests only. Users cannot reach another flat before part 5.
- Checked: 207 backend and 48 frontend tests, 6 of 6 briefs (one for the second flat) and 5 of 5 chat requests, each on the first try.

Notes from part 2, 1 January 2027:
- Both databases have `003_homes.sql`. A backend that was started before this part has to be restarted: without `/api/homes` the Saved page shows an error.
- **The backend finds the home of a design by its plan** (`home_of` in `homes.py`), so the editor, the AI requests and the worker send no home id. So a user cannot save the same plan twice, and a plan that is neither saved nor the sample flat is refused.
- `projects.home_id` is empty for the sample flat. A version with the plan of another home is refused; undo could cause that. Deleting a home deletes its designs.
- The plan of a saved home cannot be changed: its designs would not match it any more. Part 4 says so next to its button.
- A user can keep 10 homes; they cannot be renamed.
- Checked in the browser with made-up answers of the backend: the list, a new design for a home, deleting a home.

Notes from part 3, 1 January 2027:
- The AI only says what it sees: a box for each room and opening, the printed size as text, and which rooms a door joins. `build_plan` measures. It returns the rooms, notes on what it left out, the problems from `plan_checks.py`, and whether the scale comes from printed sizes. Without any, it guesses the scale from the doors, and the correction screen asks for one known size.
- Nothing calls it from the app yet: the upload is part 5.
- **5 of 5 invented plans passed in one run**, with at most 2 cm error and every door and window right, in 34 to 71 s. They are clean drawings, so real plans are harder. The answers are saved and are part of the normal tests.
- The 4 real plans, one run each, compared by eye (answers in `test-plans/`, not in git). Sizes follow the printed ones, except where these do not fit the drawing:

| Plan | Left to correct |
|---|---|
| Amrapali | Can be used. A window of a toilet on the wrong wall; a balcony door joins the kitchen, not the living room |
| Eldeco | Can be used. The slanted kitchen became a rectangle; no doors from the living room to the balcony |
| Y-Junction | The verandah outside the main door has to be removed; the kitchen's printed width includes the balcony in it |
| Richburg | The door of bedroom 3 is missing, because the L-shaped room became a rectangle; two invented windows |

- Pillow is new in `requirements.txt` (7 MB). Only the test plans need it so far; part 5 can check uploads with it.

Notes from part 4, 1 January 2027:
- `/plan` shows the picture beside the plan as it was read. The user can move walls (dragged or typed), change, add and remove rooms, doors, gaps and windows, move the main door, and set the scale from one known size. Everything can be undone, and the draft survives a refresh, as does its picture.
- **The rules stay in Python.** After every change `POST /api/homes/check` adds the heights, puts the openings in order and says what is wrong. It stores nothing. "Use this plan" is on only if the answer is about the plan as it is now, nothing is wrong, and the scale is known. It saves the home and opens it in 3D, empty.
- A moved wall takes all rooms along it with it; openings stay where they are in the flat. Walls stay 12 cm.
- The smallest and largest sizes of rooms and openings are in `shared/flat.json`, for both sides.
- Checked in the browser with the Y-Junction plan as the AI had read it: removing the verandah was enough to use it, and it opened in 3D. Also looked at in phone size, but not tried with touch.

Notes from part 5, 1 January 2027:
- Both databases have `004_read_plans.sql`.
- Reading a plan is a job of the kind `plan`, so it shows progress and goes on without the page. `POST /api/plan` takes the picture as base64; the result is that of `build_plan`, and the home page opens `/plan` with it.
- **The picture is deleted from the database as soon as the job is over**, also when it failed, so it cannot be tried again there: the page sends it again. In the browser it stays until the plan is confirmed or the user logs out. The privacy page (step 5) has to say this, and that Google may use the pictures.
- Plans have their own daily limit, `AI_PLANS_PER_USER` (3) and `AI_PLANS_TOTAL` (18), because `gemini-helium` allows 20 a day for the whole app. Failed readings count too: they have usually cost a request.
- The correction screen also asks what the home should feel like. With a text, confirming saves the home and starts the AI design for it at once. The home page lets the user choose between their homes and the sample flat.
- A dragged wall snaps to the next room within 20 cm.
- Checked with the real AI and the test database: the Richburg picture was read in 105 s, needed one dragged wall and one door, and was furnished 10 s later.

Notes from part 6, the rerun, 1 January 2027, with the real AI and the test database:
- **A new plan worked:** Nambiar Millenia, a 2BHK that the app had not seen (`test-plans/nambiar/`). Read in 42 s with all 7 rooms, sizes within 8 cm of the printed ones, and usable at once. Corrected by hand: 4 gaps into doors, 2 doors moved, 1 window added. Furnished 8 s later; the Saved page and the estimate work with it.
- Because of it: a gap into a bedroom or bathroom is built as a door, except to a balcony, and the correction screen can turn a gap into a door and back.
- **The 1.8 m wardrobe does not fit an ordinary 10' x 10' bedroom** with two doors and a window, and neither would one of 1.5 m. So there is a small one of 1.2 m now (2 January 2027). An item in `shared/catalogue.json` can name a `smaller` one: where it has no room, `_place_or_shrink` in `design_agent.py` takes that instead, also when it was a must-have. The AI is told to choose the large one. In chat edits the AI chooses for itself.
- The same flat and brief again: every rule is met, with the small wardrobe in the master bedroom and the large one in the children's room. 
- 6 of 6 briefs and 5 of 5 chat requests passed, each on the first try. `npm audit` found nothing.
- Invented plans: the three hardest were read again by the AI and passed, with at most 6 cm error and every opening right, in 41 to 109 s. The other two were not, to stay within the 20 readings a day; their answers from part 3 still pass.

Reading plans with AI, tried on 1 January 2027, one run per plan, compared with the sizes printed on them:

| Plan | `gemini-helium`, typical error | `gemini-3.5-flash-lite` | What went wrong with the first |
|---|---|---|---|
| Invented 2BHK | 1 cm | up to 26 cm | Nothing |
| Amrapali, 2BHK | 1 cm | 14 cm | Passage and a window missed; the picture itself is stretched 1.5 times |
| Y-Junction, 2BHK | 3 cm | 18 cm | Passage missed, main door on the wrong wall |
| Eldeco, 2BHK and study | 6 cm | 20 cm | Passage missed, slanted kitchen read as a rectangle |
| Richburg, 3BHK | 6 cm | not tried | Windows invented, a bedroom door missed |

- Use `gemini-helium` for reading: 20 free requests a day for the whole app. It took 24 to 45 s, so pictures have their own `PICTURE_TIMEOUT` in `ai_provider.py`.
- Work out the width and the depth scale separately, from the printed sizes.
- Passages without a name were always missed in this trial. The prompt of part 3 finds them.
- The plans are in `test-plans/`, which git ignores. They belong to the builders: never commit or publish them.

## Step 5, after the upload: evaluation, deployment and demo video

Finished when a stranger can use the live link. From `REQUIREMENTS.md`: 20 test briefs, tests in GitHub Actions, hosting on Cloudflare Pages and Render, a README with the results, a demo video. Collected during step 4:

- **Tests on GitHub:** `.github/workflows/tests.yml` runs the backend tests, and the frontend's lint, tests and build, on every push. It needs no secrets: its database is a plain Postgres 17 with the few things of Supabase that the tables use. A migration that needs more of Supabase has to add it there too. Results: the Actions tab of the repository.
- **Evaluation:** done on 2 January 2027, results and failures in `EVALUATION.md`. The wishes are now read in a request of their own, without the budget (`_read_wishes` in `design_agent.py`): next to a budget that is too small, the AI left some out. Open from it: nothing checks for a room that stays empty, and `moreThan` of the Rs 18 lakh brief is from before the real prices.
- **Accounts:** the user has to create the Cloudflare and Render accounts. Publishing the Google login needs a home page and a privacy policy page.
- **Privacy page:** `pages/PrivacyPage.tsx`, linked at the top of every page. **Change it, with its date, whenever the app stores or sends something new, or a host changes.** The contact address is `VITE_CONTACT_EMAIL`, so that it is not in the repository. Nobody can delete their own account yet: delete the user in Supabase (Authentication, Users), and everything else goes with it.
- **Rules of the free Gemini plan**, read on 2 January 2027 (ai.google.dev/gemini-api/terms): only for people of 18 and older; not for users in the EEA, Switzerland or the UK; Google may use what is sent, and its reviewers may read it; do not send personal information. The privacy and sign-in pages say so. The paid plan lifts all but the age rule.
- **Addresses:** the live address goes into Supabase (Site URL and redirect URLs) and the Google client. The page and the backend can have different addresses: `VITE_API_URL` for the build of the page, `PAGE_URLS` for the backend. Both stay empty on the laptop, where Vite makes them one address. Checked on 2 January 2027 in the browser with two addresses and the test database: a link, saving, sharing, deleting, and a real brief with live steps.
- **Databases:** give the laptop its own database once the app is live, or both take jobs from one queue.
- **Waking up:** the page asks `/api/health` as soon as it opens, so Render wakes up while visitors look at the demo. Only that question is repeated; every other request waits for its answer and is sent once, so nothing is done twice (`lib/api.ts`). After 4 s people who are logged in read that the server is waking up.
- **Solver on Render:** tried on this laptop with a tenth of one processor: a whole flat takes 6 to 10 s instead of 0.5, and no item is lost with the 3 s limit. The slowest solution came near it, so set `SOLVER_SECONDS=10` on Render; the solver stops earlier when it is done. Render's processor may be slower than this one: check it there.
- **Links:** at most 120 view-only links a minute are opened, for all visitors together (`sharing.py`). Counting per visitor would need their address, which is easy to fake.
- **Still to do for free hosts:** a daily request so that Supabase does not pause. Asking `/api/health` is enough, because the worker looks at the database when the backend starts.
- **Still missing:** a README for the repository (`frontend/README.md` is the template's).

## Step 4, login, versions, sharing and background jobs (built)

Planned on 28 December 2026. Finished when a design survives a refresh and can be shared. It covers JB-1 to JB-4 and AC-1 to AC-5 in `REQUIREMENTS.md`.

The user has done `SUPABASE_SETUP.md`: two Supabase projects, and Google login.

One pull request per part:

| # | Build | Done when | State |
|---|---|---|---|
| 1 | Tables, login button, login check in the backend (AC-1) | You can log in with Google and out again. The backend refuses a missing, expired or forged token | Built |
| 2 | Projects and saved versions (AC-2, AC-3) | Save, reopen on another browser, restore as one undo step. A test shows that one user cannot read or change another's project | Built |
| 3 | Briefs and chat edits as background jobs, with a daily limit (JB-1, JB-4, AC-5) | A job finishes with the browser closed. A failed job can be tried again. The request over the limit is refused with a clear message | Built |
| 4 | Live progress (JB-2, JB-3) | The steps show as they happen, and a refresh in the middle shows the current step and then the result | Built |
| 5 | View-only link (AC-4) | A stranger can open the link without login, cannot edit, and loses nothing of their own design. The link stops working when it is turned off | Built |
| 6 | Rerun everything, update these notes | All tests, briefs and chat requests pass | Done |

### Decisions

- **The browser uses Supabase only to log in.** All data goes through FastAPI, so there is one place that checks who owns what. Supabase's own Data API is turned off, and row level security is on without policies as a second lock.
- **Google login only.** Email login would need an outside email service, because Supabase's own sends 2 messages an hour, only to the project's team. It can be added later without changing the tables.
- **Supabase is in Mumbai, Render will be in Singapore**, its nearest region. A query took 21 ms from this laptop; expect more from Render, so keep the number of queries per request low.
- **Automatic tests use a second free Supabase project**, because this laptop has no Docker or PostgreSQL. They empty its tables, so they refuse to run when both addresses are the same.
- **The backend checks the login token itself**, with the public keys that Supabase publishes. It needs no Supabase secret key, only the database address.
- Looking around and editing by hand needed no login in step 4. Since 1 January 2027 only the demo and view-only links work without one. The unsaved design stays in localStorage.
- **One `jobs` table for briefs and chat edits.** It also counts the daily limit, so there is no separate usage table. Limits: 10 AI requests per user per day and 100 for the whole app, both in `.env`. A job that failed because the AI was down does not count.
- **The worker is a thread in the FastAPI service**, because the free host runs one service. Jobs that were running when the service stopped go back in the queue when it starts.
- **Progress is sent as Server-Sent Events, read with `fetch`**, because the browser's `EventSource` cannot send the login token. The current step is also in the database, so a refresh can pick it up.
- "Understanding" and "choosing" are one step on screen, since one AI request does both.
- A finished brief is saved as a version by itself. Changes by hand and accepted chat edits are saved with a button.
- A shared link shows the project's latest saved version. The address holds a long random code, and turning the link off deletes the code.
- The catalogue, city factors and sample home stay in `shared/*.json`; they are the same for everyone. The `homes` table came with plan upload (step 6).
- Chat edits do not use the local backup AI, which failed that test. Briefs may.

### Tables

| Table | Columns |
|---|---|
| `projects` | id, user_id, name, home, share_code, created_at |
| `versions` | id, project_id, design (JSON), budget, city, label, created_at |
| `jobs` | id, user_id, project_id, kind (brief or edit), request (JSON), status (waiting, running, done, failed), step, result (JSON), error, tries, created_at, finished_at |

Users are in Supabase's own `auth.users`. Deleting a user deletes the rest. The SQL goes in `backend/migrations/`, as numbered files.

New packages: `psycopg[binary,pool]` and `PyJWT[crypto]` for the backend, `@supabase/supabase-js` for the frontend.

Part 6, the rerun on merged `main`, 1 January 2027: 189 backend and 36 frontend tests, the build, 5 of 5 flat briefs and 5 of 5 chat requests passed, each on the first try, in 3 to 7 s. Rs 8 lakh gave Rs 6.0 lakh and Rs 18 lakh Rs 11.5 lakh for the same brief. Both databases have all migrations; `npm audit` found nothing.

The real login, 1 January 2027: a brief ran, went on after a refresh and was saved; a view-only link opened without a login and ended when it was turned off. It found one bug that a made-up user could not: this laptop's clock is 3.65 s behind Supabase's, so a brand-new login was refused for a few seconds ("Your login has ended"). `CLOCKS_DIFFER` in `backend/app/login.py` now allows 30 s.

Notes from part 5, 1 January 2027:
- A link is `/#view=` and a random code of 128 bits. The part after the # is not sent to the host, so it does not end up in its logs.
- A stranger gets the name, the latest saved version, the city and the date. Not the budget, the notes of the versions or the owner. A project that a brief made is named after the brief, so its first words are visible too.
- Turning a link off deletes the code. Turning it on again makes a new one.
- The view-only page uses the same store as the app but saves nothing in the browser, so the visitor's own design is safe.
- Room labels wait for the first drawn frame (`RoomLabel` in `scene/Room.tsx`). Made earlier, one went missing and switching the view broke. Only a page that starts with the whole flat shows this, in the production build too.

Notes from part 4, 1 January 2027:
- `GET /api/jobs/{id}/events` sends the job after every change. The server looks at the database every 0.7 seconds, so it does not matter which process does the job. Steps shorter than that are not seen: placing and checking take milliseconds on this laptop, but should show on the slow free host.
- The server sends a sign of life every 5 seconds and the page connects again after 15 seconds of silence. This is needed: when the server was killed, the connection stayed open without a word and the page waited forever.
- The page keeps trying for about a minute and a half, because the free host needs a minute to wake up.
- The browser remembers the running request in localStorage (`housescape-job-...`) until its result is shown, or for a chat edit until it is accepted or rejected. Logging out forgets it.
- A brief that finishes while the page is closed is put on screen at the next visit, as one undo step.
- A project that was deleted in another browser is no longer kept open; it used to block every new brief.

Notes from part 3, 30 December 2026:
- `POST /api/design` and `POST /api/edit` answer at once with a job id.
- A finished brief is saved by the worker, in the open project or a new one named after the brief. If the project is full, the design is still shown and the page says that it is not saved.
- The day starts at midnight in India. Failed jobs do not count, and deleting a project does not give requests back.
- After a restart, running jobs go back in the queue, and fail after 3 tries. **Every backend with the same `DATABASE_URL` takes jobs from the same queue**: once the app is live, give the laptop another database.
- Two workers run side by side. Only the first one reads floor plans, which can take minutes, so the other stays free for briefs and chat. The limits are `AI_LIMIT_PER_USER` and `AI_LIMIT_TOTAL` in `backend/.env`.
- Briefs and chat requests stay in the `jobs` table until the user is deleted. The privacy page (step 5) has to say so.
- `run_test_briefs.py` and `run_test_edits.py` call the agents directly, so they need no login and do not count. They still show whether the AI does its job.

Notes from part 2, 30 December 2026:
- A project always has at least one version. A user can keep 20 projects with 50 versions each; the numbers are in `backend/app/projects.py`.
- Opening a version is one undo step for the furniture. Undo does not bring back the budget and city from before.
- Projects cannot be renamed, and single versions cannot be deleted.
- Logging out forgets which project was open. Work on the sample flat stays; a design of the user's own home is removed from the browser, with a question first if it may not be saved (2 January 2027).

### Limits of the free plans, checked on 28 December 2026

| Limit | What it means here |
|---|---|
| Supabase pauses a free project after 1 week with little use | The live demo would lose login and saving. Step 5 needs a small daily request to the database. The app must still open without it |
| Supabase's direct database address is IPv6 only on the free plan | Use the "Session pooler" address |
| Render's free service sleeps after 15 minutes and takes about a minute to wake | Show "waking up" in the login and AI parts; the 3D view does not wait |
| Render's free service has 0.1 CPU and 512 MB, and can restart at any time | The backend used 135 MB, and placing a whole flat 0.7 s of CPU, so perhaps 7 s there. The solver's 3 s limit is wall time: it is a setting now, see step 5 |

Notes from part 1, 30 December 2026, checked with a real Google login:
- `backend/migrate.py` runs the new files in `backend/migrations/`; `--test` does it for the test project. Never change a file that has run: add a new one.
- `/api/design` and `/api/edit` need a login now.
- The table tests need `TEST_DATABASE_URL` and are skipped without it.
- The login library adds 57 KB (gzipped) to the page.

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
- One AI request per design, not one per room (since 2 January 2027 a second, small one reads the wishes first). Rooms are solved separately; only failures go back to the AI.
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
- The must-haves are read once and then locked, so the AI cannot drop one to pass.
- The solver may leave items out, must-haves last. What had no room goes back to the AI.
- If the must-haves cost too much even at Basic, the loop stops and says the least amount needed.
- The city is not sent to the AI, only the prices for it. Requests use `store=False`.
- The solver keeps an L-shaped path empty from a room's first entry to each other entry, and picks the L itself. `design_checks.py` still has the last word.
