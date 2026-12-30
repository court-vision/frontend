"use client";

import { Component } from "react";
import { useLastVisitEnds } from "@/hooks/useLastVisit";
import { useLastVisit } from "@/lib/last-visit";
import { captureError } from "@/lib/report-error";

/** On every desk: what Home kept goes when whose it is does. Draws nothing. */
export function LastVisitEnds() {
  useLastVisitEnds();
  return null;
}

/**
 * What an older build kept may lack what this one reads, and drawing it would then break Home on every
 * visit. So when Home breaks while something is kept, that is dropped and Home drawn once more without it.
 * Breaking again is Home's own fault, and the page's error screen has it.
 */
export class LastVisitGuard extends Component<{ children: React.ReactNode }, { broke: { error: unknown } | null }> {
  state = { broke: null as { error: unknown } | null };

  static getDerivedStateFromError(error: unknown) {
    return { broke: { error } };
  }

  componentDidCatch(error: unknown) {
    if (!useLastVisit.getState().last) return;
    captureError(error);
    useLastVisit.getState().forget();
    this.setState({ broke: null });
  }

  render() {
    const { broke } = this.state;
    if (!broke) return this.props.children;
    if (useLastVisit.getState().last) return null;
    throw broke.error;
  }
}
