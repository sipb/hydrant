import { useState } from "react";

import {
  Flex,
  Heading,
  Link,
  Text,
  Button,
  Span,
  Textarea,
  VisuallyHidden,
} from "@chakra-ui/react";
import { Field } from "./ui/field";
import { Tooltip } from "./ui/tooltip";

import { LuExternalLink, LuBadgePlus, LuStar } from "react-icons/lu";

import { decode } from "html-entities";

import type { Activity } from "../lib/activity";
import { CustomActivity } from "../lib/activity";
import type { Flags } from "../lib/class";
import { Class } from "../lib/class";
import { useHydrantContext } from "../lib/hydrant";
import { PEClass } from "../lib/pe";
import { linkClasses } from "../lib/utils";
import { ClassButtons, CustomActivityButtons } from "./ActivityButtons";
import { ClassTypeSpan, PEFlagIcons } from "./Flags";

/** Header for class description; contains flags and units. */
function ClassTypes(props: { cls: Class }) {
  const { cls } = props;
  const { state } = useHydrantContext();
  const { flags, totalUnits, units } = cls;

  /**
   * Wrap a group of flags in ClassTypeSpans.
   *
   * @param arr - Arrays with [flag name, alt text].
   */
  const makeFlags = (arr: [keyof Flags, string][]) =>
    arr
      .filter(([flag]) => flags[flag])
      .map(([flag, title]) => (
        <ClassTypeSpan key={flag} flag={flag} title={title} />
      ));

  const currentYear = parseInt(state.term.fullRealYear);
  const nextAcademicYearStart =
    state.term.semester === "f" ? currentYear + 1 : currentYear;
  const nextAcademicYearEnd = nextAcademicYearStart + 1;

  const types1 = makeFlags([
    [
      "nonext",
      `Not offered ${nextAcademicYearStart.toString()}-${nextAcademicYearEnd.toString()}`,
    ],
    ["under", "Undergrad"],
    ["grad", "Graduate"],
  ]);

  const seasons = makeFlags([
    ["fall", "Fall"],
    ["iap", "IAP"],
    ["spring", "Spring"],
    ["summer", "Summer"],
  ])
    .flatMap((tag) => [tag, ", "])
    .slice(0, -1);

  const types2 = makeFlags([
    ["repeat", "Can be repeated for credit"],
    ["bio", "Biology"],
    ["calc1", "Calculus 1"],
    ["calc2", "Calculus 2"],
    ["chem", "Chemistry"],
    ["lab", "Institute LAB"],
    ["partLab", "Partial LAB"],
    ["phys1", "Physics 1"],
    ["phys2", "Physics 2"],
    ["rest", "REST"],
    ["hassH", "HASS-H"],
    ["hassA", "HASS-A"],
    ["hassS", "HASS-S"],
    ["hassE", "HASS-E"],
    ["cih", "CI-H"],
    ["cihw", "CI-HW"],
  ]);

  const halfType =
    flags.half === 1
      ? "; first half of term"
      : flags.half === 2
        ? "; second half of term"
        : "";

  const unitsDescription = cls.isVariableUnits
    ? "Units arranged"
    : `${totalUnits.toString()} units: ${units.join("-")}`;

  return (
    <Flex columnGap={4} rowGap={1} align="center" wrap="wrap">
      <Flex align="center" wrap="wrap">
        {types1}
        <Flex mx={1} align="center">
          ({seasons})
        </Flex>
        <Flex gap={1}>{types2}</Flex>
        {halfType}
      </Flex>
      <Text>{unitsDescription}</Text>
      {flags.final ? <Text>Has final</Text> : null}
    </Flex>
  );
}

/** Header for PE class description; contains class size, points, and flags. */
function PEClassTypes(props: { cls: PEClass }) {
  const { cls } = props;
  const { classSize, points } = cls.rawClass;

  return (
    <Flex columnGap={4} rowGap={1} align="center" wrap="wrap">
      <Text>Class size: {classSize}</Text>
      <Text>Awards {points} PE points</Text>
      <PEFlagIcons cls={cls} focusable />
    </Flex>
  );
}

/** List of related classes, appears after flags and before description. */
function ClassRelated(props: { cls: Class }) {
  const { cls } = props;
  const { state } = useHydrantContext();
  const { prereq, same, meets } = cls.related;

  return (
    <>
      <Text>
        Prereq:{" "}
        <Span fontWeight={prereq.toLowerCase() === "none" ? "bold" : "normal"}>
          {linkClasses(state, prereq)}
        </Span>
      </Text>
      {same !== "" && <Text>Same class as: {linkClasses(state, same)}</Text>}
      {meets !== "" && <Text> Meets with: {linkClasses(state, meets)} </Text>}
    </>
  );
}

const CIM_URL =
  "https://registrar.mit.edu/registration-academics/academic-requirements/communication-requirement/ci-m-subjects/subject";

