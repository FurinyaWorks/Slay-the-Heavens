#!/usr/bin/env python3
"""Verify and index the fixed community mirror without extracting its source."""
import argparse
import hashlib
import json
import re
import sys
import zipfile

REV = "319009d5df0a82d9fb0f23cc22322286c6a87ec0"
TAGS = ("CARD_MANIPULATION", "DRAW", "DISCARD", "EXHAUST", "SHUFFLE", "USE")
TYPE_ASSIGN = re.compile(r"\b(?:this\s*\.\s*)?actionType\s*=(?!=)([^;]*);")
TYPE_TOKEN = re.compile(r"\bActionType\s*\.\s*([A-Z_]+)\b")
# Replacing comment/string content with whitespace preserves all source line numbers.
UNSEEN = re.compile(r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', re.S)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def lexical_text(content):
    return UNSEEN.sub(lambda m: re.sub(r"[^\n]", " ", m.group()), content)


def git_blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()


def indexed_classes(contents):
    out = []
    for path, data in sorted(contents.items()):
        if not path.startswith("actions/"):
            continue
        text = lexical_text(data.decode("utf-8"))
        hits = [
            {"tag": token[1], "line": text.count("\n", 0, match.start(1) + token.start()) + 1}
            for match in TYPE_ASSIGN.finditer(text)
            for token in TYPE_TOKEN.finditer(match[1])
        ]
        if hits:
            out.append({"path": path, "assignments": hits})
    return out


def audit(zip_path, tree_path):
    with open(tree_path, encoding="utf-8") as f:
        tree = json.load(f)
    require(tree.get("sha") == REV and tree.get("truncated") is False,
            "Wrong revision or truncated tree")
    expected = {}
    for entry in tree["tree"]:
        path = entry["path"]
        if entry["type"] == "blob" and path.endswith(".java"):
            require(path not in expected, f"Duplicate tree path: {path}")
            expected[path] = entry["sha"]
    require(len(expected) == 2008, f"Expected 2008 Java paths, got {len(expected)}")
    contents = {}
    prefix = f"sts-{REV}/"
    with zipfile.ZipFile(zip_path) as archive:
        for info in archive.infolist():
            if not info.filename.endswith(".java"):
                continue
            require(info.filename.startswith(prefix), f"Unexpected prefix: {info.filename}")
            path = info.filename[len(prefix):]
            require(path in expected and path not in contents, f"Missing/duplicate tree entry: {path}")
            data = archive.read(info)
            require(git_blob(data) == expected[path], f"Blob differs: {path}")
            contents[path] = data
    require(contents.keys() == expected.keys(), "Archive is missing expected Java paths")
    inventory = indexed_classes(contents)
    tracked = [row for row in inventory if any(a["tag"] in TAGS for a in row["assignments"])]
    exceptions = [row for row in inventory if row["path"].endswith(
        ("/PlayTopCardAction.java", "/ShowCardAndPoofAction.java"))]
    normalized = "".join(f"{expected[k]}  {k}\n" for k in sorted(expected)).encode("utf-8")
    return {
        "revision": REV,
        "java_files_verified": len(contents),
        "ordered_git_blob_manifest_sha256": hashlib.sha256(normalized).hexdigest(),
        "chosen_tags": TAGS,
        "lexical_case_classes": len(tracked),
        "classes": tracked,
        "known_outside_filters": exceptions,
        "not_proven": ["dynamic dispatch", "runtime pathways", "video or native acceptance"]
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mirror_zip")
    parser.add_argument("github_recursive_tree_json")
    options = parser.parse_args()
    try:
        print(json.dumps(audit(options.mirror_zip, options.github_recursive_tree_json), indent=2))
    except (ValueError, KeyError, OSError, zipfile.BadZipFile) as e:
        print(f"Audit failed: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
