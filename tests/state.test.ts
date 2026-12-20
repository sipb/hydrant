import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { State } from "../src/lib/state";
import { Class } from "../src/lib/class";
import { PEClass } from "../src/lib/pe";
import { COLOR_SCHEME_LIGHT } from "../src/lib/colors";
import {
  CI,
  GIR,
  HASS,
  Level,
  SectionKind,
  TermCode,
  type RawClass,
} from "../src/lib/raw";

const baseRawClass: RawClass = {
  number: "21H.143",
  course: "21H",
  subject: "143",
  sectionKinds: [SectionKind.LECTURE],
  lectureRawSections: ["56-191/MW/0/11-12.30"],
  lectureSections: [
    [
      [
        [10, 3],
        [78, 3],
      ],
      "56-191",
    ],
  ],
  recitationSections: [],
  labSections: [],
  designSections: [],
  recitationRawSections: [],
  labRawSections: [],
  designRawSections: [],
  tba: false,
  hass: [HASS.H],
  gir: GIR.EMPTY,
  comms: CI.EMPTY,
  lectureUnits: 3,
  labUnits: 0,
  preparationUnits: 9,
  level: Level.U,
  isVariableUnits: false,
  same: "",
  meets: "",
  terms: [TermCode.FA],
  prereqs: "None",
  description: "Test class description.",
  name: "Test Class",
  inCharge: "Test Instructor",
  virtualStatus: false,
  rating: 7.0,
  hours: 10.0,
  size: 20,
  nonext: false,
  repeat: false,
  url: "",
  final: false,
  half: false,
  limited: false,
  oldNumber: "",
  new: false,
};

function makeClass(number: string, hasFinal: boolean): Class {
  return new Class(
    {
      ...baseRawClass,
      number,
      subject: number.split(".")[1] ?? number,
      final: hasFinal,
    },
    COLOR_SCHEME_LIGHT,
  );
}

function makeStateWithClasses(classes: Class[]): State {
  const state = Object.create(State.prototype) as State;
  (state as unknown as { selectedClasses: Class[] }).selectedClasses = classes;
  return state;
}

describe("State.finalsCount", () => {
  test("no selected classes → 0", () => {
    const state = makeStateWithClasses([]);
    expect(state.finalsCount).toBe(0);
  });

  test("selected classes, none with finals = 0", () => {
    const state = makeStateWithClasses([
      makeClass("6.100A", false),
      makeClass("18.06", false),
      makeClass("8.01", false),
    ]);
    expect(state.finalsCount).toBe(0);
  });

  test("selected classes, all with finals = count equals array length", () => {
    const state = makeStateWithClasses([
      makeClass("6.004", true),
      makeClass("6.006", true),
    ]);
    expect(state.finalsCount).toBe(2);
  });

  test("mixed finals: 2 with finals, 1 without = 2", () => {
    const state = makeStateWithClasses([
      makeClass("6.031", true),
      makeClass("6.036", false),
      makeClass("6.046", true),
    ]);
    expect(state.finalsCount).toBe(2);
  });

  test("exactly 1 class with a final = 1", () => {
    const state = makeStateWithClasses([makeClass("6.009", true)]);
    expect(state.finalsCount).toBe(1);
  });
});

function makeStateWithStarredClasses(
  starredClasses: Set<string>,
  classes: Class[],
): State {
  const state = Object.create(State.prototype) as State;
  (state as unknown as { starred: Record<string, Set<string>> }).starred = {
    starredClasses,
    starredPEClasses: new Set(),
  };
  (state as unknown as { store: { globalSet: () => void } }).store = {
    globalSet: () => undefined,
  };
  (state as unknown as { updateState: () => void }).updateState = () =>
    undefined;
  (state as unknown as { classes: Map<string, Class> }).classes = new Map(
    classes.map((cls) => [cls.number, cls]),
  );
  return state;
}

describe("State.isClassStarred", () => {
  test("class is not starred", () => {
    const cls = makeClass("6.009", false);
    const state = makeStateWithStarredClasses(new Set(), [cls]);
    expect(state.isClassStarred(cls)).toBe(false);
  });

  test("class is starred", () => {
    const cls = makeClass("6.009", false);
    const state = makeStateWithStarredClasses(new Set(["6.009"]), [cls]);
    expect(state.isClassStarred(cls)).toBe(true);
  });
});

describe("State.toggleStarClass", () => {
  test("starring an unstarred class", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithStarredClasses(new Set(), [cls]);
    state.toggleStarClass(cls);
    expect(state.isClassStarred(cls)).toBe(true);
  });

  test("unstarring a starred class", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithStarredClasses(new Set(["6.031"]), [cls]);
    state.toggleStarClass(cls);
    expect(state.isClassStarred(cls)).toBe(false);
  });
});

