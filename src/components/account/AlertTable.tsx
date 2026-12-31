"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SegRail } from "@/components/desk/SegRail";
import { userMessage } from "@cv/core/lib/api-error";
import { alertMinutes, alertsBack, effectivePrefs, ownAlerts, quietTeam, teamAlertsLine, teamLine, teamName } from "@cv/core/lib/account";
import {
  CHANNEL_LABEL,
  DELIVERIES,
  accountAlertPatch,
  alertRows,
  alertWay,
  channelOptions,
  cleanPicks,
  everyAlert,
  everyAlertPatch,
  everyToast,
  ownAlert,
  pickToast,
  pushBlocked,
  sentWay,
  teamAlertHandBack,
  teamAlertWrite,
  type AlertRowInfo,
  type ChannelOption,
  type PushRead,
} from "@cv/core/lib/alert-channels";
import type { AlertChannel, Delivery, NotificationPreference, NotificationTeamPreference } from "@cv/core/types/notifications";
import type { TeamResponseData } from "@cv/core/types/team";
import type { AccountModel } from "@cv/core/desks/account/model";
import { alertOf, levelOf, reachOf, type TeamSettings } from "@cv/core/desks/account/table";
import type { AiAutopilotTeam } from "@cv/core/types/ai";
import { Block, Skeleton, QuietTeam } from "./blocks";
import dk from "@/components/desk/desk.module.css";
import s from "./account.module.css";

const MINUTES = [30, 60, 90, 120, 150];

/** What the two tables read: the account's settings, the teams' own, push, and whether the account has CV AI. */
function useAlertReads(model: AccountModel) {
  const prefs = model.usePrefs();
  const teamPrefs = model.useTeamPrefs();
  const push = model.usePush();
  const dime = model.useDime();
  // Until push is read, Push and Both wait (and say why), so no row offers a way that may not reach anyone
  return { prefs, teamPrefs, dime, reach: reachOf(push), rows: alertRows(!!dime.data) };
}

/** A save that says how it went: `done` on success (account saves; a team save's own toast comes from its write). */
function useRun() {
  const [pending, setPending] = useState<string | null>(null);
  const run = (key: string, write: () => Promise<void>, done?: string) => {
    setPending(key);
    write()
      .then(() => (done ? toast.success(done) : undefined))
      .catch((err: unknown) => toast.error(userMessage(err, "That wasn't saved")))
      .finally(() => setPending(null));
  };
  return { pending, run };
}

/**
 * Off, Email, Push and Both as a segmented rail. A choice the row can't take stays in the rail,
 * dimmed, and says why when hovered or tapped; the way in force stays readable even if it could
 * no longer be picked.
 */
function ChannelRail<T extends string>({
  label,
  options,
  value,
  disabled,
  onPick,
}: {
  label: string;
  options: Array<{ channel: T; available: boolean; reason?: string }>;
  /** The way in force; null when the rows go different ways (Every alert). */
  value: T | null;
  disabled?: boolean;
  onPick: (channel: T) => void;
}) {
  return (
    <SegRail label={label} active={value}>
      {options.map((o) => {
        const on = o.channel === value;
        const unavailable = !o.available && !on;
        return (
          <button
            key={o.channel}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={unavailable || undefined}
            className={`${dk.seg} ${on ? dk.segOn : ""}`}
            style={unavailable ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
            disabled={disabled && !unavailable}
            title={o.reason}
            onClick={() => {
              if (unavailable) {
                if (o.reason) toast.info(o.reason);
                return;
              }
              onPick(o.channel);
            }}
          >
            <span className={dk.segLabel}>{CHANNEL_LABEL[o.channel as AlertChannel]}</span>
          </button>
        );
      })}
    </SegRail>
  );
}

/**
 * One alert's row: its name, when it goes, and its rail. `extra` follows the help (a team's "own pick").
 * `inherited` when the way shown is the account's: tapping it then keeps it as the team's own, so a
 * later change to the account's leaves this team where it is.
 */
function AlertRow({
  info,
  value,
  options,
  disabled,
  where,
  extra,
  inherited,
  onPick,
}: {
  info: AlertRowInfo;
  value: AlertChannel;
  options: ChannelOption[];
  disabled: boolean;
  where?: string;
  extra?: React.ReactNode;
  inherited?: boolean;
  onPick: (channel: AlertChannel) => void;
}) {
  const takes = (ch: AlertChannel) => ch !== value || (inherited && options.some((o) => o.channel === ch && o.available));
  return (
    <div className={s.pilotRow}>
      <div className={s.pilotLabel}>
        <span className={s.pilotName}>{info.label}</span>
        <span className={s.fieldHint}>
          {info.help}
          {extra}
        </span>
      </div>
      <ChannelRail label={where ? `${info.label} on ${where}` : info.label} options={options} value={value} disabled={disabled} onPick={(ch) => takes(ch) && onPick(ch)} />
    </div>
  );
}

/** How early the tip-off alerts go, as a rail of minutes; `inherited` as on a row (tapping the account's keeps it). */
function MinutesRow({
  value,
  help,
  disabled,
  inherited,
  onPick,
}: {
  value: number;
  help: string;
  disabled: boolean;
  inherited?: boolean;
  onPick: (minutes: number) => void;
}) {
  return (
    <div className={`${s.toggleRow} ${s.wrapRow}`}>
      <div className={s.toggleBody}>
        <span className={s.toggleLabel}>How early</span>
        <span className={s.toggleHelp}>{help}</span>
      </div>
      <SegRail label="Minutes before the first tip-off" active={value}>
        {MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={value === m}
            className={`${dk.seg} ${value === m ? dk.segOn : ""}`}
            disabled={disabled}
            onClick={() => (value !== m || inherited) && onPick(m)}
          >
            <span className={dk.segLabel}>{m}</span>
          </button>
        ))}
      </SegRail>
    </div>
  );
}

