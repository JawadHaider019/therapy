import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const DEFAULT_DB = {
  couples: {},
  tokens: {},
};

/**
 * Stamp of the file each loaded snapshot came from, keyed by the snapshot
 * itself, so saveDb() can notice that the file moved underneath a read that is
 * still in flight.
 *
 * Every handler here does load -> mutate -> save on the WHOLE store, so a
 * second writer means one of the two writes silently discards the other's:
 * somebody's assessment or safety screen vanishes with a 200 OK. Within one
 * Node process that cannot happen today, because no handler awaits between its
 * load and its save, so none of them can interleave. This guard is for the
 * cases where that invariant does not hold — a second instance of the server
 * against the same file, or a later edit that introduces an await in the middle
 * of a handler. It fails the write loudly rather than losing the other one.
 */
const stamps = new WeakMap();

function fileStamp() {
  try {
    const st = fs.statSync(DB_PATH);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return null;
  }
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * Loads the whole store.
 *
 * A parse failure used to return DEFAULT_DB, which looks harmless and is not:
 * the empty object went straight back through saveDb() on the next request and
 * erased every couple's answers, reflections and safety history. A corrupt file
 * now throws, and the operator gets a readable instruction instead of a silent
 * data loss. The damaged file is preserved so it can be recovered by hand.
 */
export function loadDb() {
  ensureDir();
  if (!fs.existsSync(DB_PATH)) {
    writeAtomic(DEFAULT_DB);
    const fresh = structuredClone(DEFAULT_DB);
    stamps.set(fresh, fileStamp());
    return fresh;
  }

  const stamp = fileStamp();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  try {
    const db = JSON.parse(raw);
    stamps.set(db, stamp);
    return db;
  } catch (err) {
    const quarantine = `${DB_PATH}.corrupt-${Date.now()}`;
    try {
      fs.copyFileSync(DB_PATH, quarantine);
    } catch {
      /* keep the original error as the useful one */
    }
    throw new Error(
      `The private data store at ${DB_PATH} is not valid JSON (${err.message}). ` +
        `A copy has been kept at ${quarantine}. Refusing to continue, because ` +
        `starting from an empty store would overwrite both partners' data. ` +
        `Restore from the copy or from a backup before restarting.`
    );
  }
}

/**
 * Writes the store atomically: a full write to a temp file in the same
 * directory, then a rename, which is atomic on both POSIX and Windows (NTFS).
 *
 * Without this, a crash or a full disk mid-write left a truncated file, and the
 * loader above then had to decide what to do with a half-written copy of
 * everything both partners had ever typed.
 */
function writeAtomic(db) {
  ensureDir();
  const tmp = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, JSON.stringify(db, null, 2), 'utf-8');
    // Flush to disk before the rename, so the rename cannot win a race with
    // the page cache and publish an empty file.
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, DB_PATH);
}

export function saveDb(db) {
  const expected = stamps.get(db);
  if (expected !== undefined && expected !== null) {
    const actual = fileStamp();
    if (actual !== null && actual !== expected) {
      throw new Error(
        `The private data store changed on disk since this request read it. ` +
          `Refusing to write, because this save would discard whatever the ` +
          `other writer just stored. Run a single server instance against ` +
          `${DB_PATH}, or use the Supabase backend if you need more than one.`
      );
    }
  }
  writeAtomic(db);
  stamps.set(db, fileStamp());
}

/** Removes temp files left behind by a crash mid-write. */
export function sweepTempFiles() {
  try {
    for (const name of fs.readdirSync(DATA_DIR)) {
      if (name.startsWith('db.json.') && name.endsWith('.tmp')) {
        fs.unlinkSync(path.join(DATA_DIR, name));
      }
    }
  } catch {
    /* nothing to sweep */
  }
}
