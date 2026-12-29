import json
import os
import re
import urllib.error
import urllib.request

SECRET = re.compile(
    r"""(?i)((?:api_?key|secret|password|token)\w*\s*=\s*)(['"])[^'"\n]+\2""")


def redact(text: str) -> str:
    return SECRET.sub(r"\1\2REDACTED\2", text)


def _post(url: str, body: dict, headers: dict) -> dict:
    request = urllib.request.Request(
        url, data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(request, timeout=240) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        reasons = {429: "Rate limit reached. Try again shortly.",
                   503: "The model is busy. Try again shortly."}
        raise RuntimeError(reasons.get(error.code, f"AI request failed ({error.code})."))
    except (urllib.error.URLError, TimeoutError) as error:
        raise RuntimeError(f"Could not reach the AI service: {error}")


def generate(system: str, messages: list[dict]) -> str:
    """messages: [{"role": "user" or "assistant", "content": "..."}]"""
    messages = [{**m, "content": redact(m["content"])} for m in messages]

    if os.getenv("LLM_PROVIDER", "gemini") == "ollama":
        data = _post("http://127.0.0.1:11434/api/chat", {
            "model": os.getenv("OLLAMA_MODEL", "qwen2.5-coder:3b"),
            "messages": [{"role": "system", "content": system}, *messages],
            "stream": False}, {})
        return data["message"]["content"]

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is missing.")
    model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    data = _post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        {"systemInstruction": {"parts": [{"text": system}]},
         "contents": [{"role": "model" if m["role"] == "assistant" else "user",
                       "parts": [{"text": m["content"]}]} for m in messages]},
        {"x-goog-api-key": key})
    try:
        parts = data["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts if not p.get("thought"))
    except (KeyError, IndexError):
        raise RuntimeError("The model returned no answer.")

