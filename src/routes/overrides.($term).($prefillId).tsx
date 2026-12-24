import { useMemo, useState } from "react";
import { Link as RouterLink, redirect, useNavigate } from "react-router";

import {
  Container,
  Link,
  Stack,
  Text,
  Image,
  createListCollection,
  Code,
  Select,
  Portal,
  Heading,
  Box,
  SkipNavContent,
  SkipNavLink,
} from "@chakra-ui/react";
import { Alert } from "../components/ui/alert";

import { Theme as ChakraUITheme } from "@rjsf/chakra-ui";
import { withTheme } from "@rjsf/core";
import type { CustomValidator, RJSFSchema, UiSchema } from "@rjsf/utils";
import { customizeValidator } from "@rjsf/validator-ajv8";
import type { JSONSchema7 } from "json-schema";
import { stringify as tomlStringify, parse as tomlParse } from "smol-toml";

import overrideSchema from "../../scrapers/overrides.toml.d/override-schema.json";
import type { Route } from "./+types/overrides.($term).($prefillId)";

import logo from "../assets/logo.svg";

type FormData = Record<string, unknown>[];

const Form = withTheme<FormData>(ChakraUITheme);
const validator = customizeValidator<FormData>();

const itemSchema: JSONSchema7 = (() => {
  const items = overrideSchema.additionalProperties;
  if (typeof items !== "object") {
    throw new Error("override schema items must be an object");
  }
  return items;
})();

const schema: RJSFSchema = {
  title: "Overrides",
  type: "array",
  items: { ...itemSchema, required: ["number"] },
  $defs: overrideSchema.$defs,
};

// less columns on smaller screens :/
const COLS_3 = { base: "1fr", sm: "repeat(3, 1fr)" };
const COLS_6 = { base: "1fr", sm: "repeat(3, 1fr)", md: "repeat(6, 1fr)" };

const TERMS = {
  sem: {
    group: "Semester (Fall/Spring)",
    short: "Semester",
    adjective: "semester",
  },
  presem: {
    group: "Pre-semester (IAP/Summer)",
    short: "Pre-semester",
    adjective: "pre-semester",
  },
  all: { group: "All terms", short: "All terms", adjective: "all-term" },
} as const;
type Term = keyof typeof TERMS;

const isTerm = (value: string | undefined): value is Term =>
  value !== undefined && Object.hasOwn(TERMS, value);

type OverridesRecord = Record<
  string,
  { name: string; term: Term; data: () => Promise<string> }
>;

const overrides: OverridesRecord = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../scrapers/overrides.toml.d/**/*.toml", {
      query: "raw",
      import: "default",
    }),
  ).map(([key, data]) => {
    const split = key.split("/");
    const name = split.slice(-1)[0].split(".")[0].toUpperCase();
    const folder = split.slice(-2)[0];
    const term: Term = isTerm(folder) ? folder : "all";

    return [key, { name, term, data }] as const;
  }),
);

const overridesCollection = createListCollection({
  items: Object.entries(overrides)
    .map(([key, { name, term }]) => ({
      label: name,
      value: key,
      term,
    }))
    .toSorted((a, b) => a.label.localeCompare(b.label)),
  itemToString: (item) => `${item.label} (${TERMS[item.term].short})`,
  groupBy: (item) => item.term,
  groupSort: Object.keys(TERMS),
});

/** file key for each department, by term */
const overrideFiles = Object.entries(overrides).reduce<
  Record<Term, Record<string, string>>
>(
  (accum, [key, { name, term }]) => {
    accum[term][name] = key;
    return accum;
  },
  { sem: {}, presem: {}, all: {} },
);

const isTomlTable = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof Date);

const getDataFromFile = async (fileName: string) => {
  try {
    const textToml = await overrides[fileName].data();
    const mod = tomlParse(textToml);

    const newData = Object.entries(mod).flatMap(([key, value]) => {
      if (!isTomlTable(value)) return [];
      const { number: _num, ...rest } = value;
      return [{ number: key, ...rest }];
    });
    return newData;
  } catch (err) {
    console.error("Error loading TOML file:", err);
    return [];
  }
};

