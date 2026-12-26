-- Reference design only. Keep this file outside the Worker migration directory.
-- The host provides workspaces(id) and enables SQLite foreign keys.
-- Public data is shared across releases. One object represents a canonical
-- field, its group resources and its route labels. No user data belongs here.
CREATE TABLE course_objects (
  digest TEXT PRIMARY KEY NOT NULL
    CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
  body TEXT NOT NULL CHECK(json_valid(body) AND json_type(body)='object'
    AND length(CAST(body AS BLOB)) BETWEEN 2 AND 65536)
);
CREATE TABLE course_releases (
  release_id TEXT PRIMARY KEY NOT NULL
    CHECK(length(release_id)=64 AND release_id NOT GLOB '*[^0-9a-f]*'),
  source_commit TEXT NOT NULL CHECK(length(source_commit)=40
    AND source_commit NOT GLOB '*[^0-9a-f]*'),
  expected_fields INTEGER NOT NULL CHECK(expected_fields BETWEEN 1 AND 10000),
  staged_at TEXT NOT NULL
);
CREATE TABLE course_fields (
  release_id TEXT NOT NULL REFERENCES course_releases(release_id),
  field_id TEXT NOT NULL CHECK(length(field_id) BETWEEN 1 AND 300),
  group_id TEXT NOT NULL CHECK(length(group_id) BETWEEN 1 AND 200),
  digest TEXT NOT NULL REFERENCES course_objects(digest),
  PRIMARY KEY(release_id,field_id)
) WITHOUT ROWID;
CREATE INDEX course_by_group ON course_fields(release_id,group_id,field_id);
CREATE INDEX course_by_object ON course_fields(digest);

-- A release is invisible until its field membership has been reconciled.
CREATE TABLE course_seals (
  release_id TEXT PRIMARY KEY NOT NULL REFERENCES course_releases(release_id),
  sealed_at TEXT NOT NULL
);
CREATE TRIGGER course_require_complete BEFORE INSERT ON course_seals
WHEN (SELECT COUNT(*) FROM course_fields WHERE release_id=NEW.release_id)
  <> (SELECT expected_fields FROM course_releases WHERE release_id=NEW.release_id)
BEGIN SELECT RAISE(ABORT,'Incomplete catalog'); END;
CREATE TRIGGER course_freeze_membership BEFORE INSERT ON course_fields
WHEN EXISTS(SELECT 1 FROM course_seals WHERE release_id=NEW.release_id)
BEGIN SELECT RAISE(ABORT,'Catalog sealed'); END;

-- The catalog stream pins an approved release. Other streams each describe
-- one learner, one field, one source panel and one stable task identity.
-- An event doubles as its request receipt. Only references are stored.
CREATE TABLE course_events (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 100),
  actor_id TEXT NOT NULL CHECK(length(actor_id)>0),
  command_digest TEXT NOT NULL CHECK(length(command_digest)=64
    AND command_digest NOT GLOB '*[^0-9a-f]*'),
  stream_id TEXT NOT NULL CHECK(length(stream_id) BETWEEN 1 AND 100),
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>=1),
  action TEXT NOT NULL CHECK(action IN ('pin','enroll','submit','verify','revise','withdraw')),
  release_id TEXT NOT NULL REFERENCES course_seals(release_id),
  field_id TEXT,
  learner_id TEXT,
  panel_id TEXT,
  task_id TEXT,
  task_version INTEGER CHECK(task_version IS NULL OR
    (typeof(task_version)='integer' AND task_version>0)),
  artifact_digest TEXT CHECK(artifact_digest IS NULL OR
    (length(artifact_digest)=64 AND artifact_digest NOT GLOB '*[^0-9a-f]*')),
  floor_revision INTEGER NOT NULL CHECK(floor_revision>=1),
  board_revision INTEGER NOT NULL CHECK(board_revision>=0),
  occurred_at TEXT NOT NULL,
  PRIMARY KEY(workspace_id,request_id),
  UNIQUE(workspace_id,stream_id,revision),
  FOREIGN KEY(release_id,field_id) REFERENCES course_fields(release_id,field_id),
  CHECK(
    (stream_id='catalog' AND action='pin' AND field_id IS NULL AND learner_id IS NULL
      AND panel_id IS NULL AND task_id IS NULL) OR
    (stream_id<>'catalog' AND action<>'pin' AND field_id IS NOT NULL
      AND COALESCE(length(learner_id),0)>0 AND COALESCE(length(panel_id),0)>0
      AND COALESCE(length(task_id),0)>0)
  ),
  CHECK((action IN ('submit','verify','revise') AND task_version IS NOT NULL
      AND artifact_digest IS NOT NULL) OR
    (action NOT IN ('submit','verify','revise') AND task_version IS NULL AND artifact_digest IS NULL)),
  CHECK(action<>'verify' OR actor_id<>learner_id)
) WITHOUT ROWID;
CREATE INDEX course_by_learner ON course_events(workspace_id,learner_id,occurred_at,request_id);
CREATE INDEX course_by_task ON course_events(workspace_id,panel_id,task_id,revision);
CREATE UNIQUE INDEX course_one_task ON course_events(workspace_id,task_id) WHERE action='enroll';

