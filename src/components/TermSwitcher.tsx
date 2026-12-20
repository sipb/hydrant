import { useNavigate } from "react-router";

import { createListCollection, Portal, Select } from "@chakra-ui/react";

import { Term, toTermSearch, getUrlNames } from "../lib/dates";
import { useHydrantContext } from "../lib/hydrant";

export function TermSwitcher() {
  const { state } = useHydrantContext();
  const navigate = useNavigate();

  const urlOptions = createListCollection({
    items: getUrlNames(state.latestUrlName).map((urlName) => {
      const { niceName } = new Term({ urlName });
      return {
        label: niceName,
        value: urlName,
      };
    }),
  });

  return (
    <Select.Root
      collection={urlOptions}
      value={[state.term.urlName]}
      onValueChange={(e) => {
        void navigate({
          search: toTermSearch(e.value[0], state.latestUrlName),
        });
      }}
      size="sm"
      w="9rem"
    >
      <Select.HiddenSelect />
      <Select.Label hidden>Select semester</Select.Label>
      <Select.Control>
        <Select.Trigger>
          <Select.ValueText />
        </Select.Trigger>
        <Select.IndicatorGroup>
          <Select.Indicator />
        </Select.IndicatorGroup>
      </Select.Control>
      <Portal>
        <Select.Positioner>
          <Select.Content>
            {urlOptions.items.map((semester) => {
              return (
                <Select.Item item={semester} key={semester.value}>
                  {semester.label}
                  <Select.ItemIndicator />
                </Select.Item>
              );
            })}
          </Select.Content>
        </Select.Positioner>
      </Portal>
    </Select.Root>
  );
}
