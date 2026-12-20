import type { DeflatedSave, Preferences, Save } from "./schema";

export interface TermStore {
  saves: Save[];
  /** Starred classes from before they moved to {@link GlobalStore} */
  starredClasses: string[];
  /** Starred PE classes from before they moved to {@link GlobalStore} */
  starredPEClasses: string[];
  [saveId: string]: DeflatedSave | Save[] | string[];
}

export interface GlobalStore {
  preferences: Preferences;
  /** Array of class numbers that are starred */
  starredClasses: string[];
  /** Starred classes as last synced with Fireroad, to tell which changed since */
  starredSynced: { user: string; starred: string[] };
  /** Array of PE class ids that are starred */
  starredPEClasses: string[];
  /** Name of this device when syncing with Fireroad */
  syncAgent: string;
  /** Untagged Fireroad schedules not to import, by Fireroad username */
  syncSkipped: Record<string, number[]>;
  /** Notes as [activity ID, note] pairs */
  notes: [string, string][];
  /** Notes as last synced with Fireroad, to tell which changed since */
  notesSynced: { user: string; notes: Record<string, string> };
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export class Store {
  /** The current term. */
  readonly term: string;

  constructor(term: string) {
    this.term = term;
  }

  /** Convert a key to a local storage key. */
  toKey(key: string, global: boolean): string {
    return global ? key : `${this.term}-${key}`;
  }

  /** Return the corresponding, term-specific saved value. */
  get<T extends keyof TermStore>(key: T): TermStore[T] | null {
    const result =
      getStorage()?.getItem(this.toKey(key.toString(), false)) ?? null;
    return result !== null ? (JSON.parse(result) as TermStore[T]) : null;
  }

  /** Return the saved schedule with the given id. */
  getSave(id: string): DeflatedSave | null {
    const result = localStorage.getItem(this.toKey(id, false));
    return result !== null ? (JSON.parse(result) as DeflatedSave) : null;
  }

  /** Return the corresponding global saved value. */
  globalGet<T extends keyof GlobalStore>(key: T): GlobalStore[T] | null {
    const result = getStorage()?.getItem(this.toKey(key, true)) ?? null;
    return result !== null ? (JSON.parse(result) as GlobalStore[T]) : null;
  }

  /** Set the corresponding term-specific value. */
  set<T extends keyof TermStore>(key: T, value: TermStore[T]): void {
    getStorage()?.setItem(
      this.toKey(key.toString(), false),
      JSON.stringify(value),
    );
  }

  /** Set the corresponding global saved value. */
  globalSet<T extends keyof GlobalStore>(key: T, value: GlobalStore[T]): void {
    getStorage()?.setItem(this.toKey(key, true), JSON.stringify(value));
  }

  delete(key: keyof TermStore): void {
    localStorage.removeItem(this.toKey(key.toString(), false));
  }
}