-- Writers supply expected revision plus one. The unique index arbitrates
-- competing writes. The transition check pins every review to the submission.
CREATE TRIGGER course_sequence BEFORE INSERT ON course_events
BEGIN
  SELECT CASE WHEN NEW.revision<>COALESCE((
    SELECT MAX(revision) FROM course_events WHERE workspace_id=NEW.workspace_id
      AND stream_id=NEW.stream_id),0)+1 THEN RAISE(ABORT,'Revision conflict') END;
  SELECT CASE WHEN NEW.action='enroll' AND (NEW.revision<>1 OR NEW.release_id IS NOT (
    SELECT release_id FROM course_events WHERE workspace_id=NEW.workspace_id
      AND stream_id='catalog' ORDER BY revision DESC LIMIT 1))
    THEN RAISE(ABORT,'Use the active catalog') END;
  SELECT CASE WHEN NEW.action NOT IN ('pin','enroll') AND NOT EXISTS(
    SELECT 1 FROM course_events prior WHERE prior.workspace_id=NEW.workspace_id
      AND prior.stream_id=NEW.stream_id AND prior.revision=NEW.revision-1
      AND prior.learner_id=NEW.learner_id AND prior.panel_id=NEW.panel_id
      AND prior.task_id=NEW.task_id AND prior.release_id=NEW.release_id
      AND prior.field_id=NEW.field_id AND (
        (NEW.action='submit' AND (prior.action='enroll' OR
          (prior.action='revise' AND NEW.task_version>prior.task_version))) OR
        (NEW.action IN ('verify','revise') AND prior.action='submit'
          AND NEW.artifact_digest=prior.artifact_digest AND NEW.task_version=prior.task_version
          AND NEW.actor_id<>prior.actor_id) OR
        (NEW.action='withdraw' AND prior.action IN ('enroll','submit','revise'))
      )
    ) THEN RAISE(ABORT,'Invalid transition or evidence mismatch') END;
END;

-- Use plain INSERT only, never replacement writes. Archive policy and
-- authorized workspace deletion need a separate, reviewed migration.
CREATE TRIGGER course_object_immutable BEFORE UPDATE ON course_objects
BEGIN SELECT RAISE(ABORT,'Immutable object'); END;
CREATE TRIGGER course_release_immutable BEFORE UPDATE ON course_releases
BEGIN SELECT RAISE(ABORT,'Immutable release'); END;
CREATE TRIGGER course_field_immutable BEFORE UPDATE ON course_fields
BEGIN SELECT RAISE(ABORT,'Immutable field'); END;
CREATE TRIGGER course_seal_immutable BEFORE UPDATE ON course_seals
BEGIN SELECT RAISE(ABORT,'Immutable seal'); END;
CREATE TRIGGER course_event_immutable BEFORE UPDATE ON course_events
BEGIN SELECT RAISE(ABORT,'Immutable receipt'); END;
CREATE TRIGGER course_keep_object BEFORE DELETE ON course_objects
BEGIN SELECT RAISE(ABORT,'Preserve referenced material'); END;
CREATE TRIGGER course_keep_release BEFORE DELETE ON course_releases
BEGIN SELECT RAISE(ABORT,'Preserve release'); END;
CREATE TRIGGER course_keep_field BEFORE DELETE ON course_fields
BEGIN SELECT RAISE(ABORT,'Preserve mapping'); END;
CREATE TRIGGER course_keep_seal BEFORE DELETE ON course_seals
BEGIN SELECT RAISE(ABORT,'Preserve seal'); END;
CREATE TRIGGER course_keep_event BEFORE DELETE ON course_events
BEGIN SELECT RAISE(ABORT,'Preserve receipt'); END;