/** ensures class numbers are unique, since we change override from object to array */
const validateUniqueNumbers: CustomValidator<FormData> = (formData, errors) => {
  const indicesByNumber = new Map<string, number[]>();
  (formData ?? []).forEach((override, index) => {
    const number = override.number;
    if (typeof number !== "string" || number === "") return;
    const indices = indicesByNumber.get(number) ?? [];
    indices.push(index);
    indicesByNumber.set(number, indices);
  });

  for (const [number, indices] of indicesByNumber) {
    if (indices.length > 1) {
      for (const index of indices) {
        errors[index]?.number?.addError(
          `Class number "${number}" is used more than once; class numbers must be unique.`,
        );
      }
    }
  }

  return errors;
};

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  let prefillData: FormData = [];
  let prefillId = "";
  let prefillError = "";

  const term = params.term?.toLowerCase();
  const dept = params.prefillId?.toUpperCase();

  // support old urls
  if (!dept && term && !isTerm(term)) {
    const legacyDept = term.toUpperCase();
    const fallback = Object.keys(TERMS)
      .filter(isTerm)
      .find((t) => legacyDept in overrideFiles[t]);
    if (fallback) {
      return redirect(
        `/overrides/${fallback}/${encodeURIComponent(legacyDept)}`,
      );
    }
    prefillError = `There are no saved overrides named ${legacyDept}. Pick a department below or start from a blank form.`;
    return { prefillData, prefillId, prefillError };
  }

  // error handling </3
  if (dept) {
    const termLabel = isTerm(term) ? TERMS[term].adjective : "";
    const fileName = isTerm(term) ? overrideFiles[term][dept] : undefined;

    if (!isTerm(term)) {
      console.error("Invalid term:", params.term);
      prefillError = `The link uses an unknown term, ${term ?? ""}. Use sem, presem, or all. Pick a department below or start from a blank form.`;
    } else if (!fileName) {
      console.error("Invalid prefill ID:", term, dept);
      prefillError = `There are no saved ${termLabel} overrides named ${dept}. Pick a department below or start from a blank form.`;
    } else {
      const newData = await getDataFromFile(fileName);
      if (newData.length > 0) {
        prefillData = newData;
        prefillId = fileName;
      } else {
        console.error("No data found for prefill ID:", term, dept);
        prefillError = `No existing ${termLabel} overrides found for ${dept}. Pick a department below or start from a blank form.`;
      }
    }
  }

  return { prefillData, prefillId, prefillError };
}

