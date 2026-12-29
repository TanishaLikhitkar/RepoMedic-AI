import math
import re
from collections import Counter

STOPWORDS = {"a", "an", "the", "is", "are", "was", "be", "to", "of", "in",
             "on", "and", "or", "it", "when", "with", "even", "not", "does",
             "def", "self", "return", "if"}


def tokenize(text: str) -> list[str]:
    """Split text and identifiers: getUserName and get_user_name both work."""
    tokens = []
    for word in re.findall(r"[A-Za-z_][A-Za-z0-9_]*", text):
        parts = re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", word)
        tokens.append(word.lower())
        if len(parts) > 1:
            tokens += [p.lower() for p in parts]
    return [t for t in tokens if t not in STOPWORDS]


def search(chunks: list[dict], query: str, top_k: int = 5,
           k1: float = 1.5, b: float = 0.75) -> list[dict]:
    if not chunks:
        return []
    # The symbol name counts three times because it is a strong clue
    docs = [Counter(tokenize(f"{c['symbol']} " * 3 + c["file_path"] + " " + c["code"]))
            for c in chunks]
    average = sum(sum(d.values()) for d in docs) / len(docs)
    terms = set(tokenize(query))
    df = {t: sum(1 for d in docs if t in d) for t in terms}

    results = []
    for chunk, doc in zip(chunks, docs):
        length = sum(doc.values())
        score = 0.0
        for term in terms:
            tf = doc[term]
            if tf:
                idf = math.log(1 + (len(docs) - df[term] + 0.5) / (df[term] + 0.5))
                score += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * length / average))
        if score > 0:
            results.append({**chunk, "score": round(score, 2)})
    return sorted(results, key=lambda r: r["score"], reverse=True)[:top_k]
