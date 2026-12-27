# Home interior planner: requirements

Status: draft 1, 25 December 2026. Planning only; nothing has been built.

**Source** shows where each requirement came from: **You** = you asked for it. **Proposed** = my suggestion, for you to accept, change or remove.

**Priority:** **Must** = the version is not usable without it. **Should** = important, but can follow shortly after. **Later** = not in the first release.

## 1. What we are building

A person who has just bought a home uploads its 2D floor plan, enters a budget and says what they want. The app gives them:

1. A realistic, furnished 3D version of their own home that fits the budget, which they can walk through and change.
2. An itemised cost estimate for that design.
3. A scored list of interior designers who suit their budget and location.

**In one sentence:** see what your budget gets you in your own home, and find who can build it.

## 2. Who it is for

| User | What they need |
|---|---|
| Home buyer (main user) | A clear starting plan and a realistic cost before talking to designers |
| Interior designer | Enquiries from people whose budget and location suit them |
| Admin (you) | To manage the furniture and price list, designers, reviews and failed jobs |

## 3. Scope

| Release | Included |
|---|---|
| **Release 1:** personal project | Plan upload and correction, budget-based design, editable 3D walkthrough, cost estimate, background jobs and notifications |
| **Release 2:** designers | Designer profiles, score, matching and enquiries, in one city |
| **Release 3:** business | Labelled sponsored listings, designer accounts, payments |

**Not planned:** construction or electrical drawings, structural advice, selling furniture directly, homes with more than one floor, a native mobile app.

## 4. User journey

1. Upload a floor plan.
2. Check and correct the walls, doors, windows, room names and sizes the app detected.
3. Enter budget, city, style and special needs.
4. See a basic furnished 3D version and its cost.
5. Move, swap, recolour or remove items, and watch the cost update.
6. Ask for the realistic version. It runs in the background.
7. Meanwhile, browse matching designers (Release 2).
8. Get a notification, then walk through the finished home.
9. Save or share the design, or send it to a designer.

## 5. Functional requirements

### Floor plan

| ID | Requirement | Priority | Source |
|---|---|---|---|
| FP-1 | Upload a plan as JPG, PNG or PDF, up to 10 MB | Must | You (limits proposed) |
| FP-2 | Detect walls, doors, windows, room names and printed dimensions | Must | You |
| FP-3 | Show the detected plan over the original so the user can correct it | Must | Proposed |
| FP-4 | Set the scale from one known measurement if no dimensions are readable | Must | Proposed |
| FP-5 | Do not generate a design until the user confirms the plan | Must | Proposed |
| FP-6 | Accept hand-drawn plans, with a warning that more correction may be needed | Should | You |
| FP-7 | Draw a plan from scratch if detection fails | Should | Proposed |

**Accepted when:** a user can correct a clear, printed 2BHK plan in under 5 minutes, and every room matches its printed size to within 50 mm.

### Preferences and budget

| ID | Requirement | Priority | Source |
|---|---|---|---|
| BD-1 | Enter an estimated budget in rupees | Must | You |
| BD-2 | Enter special requirements as free text, such as a pooja unit, a study desk or space for elderly parents | Must | You |
| BD-3 | Choose a style and colour mood from pictures | Must | Proposed |
| BD-4 | Choose which rooms to include and what the user already owns | Should | Proposed |
| BD-5 | Warn the user if the budget is too low, and say what it can cover | Must | Proposed |

### Design and cost

| ID | Requirement | Priority | Source |
|---|---|---|---|
| DS-1 | Generate a furnished design that depends on the budget | Must | You |
| DS-2 | Every item has a real size, a price level and a price from our own price list | Must | Proposed |
| DS-3 | Keep the estimated total within the budget, or say clearly why it is not | Must | Proposed |
| DS-4 | Furniture must not overlap, block doors or leave walkways under 700 mm | Must | Proposed |
| DS-5 | Show the cost by room and by item, labelled as an estimate | Must | Proposed |
| DS-6 | Offer two or three alternative designs | Later | Proposed |

**Accepted when:** the same home at ₹8 lakh and ₹18 lakh gives visibly different designs, and each total is within its budget.

### 3D walkthrough and editing

| ID | Requirement | Priority | Source |
|---|---|---|---|
| WT-1 | Walk through the home at eye level, and view it from above | Must | You |
| WT-2 | Look realistic, not basic (defined below) | Must | You |
| WT-3 | Move, rotate, swap, add and remove furniture | Must | You |
| WT-4 | Change wall colours, flooring and materials | Must | You |
| WT-5 | Update the cost straight after every change | Must | Proposed |
| WT-6 | Undo, redo and save versions | Should | Proposed |
| WT-7 | Create photo-quality still images of chosen rooms | Should | Proposed |
| WT-8 | Share a view-only link | Should | Proposed |

