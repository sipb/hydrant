import { expect, test, describe } from "vitest";

import { Class } from "../src/lib/class";
import { COLOR_SCHEME_LIGHT } from "../src/lib/colors";
import type { RawClass } from "../src/lib/raw";
import { CI, GIR, HASS, Level, SectionKind, TermCode } from "../src/lib/raw";
import { State } from "../src/lib/state";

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

function makeState(fields: object): State {
  const state: unknown = Object.assign(Object.create(State.prototype), fields);
  if (!(state instanceof State)) throw new Error("expected a State");
  return state;
}

function makeStateWithClasses(classes: Class[]): State {
  return makeState({ selectedClasses: classes });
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
  return makeState({
    starred: { starredClasses, starredPEClasses: new Set() },
    store: { set: () => undefined },
    updateState: () => undefined,
    classes: new Map(classes.map((cls) => [cls.number, cls])),
  });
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

interface StoreWrite {
  key: string;
  value: [string, string][];
}

function makeStateWithNotes(
  notes: Map<string, string>,
  classes: Class[],
  writes: StoreWrite[] = [],
): State {
  return makeState({
    notes,
    store: {
      globalSet: (key: string, value: [string, string][]) => {
        writes.push({ key, value });
      },
    },
    updateState: () => undefined,
    classes: new Map(classes.map((cls) => [cls.number, cls])),
  });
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
    const stored = writes.at(-1)?.value;
    const reloaded = makeStateWithNotes(new Map(stored), [cls]);
    expect(reloaded.getNote(cls)).toStrictEqual("ipsum");
  });
});

function makeStateForTerm(urlName: string, latestUrlName: string): State {
  return makeState({
    term: { urlName },
    latestUrlName,
    deflate: () => [[], null, 0, []],
  });
}

describe("State.urlify", () => {
  /**
   * Partition:
   * - term: latest, not latest
   * - current URL: has other params (like ?ti=), has none
   */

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
