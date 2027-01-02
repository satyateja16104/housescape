"""Score the reading of floor plans against the real AI: python run_test_plans.py
Uses 5 of the 20 free requests a day, and saves the answers in test_plans/answers/.
python run_test_plans.py --saved scores those answers again, without the AI.
Names of plans after that only run those, for example: python run_test_plans.py second"""
import io
import sys
import time

from PIL import Image

from app.ai_provider import AIError
from app.plan_builder import build_plan
from app.plan_reader import PlanReading, read_plan
from run_test_briefs import exit_code, run_all
from tests import plan_drawing
from tests.plan_scoring import score

ANSWERS = plan_drawing.FOLDER / "answers"


def run_plan(name: str, saved: bool) -> tuple[bool, str]:
    """Whether the plan was read well enough, and a report to print."""
    start, plan, answer = time.time(), plan_drawing.load(name), ANSWERS / f"{name}.json"
    picture = plan_drawing.draw(plan)
    try:
        reading = PlanReading.model_validate_json(answer.read_text(encoding="utf-8")) if saved else read_plan(picture, "image/png")
    except AIError as e:
        return False, f"FAIL {name}: {e} ({time.time() - start:.0f} s)"
    if not saved:
        ANSWERS.mkdir(exist_ok=True)
        answer.write_text(reading.model_dump_json(indent=1), encoding="utf-8")
    width, height = Image.open(io.BytesIO(picture)).size
    built = build_plan(reading, height / width)
    wrong, summary = score(plan["rooms"], built)
    lines = [f"{'FAIL' if wrong else 'PASS'} {name}: {summary}, {time.time() - start:.0f} s", *(f"! {line}" for line in [*wrong, *built["notes"]])]
    return not wrong, "\n     ".join(lines)


if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if not a.startswith("--")] or plan_drawing.NAMES
    sys.exit(exit_code(run_all(lambda name: run_plan(name, "--saved" in sys.argv), names)))
