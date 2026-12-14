import { useState } from "react";
import { Link as RouterLink } from "react-router";

import { Button, ButtonGroup, Image, Link, Text } from "@chakra-ui/react";
import { Tooltip } from "./ui/tooltip";

import {
  LuMessagesSquare,
  LuClipboardCopy,
  LuCalendarArrowDown,
} from "react-icons/lu";

import { Class } from "../lib/class";
import { useICSExport } from "../lib/gapi";
import { useHydrantContext } from "../lib/hydrant";

import sipbLogo from "../assets/simple-fuzzball.png";

export function ExportCalendar() {
  const [isExporting, setIsExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  // TODO: fix gcal export
  const onICSExport = useICSExport(
    () => {
      setIsExporting(false);
    },
    () => {
      setIsExporting(false);
      setExportFailed(true);
    },
  );

  return (
    <>
      <Tooltip content="Currently, only manually exporting to an .ics file is supported.">
        <Button
          variant="solid"
          size="sm"
          loading={isExporting}
          loadingText="Exporting..."
          onClick={() => {
            setIsExporting(true);
            setExportFailed(false);
            onICSExport();
          }}
        >
          <LuCalendarArrowDown />
          Export calendar
        </Button>
      </Tooltip>
      {exportFailed && (
        <Text
          role="alert"
          fontSize="sm"
          color={{ _light: "red.700", _dark: "fg.error" }}
          alignSelf="center"
        >
          Couldn't create the .ics file. Try again, or contact
          sipb-hydrant@mit.edu if it keeps failing.
        </Text>
      )}
    </>
  );
}

/** A link to SIPB Matrix's class group chat importer UI */
export function MatrixLink() {
  const {
    state: { selectedActivities },
  } = useHydrantContext();

  /** reference: https://github.com/gabrc52/class_group_chats/tree/main/src/routes/import */
  const matrixLink = `https://matrix.mit.edu/classes/import?via=Hydrant${selectedActivities
    .filter((activity) => activity instanceof Class)
    .map((cls) => `&class=${cls.number}`)
    .join("")}`;

  return (
    <Tooltip content="You will be able to choose which chats to join, if any.">
      <Button size="sm" variant="outline" fontWeight="semibold" asChild>
        <RouterLink to={matrixLink} target="_blank" rel="noreferrer">
          <LuMessagesSquare />
          Join Matrix group chats
        </RouterLink>
      </Button>
    </Tooltip>
  );
}

/** A link to WebSIS pre-reg, pre-filled with the selected classes. */
export function PreregLink() {
  const {
    state: { selectedActivities },
  } = useHydrantContext();

  const preregLink = `https://student.mit.edu/cgi-bin/sfprwtrm.sh?${selectedActivities
    .filter((activity) => activity instanceof Class)
    .map((cls) => cls.number)
    .join(",")}`;

  return (
    <Tooltip content="This will import your current schedule into WebSIS.">
      <Button size="sm" variant="outline" fontWeight="semibold" asChild>
        <RouterLink to={preregLink} target="_blank" rel="noreferrer">
          <LuClipboardCopy />
          Pre-register classes
        </RouterLink>
      </Button>
    </Tooltip>
  );
}

export function ScheduleActions() {
  return (
    <ButtonGroup wrap="wrap" justifyContent="center" alignSelf="center" gap={2}>
      <ExportCalendar />
      <PreregLink />
      <MatrixLink />
    </ButtonGroup>
  );
}

export function SIPBLogo() {
  return (
    <Link variant="plain" fontSize="sm" fontWeight="500" asChild>
      <RouterLink to="https://sipb.mit.edu/" target="_blank" rel="noreferrer">
        by SIPB
        <Image src={sipbLogo} alt="" height="1lh" />
      </RouterLink>
    </Link>
  );
}