/** List of programs for which this class is a CI-M. */
function ClassCIM(props: { cls: Class }) {
  const { cls } = props;
  const { cim } = cls;

  if (cim.length > 0) {
    return (
      <Text>
        CI-M for: {cim.join("; ")} (
        <Link href={CIM_URL} target="_blank" rel="noreferrer">
          see CI-M list
        </Link>
        )
      </Text>
    );
  } else {
    return null;
  }
}

/** Class evaluation info. */
function ClassEval(props: { cls: Class }) {
  const { cls } = props;
  const { rating, hours, people } = cls.evals;

  return (
    <Flex columnGap={4} rowGap={0.5} wrap="wrap">
      <Text>
        Rating: <Span textStyle="data">{rating}</Span>
      </Text>
      <Text>
        Hours: <Span textStyle="data">{hours}</Span>
      </Text>
      <Text>
        Avg # of students: <Span textStyle="data">{people}</Span>
      </Text>
    </Flex>
  );
}

function quarterInfoTranslate(month: number, day: number): string {
  const monthDay = Temporal.PlainMonthDay.from({ month, day });
  return monthDay.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    calendar: "iso8601",
  });
}

function ClassQuarterInfo(props: { cls: Class }) {
  const { cls } = props;

  const quarterInfo = cls.rawClass.quarterInfo;

  if (!quarterInfo) {
    return null;
  }

  const { start, end } = quarterInfo;

  return (
    <Text>
      {start ? `Begins ${quarterInfoTranslate(...start)}. ` : ""}
      {end ? `Ends ${quarterInfoTranslate(...end)}. ` : ""}
    </Text>
  );
}

/** Class description, person in-charge, and any URLs afterward. */
function ClassBody(props: { cls: Class }) {
  const { cls } = props;
  const { state } = useHydrantContext();
  const { description, inCharge, extraUrls } = cls.description;

  return (
    <Flex direction="column" gap={2}>
      <Text lang="en" style={{ hyphens: "auto", whiteSpace: "pre-wrap" }}>
        {linkClasses(state, decode(description))}
      </Text>
      {inCharge !== "" && (
        <Text fontStyle="italic">In-charge: {inCharge}.</Text>
      )}
      {extraUrls.length > 0 && (
        <Flex columnGap={4} rowGap={1} wrap="wrap">
          {extraUrls.map(({ label, url }) => (
            <Link
              key={label}
              href={url}
              target="_blank"
              display="inline-block"
              flexGrow={1}
            >
              {label} <LuExternalLink style={{ display: "inline" }} />
            </Link>
          ))}
        </Flex>
      )}
    </Flex>
  );
}

/** Notes for an activity, kept across terms. */
function ActivityNotes(props: { activity: Activity }) {
  return <ActivityNotesField key={props.activity.id} {...props} />;
}

function ActivityNotesField(props: { activity: Activity }) {
  const { activity } = props;
  const { state } = useHydrantContext();
  const [note, setNote] = useState(() => state.getNote(activity));

  return (
    <Field label="Notes">
      <Textarea
        aria-label={`Notes for ${activity.name}`}
        value={note}
        placeholder="e.g. why you picked this section, who recommended it"
        rows={3}
        onChange={(e) => {
          setNote(e.target.value);
          state.setNote(activity, e.target.value);
        }}
      />
    </Field>
  );
}

/** Full class description, from title to URLs at the end. */
function ClassDescription(props: { cls: Class }) {
  const { cls } = props;
  const { state } = useHydrantContext();
  const isStarred = state.isClassStarred(cls);

  return (
    <Flex direction="column" gap={4}>
      <Flex align="center" gap={2}>
        <Heading size="md" flex="1">
          <Flex align="center" gap={1} h="100%">
            <Span>
              <Span textStyle="data">{cls.number}</Span>: {cls.name}
            </Span>
            {cls.new && (
              <Tooltip content="New class!">
                <Span display="inline-flex" color="hydrant.fg">
                  <LuBadgePlus />
                </Span>
              </Tooltip>
            )}
          </Flex>
        </Heading>
        <Button
          variant="ghost"
          size="sm"
          aria-label={isStarred ? "Unstar class" : "Star class"}
          onClick={() => {
            state.toggleStarClass(cls);
          }}
        >
          <LuStar fill={isStarred ? "currentColor" : "none"} />
        </Button>
      </Flex>
      <Flex direction="column" gap={0.5}>
        <ClassTypes cls={cls} />
        <ClassRelated cls={cls} />
        <ClassCIM cls={cls} />
        <ClassEval cls={cls} />
        <ClassQuarterInfo cls={cls} />
      </Flex>
      <ClassButtons cls={cls} />
      <ClassBody cls={cls} />
      <ActivityNotes activity={cls} />
    </Flex>
  );
}

