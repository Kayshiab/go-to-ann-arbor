#!/usr/bin/env python3
"""Cursor hook: copy this chat's transcript into .cursor-sessions/ in the repo.

Runs on `stop` and `sessionEnd`, so the copy is refreshed after every agent
turn. collect-sessions.py puts the folder into hackathon-3-sessions.zip; git
ignores it. Always exits 0 so a problem here never gets in the way of a chat.
"""
import json
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / ".cursor-sessions"
PROJECTS = Path.home() / ".cursor" / "projects"


def slug(path):
    return "".join(c if c.isalnum() else "-" for c in str(path).lstrip("/"))


def find_transcript(data):
    given = data.get("transcript_path")
    if given and Path(given).is_file():
        return Path(given)
    cid = data.get("conversation_id") or data.get("session_id")
    if not cid:
        return None
    roots = data.get("workspace_roots") or []
    folders = [PROJECTS / slug(r) for r in roots] + [PROJECTS / slug(REPO), PROJECTS / slug(REPO.parent)]
    for folder in folders:
        for f in (folder / "agent-transcripts" / cid / f"{cid}.jsonl",
                  folder / "agent-transcripts" / f"{cid}.jsonl"):
            if f.is_file():
                return f
    return None


def main():
    try:
        data = json.loads(sys.stdin.read() or "{}")
        src = find_transcript(data)
        if src:
            OUT.mkdir(exist_ok=True)
            shutil.copy2(src, OUT / src.name)
    except Exception as e:
        print(f"save-cursor-session: {e}", file=sys.stderr)
    print("{}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
