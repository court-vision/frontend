import { useEffect, useRef } from "react";

/** Whether the page is still there: an answer that comes after its person left must not take them off the next one. */
export function useOpen() {
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return open;
}
