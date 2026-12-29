import difflib

from pydantic import BaseModel

from repomedic.agents.workflow import ask_model
from repomedic.code_analysis.parser import parse_file


class SuggestedTest(BaseModel):
    name: str
    code: str


class Fix(BaseModel):
    file_path: str
    original: str
    replacement: str
    explanation: str
    behaviour_risk: str
    tests: list[SuggestedTest]


def add_fix(bug: str, files: dict, report: dict) -> dict:
    result = {**report, "patch": "", "patch_status": "not_generated",
              "patch_explanation": "", "behaviour_risk": "", "suggested_tests": []}
    if not report["approved"] or not report["evidence"]:
        return result
    code = "\n\n".join(f"FILE {e['file_path']}\n{e['code'][:7000]}"
                       for e in report["evidence"])
    try:
        fix = ask_model(
            Fix, "You propose a minimal fix and up to 3 pytest tests with their imports, calling only classes and methods visible in the code.",
            f"Bug: {bug}\nRoot cause: {report['root_cause']}\n"
            "'original' must be copied exactly from the code and be unique in the file. "
            "In 'behaviour_risk', say if the current behaviour may be intentional "
            f"and what the change could break. Do not claim intent or documentation you were not shown. Also fix messages the change makes wrong.\n\n{code}")
    except RuntimeError as error:
        return {**result, "patch_status": f"failed: {error}"}

    result["patch_explanation"] = fix.explanation
    result["behaviour_risk"] = fix.behaviour_risk
    result["suggested_tests"] = [t.model_dump() for t in fix.tests]

    path = fix.file_path
    allowed = {e["file_path"] for e in report["evidence"]}
    source = files.get(path, "").replace("\r\n", "\n")
    if path not in allowed or not fix.original.strip() or source.count(fix.original) != 1:
        return {**result, "patch_status": "could_not_apply"}
    patched = source.replace(fix.original, fix.replacement, 1)
    if parse_file(path, patched)["has_error"]:
        return {**result, "patch_status": "invalid_syntax"}
    result["patch"] = "".join(difflib.unified_diff(
        source.splitlines(True), patched.splitlines(True), f"a/{path}", f"b/{path}"))
    result["patch_status"] = "applies_cleanly"
    return result


