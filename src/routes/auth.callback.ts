/* eslint-disable @typescript-eslint/only-throw-error */
import { data, replace } from "react-router";

import type { SessionData } from "../lib/auth";
import {
  commitSession,
  FIREROAD_FETCH_TOKEN_URL,
  finishPendingLogin,
  getSession,
} from "../lib/auth";
import type { Route } from "./+types/auth.callback";

export async function clientLoader({ url }: Route.ClientLoaderArgs) {
  const code = url.searchParams.get("code");
  const next = finishPendingLogin();
  const framed = window.self !== window.top;

  // reject codes from logins this tab didn't start
  if (framed || next === undefined || !code) {
    throw data(null, 400);
  }

  const fetchTokenURL = new URL(FIREROAD_FETCH_TOKEN_URL);
  fetchTokenURL.searchParams.set("code", code);

  let response: Response;
  try {
    response = await fetch(fetchTokenURL.toString());
  } catch {
    // network failure
    throw data(null, 502);
  }

  if (!response.ok) {
    throw data(null, 400);
  }

  let accessInfo: SessionData | undefined;
  try {
    accessInfo = ((await response.json()) as { access_info?: SessionData })
      .access_info;
  } catch {
    // malformed response
    throw data(null, 502);
  }

  if (!accessInfo?.success) {
    throw data(null, 400);
  }

  const session = await getSession(document.cookie);

  session.set("academic_id", accessInfo.academic_id);
  session.set("access_token", accessInfo.access_token);
  session.set("current_semester", accessInfo.current_semester);
  session.set("success", accessInfo.success);
  session.set("username", accessInfo.username);

  document.cookie = await commitSession(session);

  return replace(next);
}

clientLoader.hydrate = true as const;
