#!/usr/bin/env python3
"""Compare desired Firestore indexes with read-only gcloud inventories."""
import json
import subprocess
from pathlib import Path

PROJECT = "hub-digital-cambui"


def inventory(kind):
    command = ["gcloud", "firestore", "indexes", kind, "list",
               f"--project={PROJECT}", "--database=(default)", "--format=json"]
    return json.loads(subprocess.check_output(command, text=True))


def index_key(item, group=None):
    group = group or item["name"].split("/collectionGroups/")[1].split("/")[0]
    fields = tuple((f["fieldPath"], f.get("order"), f.get("arrayConfig"),
                    json.dumps(f.get("vectorConfig"), sort_keys=True))
                   for f in item["fields"] if f.get("fieldPath") != "__name__")
    return group, item.get("queryScope", "COLLECTION"), fields


def field_key(item):
    field = (item.get("fields") or [item])[0]
    return item.get("queryScope"), field.get("order"), field.get("arrayConfig")


def compare(local, indexes, fields):
    remote = {index_key(i): i.get("state", "UNKNOWN") for i in indexes}
    remote_fields = {f["name"].split("/collectionGroups/")[1]: f
                     for f in fields if "/collectionGroups/" in f["name"]}
    missing, pending, present = [], [], []
    for index in local["indexes"]:
        state = remote.get(index_key(index, index["collectionGroup"]))
        (missing if state is None else present if state == "READY" else pending).append(index)
    missing_fields, present_fields = [], []
    for entry in local["fieldOverrides"]:
        key = f'{entry["collectionGroup"]}/fields/{entry["fieldPath"]}'
        config = remote_fields.get(key, {}).get("indexConfig", {})
        existing = {field_key(i) for i in config.get("indexes", [])
                    if i.get("state") == "READY"}
        requested = {field_key(i) for i in entry["indexes"]}
        (present_fields if requested <= existing else missing_fields).append(
            {"collectionGroup": entry["collectionGroup"], "fieldPath": entry["fieldPath"]})
    return {"project": PROJECT, "mode": "READ_ONLY", "composite_present": len(present),
            "composite_pending": pending, "composite_missing": missing,
            "field_overrides_present": present_fields,
            "field_overrides_missing_or_partial": missing_fields,
            "remote_composite_count": len(indexes)}


if __name__ == "__main__":
    local = json.loads(Path("firestore.indexes.json").read_text(encoding="utf-8"))
    print(json.dumps(compare(local, inventory("composite"), inventory("fields")), indent=2))
    print("NO_CHANGES_APPLIED")

