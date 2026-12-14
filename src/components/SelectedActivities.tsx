import type { CSSProperties } from "react";

import type { ButtonProps } from "@chakra-ui/react";
import { Flex, Text, Button, ButtonGroup } from "@chakra-ui/react";

import { LuPlus } from "react-icons/lu";

import type { Activity } from "../lib/activity";
import { Class } from "../lib/class";
import { textColor } from "../lib/colors";
import { useHydrantContext } from "../lib/hydrant";

export function ColorButton(props: ButtonProps & { color: string }) {
  const { children, color, style, ...otherProps } = props;

  const colorVars: CSSProperties & Record<`--${string}`, string> = {
    "--btn-bg": color,
    "--btn-fg": textColor(color),
  };

  return (
    <Button
      variant="plain"
      style={{ ...colorVars, ...style }}
      backgroundColor="var(--btn-bg)"
      _hover={{
        backgroundColor:
          "color-mix(in oklab, var(--btn-bg) 92%, var(--btn-fg))",
      }}
      _active={{
        backgroundColor:
          "color-mix(in oklab, var(--btn-bg) 85%, var(--btn-fg)) !important",
      }}
      borderColor="var(--btn-bg)"
      color="var(--btn-fg)"
      {...otherProps}
    >
      {children}
    </Button>
  );
}

/** big value and smaller label. */
function ScheduleStat(props: { value: string; label: string }) {
  const { value, label } = props;
  return (
    <Flex align="baseline" gap={1.5}>
      <Text textStyle="data" fontSize="lg" fontWeight="semibold">
        {value}
      </Text>
      <Text fontSize="sm" color="fg.muted">
        {label}
      </Text>
    </Flex>
  );
}

/** A button representing a single, selected activity. */
function ActivityButton(props: { activity: Activity }) {
  const { activity } = props;
  const { state } = useHydrantContext();
  const color = activity.backgroundColor;

  return (
    <ColorButton
      color={color}
      onClick={() => {
        state.setViewedActivity(activity);
      }}
      onDoubleClick={() => {
        state.removeActivity(activity);
      }}
    >
      <Text textStyle="md">{activity.buttonName}</Text>
    </ColorButton>
  );
}

/** List of selected activities; one button for each activity. */
export function SelectedActivities() {
  const { state, hydrantState } = useHydrantContext();
  const { selectedActivities, units, hours, warnings } = hydrantState;

  return (
    <Flex direction="column" gap={2}>
      <Flex gap={8} justify="center">
        <ScheduleStat value={units.toString()} label="units" />
        <ScheduleStat value={hours.toFixed(1)} label="hours" />
        <ScheduleStat
          value={state.finalsCount.toString()}
          label={`final${state.finalsCount == 1 ? "" : "s"}`}
        />
      </Flex>
      <ButtonGroup gap={0} wrap="wrap">
        {selectedActivities.map((activity) => (
          <ActivityButton
            key={activity instanceof Class ? activity.number : activity.id}
            activity={activity}
          />
        ))}
        <Button
          onClick={() => {
            state.addActivity();
          }}
        >
          <LuPlus />
          Activity
        </Button>
      </ButtonGroup>
      {warnings.map((warning) => (
        <Flex key={warning} justify="center">
          <Text
            fontSize="sm"
            color={{ _light: "orange.700", _dark: "fg.warning" }}
            textAlign="center"
          >
            {warning}
          </Text>
        </Flex>
      ))}
    </Flex>
  );
}
