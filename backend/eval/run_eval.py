import sys
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "src"))

from dotenv import load_dotenv

load_dotenv(root / ".env", encoding="utf-8-sig")

from repomedic.agents.workflow import investigate
from repomedic.code_analysis.parser import parse_file
from repomedic.retrieval.searcher import search

BUGS = [
    ("cart.py", "total_price",
     "def total_price(total, discount_percent):\n    return total - discount_percent\n",
     "A 10 percent discount on a 200 rupee cart gives 190 instead of 180"),
    ("auth.py", "is_long_enough",
     "def is_long_enough(password):\n    return len(password) > 8\n",
     "A password with exactly 8 characters is rejected"),
    ("paging.py", "get_page",
     "def get_page(products, page, size=10):\n    start = page * size\n    return products[start:start + size]\n",
     "Page 1 of the product list skips the first items"),
    ("orders.py", "add_item",
     "def add_item(name, items=[]):\n    items.append(name)\n    return items\n",
     "Items from one order appear in the next order"),
    ("marks.py", "average",
     "def average(marks):\n    return sum(marks) / len(marks)\n",
     "Calculating the average for a student with no marks crashes"),
]
OTHER = {
    "mail.py": "def send_email(user, message):\n    return f'{user}: {message}'\n",
    "names.py": "def format_name(first, last):\n    return f'{first} {last}'.title()\n",
}

files = {**{b[0]: b[2] for b in BUGS}, **OTHER}
chunks = [c for path, code in files.items() for c in parse_file(path, code)["chunks"]]
retrieved = cited = 0

for _, symbol, _, description in BUGS:
    top = search(chunks, description, top_k=1)
    first = bool(top) and top[0]["symbol"] == symbol
    retrieved += first
    started = time.time()
    try:
        report = investigate(description, chunks)
        hit = symbol in [e["symbol"] for e in report["evidence"]]
        cited += hit
        print(f"\n{symbol}: search first={first}, cited={hit}, {time.time() - started:.0f}s")
        print(report["root_cause"])
    except RuntimeError as error:
        print(f"\n{symbol}: FAILED ({error})")

print(f"\nSearch ranked the right function first: {retrieved}/{len(BUGS)}")
print(f"Agents cited the right function: {cited}/{len(BUGS)}")
