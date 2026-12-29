"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SegRail } from "@/components/desk/SegRail";
import { userMessage } from "@/lib/api-error";
import { sportOf } from "@/lib/sports";
import { alertMinutes, clearPatch, effectivePrefs, hasOwn, NOTIFICATION_FIELDS, teamAlertsLine, teamLine, teamName } from "@/lib/account";
import {
  CHANNEL_LABEL,
  DELIVERIES,
  accountChannel,
  alertKinds,
  channelOptions,
  cleanPicks,
  everyAlert,
  everyToast,
  pickToast,
  pushBlocked,
  teamChannel,
  teamPick,
  withPick,
  type AlertKindInfo,
  type ChannelOption,
  type PushRead,
} from "@/lib/alert-channels";
import type { AlertChannel, Delivery, NotificationPreference, NotificationTeamPreference } from "@/types/notifications";
import type { TeamResponseData } from "@/types/team";
import type { AccountModel } from "./model";
import { Block, Skeleton, StillTeam } from "./blocks";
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
  const reach: PushRead = push.data ? { enabled: push.data.enabled, devices: push.data.devices.length } : push.error ? "failed" : "loading";
  return { prefs, teamPrefs, reach, kinds: alertKinds(!!dime.data) };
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
 * One kind's row: its name, when it goes, and its rail. `extra` follows the help (a team's "own pick").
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
  info: AlertKindInfo;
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
 * The account's table: "Every alert" (the way for every kind the account hasn't picked one for)
 * over a row per kind of alert, each Off, Email, Push or Both, saved as it is picked. Under it, how
 * early the tip-off alerts go and the address emails go to.
 */
export function AccountAlerts({ model }: { model: AccountModel }) {
  const { prefs, reach, kinds } = useAlertReads(model);
  const { pending, run } = useRun();
  const base = prefs.data;
  const devices = typeof reach === "object" ? reach.devices : 0;
  const demo = (line: string) => (model.demo ? `${line} (demo)` : line);

  const pickRow = (info: AlertKindInfo, channel: AlertChannel) =>
    run(info.kind, () => model.patchPrefs((cur) => ({ channels: withPick(cur.channels, info.kind, channel) })), demo(pickToast(info.label, channel)));
  // Every row at once: the account's way, with its picks cleared (a team's own stay)
  const pickEvery = (delivery: Delivery) => run("every", () => model.patchPrefs(() => ({ delivery, channels: {} })), demo(everyToast(delivery, devices)));

  const every = base ? everyAlert((k) => accountChannel(base, k), kinds) : null;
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
              {kinds.map((info) => (
                <AlertRow
                  key={info.kind}
                  info={info}
                  value={accountChannel(base, info.kind)}
                  options={channelOptions(info, reach)}
                  disabled={pending != null}
                  onPick={(ch) => pickRow(info, ch)}
                />
              ))}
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
  const { prefs, teamPrefs, reach, kinds } = useAlertReads(model);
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
  const loading = prefs.loading || teamPrefs.loading;
  const error = prefs.error ?? teamPrefs.error;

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
            const sport = sportOf(team.league_info?.sport);
            if (!sport.does.automation) return <StillTeam key={team.team_id} team={team} why={`No alerts about a ${sport.name.toLowerCase()} team yet.`} />;
            return (
              <TeamAlertCard
                key={team.team_id}
                model={model}
                team={team}
                base={base}
                override={overrides.find((p) => p.team_id === team.team_id)}
                kinds={kinds}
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
  kinds,
  reach,
  open,
  onToggle,
}: {
  model: AccountModel;
  team: TeamResponseData;
  base: NotificationPreference;
  override: NotificationTeamPreference | undefined;
  kinds: readonly AlertKindInfo[];
  reach: PushRead;
  open: boolean;
  onToggle: () => void;
}) {
  const { pending, run } = useRun();
  const name = teamName(team);
  const own = hasOwn(override, NOTIFICATION_FIELDS);
  const inForce = effectivePrefs(base, override);
  const id = team.team_id;

  const pick = (info: AlertKindInfo, channel: AlertChannel | null) => run(info.kind, () => model.pickTeamChannel(id, info.kind, channel));
  const backToAccount = () =>
    run("clear", () => {
      const patch = clearPatch(override, NOTIFICATION_FIELDS);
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
          <span className={s.itemSub}>{teamAlertsLine(base, override, kinds)}</span>
        </span>
        <span className={s.autoLeague}>{teamLine(team)}</span>
      </button>
      {open ? (
        <>
          <div className={s.pilotGrid} role="group" aria-label={`How each alert about ${name} reaches you`}>
            {kinds.map((info) => {
              const mine = teamPick(override, info.kind);
              return (
                <AlertRow
                  key={info.kind}
                  info={info}
                  where={name}
                  value={teamChannel(base, override, info.kind)}
                  options={channelOptions(info, reach)}
                  disabled={pending != null}
                  inherited={!mine}
                  extra={
                    mine ? (
                      <>
                        {" · "}
                        <span className={s.alertOwn}>this team&apos;s own</span>
                        {" · "}
                        <button type="button" className={s.textLink} disabled={pending != null} onClick={() => pick(info, null)}>
                          use the account&apos;s ({CHANNEL_LABEL[accountChannel(base, info.kind)].toLowerCase()})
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
