# RepoMedic AI: product facts
Built: import a public GitHub repo or ZIP (Python files only; ZIP up to 20 MB, 200 KB per file, 5 MB of code);
Tree-sitter parsing; BM25 search; LangGraph Planner, Investigator and Reviewer (one retry);
report with root cause, confidence, evidence with line numbers, suggested patch and tests.
How to use: import a repository, describe the bug, click Investigate, read the report.
Limits: code is never executed, patches and tests are never verified, imports are lost when the server restarts.
"applies_cleanly" means the patch fits the file, not that it is correct. Approved does not mean proven.
Not built: history, accounts, pull requests, other languages, running tests, public deployment.
Ollama support is written but untested.
