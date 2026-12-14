import { nanoid } from "nanoid";

import type {
  Timeslot,
  Activity,
  DeflatedCustomActivity,
  Section,
  SectionLockOption,
  Sections,
} from "./activity";
import { CustomActivity } from "./activity";
import { scheduleSlots } from "./calendarSlots";
import type { DeflatedClass } from "./class";
import { Class } from "./class";
import type { ColorScheme } from "./colors";
import { chooseColors, fallbackColor, getDefaultColorScheme } from "./colors";
import type { Term } from "./dates";
import type { MeasurementSystem } from "./measurement";
import {
  getDefaultMeasurementSystem,
  MEASUREMENT_SYSTEM_PRESETS,
} from "./measurement";
import type { DeflatedPEClass } from "./pe";
import { PEClass } from "./pe";
import type { RawClass, RawPEClass, BuildingInfo } from "./raw";
import type { HydrantState, Preferences, Save } from "./schema";
import { BANNER_LAST_CHANGED, DEFAULT_PREFERENCES } from "./schema";
import { Store } from "./store";
import { sum, urldecode, urlencode } from "./utils";

export type DeflatedProgramState = [
  (string | DeflatedClass)[],
  DeflatedCustomActivity[] | null,
  number | undefined,
  (string | DeflatedPEClass)[] | undefined, // undefined for backwards compatability
];

function isDeflatedProgramState(obj: unknown): obj is DeflatedProgramState {
  if (!Array.isArray(obj) || !(obj.length === 4 || obj.length === 3))
    return false;
  const items: unknown[] = obj;
  const [classes, customActivities, option, peClasses] = items;
  if (!Array.isArray(classes)) return false;
  if (customActivities !== null && !Array.isArray(customActivities))
    return false;
  if (option !== undefined && typeof option !== "number") return false;
  if (peClasses !== undefined && !Array.isArray(peClasses)) return false;
  return true;
}

/** Store keys (store.ts) for different types of starred items. */
const STAR_KEYS = ["starredClasses", "starredPEClasses"] as const;
type StarKey = (typeof STAR_KEYS)[number];

/**
 * Global State object. Maintains global program state (selected classes,
 * schedule options selected, activities, etc.).
 */
export class State {
  /** Map from class number to Class object. */
  classes: Map<string, Class>;
  /** Map from class number to PEClass object. */
  peClasses: Map<string, PEClass>;
  /** Possible section choices. */
  options: Section[][] = [[]];
  /** Current number of schedule conflicts. */
  conflicts = 0;
  /** Browser-specific saved state. */
  store: Store;
  /** Stores unknown subjects */
  unknownSubjects = new Set<string>();

  // The following are React state, so should be private. Even if we pass the
  // State object to React components, they shouldn't be looking at these
  // directly; they should have it passed down to them as props from App.
  //
  // All of our program state is on this level as well; a user's schedule is
  // determined by the current term (which determines rawClasses and therefore
  // classes), plus the selected activities. So to save/load schedules, all we
  // need is to save/load selected activities.

  /** Activity whose description is being viewed. */
  private viewedActivity: Activity | undefined;
  /** Selected class activities. */
  private selectedClasses: Class[] = [];
  /** Selected PE and Wellness classes. */
  private selectedPEClasses: PEClass[] = [];
  /** Selected custom activities. */
  private selectedCustomActivities: CustomActivity[] = [];
  /** Selected schedule option; zero-indexed. */
  private selectedOption = 0;
  /** Currently loaded save slot, empty if none of them. */
  private saveId = "";
  /** Names of each save slot. */
  private saves: Save[] = [];
  /** Current preferences. */
  private preferences: Preferences = DEFAULT_PREFERENCES;
  /** Sets of starred class and PE class id */
  private starred: Record<StarKey, Set<string>> = {
    starredClasses: new Set(),
    starredPEClasses: new Set(),
  };
  /** Map of activity ID to notes */
  private notes = new Map<string, string>();

  /** React callback to update state. */
  callback: ((state: HydrantState) => void) | undefined;
  /** React callback to update fits schedule filter. */
  fitsScheduleCallback: (() => void) | undefined;

