import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useId,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import { AgGridReact } from "ag-grid-react";
import {
  ModuleRegistry,
  ClientSideRowModelModule,
  ValidationModule,
  ExternalFilterModule,
  RenderApiModule,
  CellStyleModule,
  RowStyleModule,
  themeQuartz,
  type IRowNode,
  type ColDef,
  type ICellRendererParams,
  type Module,
  type CellKeyDownEvent,
  type GetRowIdParams,
  type FullWidthCellKeyDownEvent,
} from "ag-grid-community";

import {
  Badge,
  Box,
  Span,
  Flex,
  Input,
  Button,
  ButtonGroup,
  InputGroup,
  CloseButton,
  useBreakpointValue,
} from "@chakra-ui/react";
import {
  LuPlus,
  LuMinus,
  LuSearch,
  LuBadgePlus,
  LuStar,
  LuX,
} from "react-icons/lu";
import { LabelledButton } from "./ui/button";
import { FlagImage } from "./Flags";
import { Tooltip } from "./ui/tooltip";

import type { Class, Flags } from "../lib/class";
import { classNumberMatch, classSort, simplifyString } from "../lib/utils";
import { type TSemester, unitsToWeeklyHours } from "../lib/dates";
import { useHydrantContext } from "../lib/hydrant";
import type { State } from "../lib/state";
import { ColorStyles } from "../lib/colors";

import styles from "./ClassTable.module.css";

// eslint-disable-next-line react-refresh/only-export-components
export const HYDRANT_THEME = themeQuartz.withParams({
  accentColor: "var(--chakra-colors-hydrant-solid)",
  backgroundColor: "var(--chakra-colors-bg-panel)",
  borderColor: "var(--chakra-colors-border)",
  browserColorScheme: "inherit",
  fontFamily: "inherit",
  foregroundColor: "var(--chakra-colors-fg)",
  headerBackgroundColor: "var(--chakra-colors-bg-subtle)",
  headerTextColor: "var(--chakra-colors-fg-muted)",
  rowHoverColor: "var(--chakra-colors-color-palette-subtle)",
  wrapperBorderRadius: "var(--chakra-radii-l2)",
});

const GRID_MODULES: Module[] = [
  ClientSideRowModelModule,
  ExternalFilterModule,
  CellStyleModule,
  RenderApiModule,
  RowStyleModule,
  ...(import.meta.env.DEV ? [ValidationModule] : []),
];

ModuleRegistry.registerModules(GRID_MODULES);

export const INITIAL_SORT = "asc" as const;
const SORTING_ORDER: ("asc" | "desc")[] = ["asc", "desc"];
// eslint-disable-next-line react-refresh/only-export-components
export const sortProps = {
  sortable: true,
  unSortIcon: true,
  sortingOrder: SORTING_ORDER,
};

/**
 * enter to look at the class (single click), shift+enter to
 * toggle the class (double click)
 */
