import { useState, type ComponentType } from "react";
import { useLocalSearchParams } from "expo-router";
import type { LobbyModel, RecapModel, RoomModel } from "@cv/core/desks/draft/model";
import { useDemoLobby, useDemoRecap, useDemoRoom, useLobby, useRecap, useRoom } from "@cv/core/desks/draft/useRooms";
import { demoIdFromSlug } from "@cv/core/lib/draft-demo";
import { useDemo } from "~/demo";

type View<P> = ComponentType<P>;

/** A screen over all of the drafts: the account's, or the sample ones while looking around. */
export const withDrafts = (Shown: View<{ model: LobbyModel }>) =>
  function WithDrafts() {
    return useDemo((s) => s.on) ? <SampleDrafts Shown={Shown} /> : <MyDrafts Shown={Shown} />;
  };
const MyDrafts = ({ Shown }: { Shown: View<{ model: LobbyModel }> }) => <Shown model={useLobby(...useState<number | null>(null))} />;
const SampleDrafts = ({ Shown }: { Shown: View<{ model: LobbyModel }> }) => <Shown model={useDemoLobby(...useState<number | null>(null))} />;

/** A screen of one draft, by the number in its address. A sample one's says that it is (`demo-3`). */
export function useDraftId(): { sample: boolean; id: number } {
  const { id: slug } = useLocalSearchParams<{ id: string }>();
  const sample = demoIdFromSlug(slug);
  return sample != null ? { sample: true, id: sample } : { sample: false, id: Number(slug) || 0 };
}

export const withRoom = (Shown: View<{ model: RoomModel }>) =>
  function WithRoom() {
    const { sample, id } = useDraftId();
    return sample ? <SampleRoom Shown={Shown} id={id} /> : <MyRoom Shown={Shown} id={id} />;
  };
const MyRoom = ({ Shown, id }: { Shown: View<{ model: RoomModel }>; id: number }) => <Shown model={useRoom(id)} />;
const SampleRoom = ({ Shown, id }: { Shown: View<{ model: RoomModel }>; id: number }) => <Shown model={useDemoRoom(id)} />;

export const withRecap = (Shown: View<{ model: RecapModel; room: RoomModel }>) =>
  function WithRecap() {
    const { sample, id } = useDraftId();
    return sample ? <SampleRecap Shown={Shown} id={id} /> : <MyRecap Shown={Shown} id={id} />;
  };
type RecapOf = { Shown: View<{ model: RecapModel; room: RoomModel }>; id: number };
const MyRecap = ({ Shown, id }: RecapOf) => <Shown model={useRecap(id)} room={useRoom(id)} />;
const SampleRecap = ({ Shown, id }: RecapOf) => <Shown model={useDemoRecap(id)} room={useDemoRoom(id)} />;