**"Realistic" means:**
- Sunlight, soft shadows and light bouncing between surfaces.
- Detailed furniture models at real size, not plain blocks.
- Visible material texture on wood, fabric, stone and metal.
- Warm, natural colours by default.

**Accepted when:** at least 8 of 10 test users say it looks realistic enough to judge the design.

### Background jobs and notifications

| ID | Requirement | Priority | Source |
|---|---|---|---|
| JB-1 | Generate the realistic walkthrough as a background job | Must | You |
| JB-2 | Notify the user inside the app when it is ready | Must | You |
| JB-3 | Show progress: queued, reading plan, designing, lighting, ready or failed | Must | Proposed |
| JB-4 | Let the user use the basic 3D version while waiting | Must | Proposed |
| JB-5 | Retry a failed job once, then explain the failure and offer another try | Must | Proposed |
| JB-6 | Send an email as well, for users who closed the app | Should | Proposed |

### Interior designers (Release 2)

| ID | Requirement | Priority | Source |
|---|---|---|---|
| ID-1 | Suggest designers by budget, location and other relevant factors | Must | You |
| ID-2 | Show the suggestions while the 3D is being generated, and at any time after | Must | You |
| ID-3 | Show an in-app score based on past work, reviews and other factors | Must | You |
| ID-4 | Explain the score, factor by factor | Must | Proposed |
| ID-5 | Send the design to a designer as an enquiry, only with the user's consent | Must | Proposed |
| ID-6 | Accept reviews only from users who had a confirmed project | Must | Proposed |
| ID-7 | Let designers correct their details and reply to reviews | Should | Proposed |
| ID-8 | Label sponsored listings "Sponsored" and keep them apart from the score (Release 3) | Must | You (labelling proposed) |

## 6. Designer score

A score out of 100:

| Factor | Points | Measured by |
|---|---|---|
| Reviews | 30 | Reviews from verified customers in our app |
| Past work | 25 | Portfolio checked against a fixed list: quality, completeness, similar homes |
| Fit with this user | 20 | Overlap of budget range, home type and style |
| Reliability | 15 | Reply time and completed projects |
| Verified details | 10 | GST, address and years in business |

**Rules**
- Payment never changes the score.
- Show "New" instead of a score until a designer has at least 3 verified reviews.
- Adjust the average so a few reviews cannot dominate:
  `adjusted rating = (10 × average of all designers + sum of this designer's ratings) ÷ (10 + number of ratings)`
  With an overall average of 4.2, one 5-star review gives 4.27, while fifty reviews averaging 4.6 give 4.53.
- Google ratings may be shown live with attribution, but not stored or mixed into our score.

## 7. Budget

**What it covers (decided: interiors and furniture).** The detailed split below is proposed.

| Included | Not included |
|---|---|
| Modular kitchen, wardrobes, TV and storage units | Appliances, such as fridge, washing machine, TV and AC |
| Loose furniture: sofa, beds, dining set, chairs, tables | Civil changes, such as moving walls or plumbing |
| Lighting, curtains, rugs and decor | New flooring or bathroom tiling |
| False ceiling, paint and wall finishes | Electrical rewiring |
| Delivery, installation and labour | The designer's own fee, shown separately |

Appliances still appear in the 3D so rooms look complete, but are marked "not in budget". The app states whether GST is included.

