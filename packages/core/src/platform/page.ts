import { deskOf } from "@cv/core/desks/desk/routes";

/** The desk on screen: the API counts who uses each in a day. */
export const currentDesk = () => (typeof window === "undefined" ? undefined : deskOf(window.location.pathname));