  constructor(
    rawClasses: Map<string, RawClass>,
    rawPEClasses: Record<number, Map<string, RawPEClass>>,
    /** A mapping from building numbers to BuildingInfo objects. */
    public readonly locations: Map<string, BuildingInfo>,
    /** The current term object. */
    public readonly term: Term,
    /** String representing last update time. */
    public readonly lastUpdated: string,
    /** The latest term's urlName. */
    public readonly latestUrlName: string,
  ) {
    this.classes = new Map();
    this.peClasses = new Map();
    this.store = new Store(term.toString());
    rawClasses.forEach((cls, number) => {
      this.classes.set(number, new Class(cls, this.colorScheme, term.semester));
    });
    Object.entries(rawPEClasses).forEach(([quarter, map]) => {
      map.forEach((cls, number) => {
        this.peClasses.set(
          `Q${quarter}.${number}`,
          new PEClass(cls, this.colorScheme),
        );
      });
    });
    this.initState();
  }

  setCallback(callback: (state: HydrantState) => void): void {
    this.callback = callback;
  }

  setFitsScheduleCallback(callback: () => void): void {
    this.fitsScheduleCallback = callback;
  }

  /** All activities. */
  get selectedActivities(): Activity[] {
    return [
      ...this.selectedClasses,
      ...this.selectedPEClasses,
      ...this.selectedCustomActivities,
    ];
  }

  /** The color scheme. */
  get colorScheme(): ColorScheme {
    if (this.preferences.colorScheme) {
      return this.preferences.colorScheme;
    }

    // If no color scheme is set, use the default one
    return getDefaultColorScheme();
  }

  /** The measurement system. */
  get measurementSystem(): MeasurementSystem {
    const stored = this.preferences.measurementSystem;
    const preset = MEASUREMENT_SYSTEM_PRESETS.find(
      (system) => system.name === stored?.name,
    );
    if (preset) {
      return preset;
    }

    // If no measurement system is set, use the default one
    return getDefaultMeasurementSystem();
  }

  /** The count of number of finals a student has. */
  get finalsCount(): number {
    return this.selectedClasses.filter((cls) => cls.flags.final).length;
  }

  //========================================================================
  // Activity handlers

  /** Set the current activity being viewed. */
  setViewedActivity(activity: Activity | undefined): void {
    this.viewedActivity = activity;
    this.updateState(false);
  }

  /** @returns True if activity is one of the currently selected activities. */
  isSelectedActivity(activity: Activity): boolean {
    return this.selectedActivities.some(
      (activity_) => activity_.id === activity.id,
    );
  }

  /**
   * Adds an activity, selects it, and updates.
   *
   * @param activity - Activity to be added. If null, creates a new CustomActivity
   *   and adds it.
   */
  addActivity(activity?: Activity): void {
    const toAdd = activity ?? new CustomActivity(this.colorScheme);
    this.viewedActivity = toAdd;
    if (this.isSelectedActivity(toAdd)) {
      this.updateState(false);
      return;
    }
    if (toAdd instanceof Class) {
      this.selectedClasses.push(toAdd);
    }
    if (toAdd instanceof PEClass) {
      this.selectedPEClasses.push(toAdd);
    }
    if (toAdd instanceof CustomActivity) {
      this.selectedCustomActivities.push(toAdd);
    }
    this.updateActivities();
  }

  /** Remove an activity and update. */
  removeActivity(activity: Activity): void {
    if (!this.isSelectedActivity(activity)) return;
    const without = <T extends Activity>(list: T[]) =>
      list.filter((activity_) => activity_.id !== activity.id);

    if (activity instanceof Class) {
      this.selectedClasses = without(this.selectedClasses);
    } else if (activity instanceof PEClass) {
      this.selectedPEClasses = without(this.selectedPEClasses);
    } else {
      this.selectedCustomActivities = without(this.selectedCustomActivities);
      this.viewedActivity = undefined;
    }
    this.updateActivities();
  }

  /** Add activity if it exists, remove if it doesn't. */
  toggleActivity(activity?: Activity): void {
    if (!activity) return;
    if (this.isSelectedActivity(activity)) {
      this.removeActivity(activity);
    } else {
      this.addActivity(activity);
    }
  }

  /** Set the background color of an activity, then update. */
  setBackgroundColor(activity: Activity, color?: string): void {
    activity.backgroundColor = color ?? fallbackColor(this.colorScheme);
    activity.manualColor = Boolean(color);
    this.updateActivities();
  }

  /** Lock a specific section of a class. */
  lockSection(secs: Sections, sec: SectionLockOption): void {
    secs.lockSection(sec);
    this.updateActivities();
  }

  //========================================================================
  // CustomActivity handlers

  /** Find a custom activity with the same id, if any. */
  private findCustomActivity(
    customActivity: CustomActivity,
  ): CustomActivity | undefined {
    return this.selectedCustomActivities.find(
      (customActivity_) => customActivity_.id === customActivity.id,
    );
  }