describe("State.getStarredClasses", () => {
  test("no starred classes", () => {
    const state = makeStateWithStarredClasses(new Set(), []);
    expect(state.getStarredClasses()).toStrictEqual([]);
  });

  test("one starred class", () => {
    const cls = makeClass("8.01", false);
    const state = makeStateWithStarredClasses(new Set(["8.01"]), [cls]);
    expect(state.getStarredClasses()).toStrictEqual([cls]);
  });

  test("multiple starred classes", () => {
    const cls1 = makeClass("8.01", false);
    const cls2 = makeClass("18.06", false);
    const state = makeStateWithStarredClasses(new Set(["8.01", "18.06"]), [
      cls1,
      cls2,
    ]);
    expect(state.getStarredClasses()).toStrictEqual([cls1, cls2]);
  });
});

/** A PE class with only the fields PE stars and notes read. */
function makePEClass(number: string, quarter: number): PEClass {
  return Object.assign(Object.create(PEClass.prototype) as PEClass, {
    rawClass: { number, quarter },
  });
}

function makeStateWithStarredPEClasses(
  starredPEClasses: Set<string>,
  peClasses: PEClass[],
): State {
  const state = makeStateWithStarredClasses(new Set(), []);
  (state as unknown as { starred: Record<string, Set<string>> }).starred = {
    starredClasses: new Set(),
    starredPEClasses,
  };
  (state as unknown as { peClasses: Map<string, PEClass> }).peClasses = new Map(
    peClasses.map((cls) => [
      `Q${cls.rawClass.quarter.toString()}.${cls.rawClass.number}`,
      cls,
    ]),
  );
  return state;
}

describe("State PE class stars", () => {
  test("starring a PE class stars it in every quarter", () => {
    const q1 = makePEClass("PE.0201", 1);
    const q2 = makePEClass("PE.0201", 2);
    const state = makeStateWithStarredPEClasses(new Set(), [q1, q2]);
    state.toggleStarPEClass(q1);
    expect(state.isPEClassStarred(q2)).toBe(true);
    expect(state.getStarredPEClasses()).toStrictEqual([q1, q2]);
  });

  test("unstarring a PE class unstars it in every quarter", () => {
    const q1 = makePEClass("PE.0201", 1);
    const q2 = makePEClass("PE.0201", 2);
    const state = makeStateWithStarredPEClasses(new Set(["PE.0201"]), [q1, q2]);
    state.toggleStarPEClass(q2);
    expect(state.isPEClassStarred(q1)).toBe(false);
    expect(state.getStarredPEClasses()).toStrictEqual([]);
  });
});

interface StoreWrite {
  key: string;
  value: unknown;
}

function makeStateWithNotes(
  notes: Map<string, string>,
  classes: Class[],
  writes: StoreWrite[] = [],
): State {
  const state = Object.create(State.prototype) as State;
  (state as unknown as { notes: Map<string, string> }).notes = notes;
  (
    state as unknown as {
      store: { globalSet: (key: string, value: unknown) => void };
    }
  ).store = {
    globalSet: (key, value) => {
      writes.push({ key, value });
    },
  };
  (state as unknown as { updateState: () => void }).updateState = () =>
    undefined;
  (state as unknown as { classes: Map<string, Class> }).classes = new Map(
    classes.map((cls) => [cls.number, cls]),
  );
  return state;
}

describe("State.getNote", () => {
  test("activity with no note", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithNotes(new Map(), [cls]);
    expect(state.getNote(cls)).toStrictEqual("");
  });

  test("activity with a note", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithNotes(new Map([["6.031", "ipsum"]]), [cls]);
    expect(state.getNote(cls)).toStrictEqual("ipsum");
  });
});

