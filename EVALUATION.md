# Evaluation

Does the code around the AI make the designs better? Measured on 2 January 2027 with `gemini-3.5-flash-lite` on the free plan.

## Result

| Measure | AI alone | AI + solver, checks and fixes |
|---|---|---|
| Designs that follow every rule | 0 of 17 | 33 of 34 |
| Designs within the budget | 17 of 17 | 34 of 34 |
| Must-have items that are there | 122 of 122 | 243 of 244 |
| Impossible requests that are refused | 1 of 3 | 5 of 6 |
| Time for a design, typical | 3 s | 5 to 6 s |
| Time for a design, longest | 36 s | 72 s |
| Price for a design on the paid plan | $0.0036 | $0.0038 to $0.0043 |

The AI alone ran once and the app twice, each time with all 20 briefs. Counting everything that was asked, the app passed 17 of 20 briefs in the first run and 20 of 20 in the second; the AI alone passed 1 of 20.

**The AI is good at choosing and bad at placing.** Alone, it picked every item that was asked for and stayed within the budget. But all 17 designs had furniture in front of a door or in the way to another room, and in 10 of them items overlapped.

Chat requests, with the checks: 5 of 5 did what was asked.

## Failures of the app

All three were in the first run. The same briefs passed in the second.

| Brief | What went wrong | Cause |
|---|---|---|
| One bedroom | The sofa, a must-have, was left out. The app said so | A mistake in our code: curtains that nobody asked for keep their place, and the sofa has to go |
| Just too little money | The app left out the kitchen storage that was asked for, and did not say so | The AI did not list it as a must-have, and the code only checks what is on that list |
| Rs 18 lakh | The design cost Rs 7.3 lakh; more than 8 was expected | The AI chose the middle level for many items although there was money left |

The second one matters most: the user is not told. The longest design, 72 s, is over the target of 60 s.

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
