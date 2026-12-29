import io
import zipfile

import pytest
from fastapi.testclient import TestClient

from repomedic.code_analysis.parser import parse_file
from repomedic.llm.provider import redact
from repomedic.main import app
from repomedic.repository import loader
from repomedic.retrieval.searcher import search

client = TestClient(app)


def make_zip(files):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, text in files.items():
            archive.writestr(name, text)
    return buffer.getvalue()


def test_zip_filters_unsafe_and_unwanted_files():
    data = make_zip({"app.py": "x = 1", "venv/lib.py": "x = 1",
                     "../evil.py": "x = 1", "notes.txt": "hi"})
    assert list(loader.read_zip(data)) == ["app.py"]


def test_bad_zip_and_bad_url_are_rejected():
    with pytest.raises(ValueError):
        loader.read_zip(b"not a zip")
    with pytest.raises(ValueError):
        loader.download_github("https://example.com/a/b")


def test_parser_finds_symbols_and_lines():
    result = parse_file("a.py", "import os\n\nclass A:\n    def run(self):\n        return os.name\n")
    lines = {c["symbol"]: c["start_line"] for c in result["chunks"]}
    assert lines == {"A": 3, "A.run": 4}
    assert result["imports"] == ["import os"]


def test_search_ranks_relevant_code_first():
    code = "def apply_discount(price):\n    return price\n\ndef send_email(user):\n    return user\n"
    results = search(parse_file("shop.py", code)["chunks"], "discount is wrong")
    assert results[0]["symbol"] == "apply_discount"


def test_secrets_are_redacted():
    assert "abc123" not in redact('api_key = "abc123"')


def test_api_errors():
    body = {"repository_id": "missing", "bug_description": "x"}
    assert client.post("/api/investigations", json=body).status_code == 404
    assert client.post("/api/chat", json={"message": ""}).status_code == 422
