import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import {
  Box,
  Flex,
  Button,
  ButtonGroup,
  useBreakpointValue,
} from "@chakra-ui/react";
import { LabelledButton } from "./ui/button";

import { LuStar } from "react-icons/lu";

import type { IRowNode, ColDef } from "ag-grid-community";
import type { CustomCellRendererProps } from "ag-grid-react";
import { AgGridReact } from "ag-grid-react";

import { ColorStyles } from "../lib/colors";
import { PE_ICON_FLAGS } from "../lib/flags";
import { useHydrantContext } from "../lib/hydrant";
import type { PEFlags, PEClass } from "../lib/pe";
import type { State } from "../lib/state";
import {
  HYDRANT_THEME,
  INITIAL_SORT,
  getRowId,
  isExternalFilterPresent,
  onRowKeyDown,
  sortProps,
} from "../lib/table";
import { classNumberMatch, classSort, simplifyString } from "../lib/utils";
import { ClassSearchInput } from "./ClassTable";
import { PEFlagIcons } from "./Flags";

import styles from "./ClassTable.module.css";

const getFeeColor = (fee?: string | number | null) => {
  if (fee === null || fee === undefined) return ColorStyles.Muted;

  if (typeof fee === "string") {
    const num = Number(fee);
    if (isNaN(num)) return ColorStyles.Muted;
    fee = num;
  }

  if (isNaN(fee)) return ColorStyles.Muted;
  if (fee == 0) return ColorStyles.Success;
  if (fee <= 20) return ColorStyles.Warning;
  return ColorStyles.Error;
};

type ClassFilter = (cls?: PEClass) => boolean;
/** Type of filter on class list; null if no filter. */
type SetClassFilter = Dispatch<SetStateAction<ClassFilter | null>>;

/**
 * Textbox for typing in the name or number of the class to search. Maintains
 * the {@link ClassFilter} that searches for a class name/number.
 */
function ClassInput(props: {
  /** All classes in the class table. */
  classes: PEClass[];
  /** Callback for updating the class filter. */
  setInputFilter: SetClassFilter;
}) {
  const { classes, setInputFilter } = props;
  const { state } = useHydrantContext();

  const [classInput, setClassInput] = useState("");

  const searchResults = useRef<
    {
      number: string;
      name: string;
      class: PEClass;
    }[]
  >(undefined);

  const processedRows = useMemo(
    () =>
      classes.map((cls) => ({
        number: cls.rawClass.number,
        name: simplifyString(cls.rawClass.name),
        class: cls,
      })),
    [classes],
  );

  const onClassInputChange = (input: string) => {
    if (input) {
      const simplifyInput = simplifyString(input);
      searchResults.current = processedRows.filter(
        (row) =>
          classNumberMatch(input, row.number) ||
          row.name.includes(simplifyInput),
      );
      const index = new Set(searchResults.current.map((row) => row.number));
      setInputFilter(
        () => (cls?: PEClass) => index.has(cls?.rawClass.number ?? ""),
      );
    } else {
      setInputFilter(null);
    }
    setClassInput(input);
  };

  const onEnter = () => {
    const { number, class: cls } = searchResults.current?.[0] ?? {};
    if (
      searchResults.current?.length === 1 ||
      (number && classNumberMatch(number, classInput, true))
    ) {
      state.toggleActivity(cls);
      onClassInputChange("");
    } else if (state.peClasses.has(classInput)) {
      const clsCheck = state.peClasses.get(classInput);
      state.toggleActivity(clsCheck);
    }
  };

  return (
    <ClassSearchInput
      value={classInput}
      onChange={onClassInputChange}
      onSubmit={onEnter}
      placeholder="Class number or name"
    />
  );
}

const StarCellRenderer = (props: CustomCellRendererProps<PEClass, boolean>) => {
  const { data, api, node } = props;
  if (!data) return null;

  return (
    <StarButton
      cls={data}
      onStarToggle={() => {
        api.refreshCells({
          rowNodes: [node],
          columns: ["starred"],
        });
      }}
    />
  );
};

const filtersNonFlags = {
  fits: (state, cls) => state.fitsSchedule(cls),
  starred: (state, cls) => state.isPEClassStarred(cls),
  latest: (state, cls) => cls.rawClass.quarter === state.latestQuarter,
} satisfies Record<string, (state: State, cls: PEClass) => boolean>;

type Filter = keyof PEFlags | keyof typeof filtersNonFlags;
type FilterGroup = [Filter, string, ReactNode?][];

/**
 * List of all class flags.
 */
const CLASS_FLAGS: FilterGroup = [
  ["starred", "Starred", <LuStar fill="currentColor" key="starred" />],
  ["latest", "Latest quarter"],
  ["nofee", "No fee"],
  ["nopreq", "No prereq"],
  ["fits", "Fits schedule"],
  ...PE_ICON_FLAGS.map(({ flag, label, icon: Icon }): FilterGroup[number] => [
    flag,
    label,
    <Icon key={flag} />,
  ]),
];