/** The main application. */
export default function App({ loaderData }: Route.ComponentProps) {
  const { prefillData, prefillId, prefillError } = loaderData;

  const navigate = useNavigate();
  const [data, setData] = useState(prefillData);
  const [error, setError] = useState(false);

  // keep url in sync with loaded data in form
  const [loadedData, setLoadedData] = useState(prefillData);
  if (loadedData !== prefillData) {
    setLoadedData(prefillData);
    setData(prefillData);
    setError(false);
  }

  const uischema = useMemo<UiSchema<FormData>>(() => {
    const uiSchema = {
      "ui:title": "Overrides",
      "ui:submitButtonOptions": {
        props: {
          disabled: data.length === 0 || error,
        },
        submitText: "Download",
      },
      items: {
        "ui:title": "Class Override",
        "ui:field": "LayoutGridField",
        "ui:layoutGrid": {
          "ui:row": {
            gap: 2,
            children: [
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: "repeat(1, 1fr)",
                  children: [
                    {
                      "ui:col": ["title"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: COLS_3,
                  children: [
                    {
                      "ui:columns": ["number", "name", "include"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: COLS_3,
                  children: [
                    {
                      "ui:columns": ["oldNumber", "same", "meets"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: "repeat(1, 1fr)",
                  children: [
                    {
                      "ui:columns": ["prereqs"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: COLS_6,
                  children: [
                    {
                      "ui:columns": [
                        "level",
                        "lectureUnits",
                        "labUnits",
                        "preparationUnits",
                        "new",
                        "isVariableUnits",
                      ],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: "repeat(1, 1fr)",
                  children: [
                    {
                      "ui:columns": ["description"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: COLS_3,
                  children: ["hass", "comms", "gir"],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: "repeat(1, 1fr)",
                  children: [
                    {
                      "ui:columns": ["inCharge"],
                    },
                  ],
                },
              },
              {
                "ui:row": {
                  gap: 2,
                  templateColumns: "repeat(1, 1fr)",
                  children: [
                    {
                      "ui:columns": ["url"],
                    },
                  ],
                },
              },
            ],
          },
        },
        title: {
          "ui:field": "LayoutHeaderField",
        },
        ...Object.fromEntries(
          Object.entries(itemSchema.properties ?? {}).map(
            ([key, value]): [string, UiSchema] => {
              if (typeof value !== "object") {
                // boolean, not valid for ui schema
                return [key, {}];
              }
              return [
                key,
                {
                  "ui:title": value.title,
                  "ui:description": value.description,
                  "ui:widget":
                    key === "description"
                      ? "textarea"
                      : value.type === "boolean"
                        ? "checkbox"
                        : undefined,
                },
              ];
            },
          ),
        ),
      },
    } satisfies UiSchema;

    return uiSchema;
  }, [data.length, error]);

  const handleChange = (e: Select.ValueChangeDetails) => {
    const file = overrides[e.value[0] ?? ""] as
      | (typeof overrides)[string]
      | undefined;

    void navigate(
      file
        ? `/overrides/${file.term}/${encodeURIComponent(file.name)}`
        : "/overrides",
    );
  };

  return (
    <Container maxWidth="4xl" paddingX={4} paddingY={8}>
      <SkipNavLink>Skip to content</SkipNavLink>
      <Box as="header" paddingY={4}>
        <RouterLink
          to="/"
          style={{
            position: "relative",
            top: 2,
          }}
        >
          <Image src={logo} alt="Hydrant logo" height="40px" />
        </RouterLink>
      </Box>
      <SkipNavContent asChild>
        <Stack gap={4} as="main">
          <Heading textStyle="3xl">Submit Overrides</Heading>
          <Text>
            This page is for department academic administrators to submit
            requests for Hydrant to override the details of a class from the
            official subject listing and catalog. For example, this can be used
            so that a special subject shows up under its title for the current
            semester rather than under a generic name.
          </Text>
          <Text>
            You don't need to populate all of the available fields, only the
            ones that differ from the course catalog. Once you send us your
            overrides, we'll upload them and they'll appear under the dropdown
            below. Thank you for your time, and feel free to reach out to{" "}
            <Link asChild>
              <RouterLink to="mailto:sipb-hydrant@mit.edu">
                sipb-hydrant@mit.edu
              </RouterLink>
            </Link>{" "}
            with any questions or concerns!
          </Text>
          {prefillError && <Alert status="warning" title={prefillError} />}
          <Select.Root
            collection={overridesCollection}
            value={prefillId ? [prefillId] : []}
            onValueChange={handleChange}
          >
            <Select.HiddenSelect />
            <Select.Label>Pre-fill data</Select.Label>
            <Select.Control>
              <Select.Trigger>
                <Select.ValueText />
              </Select.Trigger>
              <Select.IndicatorGroup>
                <Select.ClearTrigger />
                <Select.Indicator />
              </Select.IndicatorGroup>
            </Select.Control>
            <Portal>
              <Select.Positioner>
                <Select.Content>
                  {overridesCollection.group().map(([group, items]) => (
                    <Select.ItemGroup key={group}>
                      <Select.ItemGroupLabel>
                        {isTerm(group) ? TERMS[group].group : group}
                      </Select.ItemGroupLabel>
                      {items.map((override) => (
                        <Select.Item item={override} key={override.value}>
                          {override.label}
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.ItemGroup>
                  ))}
                </Select.Content>
              </Select.Positioner>
            </Portal>
          </Select.Root>
          <Form
            schema={schema}
            uiSchema={uischema}
            validator={validator}
            customValidate={validateUniqueNumbers}
            formData={data}
            showErrorList={"top"}
            liveValidate={"onChange"}
            experimental_defaultFormStateBehavior={{
              arrayMinItems: { populate: "requiredOnly" },
              allOf: "populateDefaults",
              constAsDefaults: "skipOneOf",
              emptyObjectFields: "populateRequiredDefaults",
              mergeDefaultsIntoFormData: "useFormDataIfPresent",
            }}
            liveOmit={"onChange"}
            omitExtraData={true}
            onChange={({ formData, errors }) => {
              setData(formData ?? []);
              setError(errors.length > 0);
            }}
            onSubmit={() => {
              const contents =
                "#:schema ../override-schema.json\n\n" +
                tomlStringify(
                  Object.fromEntries(
                    data.map((override) => {
                      const { number: num, ...rest } = override;
                      return [num, rest];
                    }),
                  ),
                );

              const element = document.createElement("a");
              element.href = URL.createObjectURL(
                new Blob([contents], { type: "application/octet-stream" }),
              );
              element.download = "overrides.toml";

              document.body.appendChild(element);
              element.click();
              document.body.removeChild(element);
            }}
          />
          <Text textStyle="sm">
            Clicking "Download" will download a file <Code>overrides.toml</Code>{" "}
            to your computer; please attach this file to an email addressed to{" "}
            <Link asChild>
              <RouterLink to="mailto:sipb-hydrant@mit.edu">
                sipb-hydrant@mit.edu
              </RouterLink>
            </Link>{" "}
            in order to send your requested subject overrides to the Hydrant
            team.
          </Text>
        </Stack>
      </SkipNavContent>
    </Container>
  );
}

export const meta: Route.MetaFunction = () => [
  { title: "Hydrant - Overrides Form" },
  {
    name: "description",
    content:
      "Form for department administrators to submit class overrides to the Hydrant team.",
  },
];
