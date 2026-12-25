#!/usr/bin/env python3
"""Create only the approved indexes; preserve existing field index settings."""
import json
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

PROJECT = "hub-digital-cambui"
DATABASE = "(default)"
EXPECTED = [
    [("adminUid", "ASCENDING"), ("createdAt", "DESCENDING")],
    [("adminUid", "ASCENDING"), ("direction", "ASCENDING"), ("readAt", "ASCENDING")],
    [("adminUid", "ASCENDING"), ("direction", "ASCENDING"), ("createdAt", "DESCENDING")],
]


def gc(*args):
    return subprocess.check_output(
        ["gcloud", "firestore", "indexes", *args, f"--project={PROJECT}",
         f"--database={DATABASE}", "--format=json", "--quiet"], text=True)


def key(index):
    return (index.get("queryScope", "COLLECTION"),
            tuple((f["fieldPath"], f.get("order"), f.get("arrayConfig"))
                  for f in index["fields"] if f["fieldPath"] != "__name__"))


def validate_declaration(local):
    expected = [{"collectionGroup": "hub_admin_messages", "queryScope": "COLLECTION",
                 "fields": [{"fieldPath": f, "order": o} for f, o in fields]}
                for fields in EXPECTED]
    override = {"collectionGroup": "members", "fieldPath": "uid",
                "indexes": [{"order": "ASCENDING", "queryScope": "COLLECTION_GROUP"}]}
    # This index is required by enrollment queries, but is outside the
    # previously approved deployment scope. Never create it in this workflow.
    deferred = {"collectionGroup": "tenantActivityEnrollments", "queryScope": "COLLECTION",
                "fields": [{"fieldPath": "status", "order": "ASCENDING"},
                           {"fieldPath": "sequence", "order": "ASCENDING"}]}
    if local.get("fieldOverrides") != [override] or set(local) != {"indexes", "fieldOverrides"}:
        raise RuntimeError("Declaration differs from approved scope")
    declared = local.get("indexes", [])
    if not isinstance(declared, list) or len(declared) != len(expected) + 1 or any(
            declared.count(index) != 1 for index in [*expected, deferred]):
        raise RuntimeError("Declaration differs from approved and deferred scope")
    return expected


def main():
    local = json.loads(Path("firestore.indexes.json").read_text(encoding="utf-8"))
    expected = validate_declaration(local)
    print("Enrollment index deferred for separate approval", flush=True)
    remote = json.loads(gc("composite", "list"))
    existing = {key(i) for i in remote
                if "/collectionGroups/hub_admin_messages/indexes/" in i["name"]}
    # Read the effective field configuration before making any writes.
    field = json.loads(gc("fields", "describe", "uid", "--collection-group=members"))
    config = field.get("indexConfig", {})
    if config.get("reverting"):
        raise RuntimeError("Field configuration is reverting; retry after review")
    if not config.get("indexes") and config.get("usesAncestorConfig"):
        ancestor = config.get("ancestorField")
        if not ancestor:
            raise RuntimeError("Cannot determine inherited field indexes")
        field_name = ancestor.split("/fields/", 1)[1]
        group = ancestor.split("/collectionGroups/", 1)[1].split("/")[0]
        config = json.loads(gc("fields", "describe", field_name,
                               f"--collection-group={group}")).get("indexConfig", {})
        if "indexes" not in config:
            raise RuntimeError("Cannot determine inherited field indexes")
    if not config:
        raise RuntimeError("Cannot determine current field indexing")
    indexes = []
    for index in config.get("indexes", []):
        clean_fields = []
        for f in index.get("fields", []):
            if not (f.get("order") or f.get("arrayConfig")):
                raise RuntimeError("Unsupported existing field index")
            clean_fields.append({"fieldPath": "uid" if f["fieldPath"] != "__name__" else "__name__",
                                 **{k: f[k] for k in ("order", "arrayConfig") if k in f}})
        if not clean_fields or not index.get("queryScope"):
            raise RuntimeError("Incomplete existing field index")
        indexes.append({"queryScope": index["queryScope"], "fields": clean_fields})
    wanted = {"queryScope": "COLLECTION_GROUP",
              "fields": [{"fieldPath": "uid", "order": "ASCENDING"}]}
    has_group = any(i["queryScope"] == "COLLECTION_GROUP" and
                    i["fields"][0].get("order") == "ASCENDING" for i in indexes)
    for index in expected:
        if key(index) in existing:
            print("Composite already exists", flush=True)
            continue
        args = ["composite", "create", "--collection-group=hub_admin_messages",
                "--query-scope=collection", "--async"]
        args += [f"--field-config=field-path={f['fieldPath']},order={f['order'].lower()}"
                 for f in index["fields"]]
        subprocess.run(["gcloud", "firestore", "indexes", *args, f"--project={PROJECT}",
                        f"--database={DATABASE}", "--quiet"], check=True)
    if not has_group:
        indexes.append(wanted)
        name = f"projects/{PROJECT}/databases/{DATABASE}/collectionGroups/members/fields/uid"
        url = "https://firestore.googleapis.com/v1/" + urllib.parse.quote(name, safe="/") + "?updateMask=indexConfig"
        token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
        request = urllib.request.Request(url, method="PATCH",
            data=json.dumps({"name": name, "indexConfig": {"indexes": indexes}}).encode(),
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=60) as response:
            operation = json.load(response)
        print("Field update operation:", operation.get("name"), flush=True)
    print("Approved index requests submitted; verify READY separately", flush=True)


if __name__ == "__main__":
    main()