describe("State.setNote", () => {
  test("setting a note", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithNotes(new Map(), [cls]);
    state.setNote(cls, "ipsum");
    expect(state.getNote(cls)).toStrictEqual("ipsum");
  });

  test("overwriting a note", () => {
    const cls = makeClass("6.031", false);
    const state = makeStateWithNotes(new Map([["6.031", "ipsum"]]), [cls]);
    state.setNote(cls, "dolor");
    expect(state.getNote(cls)).toStrictEqual("dolor");
  });

  test("clearing a note", () => {
    const cls = makeClass("6.031", false);
    const writes: StoreWrite[] = [];
    const state = makeStateWithNotes(
      new Map([["6.031", "ipsum"]]),
      [cls],
      writes,
    );
    state.setNote(cls, "");
    expect(state.getNote(cls)).toStrictEqual("");
    expect(writes).toStrictEqual([{ key: "notes", value: [] }]);
  });

  test("notes on two activities", () => {
    const cls1 = makeClass("6.031", false);
    const cls2 = makeClass("18.06", false);
    const state = makeStateWithNotes(new Map(), [cls1, cls2]);
    state.setNote(cls1, "ipsum");
    state.setNote(cls2, "dolor");
    expect(state.getNote(cls1)).toStrictEqual("ipsum");
    expect(state.getNote(cls2)).toStrictEqual("dolor");
  });

  test("write notes to the store", () => {
    const cls1 = makeClass("6.031", false);
    const cls2 = makeClass("18.06", false);
    const writes: StoreWrite[] = [];
    const state = makeStateWithNotes(new Map(), [cls1, cls2], writes);
    state.setNote(cls1, "ipsum");
    state.setNote(cls2, "dolor");
    expect(writes).toStrictEqual([
      { key: "notes", value: [["6.031", "ipsum"]] },
      {
        key: "notes",
        value: [
          ["6.031", "ipsum"],
          ["18.06", "dolor"],
        ],
      },
    ]);
  });

  test("stored notes load back", () => {
    const cls = makeClass("6.031", false);
    const writes: StoreWrite[] = [];
    const state = makeStateWithNotes(new Map(), [cls], writes);
    state.setNote(cls, "ipsum");
    const stored = writes.at(-1)?.value as [string, string][];
    const reloaded = makeStateWithNotes(new Map(stored), [cls]);
    expect(reloaded.getNote(cls)).toStrictEqual("ipsum");
  });
});

/** A state with notes and an in-memory global store, for testing note sync. */
function makeStateForNoteSync(
  notes: Record<string, string>,
  notesSynced?: { user: string; notes: Record<string, string> },
) {
  const state = Object.create(State.prototype) as State;
  const global = new Map<string, unknown>([["notesSynced", notesSynced]]);
  (state as unknown as { notes: Map<string, string> }).notes = new Map(
    Object.entries(notes),
  );
  (
    state as unknown as {
      store: {
        globalGet: (key: string) => unknown;
        globalSet: (key: string, value: unknown) => void;
      };
    }
  ).store = {
    globalGet: (key) => global.get(key) ?? null,
    globalSet: (key, value) => {
      global.set(key, value);
    },
  };
  (state as unknown as { updateState: () => void }).updateState = () =>
    undefined;

  const merge = (remote: Record<string, unknown>) =>
    (
      state as unknown as {
        mergeNotes: (
          token: string,
          username: string,
          remote: Record<string, unknown>,
        ) => Promise<void>;
      }
    ).mergeNotes("token", "user", remote);
  const localNotes = () =>
    Object.fromEntries(
      (state as unknown as { notes: Map<string, string> }).notes,
    );
  return { state, merge, localNotes, global };
}

/** A state with starred classes and an in-memory global store. */
function makeStateForStarSync(
  starred: string[],
  starredSynced?: { user: string; starred: string[] },
) {
  const { state, global } = makeStateForNoteSync({});
  global.set("starredSynced", starredSynced);
  (state as unknown as { starred: Record<string, Set<string>> }).starred = {
    starredClasses: new Set(starred),
    starredPEClasses: new Set(),
  };
  const merge = (favorites: string[]) =>
    (
      state as unknown as {
        mergeStarredClasses: (
          token: string,
          username: string,
          favorites: string[],
        ) => Promise<void>;
      }
    ).mergeStarredClasses("token", "user", favorites);
  const localStarred = () => [
    ...(state as unknown as { starred: Record<string, Set<string>> }).starred
      .starredClasses,
  ];
  return { merge, localStarred, global };
}

