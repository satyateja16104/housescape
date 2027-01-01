# Housescape: requirements

*Visualize your home*

Draft 2, 27 December 2026. What is built so far is in `HANDOFF.md`. The earlier, larger scope is in `REQUIREMENTS-v1.md`.

## 1. Goal

A deployed resume project for **full-stack roles with AI**.

**Product:** describe your home needs and budget, get a furnished 3D design with an itemised cost, then change it by chat or by dragging furniture.

**What makes it more than CRUD:** the AI proposes a design, code checks it, and the AI fixes what fails. The success rate is measured.

## 2. Assumptions

- One developer, spending as close to ₹0 as possible.
- Laptop: i5, 16 GB RAM, Intel Iris Xe. No local AI models or GPU work.
- First home: a sample 2BHK with invented sizes, because the repo can be public. The sample home came before plan upload.
- Main users: a home buyer, and a recruiter who has about 2 minutes.

## 3. Scope

| In | Out |
|---|---|
| AI design agent with checks | Interior designer listings, scores, enquiries |
| 3D editor with live cost | Sponsored listings, payments |
| Chat editing | Photo-quality or server-side rendering |
| Background jobs with live progress | Email or phone notifications |
| Login, saved versions, share link | Mobile editing, native app |
| Tests, evaluation, deployment | Microservices, Redis, vector database |
| Floor-plan upload with user correction (built before deployment) | Hand-drawn plans, homes with more than one floor |

## 4. User journey

1. Play with the sample home in 3D: move, add and recolour furniture, walk inside. No login, no AI, nothing saved.
2. Log in, upload a floor plan (the sample home until that is built), and describe the style and needs in plain words.
3. Watch the design being made, step by step.
4. Walk through it in 3D.
5. Drag, rotate, swap or recolour items, or ask in chat.
6. Accept or reject the AI's changes.
7. Save a version and share a view-only link.
8. Pick a saved design and a price range, and get an estimate of its interior work.

## 5. Requirements

All are needed for the finished project.

### Design agent

| ID | Requirement |
|---|---|
| AG-1 | Turn the user's text into structured needs: rooms, must-have items, style, budget |
| AG-2 | Choose items only from the catalogue, using tool calls. The AI never invents items or prices |
| AG-3 | A solver positions the items. The AI does not output coordinates |
| AG-4 | Code checks every design against the rules in section 6 |
| AG-5 | Send failed checks back to the AI, at most 3 attempts |
| AG-6 | If it still fails, show the best attempt and say what is wrong |
| AG-7 | Explain the main choices in one or two sentences per room |

**Done when:** ₹8 lakh and ₹18 lakh give clearly different designs for the same home, both within budget.

### 3D editor

| ID | Requirement |
|---|---|
| ED-1 | Walk at eye level and view from above |
| ED-2 | Select, drag, rotate, swap, add and remove items |
| ED-3 | Change wall, floor and item colours |
| ED-4 | Update the cost after every change |
| ED-5 | Highlight items that overlap or block a door |
| ED-6 | Undo and redo |
| ED-7 | Warm colours, soft shadows and visible material texture |

**Done when:** a new user can swap a sofa and see the new cost without help.

### Chat editing

| ID | Requirement |
|---|---|
| CH-1 | Handle requests such as "₹1 lakh cheaper, but keep the sofa" |
| CH-2 | Run the same checks as the design agent |
| CH-3 | Show what changes and the cost difference before applying |
| CH-4 | Let the user accept or reject. An accepted change can be undone |
| CH-5 | Say so when a request cannot be met, and offer the nearest option |

### Jobs, accounts and sharing

| ID | Requirement |
|---|---|
| JB-1 | Run design generation as a background job, saved in the database |
| JB-2 | Stream live progress: understanding, choosing, placing, checking, fixing, done or failed |
| JB-3 | Survive a page refresh: reopening shows current progress |
| JB-4 | Allow a retry after a failure |
| AC-1 | Log in with Google or email |
| AC-2 | Users can open only their own projects |
| AC-3 | Save, reopen and restore design versions |
| AC-4 | Share a view-only link, and turn it off |
| AC-5 | Limit AI designs per user per day |

### Price estimate

| ID | Requirement |
|---|---|
| PE-1 | Choose one of the user's own saved designs |
| PE-2 | Offer price ranges worked out for that design from market rates, and let the user pick one |
| PE-3 | Cover interior work only: false ceiling, painting, kitchen, wardrobes, TV wall, electrical work, flooring. Not furniture that people buy themselves |
| PE-4 | Show amount, rate and source of every line, and label the result as an estimate |

### Floor-plan upload (the core feature, built before step 5)

| ID | Requirement |
|---|---|
| FP-1 | Upload a clear JPG or PNG plan |
| FP-2 | Suggest walls, doors, windows and room names |
| FP-3 | User corrects the plan and sets the scale from one known size |
| FP-4 | No design is made until the user confirms the plan |
| FP-5 | The confirmed plan opens as a 3D home and works with the design agent, editor and chat |

**Done when:** a clear, printed 2BHK plan that the app has not seen before becomes a correct 3D home after user corrections.

## 6. Design rules checked by code