/** Where the emails go: a field with a Save that shows once it differs from what is stored. */
function AddressRow({
  stored,
  placeholder,
  help,
  disabled,
  onSave,
}: {
  stored: string | null;
  placeholder: string;
  help: string;
  disabled: boolean;
  onSave: (email: string | null) => void;
}) {
  const [draft, setDraft] = useState(stored ?? "");
  // A save (here, or from anywhere else) shows what is stored now
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    setDraft(stored ?? "");
  }
  const next = draft.trim() || null;
  const dirty = next !== (stored ?? null);
  return (
    <div className={`${s.toggleRow} ${s.wrapRow}`}>
      <div className={s.toggleBody}>
        <span className={s.toggleLabel}>Email address</span>
        <span className={s.toggleHelp}>{help}</span>
      </div>
      <form
        className={s.row2}
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) onSave(next);
        }}
      >
        <input
          type="email"
          className={dk.input}
          style={{ width: 220, maxWidth: "100%" }}
          placeholder={placeholder}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
        />
        {dirty ? (
          <button type="submit" className={`${dk.btn} ${dk.btnPrimary} ${dk.btnSmall}`} disabled={disabled}>
            Save
          </button>
        ) : null}
      </form>
    </div>
  );
}

/**
 * The account's table: "Every alert" (the way for every one the account hasn't picked its own for)
 * over a row per alert, each Off, Email, Push or Both, saved as it is picked. Under it, how
 * early the tip-off alerts go and the address emails go to.
 */