describe("State notes and favorites sync", () => {
  /** Bodies POSTed to Fireroad. */
  let pushed: unknown[];

  beforeEach(() => {
    pushed = [];
    vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
      if (init?.body) pushed.push(JSON.parse(init.body as string));
      return Promise.resolve(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("takes notes from Fireroad that aren't here", async () => {
    const { merge, localNotes } = makeStateForNoteSync({});
    await merge({ "6.031": "ipsum" });
    expect(localNotes()).toStrictEqual({ "6.031": "ipsum" });
    expect(pushed).toStrictEqual([]);
  });

  test("takes Fireroad's edit of a note unchanged here", async () => {
    const { merge, localNotes } = makeStateForNoteSync(
      { "6.031": "ipsum" },
      { user: "user", notes: { "6.031": "ipsum" } },
    );
    await merge({ "6.031": "dolor" });
    expect(localNotes()).toStrictEqual({ "6.031": "dolor" });
    expect(pushed).toStrictEqual([]);
  });

  test("keeps and pushes a note edited here since the last sync", async () => {
    const { merge, localNotes, global } = makeStateForNoteSync(
      { "6.031": "lorem" },
      { user: "user", notes: { "6.031": "ipsum" } },
    );
    await merge({ "6.031": "dolor" });
    expect(localNotes()).toStrictEqual({ "6.031": "lorem" });
    expect(pushed).toStrictEqual([{ "6.031": "lorem" }]);
    expect(global.get("notesSynced")).toStrictEqual({
      user: "user",
      notes: { "6.031": "lorem" },
    });
  });

  test("deletes a note deleted on Fireroad", async () => {
    const { merge, localNotes } = makeStateForNoteSync(
      { "6.031": "ipsum" },
      { user: "user", notes: { "6.031": "ipsum" } },
    );
    await merge({});
    expect(localNotes()).toStrictEqual({});
    expect(pushed).toStrictEqual([]);
  });

  test("pushes notes made before signing in as this user", async () => {
    const { merge, localNotes } = makeStateForNoteSync(
      { "6.031": "ipsum" },
      { user: "someone else", notes: { "6.031": "ipsum" } },
    );
    await merge({ "8.01": "dolor" });
    expect(localNotes()).toStrictEqual({ "6.031": "ipsum", "8.01": "dolor" });
    expect(pushed).toStrictEqual([{ "6.031": "ipsum", "8.01": "dolor" }]);
  });

  test("unstars a class unstarred on Fireroad", async () => {
    const { merge, localStarred } = makeStateForStarSync(["6.031", "8.01"], {
      user: "user",
      starred: ["6.031", "8.01"],
    });
    await merge(["6.031"]);
    expect(localStarred()).toStrictEqual(["6.031"]);
    expect(pushed).toStrictEqual([]);
  });

  test("keeps and pushes a class unstarred here since the last sync", async () => {
    const { merge, localStarred, global } = makeStateForStarSync(["6.031"], {
      user: "user",
      starred: ["6.031", "8.01"],
    });
    await merge(["6.031", "8.01", "18.06"]);
    expect(localStarred()).toStrictEqual(["6.031", "18.06"]);
    expect(pushed).toStrictEqual([["6.031", "18.06"]]);
    expect(global.get("starredSynced")).toStrictEqual({
      user: "user",
      starred: ["6.031", "18.06"],
    });
  });

  test("pushes stars made before signing in as this user", async () => {
    const { merge, localStarred } = makeStateForStarSync(["6.031"]);
    await merge(["8.01"]);
    expect(localStarred()).toStrictEqual(["6.031", "8.01"]);
    expect(pushed).toStrictEqual([["6.031", "8.01"]]);
  });
});

describe("State PE notes", () => {
  test("a PE note is shared across quarters", () => {
    const q1 = makePEClass("PE.0201", 1);
    const q2 = makePEClass("PE.0201", 2);
    const state = makeStateWithNotes(new Map(), []);
    state.setNote(q1, "ipsum");
    expect(state.getNote(q2)).toStrictEqual("ipsum");
  });
});

describe("State.urlify", () => {
  /**
   * Partition:
   * - term: latest, not latest
   * - current URL: has other params (like ?ti=), has none
   */
  function makeStateForTerm(urlName: string, latestUrlName: string): State {
    const state = Object.create(State.prototype) as State;
    Object.assign(state, {
      term: { urlName },
      latestUrlName,
      deflate: () => [[], null, 0, []],
    });
    return state;
  }

  test("latest term, URL has other params", () => {
    window.history.replaceState({}, "", "/?ti=zzz&utm_source=lorem");
    const url = new URL(makeStateForTerm("f26", "f26").urlify());
    expect([...url.searchParams.keys()]).toStrictEqual(["s"]);
  });

  test("not latest term, URL has other params", () => {
    window.history.replaceState({}, "", "/?t=s26&ti=zzz");
    const url = new URL(makeStateForTerm("s26", "f26").urlify());
    expect([...url.searchParams.keys()]).toStrictEqual(["t", "s"]);
    expect(url.searchParams.get("t")).toBe("s26");
  });

  test("not latest term, URL has no params", () => {
    window.history.replaceState({}, "", "/");
    const url = new URL(makeStateForTerm("s26", "f26").urlify());
    expect(url.searchParams.get("t")).toBe("s26");
    expect(url.searchParams.has("s")).toBe(true);
  });
});
