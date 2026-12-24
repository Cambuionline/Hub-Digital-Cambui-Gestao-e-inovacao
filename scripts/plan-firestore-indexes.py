#!/usr/bin/env python3
"""Read-only comparison of Firestore index declarations against live API."""
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

PROJECT = "hub-digital-cambui"
ROOT = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/collectionGroups"
token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()

def get_all(url):
    items = []
    while url:
        request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(request, timeout=30) as response:
            data = json.load(response)
        items.extend(data.get("indexes", data.get("fields", [])))
        page = data.get("nextPageToken")
        url = url.split("?")[0] + "?pageToken=" + page if page else None
    return items

def index_key(item):
    return (item["collectionGroup"], item.get("queryScope", "COLLECTION"),
            tuple((f["fieldPath"], f.get("order"), f.get("arrayConfig"), f.get("vectorConfig")) for f in item["fields"]
                  if f.get("fieldPath") != "__name__"))

def remote_key(item):
    group = item["name"].split("/collectionGroups/")[1].split("/")[0]
    return index_key({**item, "collectionGroup": group})

local = json.loads(Path("firestore.indexes.json").read_text())
remote_indexes = get_all(ROOT + "/-/indexes?pageSize=100")
remote_keys = {remote_key(x): x.get("state", "UNKNOWN") for x in remote_indexes}
missing = [x for x in local["indexes"] if index_key(x) not in remote_keys]
present = [x for x in local["indexes"] if index_key(x) in remote_keys]
missing_fields = []
present_fields = []
for entry in local["fieldOverrides"]:
    group, field = entry["collectionGroup"], entry["fieldPath"]
    encoded_field = urllib.parse.quote(field, safe="")
    url = f"{ROOT}/{group}/fields/{encoded_field}"
    try:
        request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(request, timeout=30) as response:
            remote_field = json.load(response)
        existing = {(i.get("queryScope"), i.get("order"), i.get("arrayConfig")) for i in remote_field.get("indexConfig", {}).get("indexes", [])}
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            raise
        existing = set()
    requested = {(i.get("queryScope"), i.get("order"), i.get("arrayConfig")) for i in entry["indexes"]}
    (present_fields if requested.issubset(existing) else missing_fields).append({"collectionGroup":group,"fieldPath":field})

print(json.dumps({"project": PROJECT, "mode": "READ_ONLY", "composite_present":len(present),
                  "composite_missing":missing, "field_overrides_present":present_fields,
                  "field_overrides_missing_or_partial":missing_fields,
                  "remote_composite_count":len(remote_indexes)}, indent=2))
print("NO_CHANGES_APPLIED")
