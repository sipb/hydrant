import type { ImageProps } from "@chakra-ui/react";
import { Flex, Image, Span, VisuallyHidden } from "@chakra-ui/react";
import { useColorModeValue } from "./ui/color-mode";
import { Tooltip } from "./ui/tooltip";

import type { IconType } from "react-icons";
import { LuCalendarRange } from "react-icons/lu";

import type { Flags } from "../lib/class";
import { DARK_IMAGES, PE_ICON_FLAGS, getFlagImg } from "../lib/flags";
import { useHydrantContext } from "../lib/hydrant";
import type { PEClass } from "../lib/pe";

/** Image for an academic flag, inverted in dark mode where needed. */
export function FlagImage(props: { flag: keyof Flags } & ImageProps) {
  const { flag, ...rest } = props;
  const filter = useColorModeValue(
    "",
    DARK_IMAGES.includes(flag) ? "invert()" : "",
  );

  return <Image src={getFlagImg(flag)} filter={filter} {...rest} />;
}

/** A small image with tooltip indicating a flag. */
export function ClassTypeSpan(props: { flag: keyof Flags; title: string }) {
  const { flag, title } = props;

  return (
    <Tooltip content={title}>
      <FlagImage
        flag={flag}
        alt={title}
        boxSize="1em"
        display="inline-block"
        tabIndex={0}
      />
    </Tooltip>
  );
}

/** Icon with tooltip */
function FlagIcon(props: {
  label: string;
  icon: IconType;
  focusable?: boolean;
}) {
  const { label, icon: Icon, focusable } = props;

  return (
    <Tooltip content={label}>
      <Span display="inline-flex" tabIndex={focusable ? 0 : undefined}>
        <Icon aria-hidden="true" />
        <VisuallyHidden>{label}</VisuallyHidden>
      </Span>
    </Tooltip>
  );
}

/**
 * Icons for a PE class's flags, plus one if it only meets on specific dates
 */
export function PEFlagIcons(props: { cls: PEClass; focusable?: boolean }) {
  const { cls, focusable } = props;
  const { state } = useHydrantContext();

  const flags = PE_ICON_FLAGS.filter(({ flag }) => cls.flags[flag]);
  const isShort = state.isPEClassShort(cls);
  if (!flags.length && !isShort) return null;

  return (
    <Flex align="center" gap={1.5}>
      {flags.map(({ flag, description, icon }) => (
        <FlagIcon
          key={flag}
          label={description}
          icon={icon}
          focusable={focusable}
        />
      ))}
      {isShort && (
        <FlagIcon
          label="Meets on specific dates only"
          icon={LuCalendarRange}
          focusable={focusable}
        />
      )}
    </Flex>
  );
}
