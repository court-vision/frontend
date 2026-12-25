/**
 * SQLMate's calls, whose messages the backend passes on as they are (`typestry/sqlmate`). They aren't the generated
 * functions (`lib/api.ts`): a query may go signed in or not, and SQLMate's words for a failure are inside `status` or
 * `details`.
 */
import type {
  DeleteTableResponse,
  GetTableDataResponse,
  GetTablesResponse,
  QueryRequest,
  QueryResponse,
  SaveTableRequest,
  SaveTableResponse,
  SchemaTable,
  UserTable,
} from "typestry/sqlmate";
import { SQLMATE_API, SQLMATE_INTERNAL_API } from "@/endpoints";

type RequestOptions = {
  method?: "GET" | "POST";
  body?: unknown;
};

function getErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== "object" || payload === null) {
    return fallback;
  }

  const record = payload as Record<string, unknown>;
  const status =
    (record.status as Record<string, unknown> | undefined) ||
    (record.details as Record<string, unknown> | undefined);

  const message =
    (typeof status?.message === "string" && status.message) ||
    (typeof record.message === "string" && record.message);

  return message || fallback;
}

async function apiFetch<T>(
  token: string | null,
  baseUrl: string,
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers,
    credentials: "include",
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(getErrorMessage(payload, `Request failed (${response.status})`));
  }

  return payload as T;
}

export async function getSchema(token: string | null): Promise<SchemaTable[]> {
  return apiFetch<SchemaTable[]>(token, SQLMATE_API, "/schema");
}

export async function runVisualQuery(
  token: string | null,
  params: QueryRequest
): Promise<QueryResponse> {
  return apiFetch<QueryResponse>(token, SQLMATE_API, "/query", {
    method: "POST",
    body: params,
  });
}

export async function saveTable(
  token: string,
  req: SaveTableRequest
): Promise<SaveTableResponse> {
  return apiFetch<SaveTableResponse>(token, SQLMATE_INTERNAL_API, "/users/save_table", {
    method: "POST",
    body: req,
  });
}

export async function getTables(token: string): Promise<GetTablesResponse> {
  return apiFetch<GetTablesResponse>(token, SQLMATE_INTERNAL_API, "/users/get_tables");
}

/**
 * The saved tables in a `getTables` answer. SQLMate answers 200 when it could not read them too, and
 * only `details` says so: that throws, so it never reads as having none. `created_at` comes as UTC with
 * no zone on it, which a browser would take for its own local time.
 */
export function savedTables(res: GetTablesResponse): UserTable[] {
  if (res.details?.status === "error") {
    throw new Error(res.details.message || "Your saved tables could not be read");
  }
  return (res.tables ?? []).map((t) => ({
    ...t,
    created_at: /(Z|[+-]\d\d:?\d\d)$/.test(t.created_at) ? t.created_at : `${t.created_at}Z`,
  }));
}

export async function getTableData(
  token: string,
  name: string
): Promise<GetTableDataResponse> {
  return apiFetch<GetTableDataResponse>(
    token,
    SQLMATE_INTERNAL_API,
    `/users/get_table_data?table_name=${encodeURIComponent(name)}`
  );
}

export async function deleteTables(
  token: string,
  names: string[]
): Promise<DeleteTableResponse> {
  return apiFetch<DeleteTableResponse>(token, SQLMATE_INTERNAL_API, "/users/delete_table", {
    method: "POST",
    body: { table_names: names },
  });
}

