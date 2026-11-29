import "server-only";
import { createClient, getCurrentUser } from "./supabase/server";

// Records that the signed-in visitor ran this search, so we can count real
// users (an account that searched at least once). Signed-out visitors, a
// missing table, or any error are ignored: logging must never break search.
export async function logSearch(messages: string[]): Promise<void> {
  const query = messages.at(-1);
  if (!query) return;
  try {
    const supabase = await createClient();
    const user = supabase ? await getCurrentUser(supabase) : null;
    if (!supabase || !user) return;
    const { error } = await supabase.from("search_events").insert({ user_id: user.id, query });
    if (error) console.warn("[search-log] couldn't save:", error.message);
  } catch (e) {
    console.warn("[search-log] couldn't save:", e instanceof Error ? e.message : e);
  }
}
