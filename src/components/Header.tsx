import { useState, useRef } from "react";
import { useSearchParams } from "react-router";

import {
  Box,
  Card,
  IconButton,
  Flex,
  Image,
  Text,
  Button,
  createListCollection,
  Dialog,
  Select,
  Portal,
} from "@chakra-ui/react";
import type { ImageProps } from "@chakra-ui/react";

import { LuSettings, LuX } from "react-icons/lu";

import { keyframes } from "@emotion/react";

import { COLOR_SCHEME_PRESETS } from "../lib/colors";
import { useHydrantContext } from "../lib/hydrant";
import { MEASUREMENT_SYSTEM_PRESETS } from "../lib/measurement";
import type { Preferences } from "../lib/schema";
import { DEFAULT_PREFERENCES } from "../lib/schema";
import { SIPBLogo } from "./ButtonsLinks";

import hydraAnt from "../assets/hydraAnt.png";
import logoDark from "../assets/logo-dark.svg";
import logo from "../assets/logo.svg";

// Brief nudge when someone clicks outside the dialog, to hint that the click
// was ignored rather than just doing nothing. Skipped under reduced motion.
const shake = keyframes`
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-4px); }
  40%, 80% { transform: translateX(4px); }
`;

const colorSchemeCollection = createListCollection({
  items: [
    { label: "System Default", value: "" },
    ...COLOR_SCHEME_PRESETS.map(({ name }) => ({
      label: name,
      value: name,
    })),
  ],
});

const measurementSystemCollection = createListCollection({
  items: [
    { label: "System Default", value: "" },
    ...MEASUREMENT_SYSTEM_PRESETS.map(({ name }) => ({
      label: name,
      value: name,
    })),
  ],
});

