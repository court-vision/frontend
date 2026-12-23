/**
 * SQLMate's messages, typed by hand: the backend passes its answers on as they are, so its OpenAPI
 * document has no shape for them. The shapes are SQLMate's own models (its `routers/query.py`,
 * `routers/user_data.py` and `classes/http.py`); a field it has nothing for is sent as null.
 */
export type StatusType = "success" | "error" | "warning";

export interface StatusResponse {
  status: StatusType;
  message?: string | null;
  code?: number | null;
}

export interface Table {
  query: string;
  created_at?: string | null;
  columns: string[];
  rows: any[];
}

export interface QueryResponse {
  status: StatusResponse;
  table: Table | null;
}

export interface SaveTableResponse {
  details: StatusResponse;
}

export interface DeleteTableRequest {
  table_names: string[];
}

export interface DeleteTableResponse {
  details: StatusResponse;
  deleted_tables: string[] | null;
}

export interface TableUpdateAttribute {
  attribute: string;
  value: string;
}

export interface TableUpdateConstraint {
  attribute: string;
  operator: string;
  value: string;
}

export interface UpdateQueryParams {
  table: string;
  updates: TableUpdateAttribute[];
  constraints: TableUpdateConstraint[];
}

export interface UpdateTableRequest {
  query_params: UpdateQueryParams;
}

export interface UpdateTableResponse {
  status: StatusResponse;
  rows_affected?: number;
}

export interface QueryAttribute {
  attribute: string;
  alias: string;
}

export interface QueryConstraint {
  attribute: string;
  operator: string;
  value: string;
}

export interface QueryAggregation {
  attribute: string;
  type: string;
}

export interface QueryParams {
  table: string;
  attributes: QueryAttribute[];
  constraints?: QueryConstraint[];
  group_by?: string[];
  aggregations?: QueryAggregation[];
}

export interface QueryRequest {
  query_params: QueryParams[];
  options?: {
    limit?: number;
    order_by?: Array<{
      table_name: string;
      attribute: string;
      sort: string;
    }>;
  };
}

/** A name, and the query to save under it: SQLMate runs it again to save its result. */
export interface SaveTableRequest extends QueryRequest {
  table_name: string;
}

export interface SchemaColumn {
  name: string;
  type: string;
}

export interface SchemaTable {
  table: string;
  columns: SchemaColumn[];
}

export interface UserTable {
  table_name: string;
  /** UTC. SQLMate sends it with no zone on it; `savedTables` adds the Z. */
  created_at: string;
}

export interface GetTablesResponse {
  /** "warning" when there are none, "error" when they could not be read (the answer is a 200 either way). */
  details: StatusResponse;
  tables: UserTable[] | null;
}