  /** Rename a given non-activity. */
  renameCustomActivity(customActivity: CustomActivity, name: string): void {
    const found = this.findCustomActivity(customActivity);
    if (!found) return;
    found.name = name;
    this.updateState();
  }

  /** Changes the room for a given custom activity. */
  relocateCustomActivity(
    customActivity: CustomActivity,
    room: string | undefined,
  ): void {
    const found = this.findCustomActivity(customActivity);
    if (!found) return;
    found.room = room;
    this.updateState();
  }

  /** Add the timeslot to currently viewed activity. */
  addTimeslot(customActivity: CustomActivity, slot: Timeslot): void {
    customActivity.addTimeslot(slot);
    this.updateActivities();
  }

  /** Remove all equal timeslots from currently viewed activity. */
  removeTimeslot(customActivity: CustomActivity, slot: Timeslot): void {
    customActivity.removeTimeslot(slot);
    this.updateActivities();
  }

  //========================================================================
  // State management

  /**
   * Update React state by calling React callback, and store state into
   * localStorage.
   */
  updateState(save = true): void {
    this.callback?.({
      selectedActivities: this.selectedActivities,
      viewedActivity: this.viewedActivity,
      selectedOption: this.selectedOption,
      totalOptions: this.options.length,
      units: sum(this.selectedClasses.map((cls) => cls.totalUnits)),
      hours: sum(this.selectedActivities.map((activity) => activity.hours)),
      warnings: Array.from(
        new Set([
          ...this.selectedActivities.flatMap((cls) =>
            "warnings" in cls ? cls.warnings.messages : [],
          ),
          ...(this.unknownSubjects.size > 0
            ? [
                `Unknown subjects: ${Array.from(this.unknownSubjects).join(", ")}`,
              ]
            : []),
        ]),
      ),
      saveId: this.saveId,
      saves: this.saves,
      preferences: this.preferences,
    });
    if (save) {
      this.storeSave(this.saveId, false);
    }
  }

  /**
   * Change the current section of each class to match this.options[index].
   * If index does not exist, change it to this.options[0].
   */
  selectOption(index?: number, save = true): void {
    this.selectedOption = this.options[index ?? 0] ? (index ?? 0) : 0;
    for (const sec of this.options[this.selectedOption]) {
      sec.secs.selected = sec;
    }
    this.updateState(save);
  }

  /**
   * Update selected activities: reschedule them and assign colors. Call after
   * every update of this.selectedClasses, this.selectedPEClasses,
   * or this.selectedCustomActivities.
   */
  updateActivities(save = true): void {
    chooseColors(this.selectedActivities, this.colorScheme);
    const result = scheduleSlots(
      this.selectedClasses,
      this.selectedPEClasses,
      this.selectedCustomActivities,
    );
    this.options = result.options;
    this.conflicts = result.conflicts;
    this.selectOption(undefined, false);
    this.fitsScheduleCallback?.();
    if (save) this.storeSave(this.saveId, false);
  }

  /**
   * Does {@param cls} fit into current schedule without increasing conflicts?
   * Used for the "fits schedule" filter in ClassTable. Might be slow; careful
   * with using this too frequently.
   */
  fitsSchedule(cls: Class | PEClass): boolean {
    return (
      !this.isSelectedActivity(cls) &&
      (cls.sections.length === 0 ||
        (this.selectedClasses.length === 0 &&
          this.selectedPEClasses.length === 0 &&
          this.selectedCustomActivities.length === 0) ||
        scheduleSlots(
          this.selectedClasses.concat(cls instanceof Class ? [cls] : []),
          this.selectedPEClasses.concat(cls instanceof PEClass ? [cls] : []),
          this.selectedCustomActivities,
        ).conflicts === this.conflicts)
    );
  }

  /** Set the preferences. */
  setPreferences(preferences: Preferences, save = true): void {
    this.preferences = preferences;
    chooseColors(this.selectedActivities, this.colorScheme);
    // custom activities store their new colors
    this.updateState(save);
  }

  /** Star or unstar an id in the given starred set. */
  private toggleStar(key: StarKey, id: string): void {
    const set = this.starred[key];
    if (!set.delete(id)) set.add(id);
    this.store.set(key, Array.from(set));
    this.updateState(false);
  }

  /** Star or unstar a class */
  toggleStarClass(cls: Class): void {
    this.toggleStar("starredClasses", cls.id);
  }

  /** Check if a class is starred */
  isClassStarred(cls: Class): boolean {
    return this.starred.starredClasses.has(cls.id);
  }