// eslint-disable-next-line react-refresh/only-export-components
export function onRowKeyDown<T>(
  e: CellKeyDownEvent<T> | FullWidthCellKeyDownEvent<T>,
  view: (cls: T) => void,
  toggle: (cls: T) => void,
) {
  const event = e.event as KeyboardEvent | null | undefined;

  if (event?.key !== "Enter" || !e.data) return;
  if ((event.target as HTMLElement | null)?.closest("button")) return;

  event.preventDefault();
  if (event.shiftKey) {
    toggle(e.data);
  } else {
    view(e.data);
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export const isExternalFilterPresent = () => true;

/** use ids to identify rows */
// eslint-disable-next-line react-refresh/only-export-components
export const getRowId = <T extends { id: string }>(params: GetRowIdParams<T>) =>
  params.data.id;

/** round to one decimal place */
const roundToTenth = (value: number) => Number(value.toFixed(1));

/** Rating out of 7, or null if the class has no evaluations. */
const getRating = (cls: Class) =>
  cls.hasEvals ? roundToTenth(cls.rawClass.rating) : null;

/** Hours per week from evaluations, or null if the class has none. */
const getEvalHours = (cls: Class) =>
  cls.hasEvals ? roundToTenth(cls.rawClass.hours) : null;

const formatEval = (value: number | null | undefined) =>
  value == null ? "N/A" : value.toFixed(1);

const getRatingColor = (rating: number | null | undefined) => {
  if (rating == null) return ColorStyles.Muted;
  if (rating >= 6) return ColorStyles.Success;
  if (rating >= 5) return ColorStyles.Warning;
  return ColorStyles.Error;
};

const getHoursColor = (
  hours: number | null | undefined,
  totalUnits: number | undefined,
  term: TSemester,
  half: number | undefined,
) => {
  if (hours == null) return ColorStyles.Muted;
  if (totalUnits === undefined) return ColorStyles.Muted;
  if (totalUnits === 0) return ColorStyles.Normal;

  const proportion = hours / unitsToWeeklyHours(totalUnits, term, half);

  if (proportion < 0.8) return ColorStyles.Success;
  if (proportion >= 0.8 && proportion <= 1.2) return ColorStyles.Warning;
  return ColorStyles.Error;
};

type ClassFilter = (cls?: Class) => boolean;
/** Type of filter on class list; null if no filter. */
type SetClassFilter = Dispatch<SetStateAction<ClassFilter | null>>;

/** the search box for class table */
export function ClassSearchInput(props: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
}) {
  const { value, onChange, onSubmit, placeholder } = props;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const id = useId();

  const clearButton = value ? (
    <CloseButton
      size="sm"
      aria-label="Clear search"
      onClick={() => {
        onChange("");
        inputRef.current?.focus();
      }}
      me="-2"
    />
  ) : undefined;

  return (
    <Flex justify="center">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        style={{ width: "100%", maxWidth: "30em" }}
      >
        <InputGroup
          startElement={<LuSearch />}
          endElement={clearButton}
          width="fill-available"
        >
          <Input
            type="search"
            aria-label="Search for a class"
            id={id}
            placeholder={placeholder}
            value={value}
            ref={inputRef}
            onChange={(e) => {
              onChange(e.target.value);
            }}
          />
        </InputGroup>
      </form>
    </Flex>
  );
}

/**
 * Textbox for typing in the name or number of the class to search. Maintains
 * the {@link ClassFilter} that searches for a class name/number.
 */
function ClassInput(props: {
  /** All classes in the class table. */
  classes: Class[];
  /** Callback for updating the class filter. */
  setInputFilter: SetClassFilter;
}) {
  const { classes, setInputFilter } = props;
  const { state } = useHydrantContext();

  const [classInput, setClassInput] = useState("");

  const searchResults = useRef<
    {
      numbers: string[];
      name: string;
      class: Class;
    }[]
  >(undefined);

  const processedRows = useMemo(
    () =>
      classes.map((cls) => ({
        numbers: cls.oldNumber ? [cls.number, cls.oldNumber] : [cls.number],
        name: simplifyString(cls.rawClass.name),
        class: cls,
        inCharge: simplifyString(cls.rawClass.inCharge),
      })),
    [classes],
  );

  const onClassInputChange = (input: string) => {
    if (input) {
      const simplifyInput = simplifyString(input);
      searchResults.current = processedRows.filter(
        (row) =>
          row.numbers.some((number) => classNumberMatch(input, number)) ||
          row.name.includes(simplifyInput) ||
          row.inCharge.includes(simplifyInput),
      );
      const index = new Set(searchResults.current.map((cls) => cls.numbers[0]));
      setInputFilter(() => (cls?: Class) => index.has(cls?.number ?? ""));
    } else {
      setInputFilter(null);
    }
    setClassInput(input);
  };

  const onEnter = () => {
    const { numbers, class: cls } = searchResults.current?.[0] ?? {};
    if (
      searchResults.current?.length === 1 ||
      numbers?.some((number) => classNumberMatch(number, classInput, true))
    ) {
      state.toggleActivity(cls);
      onClassInputChange("");
    } else if (state.classes.has(classInput)) {
      const cls = state.classes.get(classInput);
      state.toggleActivity(cls);
    }
  };

  return (
    <ClassSearchInput
      value={classInput}
      onChange={onClassInputChange}
      onSubmit={onEnter}
      placeholder="Class number, name, or instructor"
    />
  );
}

const filtersNonFlags = {
  fits: (state, cls) => state.fitsSchedule(cls),
  starred: (state, cls) => state.isClassStarred(cls),
  new: (_, cls) => cls.new,
} satisfies Record<string, (state: State, cls: Class) => boolean>;

type Filter = keyof Flags | keyof typeof filtersNonFlags;
type FilterGroup = [Filter, string, ReactNode?][];

/** List of top filter IDs and their displayed names. */
const CLASS_FLAGS_1: FilterGroup = [
  ["starred", "Starred", <LuStar fill="currentColor" />],
  ["hass", "HASS"],
  ["cih", "CI-H"],
  ["cim", "CI-M"],
  ["fits", "Fits schedule"],
  [
    "new",
    "",
    <Flex align="center" gap={1} h="100%">
      <Span display="inline-flex">
        <LuBadgePlus />
      </Span>
      <Span as="span">New!</Span>
    </Flex>,
  ],
];

/** List of hidden filter IDs, their displayed names, and image path, if any. */
const CLASS_FLAGS_2: FilterGroup = [
  ["nofinal", "No final"],
  ["nopreq", "No prereq"],
  ["under", "Undergrad", <FlagImage flag="under" alt="Undergrad" />],
  ["grad", "Graduate", <FlagImage flag="grad" alt="Graduate" />],
];

/** Second row of hidden filter IDs. */
const CLASS_FLAGS_3: FilterGroup = [
  ["le9units", "≤ 9 units"],
  ["half", "Half-term"],
  ["limited", "Limited enrollment"],
];

/** Third row of hidden filter IDs. */
const CLASS_FLAGS_4: FilterGroup = [
  ["rest", "REST", <FlagImage flag="rest" alt="REST" />],
  ["lab", "Institute Lab", <FlagImage flag="lab" alt="Institute Lab" />],
  ["hassA", "HASS-A", <FlagImage flag="hassA" alt="HASS-A" />],
  ["hassH", "HASS-H", <FlagImage flag="hassH" alt="HASS-H" />],
  ["hassS", "HASS-S", <FlagImage flag="hassS" alt="HASS-S" />],
  ["cihw", "CI-HW"],
  ["notcih", "Not CI-H"],
];

const HIDDEN_FLAGS = [...CLASS_FLAGS_2, ...CLASS_FLAGS_3, ...CLASS_FLAGS_4];
const CLASS_FLAGS = [...CLASS_FLAGS_1, ...HIDDEN_FLAGS];

/** Div containing all the flags like "HASS". Maintains the flag filter. */
function ClassFlags(props: {
  /** Callback for updating the class filter. */
  setFlagsFilter: SetClassFilter;
  /** Callback for updating the grid filter manually. */
  updateFilter: () => void;
}) {
  const { setFlagsFilter, updateFilter } = props;
  const { state } = useHydrantContext();

  const [flags, setFlags] = useState(() => {
    const result = new Map<Filter, boolean>();
    for (const flag of CLASS_FLAGS) {
      result.set(flag[0], false);
    }

    return result;
  });

  const [allFlags, setAllFlags] = useState(false);

  // this callback needs to get called when the set of classes change, because
  // the filter has to change as well
  useEffect(() => {
    state.fitsScheduleCallback = () => {
      if (flags.get("fits")) {
        updateFilter();
      }
    };
  }, [state, flags, updateFilter]);

  const hiddenActive = HIDDEN_FLAGS.filter(([flag]) => flags.get(flag)).length;
  const anyActive = Array.from(flags.values()).some(Boolean);

  const onChange = (flag: Filter, value: boolean) => {
    const newFlags = new Map(flags);
    newFlags.set(flag, value);
    applyFlags(newFlags);
  };

  const onClear = () => {
    applyFlags(new Map(Array.from(flags.keys(), (flag) => [flag, false])));
  };

  const applyFlags = (newFlags: Map<Filter, boolean>) => {
    setFlags(newFlags);

    // careful! we have to wrap it with a () => because otherwise React will
    // think it's an updater function instead of the actual function.
    setFlagsFilter(() => (cls?: Class) => {
      if (!cls) return false;
      let result = true;
      newFlags.forEach((value, flag) => {
        if (
          value &&
          flag in filtersNonFlags &&
          !filtersNonFlags[flag as keyof typeof filtersNonFlags](state, cls)
        ) {
          result = false;
        } else if (
          value &&
          !(flag in filtersNonFlags) &&
          !cls.flags[flag as keyof typeof cls.flags]
        ) {
          result = false;
        }
      });
      return result;
    });
  };

  const renderGroup = (group: FilterGroup) => {
    return (
      <ButtonGroup attached wrap="wrap">
        {group.map(([flag, label, image]) => {
          const checked = flags.get(flag);

          if (
            flag === "starred" &&
            state.getStarredClasses().length === 0 &&
            !checked
          ) {
            return null;
          }

          return image ? (
            <LabelledButton
              key={flag}
              onClick={() => {
                onChange(flag, !checked);
              }}
              title={label}
              aria-pressed={checked}
              variant={checked ? "solid" : "outline"}
            >
              {image}
            </LabelledButton>
          ) : (
            <Button
              key={flag}
              onClick={() => {
                onChange(flag, !checked);
              }}
              aria-pressed={checked}
              variant={checked ? "solid" : "outline"}
            >
              {label}
            </Button>
          );
        })}
      </ButtonGroup>
    );
  };

  return (
    <Flex direction="column" align="center" gap={2}>
      <Flex align="center" justify="center" wrap="wrap" gap={2}>
        {renderGroup(CLASS_FLAGS_1)}
        <Button
          onClick={() => {
            setAllFlags((prev) => !prev);
          }}
          size="sm"
          aria-pressed={allFlags}
          variant={allFlags ? "solid" : undefined}
        >
          {allFlags ? <LuMinus /> : <LuPlus />}
          {allFlags ? "Less filters" : "More filters"}
          {!allFlags && hiddenActive > 0 && (
            <Badge
              variant="solid"
              size="sm"
              aria-label={`${hiddenActive.toString()} active`}
            >
              {hiddenActive}
            </Badge>
          )}
        </Button>
        {anyActive && (
          <Button onClick={onClear} size="sm" variant="ghost">
            <LuX />
            Clear filters
          </Button>
        )}
      </Flex>
      {allFlags && (
        <>
          {renderGroup(CLASS_FLAGS_2)}
          {renderGroup(CLASS_FLAGS_3)}
          {renderGroup(CLASS_FLAGS_4)}
        </>
      )}
    </Flex>
  );
}

const StarButton = ({
  cls,
  onStarToggle,
}: {
  cls: Class;
  onStarToggle?: () => void;
}) => {
  const { state } = useHydrantContext();
  const isStarred = state.isClassStarred(cls);

  return (
    <Button
      onClick={(e) => {
        e.stopPropagation();
        state.toggleStarClass(cls);
        onStarToggle?.();
      }}
      variant="ghost"
      size="sm"
      aria-label={isStarred ? "Unstar class" : "Star class"}
    >
      <LuStar fill={isStarred ? "currentColor" : "none"} />
    </Button>
  );
};

const NameCell = ({ cls }: { cls: Class }) => (
  <span className={styles["name-cell"]}>
    {cls.new && (
      <Tooltip content="New class!">
        <span className={styles["new-icon"]}>
          <LuBadgePlus />
        </span>
      </Tooltip>
    )}
    <span className={styles.truncate}>{cls.name}</span>
  </span>
);

/** The table of all classes, along with searching and filtering with flags. */
export function ClassTable() {
  const { state } = useHydrantContext();
  const { classes } = state;

  const gridRef = useRef<AgGridReact<Class>>(null);
  // hours hidden on small screens (eg phone)
  const narrow =
    useBreakpointValue({ base: true, sm: false }, { ssr: false }) ?? false;

  const columnDefs = useMemo(() => {
    // sort by number with N/A last, tiebreak with class number
    const evalComparator: ColDef<Class, number | null>["comparator"] = (
      valueA,
      valueB,
      nodeA,
      nodeB,
      isDescending,
    ) => {
      const missingA = valueA == null;
      const missingB = valueB == null;
      if (missingA !== missingB) {
        return (missingA ? 1 : -1) * (isDescending ? -1 : 1);
      }
      if (valueA != null && valueB != null && valueA !== valueB) {
        return valueA - valueB;
      }
      if (!nodeA.data || !nodeB.data) return 0;
      return classSort(nodeA.data.number, nodeB.data.number);
    };

    const starred: ColDef<Class, boolean> = {
      colId: "starred",
      headerName: "Starred",
      headerClass: styles["visually-hidden-header"],
      valueGetter: (params) =>
        params.data ? state.isClassStarred(params.data) : false,
      width: 49,
      maxWidth: 49,
      cellRenderer: (params: ICellRendererParams<Class, boolean>) =>
        params.data ? (
          <StarButton
            cls={params.data}
            onStarToggle={() => {
              params.api.refreshCells({
                rowNodes: [params.node],
                columns: ["starred"],
              });
            }}
          />
        ) : null,
      sortable: false,
      cellStyle: { padding: 0 },
    };
    const number: ColDef<Class, string> = {
      field: "number",
      headerName: "Class",
      comparator: classSort,
      initialSort: INITIAL_SORT,
      width: 93,
      maxWidth: 93,
      cellClass: [styles["underline-on-hover"], styles.data],
      ...sortProps,
    };
    const rating: ColDef<Class, number | null> = {
      colId: "rating",
      headerName: "Rating",
      valueGetter: (params) => (params.data ? getRating(params.data) : null),
      valueFormatter: (params) => formatEval(params.value),
      width: 99,
      maxWidth: 99,
      cellClass: (params) => [getRatingColor(params.value), styles.data],
      comparator: evalComparator,
      ...sortProps,
    };
    const hours: ColDef<Class, number | null> = {
      colId: "hours",
      headerName: "Hours",
      valueGetter: (params) => (params.data ? getEvalHours(params.data) : null),
      valueFormatter: (params) => formatEval(params.value),
      width: 97,
      maxWidth: 97,
      hide: narrow,
      cellClass: (params) => [
        getHoursColor(
          params.value,
          params.data?.totalUnits,
          state.term.semester,
          params.data?.half,
        ),
        styles.data,
      ],
      comparator: evalComparator,
      ...sortProps,
    };
    const name: ColDef<Class, string> = {
      field: "name",
      headerName: "Name",
      sortable: false,
      flex: 1,
      cellRenderer: (params: ICellRendererParams<Class, string>) =>
        params.data ? <NameCell cls={params.data} /> : null,
    };
    return [starred, number, rating, hours, name];
  }, [state, narrow]);

  const defaultColDef: ColDef<Class> = useMemo(() => {
    return {
      resizable: false,
    };
  }, []);

  const rowData = useMemo(() => Array.from(classes.values()), [classes]);

  const [inputFilter, setInputFilter] = useState<ClassFilter | null>(null);
  const [flagsFilter, setFlagsFilter] = useState<ClassFilter | null>(null);

  const doesExternalFilterPass = useMemo(() => {
    return (node: IRowNode<Class>) => {
      if (inputFilter && !inputFilter(node.data)) return false;
      if (flagsFilter && !flagsFilter(node.data)) return false;
      return true;
    };
  }, [inputFilter, flagsFilter]);

  return (
    <Flex direction="column" gap={4} flex={{ lg: 1 }}>
      <ClassInput classes={rowData} setInputFilter={setInputFilter} />
      <ClassFlags
        setFlagsFilter={setFlagsFilter}
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        updateFilter={() => gridRef.current?.api?.onFilterChanged()}
      />
      <Box
        h={{ base: "clamp(320px, 50dvh, 640px)", lg: "auto" }}
        flex={{ lg: 1 }}
        minH={{ lg: "320px" }}
        w="full"
        overflow="auto"
      >
        <AgGridReact<Class>
          theme={HYDRANT_THEME}
          ref={gridRef}
          rowClass={styles.row}
          defaultColDef={defaultColDef}
          columnDefs={columnDefs}
          rowData={rowData}
          getRowId={getRowId}
          suppressMovableColumns={true}
          enableCellTextSelection={true}
          isExternalFilterPresent={isExternalFilterPresent}
          doesExternalFilterPass={doesExternalFilterPass}
          onRowClicked={(e) => {
            state.setViewedActivity(e.data);
          }}
          onRowDoubleClicked={(e) => {
            state.toggleActivity(e.data);
          }}
          onCellKeyDown={(e) => {
            onRowKeyDown(
              e,
              (cls) => {
                state.setViewedActivity(cls);
              },
              (cls) => {
                state.toggleActivity(cls);
              },
            );
          }}
          suppressOverlays={["noRows"]}
          // these have to be set here, not in css:
          headerHeight={40}
          rowHeight={40}
        />
      </Box>
    </Flex>
  );
}
