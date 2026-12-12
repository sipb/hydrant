import { useState } from "react";

import { Tabs } from "@chakra-ui/react";

import type { IconType } from "react-icons/lib";
import { LuGraduationCap, LuDumbbell } from "react-icons/lu";

import { useHydrantContext } from "../lib/hydrant";
import { ClassType } from "../lib/schema";
import { ClassTable } from "./ClassTable";
import { PEClassTable } from "./PEClassTable";

type ClassTypeComponent = Record<ClassType, [IconType, React.ComponentType]>;

const CLASS_TYPE_COMPONENTS: ClassTypeComponent = {
  [ClassType.ACADEMIC]: [LuGraduationCap, ClassTable],
  [ClassType.PEW]: [LuDumbbell, PEClassTable],
};

export const ClassTypesSwitcher = () => {
  const { state } = useHydrantContext();
  const [currentTab, setCurrentTab] = useState<string>(ClassType.ACADEMIC);

  const tabs: Partial<ClassTypeComponent> = {
    ...(state.classes.size > 0
      ? { [ClassType.ACADEMIC]: CLASS_TYPE_COMPONENTS[ClassType.ACADEMIC] }
      : {}),
    ...(state.peClasses.size > 0
      ? { [ClassType.PEW]: CLASS_TYPE_COMPONENTS[ClassType.PEW] }
      : {}),
  };

  if (Object.keys(tabs).length > 1)
    return (
      <Tabs.Root
        fitted
        size="sm"
        variant="line"
        value={currentTab}
        onValueChange={(e) => {
          setCurrentTab(e.value);
        }}
        display="grid"
        gridTemplateRows={{ lg: "auto 1fr" }}
        flex={{ lg: 1 }}
      >
        <Tabs.List>
          {Object.entries(tabs).map(([key, [Icon]]) => (
            <Tabs.Trigger value={key} key={key}>
              <Icon />
              {key}
            </Tabs.Trigger>
          ))}
          <Tabs.Indicator />
        </Tabs.List>
        {Object.entries(tabs).map(([key, [_i, Component]]) => (
          <Tabs.Content
            value={key}
            key={key}
            gridArea="2 / 1"
            hidden={false}
            display="flex"
            flexDirection="column"
            _closed={{ visibility: "hidden" }}
          >
            <Component />
          </Tabs.Content>
        ))}
      </Tabs.Root>
    );

  return Object.entries(tabs).map(([key, [_i, Component]]) => (
    <Component key={key} />
  ));
};