export function PreferencesDialog() {
  const { state, hydrantState } = useHydrantContext();
  const { preferences: originalPreferences } = hydrantState;

  const [visible, setVisible] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const initialPreferencesRef = useRef(DEFAULT_PREFERENCES);
  const initialPreferences = initialPreferencesRef.current;

  const onOpen = () => {
    initialPreferencesRef.current = originalPreferences;
    setPreferences(originalPreferences);
    setVisible(true);
  };

  const previewPreferences = (newPreferences: Preferences) => {
    setPreferences(newPreferences);
    state.setPreferences(newPreferences, false);
  };

  const onCancel = () => {
    setPreferences(initialPreferences);
    state.setPreferences(initialPreferences);
    setVisible(false);
  };

  const onConfirm = () => {
    state.setPreferences(preferences);
    setVisible(false);
  };

  return (
    <Dialog.Root
      open={visible}
      closeOnInteractOutside={false}
      onInteractOutside={() => {
        // Clicking outside is easy to do by accident, so don't dismiss.
        // Give a quick nudge instead so it's clear the click was ignored.
        setShaking(true);
        window.setTimeout(() => {
          setShaking(false);
        }, 300);
      }}
      onOpenChange={(e) => {
        if (e.open) {
          onOpen();
        } else {
          onCancel();
        }
      }}
    >
      <Dialog.Trigger asChild>
        <IconButton size="sm" aria-label="Preferences" variant="outline">
          <LuSettings />
        </IconButton>
      </Dialog.Trigger>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            animation={
              shaking ? { _motionSafe: `${shake} 0.3s ease-in-out` } : "none"
            }
          >
            <Dialog.Header>
              <Dialog.Title>Preferences</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Flex gap={4}>
                <Select.Root
                  collection={colorSchemeCollection}
                  value={[preferences.colorScheme?.name ?? ""]}
                  onValueChange={(e) => {
                    if (e.value[0] === "") {
                      previewPreferences({
                        ...preferences,
                        colorScheme: null,
                      });
                      return;
                    }

                    const colorScheme = COLOR_SCHEME_PRESETS.find(
                      ({ name }) => name === e.value[0],
                    );
                    if (!colorScheme) return;
                    previewPreferences({ ...preferences, colorScheme });
                  }}
                >
                  <Select.HiddenSelect />
                  <Select.Label>Color scheme:</Select.Label>
                  <Select.Control>
                    <Select.Trigger>
                      <Select.ValueText />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                      <Select.Indicator />
                    </Select.IndicatorGroup>
                  </Select.Control>
                  <Select.Positioner>
                    <Select.Content>
                      {colorSchemeCollection.items.map((colorScheme) => (
                        <Select.Item item={colorScheme} key={colorScheme.value}>
                          {colorScheme.label}
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Positioner>
                </Select.Root>
                <Select.Root
                  collection={measurementSystemCollection}
                  value={[preferences.measurementSystem?.name ?? ""]}
                  onValueChange={(e) => {
                    if (e.value[0] === "") {
                      previewPreferences({
                        ...preferences,
                        measurementSystem: null,
                      });
                      return;
                    }

                    const measurementSystem = MEASUREMENT_SYSTEM_PRESETS.find(
                      ({ name }) => name === e.value[0],
                    );
                    if (!measurementSystem) return;
                    previewPreferences({ ...preferences, measurementSystem });
                  }}
                >
                  <Select.HiddenSelect />
                  <Select.Label>Measurement system:</Select.Label>
                  <Select.Control>
                    <Select.Trigger>
                      <Select.ValueText />
                    </Select.Trigger>
                    <Select.IndicatorGroup>
                      <Select.Indicator />
                    </Select.IndicatorGroup>
                  </Select.Control>
                  <Select.Positioner>
                    <Select.Content>
                      {measurementSystemCollection.items.map(
                        (measurementSystem) => (
                          <Select.Item
                            item={measurementSystem}
                            key={measurementSystem.value}
                          >
                            {measurementSystem.label}
                            <Select.ItemIndicator />
                          </Select.Item>
                        ),
                      )}
                    </Select.Content>
                  </Select.Positioner>
                </Select.Root>
              </Flex>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button>Cancel</Button>
              </Dialog.ActionTrigger>
              <Button onClick={onConfirm}>Save</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

/** logo in both light and dark mode, with css changing */
function Logo(props: Omit<ImageProps, "display" | "_dark">) {
  return (
    <>
      <Image
        src={logo}
        display="block"
        _dark={{ display: "none" }}
        {...props}
      />
      <Image
        src={logoDark}
        display="none"
        _dark={{ display: "block" }}
        {...props}
      />
    </>
  );
}

/** Header above the left column, with logo and semester selection. */
export function Header() {
  const { state } = useHydrantContext();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlNameOrig = searchParams.get("ti");
  const urlName = searchParams.get("t") ?? state.latestUrlName;

  const [show, setShow] = useState(urlNameOrig !== null);

  const onClose = () => {
    setSearchParams((searchParamsNew) => {
      searchParamsNew.delete("ti");
      return searchParamsNew;
    });
    setShow(false);
  };

  return (
    <Flex align="center" gap={3} wrap="wrap">
      <Image
        src={hydraAnt}
        alt="Hydrant ant logo"
        h="90px"
        // smaller on short windows
        _shortDesktop={{ h: "56px" }}
        pos="relative"
        top={-0.6}
        right={-1}
      />
      <Flex direction="column" gap={2}>
        <Box as="h1">
          <Logo
            alt="Hydrant"
            h="40px"
            _shortDesktop={{ h: "28px" }}
            pos="relative"
            top={2}
          />
        </Box>
        <Flex justify="flex-start">
          <SIPBLogo />
        </Flex>
      </Flex>
      {show && (
        <Card.Root size="sm" variant="subtle">
          <Card.Body px={3} py={1}>
            <Flex align="center" gap={1.5}>
              <Text fontSize="sm">
                Term {urlNameOrig} not found; loaded term {urlName} instead.
              </Text>
              <IconButton
                variant="subtle"
                size="sm"
                aria-label="Dismiss term notice"
                onClick={onClose}
              >
                <LuX />
              </IconButton>
            </Flex>
          </Card.Body>
        </Card.Root>
      )}
    </Flex>
  );
}