  /** Get all starred classes */
  getStarredClasses(): Class[] {
    return Array.from(this.starred.starredClasses)
      .map((id) => this.classes.get(id))
      .filter((cls): cls is Class => cls !== undefined);
  }

  /** Get note for an activity */
  getNote(activity: Activity): string {
    return this.notes.get(activity.id) ?? "";
  }

  /** Set or clear note for an activity */
  setNote(activity: Activity, note: string): void {
    if (note) {
      this.notes.set(activity.id, note);
    } else {
      this.notes.delete(activity.id);
    }
    this.store.globalSet("notes", Array.from(this.notes));
  }

  /** Star or unstar a PE class */
  toggleStarPEClass(cls: PEClass): void {
    this.toggleStar("starredPEClasses", cls.id);
  }

  /** Check if a PE class is starred */
  isPEClassStarred(cls: PEClass): boolean {
    return this.starred.starredPEClasses.has(cls.id);
  }

  /** Get all starred PE classes */
  getStarredPEClasses(): PEClass[] {
    return Array.from(this.starred.starredPEClasses)
      .map((id) => this.getPEClass(id))
      .filter((cls): cls is PEClass => cls !== undefined);
  }

  /** Look up a PE class (trying Q3 for backwards compatibility). */
  private getPEClass(id: string): PEClass | undefined {
    return this.peClasses.get(id) ?? this.peClasses.get(`Q3.${id}`);
  }

  get showBanner(): boolean {
    return (
      this.preferences.showBanner ||
      this.preferences.showBannerChanged === undefined ||
      this.preferences.showBannerChanged < BANNER_LAST_CHANGED
    );
  }

  setShowBanner(show: boolean) {
    this.preferences.showBanner = show;
    this.preferences.showBannerChanged =
      Temporal.Now.instant().epochMilliseconds;
    this.storeSave();
  }

  /** Set of quarters that PE classes are offered in */
  get peQuarters(): Set<number> {
    const allQuarters = new Set<number>();
    this.peClasses.forEach((cls) => {
      allQuarters.add(cls.rawClass.quarter);
    });
    return allQuarters;
  }

  /** Whether there are PE classes across different quarters*/
  get hasMultiplePEQuarters(): boolean {
    return this.peQuarters.size > 1;
  }

  /** Whether a PE class runs for noticeably less than its quarter. */
  isPEClassShort(cls: PEClass): boolean {
    const { start, h1End, h2Start, end } = this.term;
    // quarters 1 and 3 are first half-terms, 2 and 4 second; 5 is IAP
    const quarter = cls.rawClass.quarter;
    const [from, to] =
      quarter === 1 || quarter === 3
        ? [start, h1End ?? end]
        : quarter === 2 || quarter === 4
          ? [h2Start ?? start, end]
          : [start, end];
    return cls.spanDays < 0.75 * from.until(to).days;
  }

  /** Get latest quarter of PE classes */
  get latestQuarter(): number {
    const allQuarters = this.peQuarters;

    // for 1 < 2 < 5 < 3 < 4
    const quarterOrder: Record<number, number> = {
      1: 0,
      2: 1,
      // 5 is iap for some reason :(
      5: 2,
      3: 3,
      4: 4,
    };

    const sortedQuarters = Array.from(allQuarters).toSorted((a, b) => {
      return quarterOrder[a] - quarterOrder[b];
    });

    return sortedQuarters[sortedQuarters.length - 1];
  }

  //========================================================================
  // Loading and saving

  /** Clear (almost) all program state. This doesn't clear class state. */
  reset(): void {
    this.selectedClasses = [];
    this.selectedPEClasses = [];
    this.selectedCustomActivities = [];
    this.selectedOption = 0;
  }

  /** Deflate program state to something JSONable. */
  deflate(): DeflatedProgramState {
    return [
      this.selectedClasses.map((cls) => cls.deflate()),
      this.selectedCustomActivities.length > 0
        ? this.selectedCustomActivities.map((customActivity) =>
            customActivity.deflate(),
          )
        : null,
      this.selectedOption,
      this.selectedPEClasses.map((cls) => cls.deflate()),
    ];
  }

  /** Parse all program state. */
  inflate(obj: DeflatedProgramState | null): void {
    if (!obj) return;
    this.reset();
    const [classes, customActivities, selectedOption, peClasses] = obj;
    this.selectedClasses = this.inflateClasses(classes, (id) =>
      this.classes.get(id),
    );
    if (customActivities) {
      for (const deflated of customActivities) {
        const customActivity = new CustomActivity(this.colorScheme);
        customActivity.inflate(deflated);
        this.selectedCustomActivities.push(customActivity);
      }
    }
    this.selectedPEClasses = this.inflateClasses(peClasses ?? [], (id) =>
      this.getPEClass(id),
    );
    this.saveId = "";
    this.updateActivities(false);
    this.selectOption(selectedOption, false);
  }

