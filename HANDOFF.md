# Housescape: handoff

Written 27 December 2026, at the end of build step 1. Read this first, then `REQUIREMENTS.md` (scope and build order). `REQUIREMENTS-v1.md` is an older, larger scope: ignore it.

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
| 2. Design agent and checks for that room | **Next** |
| 3 to 6 | Not started |

### What works
- Living room at its measured size, 3675 × 4060 mm, with window, main door and the opening to the dining area.
- View from above (orbit) and walk inside (WASD or arrows, drag to look, blocked by furniture).
- 10 item types at 3 price levels, each level with its own look.
- Drag, turn, recolour, change level, add, remove, undo, redo, start over. Shortcuts: R, Shift+R, Delete, Esc, Ctrl+Z, Ctrl+Y.
- Live total, budget bar, city factor, wall paint cost, wall and floor finishes.
- Warnings for items that overlap, block the door or block the way through.
- The design is saved in the browser (localStorage).

### Checked
- 17 logic tests pass; the production build passes.
- In the browser: armchair drag, undo, redo, walking, city change, over-budget message, level change, remove, add, start over. No console errors.

### Not checked, or open
1. **Speed is not confirmed.** Walking measured 24–28 fps, but the browser pane was throttled at the time. Target is 30. Measure in a normal Chrome window. If it is slow, lower `dpr` or remove `N8AO` in `Scene.tsx`.
2. Basic and Premium looks, the red warning outline, phone layout and keyboard shortcuts have not been looked at in the browser.
3. **Furniture prices are placeholders.** Only the paint rate has a source (Livspace, from ₹18 per sq ft). Real prices need a source and date.
4. The 700 mm walkway rule is not coded yet. It belongs in `layout.ts`, in step 2.
5. Lint shows 5 warnings in `Scene.tsx` about changing the camera directly. That is normal for React Three Fiber.
6. The app is one 1.6 MB bundle (525 KB gzipped). Fine for now.

## Code map (`frontend/src`)

| File | Purpose |
|---|---|
| `data/room.ts` | Walls, openings, areas to keep clear |
| `data/catalogue.ts` | Items, sizes, prices, colours, finishes |
| `lib/cost.ts` | City factor and totals |
| `lib/layout.ts` | Overlap and fit checks, snapping, finding a free spot |
| `store.ts` | Design state, undo history, drag (Zustand) |
| `scene/` | Three.js: `Scene` (lights, camera, controls), `Room`, `Furniture`, `materials` |
| `ui/Panel.tsx`, `App.tsx`, `index.css` | Panel, header, styles |
| `housescape.test.ts` | Logic tests |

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

For Claude's browser pane, the server is named `housescape` in `Satya/.claude/launch.json` (port 5173).

## Git

- Repo: https://github.com/satyateja16104/housescape (private), branch `main`. The repository root is `Satya/housescape`.
- Commits use the GitHub no-reply address, set in this repo only.
- Git is at `C:\Program Files\Git\cmd\git.exe`; Node.js is in `C:\Program Files\nodejs`. A shell that was already open may not have them on its PATH.
- Ask the user before pushing. If a push needs a sign-in, run it in the Terminal panel, because background shells cannot open the sign-in window.
- Keep `CLAUDE.md` and the flat's own files (`index.html`, `layout.html`, `Satya_Flat.skp`) out of the repo. They sit one folder up. `layout.html` has the measurements for the other rooms, needed in step 3.
- This room uses the user's real flat measurements. Check with them before making the repo public.

## Next: step 2, the design agent

1. Backend in `housescape/backend`: FastAPI, one endpoint that takes a brief, budget and city.
2. One small provider module, chosen by `AI_PROVIDER` and `AI_MODEL` in `backend/.env`. Build only the Gemini one now; the rest of the code must not import a provider SDK directly. Later candidates: Ollama Cloud (open models), Claude Haiku. Check current free-tier models and limits before choosing a model.
3. AI turns the brief into structured needs and picks catalogue items. It never sets prices or coordinates.
4. OR-Tools places the items; code checks overlaps, door, 700 mm walkways and budget.
5. Failed checks go back to the AI, at most 3 tries.
6. Finished when 5 test briefs pass.

Free-tier content may be used by Google to improve its products, so send no names, emails or addresses. Handle rate-limit errors with a clear message.

**Needed from the user first:** a Gemini API key from Google AI Studio, which the user pastes into `backend/.env` themselves (never committed, never in chat), and Python. Only the Windows Store shortcut for Python was found on this PC, so it probably needs installing. Ask first, giving the size.

**Decide early:** the catalogue and rules are in TypeScript, but the backend needs them too. Simplest option: move the catalogue and room data to shared JSON files that both sides read.
