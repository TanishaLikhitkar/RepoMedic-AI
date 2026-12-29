import uuid

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from repomedic.code_analysis.parser import parse_file
from repomedic.repository import loader

app = FastAPI(title="RepoMedic AI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

repositories: dict[str, dict] = {}  # kept in memory, cleared on restart


class GitHubRequest(BaseModel):
    url: str


def store(name: str, files: dict[str, str]) -> dict:
    if len(repositories) >= 10:
        repositories.pop(next(iter(repositories)))
    repo_id = uuid.uuid4().hex[:8]
    repositories[repo_id] = {"name": name, "files": files}
    return {"id": repo_id, "name": name,
            "file_count": len(files), "files": sorted(files)}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/repositories/github")
def import_github(body: GitHubRequest):
    try:
        name, data = loader.download_github(body.url)
        return store(name, loader.read_zip(data, strip_root=True))
    except ValueError as error:
        raise HTTPException(400, str(error))


@app.post("/api/repositories/upload")
def upload_zip(file: UploadFile):
    try:
        data = file.file.read(loader.MAX_ZIP_BYTES + 1)
        return store(file.filename or "upload", loader.read_zip(data))
    except ValueError as error:
        raise HTTPException(400, str(error))


@app.post("/api/repositories/{repo_id}/analyze")
def analyze(repo_id: str):
    repo = repositories.get(repo_id)
    if repo is None:
        raise HTTPException(404, "Repository not found. Import it again.")
    chunks, imports, errors = [], {}, []
    for path, text in repo["files"].items():
        result = parse_file(path, text)
        chunks += result["chunks"]
        imports[path] = result["imports"]
        if result["has_error"]:
            errors.append(path)
    repo["chunks"] = chunks
    symbols = [{k: v for k, v in c.items() if k != "code"} for c in chunks]
    return {"chunk_count": len(chunks), "files_with_syntax_errors": errors,
            "imports": imports, "symbols": symbols}


class SearchRequest(BaseModel):
    query: str


@app.post("/api/repositories/{repo_id}/search")
def search_code(repo_id: str, body: SearchRequest):
    from repomedic.retrieval.searcher import search

    repo = repositories.get(repo_id)
    if repo is None:
        raise HTTPException(404, "Repository not found. Import it again.")
    if "chunks" not in repo:
        analyze(repo_id)
    return {"results": search(repo["chunks"], body.query)}
