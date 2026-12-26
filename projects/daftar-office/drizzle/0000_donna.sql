CREATE TABLE workspaces (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE memberships (workspace_id TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (workspace_id, email));
--> statement-breakpoint
CREATE TABLE credentials (user_id TEXT NOT NULL, id TEXT NOT NULL, provider TEXT NOT NULL, label TEXT NOT NULL, cipher TEXT NOT NULL, iv TEXT NOT NULL, last_four TEXT NOT NULL, base_url TEXT NOT NULL, model TEXT NOT NULL, extra TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, PRIMARY KEY (user_id,id));
--> statement-breakpoint
CREATE TABLE conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, title TEXT NOT NULL, provider_id TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, usage TEXT, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE memories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE requests (id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created_at TEXT NOT NULL, PRIMARY KEY(user_id,id));