/** Full custom activity description, from title to timeslots. */
function CustomActivityDescription(props: { activity: CustomActivity }) {
  const { activity } = props;
  const { state } = useHydrantContext();

  return (
    <Flex direction="column" gap={4}>
      <CustomActivityButtons activity={activity} />
      <Flex direction="column" gap={2}>
        {activity.timeslots.map((t) => (
          <Flex key={t.toString()} align="center" gap={2}>
            <Button
              size="sm"
              aria-label={`Remove ${t.toString()}`}
              onClick={() => {
                state.removeTimeslot(activity, t);
              }}
            >
              Remove
            </Button>
            <Text>{t.toString()}</Text>
          </Flex>
        ))}
      </Flex>
      <ActivityNotes activity={activity} />
    </Flex>
  );
}

const fmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

/** Full PE&W class description, from title to URLs at the end. */
function PEClassDescription(props: { cls: PEClass }) {
  const { cls } = props;
  const { state } = useHydrantContext();
  const isStarred = state.isPEClassStarred(cls);
  const { fee, startDate, endDate } = cls;
  const { number, name, prereqs, equipment, quarter } = cls.rawClass;
  const { description } = cls.description;

  const start = fmt.format(startDate);
  const end = fmt.format(endDate);

  const urls = [
    {
      label: "PE&W registration",
      url: "https://physicaleducationandwellness.mit.edu/registration-information/registration/",
    },
    {
      label: "Waitlist info",
      url: "https://physicaleducationandwellness.mit.edu/registration-information/registration/waitlist/",
    },
    {
      label: "Student history",
      url: "https://physicaleducationandwellness.mit.edu/my-gir/student-course-history/",
    },
    {
      label: "PE&W FAQs",
      url: "https://physicaleducationandwellness.mit.edu/faqs/",
    },
  ];

  return (
    <Flex direction="column" gap={4}>
      <Flex align="center" gap={2}>
        <Heading size="md" flex="1">
          <Span textStyle="data">{number}</Span>: {name}
          {state.hasMultiplePEQuarters
            ? ` (Quarter ${quarter.toString()})`
            : ""}
        </Heading>
        <Button
          variant="ghost"
          size="sm"
          aria-label={isStarred ? "Unstar class" : "Star class"}
          onClick={() => {
            state.toggleStarPEClass(cls);
          }}
        >
          <LuStar fill={isStarred ? "currentColor" : "none"} />
        </Button>
      </Flex>
      <Flex direction="column" gap={0.5}>
        <PEClassTypes cls={cls} />
        {fee ? <Text>${fee.toFixed(2)} enrollment fee</Text> : null}
        <Text>
          {state.isPEClassShort(cls) && (
            <Span fontWeight="semibold">Doesn't run the full quarter: </Span>
          )}
          <Span>
            Begins {start}, ends {end}.
          </Span>
        </Text>
        {quarter === 5 && (
          <Text color="fg.warning">
            All IAP courses are 60 minutes long and start at the time posted
            (unless otherwise specified).
          </Text>
        )}
        <Text color="fg.warning">
          Schedule subject to change once online registration opens.
        </Text>
      </Flex>
      <ClassButtons cls={cls} />
      <Flex direction="column" gap={2}>
        <Text lang="en" style={{ hyphens: "auto", whiteSpace: "pre-wrap" }}>
          {description}
        </Text>
        <Text>
          <Span fontWeight="medium">Prereq:</Span>{" "}
          <Span
            fontWeight={prereqs.toLowerCase() === "none" ? "bold" : "normal"}
          >
            {prereqs}
          </Span>
        </Text>
        <Text>
          <Span fontWeight="medium">Equipment:</Span>{" "}
          <Span
            fontWeight={equipment.toLowerCase() === "none" ? "bold" : "normal"}
          >
            {equipment}
          </Span>
        </Text>
      </Flex>
      <Flex columnGap={4} rowGap={1} wrap="wrap">
        {urls.map(({ label, url }) => (
          <Link
            key={label}
            href={url}
            target="_blank"
            display="inline-block"
            flexGrow={1}
          >
            {label} <LuExternalLink style={{ display: "inline" }} />
          </Link>
        ))}
      </Flex>
      <ActivityNotes activity={cls} />
    </Flex>
  );
}

/** Activity description, whether class, PE class, or custom activity.
 *  Announced to screen readers when the viewed activity changes.
 */
export function ActivityDescription() {
  const { hydrantState } = useHydrantContext();
  const { viewedActivity: activity } = hydrantState;

  return (
    <>
      <VisuallyHidden aria-live="polite">
        {activity &&
          (activity instanceof CustomActivity
            ? `Showing details for ${activity.name}`
            : `Showing details for ${activity.shortName}: ${activity.name}`)}
      </VisuallyHidden>
      <ActivityDetails activity={activity} />
    </>
  );
}

function ActivityDetails({ activity }: { activity: Activity | undefined }) {
  if (!activity) {
    return null;
  }
  if (activity instanceof Class) {
    return <ClassDescription cls={activity} />;
  }
  if (activity instanceof PEClass) {
    return <PEClassDescription cls={activity} />;
  }
  if (activity instanceof CustomActivity) {
    return <CustomActivityDescription activity={activity} />;
  }

  activity satisfies never;
  return null;
}
