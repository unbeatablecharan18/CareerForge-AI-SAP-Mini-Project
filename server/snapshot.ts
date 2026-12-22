import { DatabaseSync } from 'node:sqlite';

// One atomic snapshot per existing Database save. The revision prevents stale writers.
export class SnapshotStore {
  private connection: DatabaseSync;
  private revision = 0;

  constructor(filename:string) {
    this.connection = new DatabaseSync(filename);
    this.connection.exec(`
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        revision INTEGER NOT NULL,
        body TEXT NOT NULL CHECK (json_valid(body))
      );
    `);
  }

  load() {
    const row = this.connection.prepare('SELECT revision, body FROM state WHERE id=1').get();
    this.revision = Number(row?.revision ?? 0);
    return row ? String(row.body) : undefined;
  }

  save(body:string) {
    const result = this.revision === 0
      ? this.connection.prepare('INSERT INTO state VALUES (1,1,?)').run(body)
      : this.connection.prepare('UPDATE state SET revision=revision+1, body=? WHERE id=1 AND revision=?').run(body,this.revision);
    if (result.changes !== 1) throw new Error('Stale database revision. Restart the single application writer.');
    this.revision++;
  }

  close() { this.connection.close(); }
}
