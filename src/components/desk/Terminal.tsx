"use client";

/*
 * MOCK: the terminal pane, drawn from scripted scenes (terminal-scenes.tsx) so the look can be
 * judged on the real desks before any shell is built. `?term=<scene>` on a demo desk opens it.
 */

import { useEffect, useState } from "react";
import { ArrowUp, ChevronsUpDown, X } from "lucide-react";
import { SCENES, type Scene } from "./terminal-scenes";
import t from "./terminal.module.css";

/** The scene the URL asks for, read after hydration (so the server render stays the plain desk). */
export function useTerminalScene(): Scene | null {
  const [scene, setScene] = useState<Scene | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("term");
    setScene(id && id in SCENES ? SCENES[id] : null);
  }, []);
  return scene;
}

export function TerminalPane({ scene }: { scene: Scene }) {
  return (
    <>
      {scene.feed ? (
        <section className={t.pane} style={{ height: scene.height ?? 400 }} aria-label="Terminal">
          <span className={t.grip} aria-hidden />
          <div className={t.head}>
            <span className={t.title}>TERMINAL</span>
            <span className={t.crumbs}>
              {scene.cwd.split("/").flatMap((seg, i) => (i ? [<span key={`s${i}`}>/</span>, <span key={i}>{seg}</span>] : [<span key={i}>{seg}</span>]))}
            </span>
            <span className={t.spacer} />
            <span className={t.ctx}>
              context <b>{scene.context}</b>
            </span>
            <span className={t.icons}>
              <span className={t.icon} title="Full height (⌃⏎)">
                <ChevronsUpDown size={13} />
              </span>
              <span className={t.icon} title="Close (`)">
                <X size={13} />
              </span>
            </span>
          </div>
          <div className={t.scroll}>
            <div className={t.feed}>{scene.feed}</div>
          </div>
        </section>
      ) : null}
      {scene.phone ? (
        <section className={t.phoneBar} aria-label="Command bar">
          {scene.phone.feed ? <div className={t.phoneFeed}>{scene.phone.feed}</div> : null}
          {scene.phone.chips ? (
            <div className={t.chips}>
              {scene.phone.chips.map((c, i) => (
                <span key={c} className={t.chip} data-on={i === 0 ? "" : undefined}>
                  {c}
                </span>
              ))}
            </div>
          ) : null}
          <div className={t.inputRow}>
            <span className={t.cwd}>{scene.phone.cwd}</span>
            <span className={t.dim}>❯</span>
            <span>
              {scene.phone.input}
              <span className={t.cursor} />
            </span>
            <span className={t.send}>
              <ArrowUp size={15} />
            </span>
          </div>
        </section>
      ) : null}
    </>
  );
}
