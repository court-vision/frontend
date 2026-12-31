import { spyOn } from "bun:test";
import type { Route } from "@cv/core/lib/api";

/** What a call was asked with. */
type Asked = { route: Route; path: string; body: unknown };

/**
 * Stands in for the API in a test: answers each route with `data` from its function, which may throw for a
 * call that never arrives. A route that isn't given fails the call. `mockRestore` puts the real fetch back.
 */
export function serve(answers: { [R in Route]?: (body: unknown) => unknown }) {
  const calls: Asked[] = [];
  const served = Object.entries(answers).map(([key, data]) => {
    const [method, path] = key.split(" ");
    return { route: key as Route, method, path: new RegExp(`^${path.replace(/\{\w+\}/g, "[^/]+")}$`), data };
  });
  const answer = async (url: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(url));
    const to = served.find((s) => s.method === (init?.method ?? "GET") && s.path.test(pathname));
    if (!to) throw new Error(`No answer for ${init?.method} ${pathname}`);
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ route: to.route, path: pathname, body });
    return Response.json({ status: "success", message: "", data: await to.data(body) });
  };
  const spy = spyOn(globalThis, "fetch").mockImplementation(answer as typeof fetch);
  return {
    /** The calls made to a route, in order. */
    to: (route: Route) => calls.filter((c) => c.route === route),
    mockRestore: () => spy.mockRestore(),
  };
}
