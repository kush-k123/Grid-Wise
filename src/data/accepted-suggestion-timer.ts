export const ACCEPTED_SUGGESTION_VISIBLE_MS = 5000;

export function scheduleAcceptedSuggestionRemoval(
  ids: string[],
  remove: (ids: string[]) => void,
): ReturnType<typeof setTimeout> {
  return setTimeout(() => remove(ids), ACCEPTED_SUGGESTION_VISIBLE_MS);
}