1. Items stay inside their room and do not overlap.
2. Doors can open fully, and every room is reachable.
3. Walkways are at least 700 mm wide.
4. The total is within budget.
5. Every must-have item is included.

## 7. Budget and catalogue

The budget covers **interiors and furniture**.

| Included | Not included |
|---|---|
| Modular kitchen, wardrobes, TV and storage units | Appliances |
| Sofa, beds, dining set, chairs, tables | Civil, plumbing and electrical work |
| Lighting, curtains, rugs, decor | New flooring or bathroom tiling |
| Paint, false ceiling, installation | Interior designer's fee |

- About 40 item types, each at three price levels.
- Each has a real size, material, price, price source and date checked.
- Kitchens, wardrobes and storage units are built in code. Other models come from free sources that allow commercial use.
- Costs are always labelled as estimates.

**Any Indian city:** one base price list plus a city adjustment, not a separate list per city.

- The user types their city when entering the budget.
- `price = base price × city factor`. The factor applies only to made-to-order work and labour, such as kitchens, wardrobes, false ceiling and paint. Ready-made furniture keeps one price everywhere.
- Factors sit in a small table: major cities by name, plus a default of 1.0.
- For a city not in the table, use the default and say "average prices used for your city".
- Starting point: a [2026 guide](https://www.magicbricks.com/blog/home-interior-design-cost-india-2026-guide/151223.html) puts Mumbai and Delhi 15–30% above Hyderabad and Chennai. So Hyderabad and Chennai start at 1.0, and Mumbai and Delhi at about 1.2. Other cities need a source before they get a factor.

## 8. Evaluation

20 fixed test briefs, covering easy, tight-budget, conflicting and impossible requests.

| Measure | Compare |
|---|---|
| Designs passing every rule in section 6 | AI alone vs AI + solver and fixes |
| Must-have items included | Same |
| Chat edits that did what was asked | AI + checks |
| Time and AI cost per design | Each model tried |

Run it again after any prompt or model change. Publish the results in the README, including failures.

## 9. Technology

| Part | Choice |
|---|---|
| Frontend | React, TypeScript, React Three Fiber |
| Backend | FastAPI, with one worker in the same service |
| Placement | OR-Tools |
| Database and login | PostgreSQL and login through Supabase |
| Progress updates | Server-Sent Events |
| AI | Hosted API with structured outputs. **Start with the Gemini free tier.** The provider and model are chosen by settings, so they can be swapped without changing the design code |
| Hosting | Cloudflare Pages and Render, free plans |
| Testing | pytest, Playwright, GitHub Actions |

The design is stored as structured data: items, positions, colours and prices. The 3D view and the cost are both calculated from it.

**Main tables:** users, homes, projects, design versions, catalogue items, city factors, jobs, AI usage.

## 10. Quality targets

Proposed; none has been tested.

| Area | Target |
|---|---|
| Full design | Under 60 seconds |
| 3D speed | At least 30 frames per second on this laptop |
| Rule checks | At least 90% of possible briefs pass all rules |
| AI cost | ₹0 on the free tier; about $0.01 per design on a paid model, to be measured |
| AI spending | Stay in the free tier; if a paid model is needed, prepaid credit with automatic top-up off |
| Privacy | Google may use free-tier content to improve its products. Send no names, emails or addresses, and tell users before they upload a plan |
| Reliability | If the AI is down, saved homes and manual editing still work |

**Known limit:** the free backend sleeps when idle and takes about a minute to wake. Sample homes load without it, and the README has a demo video.

## 11. Build order

| Step | Build | Finished when |
|---|---|---|
| 1 | One room, catalogue, 3D editor, live cost | Furniture can be moved and the total updates |
| 2 | Design agent and checks for that room | It passes 5 test briefs |
| 3 | Whole flat and chat editing | Sections 5 and 6 work on the 2BHK |
| 4 | Login, versions, sharing, background jobs | A design survives refresh and can be shared |
| 5 | 20-brief evaluation, tests, deployment, demo video | A stranger can use the live link |
| 6 | Floor-plan upload | One new, clear plan works after correction |

Step 6 comes before step 5: turning a 2D plan into 3D is the core of the product.

Steps 1 and 2 carry the most risk, so they come first. The project is complete after step 5.

## 12. Main risks

| Risk | Response |
|---|---|
| Layouts are valid but look odd | Add simple style rules, such as sofa facing TV and bed against a wall |
| 3D looks basic | Get one room looking good in step 1 before adding more |
| Too much work | Cut sharing first, then saved versions. Keep plan upload |
| The free AI tier is too limited or changes | Swap the provider in settings; compare models with the 20 test briefs |
| Prices are wrong | Record source and date; label as estimates |

## 13. Decisions

| Question | Status |
|---|---|
| What the budget covers | Decided: interiors and furniture |
| Spending | Decided: as close to ₹0 as possible |
| Designer listings | Out of this project (was planned for Release 2) |
| Floor-plan upload | Decided: the core feature, built before deployment |
| AI provider | Decided: Gemini free tier first, swappable |
| City for prices | Decided: any Indian city, using a base price and a city factor (section 7) |
| Project name | Housescape, "Visualize your home" |
