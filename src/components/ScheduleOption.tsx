import { useState } from "react";

import { IconButton, Flex, CloseButton } from "@chakra-ui/react";
import { Alert } from "./ui/alert";

import { LuArrowLeft, LuArrowRight } from "react-icons/lu";

import { useHydrantContext } from "../lib/hydrant";

export function ScheduleOption() {
  const [tooManyOptions, setTooManyOptions] = useState(true);
  const { state, hydrantState } = useHydrantContext();
  const { selectedOption, totalOptions } = hydrantState;

  if (totalOptions <= 1) return null;

  return (
    <Flex direction="column" align="end" gap={2}>
      <Flex gap={2} alignItems="center">
        <IconButton
          onClick={() => {
            state.selectOption(
              (selectedOption - 1 + totalOptions) % totalOptions,
            );
          }}
          size="sm"
          variant="ghost"
          aria-label="Previous schedule"
        >
          <LuArrowLeft />
        </IconButton>
        {selectedOption + 1} of {totalOptions}
        <IconButton
          onClick={() => {
            state.selectOption(selectedOption + 1);
          }}
          size="sm"
          variant="ghost"
          aria-label="Next schedule"
        >
          <LuArrowRight />
        </IconButton>
      </Flex>
      {tooManyOptions && totalOptions > 15 && (
        <Flex align="center" gap={1} px={2} py={1}>
          <Alert
            size="sm"
            title='Too many options? Use the "Edit sections" button above the class description.'
            colorPalette="gray"
            endElement={
              <CloseButton
                size="2xs"
                my={-2}
                alignSelf="center"
                aria-label="Dismiss tip"
                onClick={() => {
                  setTooManyOptions(false);
                }}
              />
            }
          />
        </Flex>
      )}
    </Flex>
  );
}
