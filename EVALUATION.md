# Evaluation

Does the code around the AI make the designs better? Measured on 2 January 2027 with `gemini-3.5-flash-lite` on the free plan.

## Result

| Measure | AI alone | AI + solver, checks and fixes |
|---|---|---|
| Designs that follow every rule | 0 of 17 | 33 of 34 |
| Designs within the budget | 17 of 17 | 34 of 34 |
| Must-have items that are there | 121 of 122 | 244 of 244 |
| Impossible requests that are refused | 1 of 3 | 6 of 6 |
| Time for a design, typical | 3 s | 11 to 13 s |
| Time for a design, longest | 54 s | 66 s |
| Price for a design on the paid plan | $0.0037 | $0.0037 to $0.0038 |

The AI alone ran once and the app twice, each time with all 20 briefs. Counting everything that was asked, the app passed 17 and 19 of 20 briefs; the AI alone passed 1 of 20. One brief got no answer from Google in the first run of the app. It counts as not passed there, and its repeat, which passed, is in the table.

**The AI is good at choosing and bad at placing.** Alone, it stayed within the budget and left out one item of 122. But all 17 designs had furniture in front of a door or in the way to another room, and in 10 of them items overlapped.

Chat requests, with the checks: 5 of 5 did what was asked.

## Failures of the app

| Brief | What went wrong | Cause |
|---|---|---|
| Tight budget, 1 of 2 runs | The second bedroom stayed empty although there was money left | The AI chose nothing for it. The code does not check for empty rooms |
| Rs 18 lakh, both runs | The design cost Rs 7.1 and 6.8 lakh; more than 8 was expected | The expectation is out of date: it is from before the real prices. All items asked for cost Rs 6.4 lakh at Premium |
| Too much for the bedroom, 1 of 2 runs | No design | An error at Google |

The longest design is over the target of 60 s, because Google was slow to answer.

## What the first evaluation changed

The same 20 briefs ran twice before, earlier on the same day: 17 and 20 of 20 passed. Three mistakes came to light and were fixed before the results above:

| Mistake | Fix | Before | After |
|---|---|---|---|
| The AI left a wish off its own list when money was short, so an item went missing without a word | A small request of its own reads the wishes and never sees the budget. It takes about 4 s | 4 of 20 lists lacked a wish | 0 of 20 |
| Curtains that nobody asked for took the place of a sofa that was | The solver tries again without the curtains | Every time in that room | Never |
| When a bed and a wardrobe did not both fit, the bed was sometimes dropped, although there is a smaller wardrobe | The larger must-have stays | 5 of 40 times | 0 of 40 |

Asking for the wishes first, but in the same request, was tried too. Nothing was left out, but 11 of 20 lists had items that nobody asked for.

## How it was measured

- 20 briefs in `backend/test_briefs.json`: 9 easy, 3 tight on money, 5 with a conflict or a trap, 3 impossible. They use five invented flats, from one to three bedrooms.
- What each brief should give was written by hand. The 14 new briefs were written before the AI saw them and not changed after; the other 6 were already in use while the app was built. `backend/tests/test_briefs.py` proves without the AI that the possible ones can be met and the impossible ones cannot.
- Every design is checked by the same code, `backend/app/design_checks.py`: items inside the room and not overlapping, doors and ways to other rooms free, a 700 mm way to everything that is used, the budget, the must-haves, and nothing unwanted. Every furnished room needs at least one item.
- A brief passes if its design also does what else was asked, such as the best sofa with a cheap rest.
- "AI alone" gets one request with the same brief, catalogue and rules. It also gets the exact floor to keep free, and chooses the positions itself (`backend/tests/ai_alone.py`).
- Waiting for a busy AI service is not in the times, except for the one quick second try of Google's library.

## Limits

- One cheap model with little thinking time. A stronger one may place furniture better by itself.
- 20 briefs by the makers of the app, not by users. Results change from run to run.
- The rules say whether a room can be used, not whether it looks good.

## Run it again

After every change to the instructions or the model, from `backend`:

```powershell
.\.venv\Scripts\python.exe run_test_briefs.py
.\.venv\Scripts\python.exe run_test_briefs.py --alone
.\.venv\Scripts\python.exe run_test_edits.py
```
