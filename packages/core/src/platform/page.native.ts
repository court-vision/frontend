import { deskOf } from "@cv/core/desks/desk/routes";

let path = "/";
/** The router says where it is each time it moves. */
export const setPath = (p: string) => void (path = p);
export const currentDesk = () => deskOf(path);