function isFilterNonFlagKey(key: string): key is keyof typeof filtersNonFlags {
  return key in filtersNonFlags;
}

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

    // default to latest quarter
    result.set("latest", true);

    return result;
  });

  useEffect(() => {
    // careful! we have to wrap it with a () => because otherwise React will
    // think it's an updater function instead of the actual function.
    setFlagsFilter(() => (cls?: PEClass) => {
      if (!cls) return false;
      for (const [flag, value] of flags) {
        if (!value) continue;
        const passes = isFilterNonFlagKey(flag)
          ? filtersNonFlags[flag](state, cls)
          : cls.flags[flag];
        if (!passes) return false;
      }
      return true;
    });
  }, [state, flags, setFlagsFilter]);

  // this callback needs to get called when the set of classes change, because
  // the filter has to change as well
  useEffect(() => {
    state.setFitsScheduleCallback(() => {
      if (flags.get("fits")) {
        updateFilter();
      }
    });
  }, [state, flags, updateFilter]);

  const onChange = (flag: Filter, value: boolean) => {
    const newFlags = new Map(flags);
    newFlags.set(flag, value);
    setFlags(newFlags);
  };

  const renderGroup = (group: FilterGroup) => {
    return (
      <ButtonGroup attached wrap="wrap">
        {group.map(([flag, label, image]) => {
          const checked = flags.get(flag);

          if (
            flag === "starred" &&
            state.getStarredPEClasses().length === 0 &&
            !checked
          ) {
            return null;
          }

          if (flag === "latest" && !state.hasMultiplePEQuarters) {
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
      <Flex align="center">{renderGroup(CLASS_FLAGS)}</Flex>
    </Flex>
  );
}

const StarButton = ({
  cls,
  onStarToggle,
}: {
  cls: PEClass;
  onStarToggle?: () => void;
}) => {
  const { state } = useHydrantContext();
  const isStarred = state.isPEClassStarred(cls);

  return (
    <Button
      onClick={(e) => {
        e.stopPropagation();
        state.toggleStarPEClass(cls);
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

/** Class name preceded by icons */
const NameCellRenderer = (props: CustomCellRendererProps<PEClass, string>) => {
  const { data } = props;
  if (!data) return null;

  return (
    <span className={styles["pe-name-cell"]}>
      <PEFlagIcons cls={data} />
      <span className={styles.truncate}>{data.rawClass.name}</span>
    </span>
  );
};

/** The table of all classes, along with searching and filtering with flags. */
export function PEClassTable() {
  const { state } = useHydrantContext();
  const { peClasses, hasMultiplePEQuarters } = state;

  const gridRef = useRef<AgGridReact<PEClass>>(null);
  // hide size and quarter suffix on small screens (eg phone)
  const narrow =
    useBreakpointValue({ base: true, sm: false }, { ssr: false }) ?? false;

  const columnDefs = useMemo(() => {
    const starred: ColDef<PEClass, boolean> = {
      colId: "starred",
      headerName: "Starred",
      headerClass: styles["visually-hidden-header"],
      valueGetter: (params) =>
        params.data ? state.isPEClassStarred(params.data) : false,
      width: 49,
      maxWidth: 49,
      cellRenderer: StarCellRenderer,
      sortable: false,
      cellStyle: { padding: 0 },
    };
    const number: ColDef<PEClass, string> = {
      colId: "number",
      headerName: "Class",
      valueGetter: (params) => params.data?.rawClass.number ?? "",
      comparator: classSort,
      initialSort: INITIAL_SORT,
      width: narrow ? 105 : 150,
      maxWidth: narrow ? 105 : 150,
      cellClass: [styles["underline-on-hover"], styles.data],
      valueFormatter: (params) =>
        narrow || !hasMultiplePEQuarters || !params.data
          ? (params.value ?? "")
          : `${params.value ?? ""} (Q${params.data.rawClass.quarter.toString()})`,
      ...sortProps,
    };
    const classSize: ColDef<PEClass, number> = {
      colId: "classSize",
      headerName: "Size",
      valueGetter: (params) => params.data?.rawClass.classSize,
      cellDataType: "number",
      width: 85,
      maxWidth: 85,
      hide: narrow,
      cellClass: styles.data,
      ...sortProps,
    };
    const fee: ColDef<PEClass, number> = {
      field: "fee",
      headerName: "Fee",
      width: 90,
      maxWidth: 90,
      cellDataType: "number",
      cellClass: (params) => [getFeeColor(params.value), styles.data],
      valueFormatter: (params) =>
        params.value == null ? "" : `$${params.value.toFixed(2)}`,
      ...sortProps,
    };
    const name: ColDef<PEClass, string> = {
      field: "name",
      headerName: "Name",
      sortable: false,
      flex: 1,
      cellRenderer: NameCellRenderer,
    };
    return [starred, number, classSize, fee, name];
  }, [state, narrow, hasMultiplePEQuarters]);

  const defaultColDef: ColDef<PEClass> = useMemo(() => {
    return {
      resizable: false,
    };
  }, []);

  const rowData = useMemo(() => Array.from(peClasses.values()), [peClasses]);

  const [inputFilter, setInputFilter] = useState<ClassFilter | null>(null);
  const [flagsFilter, setFlagsFilter] = useState<ClassFilter | null>(null);

  const doesExternalFilterPass = useMemo(() => {
    return (node: IRowNode<PEClass>) => {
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
        updateFilter={() => gridRef.current?.api?.onFilterChanged()}
      />
      <Box
        h={{ base: "clamp(320px, 50svh, 640px)", lg: "auto" }}
        flex={{ lg: 1 }}
        minH={{ lg: "320px" }}
        w="full"
        overflow="auto"
      >
        <AgGridReact<PEClass>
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
