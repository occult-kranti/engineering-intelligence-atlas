"""Reference schema checks. Nothing leaves a fresh in-memory SQLite database."""
import hashlib
import json
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCHEMA = (ROOT / "proposal.sql").read_text(encoding="utf-8")
CATALOG = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
GROUP = CATALOG["groups"][0]
FIELD = GROUP["fields"][0]["id"]
STAMP = "2026-01-01T00:00:00Z"


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def add_object(db, group, field):
    body = json.dumps(dict(groupId=group["id"], field=field),
                      ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    key = digest(body)
    db.execute("INSERT INTO course_objects VALUES(?,?) ON CONFLICT(digest) DO NOTHING", (key, body))
    return key


class CatalogTests(unittest.TestCase):
    def setUp(self):
        db = self.db = sqlite3.connect(":memory:", isolation_level=None)
        self.addCleanup(db.close)
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript("""
            CREATE TABLE workspaces(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
              data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
            INSERT INTO workspaces VALUES('A','a','{}',1,'today'),('B','b','{}',1,'today');
        """)
        db.executescript(SCHEMA)
        self.key = add_object(db, GROUP, GROUP["fields"][0])
        for letter in "ab":
            self.stage(letter)
            self.field(letter)
            self.seal(letter)

    def stage(self, letter, count=1):
        self.db.execute("INSERT INTO course_releases VALUES(?,?,?,?)",
                        (letter * 64, letter * 40, count, STAMP))

    def field(self, letter, field_id=FIELD):
        self.db.execute("INSERT INTO course_fields VALUES(?,?,?,?)",
                        (letter * 64, field_id, GROUP["id"], self.key))

    def seal(self, letter):
        self.db.execute("INSERT INTO course_seals VALUES(?,?)", (letter * 64, STAMP))

    def event(self, action, rev, *, ws="A", stream="lesson", release="a", request=None,
              actor=None, learner="student", version=1, artifact="draft", panel="office",
              field=FIELD, task="assignment"):
        pin = action == "pin"
        if pin:
            stream = "catalog"
        evidence = action in ("submit", "verify", "revise")
        actor = actor or ("reviewer" if action in ("verify", "revise") else "student")
        values = (ws, request or f"{stream}-{rev}", actor, digest(action), stream, rev,
                  action, release * 64, None if pin else field, None if pin else learner,
                  None if pin else panel, None if pin else task, version if evidence else None,
                  digest(artifact) if evidence else None, 1, 0, STAMP)
        self.db.execute("INSERT INTO course_events VALUES(" + ",".join("?" * len(values)) + ")", values)

    def denied(self, fn, *args, **kwargs):
        with self.assertRaises(sqlite3.IntegrityError):
            fn(*args, **kwargs)

    def enroll(self):
        self.event("pin", 1)
        self.event("enroll", 1)

    def test_catalog_integrity(self):
        groups = CATALOG["groups"]
        count = sum(len(group["fields"]) for group in groups)
        self.stage("c", count)
        for group in groups:
            for field in group["fields"]:
                key = add_object(self.db, group, field)
                self.db.execute("INSERT INTO course_fields VALUES(?,?,?,?)",
                                ("c" * 64, field["id"], group["id"], key))
        self.seal("c")
        self.assertEqual(self.db.execute("SELECT count(*) FROM course_objects").fetchone()[0], count)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_incomplete_unsealed_or_rewritten_release(self):
        self.stage("c", 2)
        self.field("c")
        self.denied(self.seal, "c")
        self.denied(self.event, "pin", 1, release="c")
        self.denied(self.field, "a", "extra")
        self.denied(self.db.execute, "UPDATE course_objects SET body='{}'")
        self.denied(self.db.execute, "DELETE FROM course_fields")

    def test_pin_rollback_keeps_existing_enrollment(self):
        self.enroll()
        self.event("pin", 2, release="b")
        self.denied(self.event, "enroll", 1, stream="fresh", task="next")
        self.event("submit", 2)
        self.event("pin", 3)
        self.event("enroll", 1, stream="fresh", task="next")
        self.event("verify", 3)
        self.assertEqual(self.db.execute("SELECT count(*) FROM course_events").fetchone()[0], 7)

    def test_scoped_requests_and_distinct_revisions(self):
        self.enroll()
        self.denied(self.event, "submit", 2, ws="B")
        self.denied(self.event, "pin", 1, ws="unregistered")
        self.event("pin", 1, ws="B")
        self.event("enroll", 1, ws="B")
        self.denied(self.event, "submit", 2, request="lesson-1")
        self.denied(self.event, "submit", 3)
        self.event("submit", 2)
        self.denied(self.event, "submit", 2, request="competing")
        self.denied(self.db.execute, "UPDATE course_events SET actor_id='other'")
        self.denied(self.db.execute, "DELETE FROM course_events")

    def test_assignment_scope_does_not_drift(self):
        self.enroll()
        self.denied(self.event, "enroll", 1, stream="clone")
        self.denied(self.event, "enroll", 1, stream="other", task="new", field="unknown")
        for override in (dict(learner="stranger"), dict(panel="other"), dict(task="other"),
                         dict(release="b"), dict(field="unknown"), dict(version=0)):
            self.denied(self.event, "submit", 2, **override)

    def test_review_binds_independent_actor_to_exact_artifact(self):
        self.enroll()
        self.event("submit", 2, actor="editor")
        for override in (dict(artifact="different"), dict(version=2), dict(actor="editor"), dict(actor="student")):
            self.denied(self.event, "verify", 3, **override)
        self.event("revise", 3)
        self.denied(self.event, "submit", 4)
        self.event("submit", 4, version=2)
        self.event("verify", 5, version=2)
        self.denied(self.event, "withdraw", 6)

    def test_withdrawal_closes_stream(self):
        self.enroll()
        self.event("withdraw", 2)
        self.denied(self.event, "submit", 3)


if __name__ == "__main__":
    unittest.main()