  /** Inflate deflated classes or PE classes via id. */
  private inflateClasses<T extends Class | PEClass>(
    deflated: (string | DeflatedClass)[],
    lookup: (id: string) => T | undefined,
  ): T[] {
    const result: T[] = [];
    for (const item of deflated) {
      // old saves stored a bare id instead of an array
      const id = typeof item === "string" ? item : item[0];
      const cls = lookup(id);
      if (!cls) {
        this.unknownSubjects.add(id);
        continue;
      }
      cls.inflate(item);
      result.push(cls);
    }
    return result;
  }

  /** Attempt to load from a slot. Return whether it succeeds. */
  loadSave(id: string): void {
    // if we loaded from a url, clear the ?s= first
    const url = new URL(window.location.href);
    if (url.searchParams.has("s")) {
      url.searchParams.delete("s");
      window.history.pushState({}, "", url);
    }
    const storage = this.store.get(id);
    if (!storage) return;
    if (!isDeflatedProgramState(storage)) return;
    this.inflate(storage);
    this.saveId = id;
    this.updateState(false);
  }

  /** Store state as a save in localStorage, and store save metadata. */
  storeSave(id?: string, update = true): void {
    if (id) {
      this.store.set(id, this.deflate());
    }
    this.store.set("saves", this.saves);
    this.store.globalSet("preferences", this.preferences);
    if (update) {
      this.updateState(false);
    }
  }

  /** Add a new save. If reset, then make the new save blank. */
  addSave(
    reset: boolean,
    name = `Schedule ${(this.saves.length + 1).toString()}`,
  ): void {
    const id = nanoid(8);
    this.saveId = id;
    this.saves.push({ id, name });
    if (reset) this.reset();
    this.storeSave(id);
  }

  /** Rename a given save. */
  renameSave(id: string, name: string): void {
    const save = this.saves.find((s) => s.id === id);
    if (!save || !name) return;
    save.name = name;
    this.storeSave();
  }

  /** Remove the given slot.  */
  removeSave(id: string): void {
    this.saves = this.saves.filter((save) => save.id !== id);
    if (this.saves.length === 0) {
      this.addSave(true);
    }
    if (id === this.saveId) {
      this.loadSave(this.saves[0].id);
    }
    this.storeSave();
  }

  /** Return a URL that can be opened to recover the state. */
  urlify(): string {
    const encoded = urlencode(this.deflate());
    const url = new URL(window.location.href);
    url.searchParams.set("s", encoded);
    return url.href;
  }

  /** Set a schedule as the default schedule */
  set defaultSchedule(id: string | null) {
    this.preferences = {
      ...this.preferences,
      defaultScheduleId: id,
    };
    this.storeSave();
  }

  /** Get the current default schedule id */
  get defaultSchedule(): string | null {
    return this.preferences.defaultScheduleId;
  }

  /** Initialize the state from either the URL, default schedule, or first schedule. */
  initState(): void {
    const preferences = this.store.globalGet("preferences");
    if (preferences) {
      this.preferences = preferences;
    }
    const url = new URL(window.location.href);
    const save = url.searchParams.get("s");
    const saves = this.store.get("saves");
    if (saves) {
      this.saves = saves;
    }
    if (!this.saves.length) {
      this.saves = [];
      this.addSave(true);
    }
    let decoded: unknown;
    if (
      save &&
      (decoded = urldecode(save)) &&
      isDeflatedProgramState(decoded)
    ) {
      this.inflate(decoded);
    } else {
      // Try to load default schedule if set, otherwise load first save
      const defaultScheduleId = this.preferences.defaultScheduleId;
      if (
        defaultScheduleId &&
        this.saves.some((s) => s.id === defaultScheduleId)
      ) {
        this.loadSave(defaultScheduleId);
      } else {
        this.loadSave(this.saves[0].id);
      }
    }
    // Load starred items from storage
    for (const key of STAR_KEYS) {
      const stored = this.store.get(key);
      if (stored) this.starred[key] = new Set(stored);
    }
    // Load notes from storage
    const storedNotes = this.store.globalGet("notes");
    if (storedNotes) {
      this.notes = new Map(storedNotes);
    }
  }
}
