"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download, PanelRight, Play, Plus, Save, Trash2, X } from "lucide-react";
import { DeskDialog } from "@/components/desk/DeskDialog";
import { useViewerZone } from "@cv/core/hooks/useViewerZone";
import { useDeskPortal } from "@/components/desk/DeskFrame";
import {
  AGGREGATES,
  OPERATORS,
  OPERATOR_HELP,
  SORTS,
  addConstraint,
  addOrder,
  addTable,
  cellText,
  describe,
  groupSchema,
  hasTable,
  isResultTable,
  isTextType,
  keepSaved,
  matchTables,
  moveOrder,
  removeConstraint,
  removeOrder,
  removeTable,
  selectAll,
  setAggregate,
  setAlias,
  setLimit,
  shortTable,
  tableLabel,
  tableToCsv,
  toRequest,
  toggleColumn,
  toggleGroupBy,
  updateConstraint,
  updateOrder,
  validate,
  valuePlaceholder,
  type Canvas,
  type CanvasTable,
  type Operator,
  type Sort,
} from "@cv/core/lib/sqlmate-query";
import type { QueryRequest, QueryResponse, SchemaTable, Table, UserTable } from "typestry/sqlmate";
import { Block, Code, Skeleton, stamp } from "./blocks";
import type { QueryModel } from "./useDevModels";
import { useDevStore } from "./useDevStore";
import dk from "@/components/desk/desk.module.css";
import s from "./dev.module.css";

// ---------------------------------------------------------------------------
// Ledger: the schema, and your saved tables
// ---------------------------------------------------------------------------

interface LedgerProps {
  model: QueryModel;
  canvas: Canvas;
  add: (t: SchemaTable | UserTable) => void;
}

