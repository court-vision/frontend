import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { draftKeys, readAfterUndo } from "@cv/core/hooks/useDrafts";

test("a recap still on its way when the last pick is undone isn't shown for the one picked instead", async () => {
  const queryClient = new QueryClient();
  const queryKey = draftKeys.recap(7);
  const answers: ((graded: string) => void)[] = [];
  const read = () => queryClient.prefetchQuery({ queryKey, queryFn: () => new Promise<string>((done) => answers.push(done)), staleTime: 300_000 });

  const first = read();
  await readAfterUndo(queryClient, 7);
  const second = read();
  expect(answers).toHaveLength(2);
  answers[1]!("the pick made instead");
  answers[0]!("the undone pick");
  await Promise.all([first, second]);
  expect(queryClient.getQueryData<string>(queryKey)).toBe("the pick made instead");
});
