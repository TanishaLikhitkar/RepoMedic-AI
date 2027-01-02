import io
import re
import urllib.error
import urllib.request
import zipfile

MAX_ZIP_BYTES = 20 * 1024 * 1024
MAX_ENTRIES = 3000
MAX_FILE_BYTES = 200 * 1024
MAX_TOTAL_BYTES = 5 * 1024 * 1024
SKIP_DIRS = {".git", ".venv", "venv", "env", "node_modules",
             "__pycache__", "site-packages", "dist", "build"}
GITHUB_URL = re.compile(
    r"^https://github\.com/([A-Za-z0-9-]+)/([A-Za-z0-9._-]+?)(?:\.git)?/?$"
)


def read_zip(data: bytes, strip_root: bool = False) -> dict[str, str]:
    """Read Python files from a ZIP in memory. Nothing is written to disk."""
    if len(data) > MAX_ZIP_BYTES:
        raise ValueError("ZIP is larger than 20 MB.")
    files, total = {}, 0
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if len(entries) > MAX_ENTRIES:
                raise ValueError("Repository has too many files.")
            for info in entries:
                path = info.filename
                if strip_root:
                    path = path.split("/", 1)[-1]
                parts = path.split("/")
                if info.is_dir() or not path.endswith(".py"):
                    continue
                if ".." in parts or SKIP_DIRS.intersection(parts):
                    continue
                if info.file_size > MAX_FILE_BYTES:
                    continue
                try:
                    text = archive.read(info).decode("utf-8")
                except UnicodeDecodeError:
                    continue
                total += info.file_size
                if total > MAX_TOTAL_BYTES:
                    raise ValueError("Python code is larger than 5 MB.")
                files[path] = text
    except (zipfile.BadZipFile, RuntimeError, NotImplementedError):
        raise ValueError("Could not read this ZIP file.")
    if not files:
        raise ValueError("No Python files found.")
    return files


def download_github(url: str) -> tuple[str, bytes]:
    match = GITHUB_URL.match(url.strip())
    if not match:
        raise ValueError("Use a URL like https://github.com/owner/repo")
    owner, repo = match.groups()
    request = urllib.request.Request(
        f"https://codeload.github.com/{owner}/{repo}/zip/HEAD",
        headers={"User-Agent": "RepoMedic-AI"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            data = response.read(MAX_ZIP_BYTES + 1)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            raise ValueError("Repository not found, or it is private.")
        if error.code in (403, 429):
            raise ValueError("GitHub rate limit reached. Try again later.")
        raise ValueError("GitHub download failed.")
    except (urllib.error.URLError, TimeoutError):
        raise ValueError("Could not reach GitHub.")
    return f"{owner}/{repo}", data

