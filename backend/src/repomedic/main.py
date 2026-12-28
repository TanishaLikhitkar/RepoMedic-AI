import uuid

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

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