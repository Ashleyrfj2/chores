export const migrations = [
  {
    version: 1,
    sql: `
      CREATE TABLE members (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
        role TEXT NOT NULL CHECK(role IN ('adult','member')),
        color TEXT NOT NULL DEFAULT 'sage',
        weekly_allowance INTEGER NOT NULL DEFAULT 0 CHECK(weekly_allowance >= 0),
        archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT 'sage',
        archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1))
      );
      CREATE TABLE chores (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category_id TEXT REFERENCES categories(id),
        assignee_id TEXT REFERENCES members(id),
        priority TEXT NOT NULL CHECK(priority IN ('low','normal','high')),
        duration INTEGER NOT NULL DEFAULT 15 CHECK(duration >= 0),
        reward INTEGER NOT NULL DEFAULT 0 CHECK(reward >= 0),
        penalty INTEGER NOT NULL DEFAULT 0 CHECK(penalty >= 0),
        requires_approval INTEGER NOT NULL DEFAULT 1,
        steps TEXT NOT NULL DEFAULT '[]',
        schedule TEXT NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE occurrences (
        id TEXT PRIMARY KEY,
        chore_id TEXT NOT NULL REFERENCES chores(id),
        due_date TEXT NOT NULL,
        assignee_id TEXT REFERENCES members(id),
        snapshot TEXT NOT NULL,
        checked_steps TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending','submitted','approved','rejected','skipped','missed')),
        notes TEXT NOT NULL DEFAULT '',
        review_note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        completed_at TEXT,
        UNIQUE(chore_id,due_date)
      );
      CREATE INDEX occurrences_date ON occurrences(due_date);
      CREATE INDEX occurrences_member ON occurrences(assignee_id,due_date);
      CREATE TABLE activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        member_id TEXT REFERENCES members(id),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        member_id TEXT NOT NULL REFERENCES members(id),
        occurrence_id TEXT REFERENCES occurrences(id),
        kind TEXT NOT NULL CHECK(kind IN ('reward','penalty','allowance','adjustment','redemption')),
        amount INTEGER NOT NULL CHECK(amount <> 0),
        description TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        unique_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX ledger_member ON ledger(member_id,effective_date);
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE legacy_weeks (
        week_id TEXT PRIMARY KEY,
        document TEXT NOT NULL
      );
    `
  },
  {
    version: 2,
    sql: `
      CREATE TABLE routines (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        period TEXT NOT NULL CHECK(period IN ('morning','afternoon','evening','custom')),
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE routine_items (
        routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
        chore_id TEXT NOT NULL REFERENCES chores(id),
        position INTEGER NOT NULL CHECK(position >= 0),
        PRIMARY KEY(routine_id,chore_id),
        UNIQUE(routine_id,position)
      );
      CREATE TABLE reward_catalog (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        cost INTEGER NOT NULL CHECK(cost > 0),
        archived INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE redemptions (
        id TEXT PRIMARY KEY,
        reward_id TEXT NOT NULL REFERENCES reward_catalog(id),
        member_id TEXT NOT NULL REFERENCES members(id),
        title TEXT NOT NULL,
        cost INTEGER NOT NULL CHECK(cost > 0),
        status TEXT NOT NULL CHECK(status IN ('pending','fulfilled','cancelled')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE reminders (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        due_date TEXT NOT NULL,
        member_id TEXT REFERENCES members(id),
        dismissed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX reminders_due ON reminders(due_date,dismissed);
    `
  }
]
