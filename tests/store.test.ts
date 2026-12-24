import { afterEach, expect, describe, test, vi } from "vitest";

import type { Preferences } from "../src/lib/schema";
import { Store } from "../src/lib/store";

// note that jsdom supports localStorage since v11.12.0; c.f. github.com/jsdom/jsdom/blob/main/Changelog.md
describe("Store", () => {
  // create a Store object once and for all, since they touch the same localStorage anyways
  const myStore: Store = new Store("lorem");

  afterEach(() => {
    localStorage.clear();
  });

  describe("Store.toKey", () => {
    test("store.toKey with global = true", () => {
      expect(myStore.toKey("ipsum", true)).toStrictEqual("ipsum");
    });

    test("store.toKey with global = false", () => {
      expect(myStore.toKey("ipsum", false)).toStrictEqual("lorem-ipsum");
    });
  });

  test("Store.set and Store.get", () => {
    myStore.set("alpha", []);
    expect(myStore.get("alpha")).toStrictEqual([]);
  });

  test("Store.get with key not found", () => {
    expect(myStore.get("alpha")).toStrictEqual(null);
  });

  test("Store.globalSet and Store.globalGet", () => {
    const myPreferences: Preferences = {
      colorScheme: null,
      roundedCorners: false,
      showEventTimes: false,
      defaultScheduleId: null,
      showBanner: false,
      measurementSystem: null,
    };
    myStore.globalSet("preferences", myPreferences);
    expect(myStore.globalGet("preferences")).toStrictEqual(myPreferences);
  });

  test("Store.globalGet with key not found", () => {
    expect(myStore.globalGet("preferences")).toStrictEqual(null);
  });
});

describe("Store without localStorage", () => {
  /**
   * Partition:
   * - localStorage is undefined
   * - reading localStorage throws
   */
  const myStore: Store = new Store("lorem");

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  test("localStorage is undefined", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(() => {
      myStore.set("alpha", []);
      myStore.globalSet("notes", []);
    }).not.toThrow();
    expect(myStore.get("alpha")).toBeNull();
    expect(myStore.globalGet("notes")).toBeNull();
  });

  test("reading localStorage throws", () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage",
    );
    let reads = 0;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        reads++;
        throw new DOMException("blocked", "SecurityError");
      },
    });
    try {
      expect(() => {
        myStore.set("alpha", []);
      }).not.toThrow();
      expect(myStore.get("alpha")).toBeNull();
      expect(reads).toBeGreaterThan(0);
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis, "localStorage", descriptor);
      } else {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      }
    }
  });
});
