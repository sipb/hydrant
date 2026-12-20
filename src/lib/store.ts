import type { Preferences, Save } from "./schema";

export interface TermStore {
  saves: Save[];
  /** Array of class numbers that are starred */
  starredClasses: string[];
  /** Array of PE class ids that are starred */
  starredPEClasses: string[];
  [saveId: string]: unknown[];
}

export interface GlobalStore {
  preferences: Preferences;
  /** Notes as [activity ID, note] pairs */
  notes: [string, string][];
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
}
