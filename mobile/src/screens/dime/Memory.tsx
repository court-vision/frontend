import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, type Href } from "expo-router";
import { ACCOUNT_DESK } from "@cv/core/desks/desk/routes";
import { noteGroups, type NoteRow } from "@cv/core/desks/dime/notes";
import { aiMessage, useAiNotesQuery, useDeleteAiNote, useEditAiNote } from "@cv/core/hooks/useAi";
import { NOTE_MAX } from "@cv/core/lib/dime";
import { toast } from "@cv/core/platform/toast";
import type { AiNote } from "@cv/core/types/ai";
import { Btn, T } from "~/ui/bits";
import { MainButton } from "~/ui/main-button";
import { Quiet, Say } from "~/ui/page";
import { FACE, useGrounds, useTheme } from "~/ui/theme";
import { Tray } from "~/ui/tray";
import { KeyboardRoom } from "./Field";
import type { DimeModel } from "./model";
import { useLeave, type Sign } from "./Sign";

/** What Dime keeps between chats: about the user, then about the team. A touch changes a note or lets it go. */
export function MemoryPage({ model }: { model: DimeModel }) {
  const { c } = useTheme();
  const { theirs } = useGrounds();
  const { team, today, seen } = model;
  const notes = useAiNotesQuery(seen, false);
  const groups = useMemo(() => noteGroups(notes.data ?? [], team?.id ?? null, today), [notes.data, team?.id, today]);
  const [note, setNote] = useState<AiNote | null>(null);
  const [open, setOpen] = useState(false);
  const line = { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2 } as const;
  if (model.checkins?.features?.memory === false && !groups.length) {
    return <Say title="Dime's memory is off" say="Turn it on and Dime keeps what matters from one chat to the next." door="Dime's settings" onPress={() => router.push(ACCOUNT_DESK as Href)} />;
  }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      {groups.map((g, i) => (
        <View key={g.teamId ?? "you"}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 29, paddingLeft: 16, paddingRight: 14, backgroundColor: theirs.bg, ...line }}>
            <View accessible accessibilityRole="header"><T size={12} face="semi" ink="text2" grows={1.15}>{g.teamId == null ? "About you" : (team?.name ?? "This team")}</T></View>
            {i === 0 ? <T size={12} ink="text2" grows={1.15}>Your words win over Dime&apos;s</T> : null}
          </View>
          {g.rows.map((r) => <Kept key={r.note.note_id} row={r} onPress={() => { setNote(r.note); setOpen(true); }} />)}
        </View>
      ))}
      {groups.length ? null : <View style={{ padding: 16 }}><Quiet>{notes.isError ? aiMessage(notes.error, "Its notes couldn't be read.") : notes.isLoading ? "Reading its notes…" : "Nothing yet. Dime writes notes as you talk, and you can tell it something to keep."}</Quiet></View>}
      {note ? <NoteTray key={note.note_id} note={note} open={open} onClose={() => setOpen(false)} sign={model.sign} /> : null}
    </ScrollView>
  );
}

function Kept({ row: { note, mine, say, due }, onPress }: { row: NoteRow; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${note.text}. ${mine ? "You" : "Dime"}, ${say}`} accessibilityHint="Change it or let it go" onPress={onPress} style={({ pressed }) => ({ gap: 4, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line2, opacity: pressed ? 0.6 : 1 })}>
      <T size={15} style={{ lineHeight: 20.5 }}>{note.text}</T>
      <T size={12} ink={due ? "text" : "text2"} grows={1.2}><T size={12} face="semi" ink={mine ? "text" : "text2"} grows={1.2}>{mine ? "You" : "Dime"}</T>{` · ${say}`}</T>
    </Pressable>
  );
}

/** One note, to change or let go of. One of Dime's becomes the user's own when it is changed. */
function NoteTray({ note, open, onClose, sign }: { note: AiNote; open: boolean; onClose: () => void; sign: Sign }) {
  const { c } = useTheme();
  const [text, setText] = useState(note.text);
  const edit = useEditAiNote();
  const drop = useDeleteAiNote();
  const clean = text.trim();
  const busy = edit.isPending || drop.isPending;
  const { leave, onClosed } = useLeave(onClose);
  const save = () => leave(() => sign(() => edit.mutate({ noteId: note.note_id, edit: { text: clean } }, { onError: (err) => toast.error(aiMessage(err, "Couldn't save the note")) })));
  const forget = () => leave(() => sign(() => drop.mutate(note.note_id, { onError: (err) => toast.error(aiMessage(err, "Couldn't let go of it")) })));
  return (
    <Tray
      open={open}
      onClose={onClose}
      onClosed={onClosed}
      label="A note of Dime's"
      head={<T size={17} face="semi">{note.author === "user" ? "Your note" : "Dime's note"}</T>}
      foot={
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Btn large busy={busy} onPress={forget}>Forget it</Btn>
            <View style={{ flex: 1 }}><MainButton wide busy={busy || !clean || clean === note.text} onPress={save}>Save</MainButton></View>
          </View>
          <KeyboardRoom />
        </View>
      }
    >
      <TextInput value={text} onChangeText={setText} multiline maxLength={NOTE_MAX} accessibilityLabel="The note" selectionColor={c.accent} maxFontSizeMultiplier={1.4} style={{ minHeight: 96, padding: 16, fontFamily: FACE.sans, fontSize: 17, lineHeight: 24, color: c.text, textAlignVertical: "top" }} />
    </Tray>
  );
}
