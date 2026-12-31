"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Toaster } from "sonner";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { Snowfall } from "./Christmas";
import { LeafFall } from "./FallLeaves";
import { Tooltip } from "./Tooltip";
import { themeChristmas, themeLeaves } from "@cv/core/desks/desk/themes";
import { useDeskScheme, useDeskTheme } from "./useDeskTheme";
import dk from "./desk.module.css";

const PortalContext = createContext<HTMLElement | null>(null);

/** Where a desk's popovers and dialogs portal to: inside the frame, so its tokens apply. */
export function useDeskPortal(): HTMLElement | null {
  return useContext(PortalContext);
}

/**
 * The one element every desk renders inside: tokens, theme, fonts (from the
 * layout's class), the desk's own toasts and its tooltip.
 */
export function DeskFrame({ className, children }: { className?: string; children: React.ReactNode }) {
  const theme = useDeskTheme((s) => s.theme);
  const scheme = useDeskScheme();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    void useDeskTheme.persist.rehydrate();
  }, []);
  return (
    <div ref={setEl} className={`${dk.root} ${dk.tokens} ${className ?? ""}`} data-theme={theme} data-desk-root="">
      <PortalContext.Provider value={el}>{children}</PortalContext.Provider>
      {/* Keyed by theme, so switching to a theme with leaves plays its fall again. */}
      {themeLeaves(theme) ? <LeafFall key={theme} /> : null}
      {/* Not keyed: the snow keeps falling when T swaps Peppermint for Evergreen. */}
      {themeChristmas(theme) ? <Snowfall /> : null}
      <Tooltip className={dk.tip} />
      <Toaster
        theme={scheme}
        position="bottom-right"
        // A phone's frame ends in the desk tabs: the toasts stand above them (desk.module.css sets the room).
        // The terminal beside the desk keeps its width clear of them (`--terminal-side`, Terminal.tsx).
        offset={{ top: 40, right: "calc(40px + var(--terminal-side, 0px))", bottom: "var(--desk-toast-bottom, 40px)", left: 40 }}
        mobileOffset={{ top: 16, right: 16, bottom: "var(--desk-toast-bottom, 16px)", left: 16 }}
        gap={8}
        icons={{
          success: <CheckCircle2 size={14} />,
          error: <XCircle size={14} />,
          warning: <AlertTriangle size={14} />,
          info: <Info size={14} />,
          loading: <Loader2 size={14} className={dk.spin} />,
        }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast: dk.toast,
            title: dk.toastTitle,
            description: dk.toastDescription,
            icon: dk.toastIcon,
            actionButton: dk.toastAction,
            cancelButton: dk.toastAction,
          },
        }}
      />
    </div>
  );
}