export function QueryLedger({ model, canvas, add }: LedgerProps) {
  const tz = useViewerZone("UTC");
  const [q, setQ] = useState("");
  const [openTables, setOpenTables] = useState<Set<string>>(new Set());
  const groups = useMemo(() => groupSchema(matchTables(q, model.schema)), [q, model.schema]);
  const toggle = (t: string) =>
    setOpenTables((st) => {
      const next = new Set(st);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  return (
    <>
      <div className={s.ledgerHead}>
        <input className={s.filter} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter tables and columns" aria-label="Filter the schema" />
        <span className={s.ledgerNote}>{model.schemaError ? "" : `${model.schema.length} tables SQLMate can read. Add one to the canvas; joins are found for you.`}</span>
      </div>
      <div className={s.rows}>
        {model.schemaLoading ? (
          <Skeleton rows={10} className={s.ledgerSkel} />
        ) : model.schemaError ? (
          <div className={s.ledgerEmpty}>
            <span className={dk.error}>{model.schemaError}</span>
            <div style={{ marginTop: 10 }}>
              <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={model.reloadSchema}>
                Try again
              </button>
            </div>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.schema}>
              <div className={s.group}>
                <span className={dk.label}>{g.schema || "saved"}</span>
                <span className={dk.sub}>{g.tables.length}</span>
              </div>
              {g.tables.map((t) => {
                const open = openTables.has(t.table) || !!q.trim();
                return (
                  <div key={t.table}>
                    <div className={`${s.tableRow} ${hasTable(canvas, t.table) ? s.tableRowOn : ""}`} role="button" tabIndex={0} onClick={() => toggle(t.table)} onKeyDown={pressKeys(() => toggle(t.table))}>
                      {open ? <ChevronDown size={12} className={dk.chev} /> : <ChevronRight size={12} className={dk.chev} />}
                      <span className={s.tableName}>{shortTable(t.table)}</span>
                      <AddButton on={hasTable(canvas, t.table)} add={() => add(t)} />
                    </div>
                    {open ? (
                      <div className={s.colList}>
                        {t.columns.map((c) => (
                          <div key={c.name} className={s.colRow}>
                            <span>{c.name}</span>
                            <span className={s.colType}>{c.type}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))
        )}
        {model.signedIn ? (
          <div>
            <div className={s.group}>
              <span className={dk.label}>My tables</span>
              <span className={dk.sub}>{model.saved.length}</span>
            </div>
            {model.savedLoading ? (
              <div className={s.ledgerEmpty}>loading…</div>
            ) : model.savedError && model.saved.length === 0 ? (
              <div className={s.ledgerEmpty}>
                <span className={dk.error}>{model.savedError}</span>
              </div>
            ) : model.saved.length === 0 ? (
              <div className={s.ledgerEmpty}>Results you save appear here, and can be queried again.</div>
            ) : (
              model.saved.map((t) => {
                const openRows = () => model.openSaved(model.savedOpen === t.table_name ? null : t.table_name);
                return (
                  <div key={t.table_name} role="button" tabIndex={0} className={`${s.row} ${s.rowPlain} ${model.savedOpen === t.table_name ? s.rowOn : ""}`} onClick={openRows} onKeyDown={pressKeys(openRows)}>
                    <span>
                      <span className={s.tableName}>{t.table_name}</span>
                      <span className={s.rowSub}>saved {stamp(t.created_at, tz)}</span>
                    </span>
                    <span className={s.rowTools}>
                      <button
                        type="button"
                        className={s.nodeToggle}
                        onClick={(e) => {
                          e.stopPropagation();
                          void model.remove([t.table_name]);
                        }}
                        title="Delete this table"
                        aria-label={`Delete ${t.table_name}`}
                      >
                        <Trash2 size={11} />
                      </button>
                      <AddButton on={hasTable(canvas, t.table)} add={() => add(t)} />
                    </span>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

/** Enter and Space press a row as they would a button. A key on a button inside the row is that button's own. */
function pressKeys(press: () => void) {
  return (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    press();
  };
}

function AddButton({ on, add }: { on: boolean; add: () => void }) {
  return (
    <button
      type="button"
      className={s.addBtn}
      disabled={on}
      onClick={(e) => {
        e.stopPropagation();
        add();
      }}
      title={on ? "On the canvas" : "Add to the canvas"}
    >
      {on ? "ON" : <Plus size={11} />}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Sheet: the canvas and the results
// ---------------------------------------------------------------------------

export function QuerySheet({ model, canvas, setCanvas }: { model: QueryModel; canvas: Canvas; setCanvas: (c: Canvas) => void }) {
  const [result, setResult] = useState<QueryResponse | null>(null);
  const [ran, setRan] = useState<{ ms: number; at: number; request: QueryRequest } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);

  // A saved table opened from the ledger shows in the drawer: the old rows go at once, its rows come when loaded.
  useEffect(() => {
    if (!model.savedOpen) return;
    setResult(model.savedData);
    setRan(null);
    setError(model.savedDataError);
    setDrawer(true);
  }, [model.savedOpen, model.savedData, model.savedDataError]);

  const problem = validate(canvas);
  const runRef = useRef<() => void>(() => {});
  // ⌘⏎ runs from anywhere on the view, not only with the canvas focused.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const run = async () => {
    if (problem || model.running) return;
    setError(null);
    model.openSaved(null);
    const t0 = performance.now();
    const request = toRequest(canvas);
    try {
      const res = await model.run(request);
      setResult(res);
      setRan({ ms: Math.round(performance.now() - t0), at: Date.now(), request });
      if (res.status.status !== "success") setError(res.status.message ?? "The query failed");
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "The query failed");
    }
    setDrawer(true);
  };
  runRef.current = () => void run();

  const table = result && isResultTable(result.table) ? result.table : null;
  const save = async () => {
    if (!ran) return;
    setSaveError(null);
    const name = saveName.trim().replace(/[^A-Za-z0-9_]/g, "_");
    if (!name) {
      setSaveError("Name the table.");
      return;
    }
    try {
      await model.save(name, ran.request);
      setSaveOpen(false);
      setSaveName("");
      setSavedFlash(name);
      setTimeout(() => setSavedFlash(null), 2500);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Not saved");
    }
  };

  return (
    <div className={s.sheetInner}>
      <div className={s.runBar}>
        <button type="button" className={`${dk.btn} ${dk.btnPrimary}`} onClick={() => void run()} disabled={!!problem || model.running} title={problem ?? "Run (⌘⏎)"}>
          <Play size={13} />
          {model.running ? "Running…" : "Run"}
          <span className={`${dk.kbd} ${dk.wideOnly}`}>⌘⏎</span>
        </button>
        <span className={s.runNote}>{problem ?? describe(canvas)}</span>
        <label className={s.inline} style={{ gap: 8 }}>
          <span className={dk.label}>Limit</span>
          <input className={`${s.input} ${s.inputSmall}`} style={{ width: 84 }} type="number" min={1} max={10000} value={canvas.limit} onChange={(e) => setCanvas(setLimit(canvas, Number(e.target.value)))} />
        </label>
        {canvas.tables.length ? (
          <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={() => setCanvas({ ...canvas, tables: [], constraints: [], order: [] })}>
            Clear
          </button>
        ) : null}
        {model.demo ? <span className={`${dk.badge} ${dk.badgeDemo}`}>demo rows</span> : null}
        <button type="button" className={`${dk.btn} ${dk.btnSmall} ${drawer ? dk.toggleOn : ""}`} onClick={() => setDrawer((v) => !v)} disabled={!table && !error && !model.savedDataLoading} title="The rows and the SQL, in a drawer">
          <PanelRight size={13} />
          Results
          {table ? <span className={s.resultsBtnCount}>{table.rows.length.toLocaleString("en-US")}</span> : null}
        </button>
      </div>

      <Block title="Canvas" note={canvas.tables.length ? `${canvas.tables.length} table${canvas.tables.length === 1 ? "" : "s"} · tick columns, name aliases, aggregate or group` : "add a table from the schema on the left"}>
        {canvas.tables.length === 0 ? (
          <div className={s.blockEmpty}>
            Add a table with the <span className={dk.mono}>+</span> beside its name. Several tables join themselves along their foreign keys: players to their stats, stats to their team.
          </div>
        ) : (
          <div className={s.canvas}>
            {canvas.tables.map((t) => (
              <TableCard key={t.table} t={t} canvas={canvas} setCanvas={setCanvas} />
            ))}
          </div>
        )}
      </Block>

      {canvas.tables.length ? (
        <div className={`${s.two} ${s.twoClauses}`}>
          <Block title="Filters" note={canvas.constraints.length ? `${canvas.constraints.length} · all must hold` : "none · use ⚡ on a column"}>
            {canvas.constraints.length === 0 ? (
              <div className={s.blockEmpty}>Every row comes back. Add a filter from a column&apos;s ⚡.</div>
            ) : (
              <div className={s.clauses}>
                {canvas.constraints.map((c) => {
                  const col = canvas.tables.find((t) => t.table === c.table)?.columns.find((x) => x.name === c.attribute);
                  return (
                    <div key={c.id} className={s.clause}>
                      <span className={s.clauseName} title={`${tableLabel(canvas, c.table)}.${c.attribute}`}>
                        {tableLabel(canvas, c.table)}.{c.attribute}
                      </span>
                      <select className={`${s.select} ${s.inputSmall}`} value={c.operator} onChange={(e) => setCanvas(updateConstraint(canvas, c.id, { operator: e.target.value as Operator }))} title={OPERATOR_HELP[c.operator]}>
                        {OPERATORS.filter((o) => isTextType(col?.type ?? "") || !["SUBSTRING", "PREFIX", "SUFFIX", "LIKE"].includes(o)).map((o) => (
                          <option key={o} value={o}>
                            {o} · {OPERATOR_HELP[o]}
                          </option>
                        ))}
                      </select>
                      <input className={`${s.input} ${s.inputSmall}`} value={c.value} onChange={(e) => setCanvas(updateConstraint(canvas, c.id, { value: e.target.value }))} placeholder={valuePlaceholder(col?.type ?? "", c.operator)} />
                      <button type="button" className={dk.iconBtn} style={{ width: 26, height: 26 }} onClick={() => setCanvas(removeConstraint(canvas, c.id))} aria-label="Remove filter">
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Block>
          <Block title="Order" note={canvas.order.length ? "first wins" : "none · use ↕ on a column"}>
            {canvas.order.length === 0 ? (
              <div className={s.blockEmpty}>Rows come back as the database finds them. Add an order from a column&apos;s ↕.</div>
            ) : (
              <div className={s.clauses}>
                {canvas.order.map((o, i) => (
                  <div key={o.id} className={`${s.clause} ${s.clauseOrder}`}>
                    <span className={`${dk.sub}`}>{i + 1}</span>
                    <span className={s.clauseName}>
                      {tableLabel(canvas, o.table)}.{o.attribute}
                    </span>
                    <select className={`${s.select} ${s.inputSmall}`} aria-label={`Sort ${o.attribute}`} value={o.sort} onChange={(e) => setCanvas(updateOrder(canvas, o.id, { sort: e.target.value as Sort }))}>
                      {SORTS.map((x) => (
                        <option key={x} value={x}>
                          {x === "ASC" ? "ascending" : "descending"}
                        </option>
                      ))}
                    </select>
                    <span className={s.inline} style={{ gap: 2 }}>
                      <button type="button" className={s.tiny} onClick={() => setCanvas(moveOrder(canvas, o.id, -1))} disabled={i === 0} aria-label="Earlier">
                        <ArrowUp size={11} />
                      </button>
                      <button type="button" className={s.tiny} onClick={() => setCanvas(moveOrder(canvas, o.id, 1))} disabled={i === canvas.order.length - 1} aria-label="Later">
                        <ArrowDown size={11} />
                      </button>
                    </span>
                    <button type="button" className={dk.iconBtn} style={{ width: 26, height: 26 }} onClick={() => setCanvas(removeOrder(canvas, o.id))} aria-label="Remove order">
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Block>
        </div>
      ) : null}

      <ResultsDrawer
        open={drawer}
        onClose={() => setDrawer(false)}
        canClose={!saveOpen}
        title={model.savedOpen ? `Saved · ${model.savedOpen}` : "Results"}
        note={table ? `${table.rows.length.toLocaleString("en-US")} row${table.rows.length === 1 ? "" : "s"} · ${table.columns.length} column${table.columns.length === 1 ? "" : "s"}${ran ? ` · ${ran.ms} ms` : ""}${table.rows.length >= canvas.limit && !model.savedOpen ? " · at the limit" : ""}` : model.savedDataLoading ? "loading…" : error ? "failed" : "nothing run yet"}
        table={table}
        error={error}
        loading={model.savedDataLoading}
        actions={
          table ? (
            <>
              <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={() => downloadCsv(tableToCsv(table), `${model.savedOpen ?? "query"}.csv`)}>
                <Download size={12} /> CSV
              </button>
              {model.signedIn && ran && !model.savedOpen ? (
                <button type="button" className={`${dk.btn} ${dk.btnSmall}`} onClick={() => setSaveOpen(true)} disabled={model.saving}>
                  <Save size={12} /> {savedFlash ? `Saved ${savedFlash}` : "Save as table"}
                </button>
              ) : null}
            </>
          ) : null
        }
      />

      <DeskDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        title="Save as a table"
        description="The result becomes a table of yours, listed under My tables. Add it to the canvas from there to query it again."
        footer={
          <button type="button" className={`${dk.btn} ${dk.btnPrimary}`} onClick={() => void save()} disabled={model.saving}>
            {model.saving ? "Saving…" : "Save"}
          </button>
        }
      >
        <label className={s.field}>
          <span className={s.fieldLabel}>NAME</span>
          <input className={s.input} value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="top_guards" autoFocus />
          {saveError ? <span className={dk.error}>{saveError}</span> : null}
        </label>
      </DeskDialog>
    </div>
  );
}

function TableCard({ t, canvas, setCanvas }: { t: CanvasTable; canvas: Canvas; setCanvas: (c: Canvas) => void }) {
  const picked = t.columns.filter((c) => c.selected).length;
  const all = picked === t.columns.length;
  return (
    <div className={`${s.card} ${t.savedAs ? s.cardSaved : ""}`}>
      <div className={s.cardHead}>
        {t.table.includes(".") ? <span className={s.cardSchema}>{t.table.split(".")[0]}.</span> : null}
        <span style={{ fontWeight: 500 }}>{tableLabel(canvas, t.table)}</span>
        <span className={dk.sub}>
          {picked}/{t.columns.length}
        </span>
        <span className={dk.spacer} />
        <button type="button" className={s.addBtn} onClick={() => setCanvas(selectAll(canvas, t.table, !all))}>
          {all ? "NONE" : "ALL"}
        </button>
        <button type="button" className={dk.iconBtn} style={{ width: 24, height: 24 }} onClick={() => setCanvas(removeTable(canvas, t.table))} aria-label="Remove table">
          <X size={12} />
        </button>
      </div>
      <div className={s.cardCols}>
        {t.columns.map((c) => (
          <div key={c.name}>
            <div className={`${s.colLine} ${c.selected ? s.colLineOn : ""}`}>
              <input type="checkbox" checked={c.selected} onChange={() => setCanvas(toggleColumn(canvas, t.table, c.name))} aria-label={`Select ${c.name}`} style={{ accentColor: "var(--accent)" }} />
              <span className={s.colName} onClick={() => setCanvas(toggleColumn(canvas, t.table, c.name))} title={c.name}>
                {c.name}
              </span>
              <span className={s.colType}>{c.type}</span>
              <button type="button" className={s.tiny} onClick={() => setCanvas(addConstraint(canvas, t.table, c.name, isTextType(c.type) ? "=" : ">="))} title="Filter on this column">
                ⚡
              </button>
              <button type="button" className={`${s.tiny} ${canvas.order.some((o) => o.table === t.table && o.attribute === c.name) ? s.tinyOn : ""}`} onClick={() => setCanvas(addOrder(canvas, t.table, c.name, isTextType(c.type) ? "ASC" : "DESC"))} title="Order by this column">
                ↕
              </button>
            </div>
            {c.selected ? (
              <div className={s.colExtra}>
                <input className={`${s.input} ${s.inputSmall}`} value={c.alias} onChange={(e) => setCanvas(setAlias(canvas, t.table, c.name, e.target.value))} placeholder="alias" aria-label={`Alias for ${c.name}`} />
                <select className={`${s.select} ${s.inputSmall}`} value={c.aggregate} onChange={(e) => setCanvas(setAggregate(canvas, t.table, c.name, e.target.value as typeof c.aggregate))} aria-label={`Aggregate ${c.name}`}>
                  <option value="">as is</option>
                  {AGGREGATES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <button type="button" className={`${s.addBtn} ${c.groupBy ? s.tinyOn : ""}`} onClick={() => setCanvas(toggleGroupBy(canvas, t.table, c.name))} title="Group rows by this column">
                  GROUP
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

const PAGE = 100;

function ResultGrid({ table }: { table: Table }) {
  const [page, setPage] = useState(0);
  const numeric = useMemo(() => table.columns.map((_, i) => table.rows.slice(0, 50).every((r) => r[i] == null || typeof r[i] === "number")), [table]);
  const pages = Math.max(1, Math.ceil(table.rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const rows = table.rows.slice(at * PAGE, at * PAGE + PAGE);
  return (
    <>
      <div className={`${s.results} ${s.drawerScroll}`}>
        <table className={s.grid}>
          <thead>
            <tr>
              <th className={s.rowIdx}>#</th>
              {table.columns.map((c, i) => (
                <th key={i}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={at * PAGE + i}>
                <td className={s.rowIdx}>{at * PAGE + i + 1}</td>
                {r.map((v: unknown, j: number) => (
                  <td key={j} className={numeric[j] ? s.num : ""} title={cellText(v)}>
                    {cellText(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className={s.drawerFoot}>
          <button type="button" className={dk.iconBtn} style={{ width: 24, height: 24 }} onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={at === 0} aria-label="Previous page">
            <ChevronLeft size={13} />
          </button>
          <span>
            rows {(at * PAGE + 1).toLocaleString("en-US")}–{Math.min(table.rows.length, (at + 1) * PAGE).toLocaleString("en-US")} of {table.rows.length.toLocaleString("en-US")}
          </span>
          <button type="button" className={dk.iconBtn} style={{ width: 24, height: 24 }} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={at >= pages - 1} aria-label="Next page">
            <ChevronRight size={13} />
          </button>
          <span className={dk.spacer} />
          <span>the CSV has every row</span>
        </div>
      ) : null}
    </>
  );
}

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** False while a dialog sits on top, so its Escape does not also close the drawer. */
  canClose: boolean;
  title: string;
  note: string;
  table: Table | null;
  error: string | null;
  loading: boolean;
  actions: React.ReactNode;
}

/** The rows and the SQL that produced them, in a drawer over the right of the sheet. */
function ResultsDrawer({ open, onClose, canClose, title, note, table, error, loading, actions }: DrawerProps) {
  const container = useDeskPortal();
  const [tab, setTab] = useState<"rows" | "sql">("rows");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canClose) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, canClose, onClose]);
  useEffect(() => {
    if (error && !table) setTab("rows");
  }, [error, table]);
  if (!open || !container) return null;
  return createPortal(
    <aside className={s.drawer} role="complementary" aria-label="Query results">
      <div className={s.drawerHead}>
        <span className={s.drawerTitle}>{title}</span>
        <span className={s.blockNote}>{note}</span>
        <span className={dk.spacer} />
        <div className={dk.rail} role="radiogroup" aria-label="Results view" style={{ padding: 1 }}>
          {(["rows", "sql"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tab === t} className={`${dk.seg} ${tab === t ? dk.segOn : ""}`} style={{ height: 22, padding: "0 8px", fontSize: 10.5 }} onClick={() => setTab(t)} disabled={t === "sql" && !table}>
              {tab === t ? <span className={dk.segPill} /> : null}
              <span className={dk.segLabel}>{t === "rows" ? "ROWS" : "SQL"}</span>
            </button>
          ))}
        </div>
        {actions}
        <button type="button" className={dk.iconBtn} onClick={onClose} aria-label="Close results" title="Close (esc)">
          <X size={14} />
        </button>
      </div>
      <div className={s.drawerBody}>
        {error ? (
          <div className={dk.error} style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)" }}>
            {error}
          </div>
        ) : null}
        {loading ? (
          <Skeleton rows={5} className={s.ledgerSkel} />
        ) : table ? (
          tab === "sql" ? (
            <div className={`${s.drawerSql} ${s.drawerScroll}`}>
              <Code text={table.query} lang="sql" />
            </div>
          ) : table.rows.length === 0 ? (
            <div className={s.blockEmpty} style={{ padding: 16 }}>
              No rows match.
            </div>
          ) : (
            <ResultGrid table={table} />
          )
        ) : !error ? (
          <div className={s.blockEmpty} style={{ padding: 16 }}>
            Run the canvas to see rows here.
          </div>
        ) : null}
      </div>
    </aside>,
    container
  );
}

function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** The canvas lives in the persisted store so a page reload keeps it; `saved` is what My tables lists. */
export function useCanvas(saved: readonly UserTable[]) {
  const stored = useDevStore((st) => st.canvas);
  const canvas = useMemo(() => keepSaved(stored, saved), [stored, saved]);
  const setCanvas = useDevStore((st) => st.setCanvas);
  return {
    canvas,
    setCanvas,
    addToCanvas: (t: SchemaTable | UserTable) => setCanvas(addTable(canvas, t)),
  };
}
