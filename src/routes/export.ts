import { redirect } from "react-router";

import { Class } from "../lib/class";
import type { LatestTermInfo } from "../lib/dates";
import { getClosestUrlName, Term } from "../lib/dates";
import type { SemesterData } from "../lib/hydrant";
import { fetchJson, getStateMaps } from "../lib/hydrant";
import { State } from "../lib/state";
import type { Route } from "./+types/export";

/**
 * "Integration callbacks" allow other SIPB projects to integrate with Hydrant by redirecting to
 * https://hydrant.mit.edu/#/export with a `callback` as a query parameter.
 *
 * Currently, the only application that uses this is the Matrix class group chat picker,
 * but in the future, a prompt "[Application name] would like to access your Hydrant class list"
 * could be implemented.
 */
const ALLOWED_INTEGRATION_CALLBACKS = new Set([
  "https://matrix.mit.edu/classes/hydrantCallback",
  "https://uplink.mit.edu/classes/hydrantCallback",
]);

export async function clientLoader({ url }: Route.ClientLoaderArgs) {
  const searchParams = url.searchParams;
  const currentTerm = searchParams.get("t");
  const callback = searchParams.get("callback");

  const latestTerm = await fetchJson<LatestTermInfo>(
    new URL(import.meta.env.BASE_URL + "latestTerm.json", url.origin),
  );
  const { urlName } = getClosestUrlName(
    currentTerm,
    latestTerm.semester.urlName,
  );

  let term;
  switch (urlName) {
    case latestTerm.semester.urlName:
      term = "latest";
      break;
    case latestTerm.preSemester.urlName:
      term = "latestPresem";
      break;
    default:
      term = urlName;
  }

  const { classes, lastUpdated, termInfo, pe, locations } =
    await fetchJson<SemesterData>(
      new URL(`${import.meta.env.BASE_URL}${term}.json`, url.origin),
    );
  const { classesMap, peClassesMap, locationsMap } = getStateMaps(
    classes,
    pe,
    locations,
  );

  const hydrantObj = new State(
    classesMap,
    peClassesMap,
    locationsMap,
    new Term(termInfo),
    lastUpdated,
    latestTerm.semester.urlName,
    searchParams.get("s"),
  );

  if (!callback || !ALLOWED_INTEGRATION_CALLBACKS.has(callback)) {
    console.warn("callback", callback, "not in allowed callbacks list!");
    window.alert(`${callback ?? ""} is not allowed to read your class list!`);

    return redirect("/");
  }

  const encodedClasses = hydrantObj.selectedActivities
    .filter((activity) => activity instanceof Class)
    .map((cls) => `&class=${cls.number}`)
    .join("");
  const filledCallback = `${callback}?hydrant=true${encodedClasses}`;
  return redirect(filledCallback);
}