export function AccountAlerts({ model }: { model: AccountModel }) {
  const { prefs, reach, rows } = useAlertReads(model);
  const { pending, run } = useRun();
  const base = prefs.data;
  const devices = typeof reach === "object" ? reach.devices : 0;
  const demo = (line: string) => (model.demo ? `${line} (demo)` : line);

  const pickRow = (info: AlertRowInfo, channel: AlertChannel) =>
    run(info.row, () => model.patchPrefs((cur) => accountAlertPatch(info.row, channel, cur)), demo(pickToast(info.label, channel)));
  // Every row at once: the account's way, with its picks cleared (a team's own stay)
  const pickEvery = (delivery: Delivery) => run("every", () => model.patchPrefs((cur) => everyAlertPatch(delivery, cur)), demo(everyToast(delivery, devices)));

  const every = base ? everyAlert((row) => alertWay(row, base), rows) : null;
  const blocked = pushBlocked(reach);
  const everyOptions = DELIVERIES.map((channel) => (channel !== "email" && blocked ? { channel, available: false, reason: blocked } : { channel, available: true }));

  return (
    <Block title="For the account" note={prefs.loading ? "loading…" : undefined}>
      {prefs.loading ? (
        <Skeleton rows={6} />
      ) : prefs.error || !base ? (
        <div className={s.formError}>{prefs.error ?? "Your notification settings could not be read"}</div>
      ) : (
        <>
          <div className={s.pilot} style={{ marginTop: 0 }} role="group" aria-label="How each alert reaches you">
            <div className={s.pilotRow} data-head="">
              <div className={s.pilotLabel}>
                <span className={s.pilotName}>Every alert</span>
                <span className={s.fieldHint}>
                  {every ? "Every row goes this way. " : "The rows below go different ways; a pick here sets them all. "}
                  Teams with their own picks keep them.
                </span>
              </div>
              <ChannelRail
                label="Every alert"
                options={everyOptions}
                value={every}
                disabled={pending != null}
                // The way showing still takes a tap when the rows only agree by their own picks (it sets the
                // account's way and clears them, so a kind not listed here follows too), and Email always:
                // an account that never picked reads as Email, and tapping it records the pick, so a first
                // device turning push on keeps it.
                onPick={(d) => (d !== every || d === "email" || base.delivery !== d || Object.keys(cleanPicks(base.channels)).length > 0) && pickEvery(d)}
              />
            </div>
            <div className={s.pilotGrid}>
              {rows.map((info) => {
                const value = alertWay(info.row, base);
                // Nobody asked to hear what is due, but a team that runs it says what was done
                const stillSent = value === "off" ? sentWay(info.row, base, true) : "off";
                return (
                  <AlertRow
                    key={info.row}
                    info={info}
                    value={value}
                    options={channelOptions(reach)}
                    disabled={pending != null}
                    extra={stillSent !== "off" ? ` · A team where it runs still tells you (${CHANNEL_LABEL[stillSent].toLowerCase()})` : null}
                    inherited={stillSent !== "off"}
                    onPick={(ch) => pickRow(info, ch)}
                  />
                );
              })}
            </div>
          </div>
          <MinutesRow
            value={alertMinutes(base)}
            help="Minutes before the night's first tip-off for the lineup alerts. Setting the lineup for you runs at the same time."
            disabled={pending != null}
            onPick={(m) => run("minutes", () => model.patchPrefs(() => ({ alert_minutes_before: m })), demo(`Lineup alerts ${m} min before the first tip-off`))}
          />
          <AddressRow
            stored={base.email}
            placeholder={model.user?.email ?? "you@example.com"}
            help={model.user?.email ? `Blank means your sign-in address, ${model.user.email}.` : "Blank means your sign-in address."}
            disabled={pending != null}
            onSave={(email) => run("email", () => model.patchPrefs(() => ({ email })), demo(email ? `Emails go to ${email}` : "Emails go to your sign-in address"))}
          />
        </>
      )}
    </Block>
  );
}

/**
 * Each team, folded to one row (its name, whether it has picks of its own, how its alerts go) and
 * opening to its own table: every row as the team gets it, a team's own pick marked and handed back
 * one row at a time, plus the team's own timing and address.
 */
export function TeamAlerts({ model }: { model: AccountModel }) {
  const { prefs, teamPrefs, dime, reach, rows } = useAlertReads(model);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const toggle = (id: number) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const base = prefs.data;
  const overrides = teamPrefs.data;
  // Whether Dime runs an automation says which alert there is
  const loading = prefs.loading || teamPrefs.loading || dime.loading;
  const error = prefs.error ?? teamPrefs.error ?? dime.error;

  return (
    <Block title="Per team" note={loading ? "loading…" : `${model.teams.length}`}>
      {error ? (
        <div className={s.formError}>{error}</div>
      ) : loading || !base || !overrides ? (
        <Skeleton rows={3} />
      ) : model.teams.length === 0 ? (
        <div className={s.blockEmpty}>No teams yet.</div>
      ) : (
        <div className={s.autoTeams}>
          {model.teams.map((team) => {
            // What an alert tells of is an automation's work
            const quiet = quietTeam(team);
            if (quiet) return <QuietTeam key={team.team_id} team={team} why={quiet.alerts} />;
            return (
              <TeamAlertCard
                key={team.team_id}
                model={model}
                team={team}
                base={base}
                override={overrides.find((p) => p.team_id === team.team_id)}
                pilot={dime.data?.teams.find((t) => t.team_id === team.team_id) ?? null}
                rows={rows}
                reach={reach}
                open={open.has(team.team_id)}
                onToggle={() => toggle(team.team_id)}
              />
            );
          })}
        </div>
      )}
    </Block>
  );
}