**Starting levels** for a full 2BHK, from a [2026 Magicbricks guide](https://www.magicbricks.com/blog/home-interior-design-cost-india-2026-guide/151223.html). The guide's mid-range example lists fixed work and flooring, not loose furniture, and its full-home figures exclude GST. Our totals may therefore differ, so these levels must be reset using local quotes.

| Level | Budget |
|---|---|
| Budget | ₹6–10 lakh |
| Mid-range | ₹10–15 lakh |
| Premium | ₹15–22 lakh |
| Luxury | ₹25 lakh and above |

The first price list needs about 60–100 items, each at three price levels. Every price records its source and the date it was checked.

## 8. Quality requirements

These are proposed targets. None has been tested.

| Area | Target |
|---|---|
| Plan detection | Result within 60 seconds |
| Basic furnished 3D | Ready within 2 minutes of confirming the plan |
| Realistic version | Ready within 15 minutes |
| Walkthrough speed | At least 30 frames per second on a mid-range laptop |
| Phones | Viewing works; full editing is for laptops at first |
| Privacy | Plans are private by default, and users can delete them and all their data |
| Location | Ask for city or PIN code, not exact address |
| AI spending | Limit generations per user, with a monthly cap on total spend |
| Licences | Use only 3D models and AI tools whose licences allow commercial use |

Before a public launch, check privacy handling against India's data protection law, and sponsored listings against its consumer protection rules.

## 9. Information the system stores

| Item | Main contents |
|---|---|
| User | Name, email, city |
| Project | Owner, home type, budget, style, special requirements |
| Floor plan | Original file, corrected walls and openings, rooms, scale, confirmed or not |
| Design version | Placed items with position and material, total cost |
| Catalogue item | Name, size, 3D model, price per level, price source and date, licence |
| Job | Type, stage, progress, error |
| Designer | Profile, cities served, budget range, portfolio, verification |
| Review | Designer, user, confirmed project, rating, text |
| Enquiry | User, designer, shared design, consent, status |

The design is stored as structured data, not as a finished 3D file. This is what makes editing and live cost updates possible.

## 10. Technology

| Part | Choice | Source |
|---|---|---|
| Website | React, with Three.js for 3D | You (Three.js proposed) |
| Backend | FastAPI | You gave FastAPI or Django; I suggest FastAPI |
| Database and login | Supabase (PostgreSQL) | Proposed |
| File storage | Cloudflare R2 | Proposed |
| Background rendering | Modal | Proposed |
| Hosting | Cloudflare Pages for the site, Render for the backend | Proposed |

**Cost (decided: as close to ₹0 as possible for Release 1)**

- **Hosting:** free plans only, with no paid upgrades.
- **AI:** the only expected cost. Estimated at $0.10–0.30 per home with a mid-priced model, not yet measured. Try the cheapest suitable model first, and move up only if it reads the sample plans badly.
- **Spending stop:** use prepaid AI credit with automatic top-up off, plus a monthly limit in the app. At the limit, new generations stop and everything else keeps working.
- **Access:** only invited testers can generate a home. Everyone else can explore ready-made sample homes, which need no AI.
- **Reuse:** save every result, so reopening or editing a home never calls the AI again.
- **Realistic rendering:** Modal's free credit [needs a payment method on file](https://modal.com/docs/guide/billing). To avoid that, calculate the lighting in the user's own browser. An early test on one laptop took about 40–110 seconds for a whole 2BHK. The drawback is that the tab must stay open, so this is not a true background job (JB-1).

**What this means for users:** the first visit after a quiet spell can take about a minute, because the free backend sleeps. The free database pauses after a week without use. Both are fine for testing, but not for a public launch.

## 11. Main risks

| Risk | How we reduce it |
|---|---|
| Plans are read incorrectly | Correction screen, and no design until the plan is confirmed |
| The 3D does not look realistic enough | Test the look on one home before building the rest |
| Cost estimates are wrong | Own price list, dated prices, clear "estimate" label |
| Too few designers at the start | One city, 20–30 designers added by hand with permission |
| Large competitors already offer 3D planning | Focus on budget, itemised cost and neutral designer matching |

## 12. Decisions needed from you

| # | Question | My suggestion |
|---|---|---|
| 1 | Which city first? | The city you know best |
| 2 | Which homes first? | 1, 2 and 3BHK flats |
| 3 | What does the budget cover? | **Decided 25 December 2026: interiors and furniture.** See section 7 |
| 4 | Is login required? | Try it without login; log in to save or generate the realistic version |
| 5 | How many free realistic versions per user? | One per invited tester, now that spending is near ₹0; sample homes are unlimited |
| 6 | Are designers in the first release? | **Decided 25 December 2026: no, in Release 2.** In Release 1, users edit the basic 3D version while they wait (JB-4) |
| 7 | What is the most you will spend per month? | **Decided 25 December 2026: as close to ₹0 as possible for Release 1.** See section 10 |
| 8 | What is the project called? | Not needed yet |

## 13. When planning is finished

- [ ] The decisions in section 12 are made.
- [ ] Every "Proposed" requirement is accepted, changed or removed.
- [ ] Simple sketches exist for five screens: upload, correction, preferences, 3D editor and cost.
- [ ] At least 5 recent home buyers have been asked what they struggled with.
- [ ] 10 sample floor plans have been collected, with permission, including two hand-drawn ones.
