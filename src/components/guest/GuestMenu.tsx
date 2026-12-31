"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Popover from "@radix-ui/react-popover";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogIn, Trash2, UserPlus } from "lucide-react";
import { useDeskPortal } from "@/components/desk/DeskFrame";
import { forgetGuest } from "@cv/core/lib/guest";
import dk from "@/components/desk/desk.module.css";
import s from "./guest.module.css";

/** What a guest has in the bar where an account's door would be: the way to an account, and out. */
export function GuestMenu() {
  const container = useDeskPortal();
  const queryClient = useQueryClient();
  const desk = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={dk.ghost} title="You're looking around without an account: nothing here can be sent to ESPN">
          <span className={s.who}>
            Guest
            <span className={s.readOnly}>Read only</span>
          </span>
          <ChevronDown size={14} className={dk.chev} />
        </button>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content className={`${dk.menu} ${s.menu}`} align="end" sideOffset={6} collisionPadding={8}>
          <div className={dk.menuHead}>
            <span className={dk.menuTitle}>You&apos;re a guest</span>
            <span className={s.note}>Your league is read only. With an account you can set lineups and make pickups.</span>
          </div>
          <div className={dk.menuList}>
            <Link href="/sign-up" className={dk.menuItem} onClick={() => setOpen(false)}>
              <UserPlus size={13} className={dk.chev} />
              <span className={dk.grow}>Make an account</span>
            </Link>
            <Link href={`/sign-in?redirect_url=${encodeURIComponent(desk)}`} className={dk.menuItem} onClick={() => setOpen(false)}>
              <LogIn size={13} className={dk.chev} />
              <span className={dk.grow}>Sign in</span>
            </Link>
            <div className={dk.menuSep} />
            <button
              type="button"
              className={dk.menuItem}
              onClick={() => {
                setOpen(false);
                void forgetGuest(queryClient);
              }}
            >
              <Trash2 size={13} className={dk.chev} />
              <span className={dk.grow}>Forget this league</span>
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