function TeamAlertCard({
  model,
  team,
  base,
  override,
  pilot,
  rows,
  reach,
  open,
  onToggle,
}: {
  model: AccountModel;
  team: TeamResponseData;
  base: NotificationPreference;
  override: NotificationTeamPreference | undefined;
  pilot: AiAutopilotTeam | null;
  rows: readonly AlertRowInfo[];
  reach: PushRead;
  open: boolean;
  onToggle: () => void;
}) {
  const { pending, run } = useRun();
  const name = teamName(team);
  const own = ownAlerts(base, override, rows);
  const inForce = effectivePrefs(base, override);
  const id = team.team_id;

  const settings: TeamSettings = { teamId: id, base, override, pilot };
  /** The automation the alert tells of runs here (Act, or Dime): then an alert is only a way, and nothing asks for it. */
  const runs = ({ row }: AlertRowInfo) => (row === "lineup" || row === "late_scratch" ? levelOf(row, settings) !== "off" : true);
  const pick = (info: AlertRowInfo, channel: AlertChannel | null) =>
    run(info.row, () => model.changeTeam(id, channel ? teamAlertWrite(info.row, channel, runs(info)) : teamAlertHandBack(info.row, runs(info))));
  const backToAccount = () =>
    run("clear", () => {
      const patch = alertsBack(base, override);
      return patch ? model.saveTeamPrefs(id, patch) : model.clearTeamPrefs(id);
    });

  return (
    <div className={s.pilot}>
      <button type="button" className={s.autoHead} aria-expanded={open} onClick={onToggle}>
        <ChevronRight size={14} className={s.autoChevron} aria-hidden />
        <span className={s.itemBody}>
          <span className={s.itemName}>
            <span>{name}</span>
            {own ? <span className={`${dk.chip} ${dk.pv}`}>own settings</span> : <span className={`${dk.chip} ${dk.flat}`}>account&apos;s</span>}
          </span>
          <span className={s.itemSub}>{teamAlertsLine(base, override, rows)}</span>
        </span>
        <span className={s.autoLeague}>{teamLine(team)}</span>
      </button>
      {open ? (
        <>
          <div className={s.pilotGrid} role="group" aria-label={`How each alert about ${name} reaches you`}>
            {rows.map((info) => {
              const mine = ownAlert(info.row, base, override, inForce);
              return (
                <AlertRow
                  key={info.row}
                  info={info}
                  where={name}
                  value={alertOf(info.row, settings).way}
                  options={channelOptions(reach)}
                  disabled={pending != null}
                  inherited={!mine}
                  extra={
                    mine ? (
                      <>
                        {" · "}
                        <span className={s.alertOwn}>this team&apos;s own</span>
                        {" · "}
                        <button type="button" className={s.textLink} disabled={pending != null} onClick={() => pick(info, null)}>
                          use the account&apos;s ({CHANNEL_LABEL[alertWay(info.row, base, runs(info))].toLowerCase()})
                        </button>
                      </>
                    ) : (
                      " · the account's"
                    )
                  }
                  onPick={(ch) => pick(info, ch)}
                />
              );
            })}
          </div>
          <div className={s.alertTeamFoot}>
            <MinutesRow
              value={alertMinutes(inForce)}
              help={override?.alert_minutes_before != null ? "This team's own." : `The account's, ${alertMinutes(base)} min; a pick here is this team's own.`}
              disabled={pending != null}
              inherited={override?.alert_minutes_before == null}
              onPick={(m) => run("minutes", () => model.saveTeamPrefs(id, { alert_minutes_before: m }))}
            />
            <AddressRow
              stored={override?.email ?? null}
              placeholder={base.email ?? model.user?.email ?? "you@example.com"}
              help="Blank means the account's address."
              disabled={pending != null}
              onSave={(email) => run("email", () => model.saveTeamPrefs(id, { email }))}
            />
            {own ? (
              <div className={s.toggleRow}>
                <div className={s.toggleBody}>
                  <span className={s.toggleHelp}>This team has settings of its own here. Handing them back makes it follow the account&apos;s table again.</span>
                </div>
                <button type="button" className={`${dk.btn} ${dk.btnSmall}`} disabled={pending != null} onClick={backToAccount}>
                  {pending === "clear" ? <Loader2 size={12} className={dk.spin} /> : null} Use the account&apos;s
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
