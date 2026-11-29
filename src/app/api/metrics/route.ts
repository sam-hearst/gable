import { NextResponse } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/config";

// Public aggregate counts for the Startup Studio leaderboard. No auth and no
// personal data: just numbers, read live from the database.
//   signups      confirmed accounts
//   active_users accounts that ran at least one search (our core action)
//   waitlist     distinct waitlist emails (not accounts)
//   page_views   0 until we wire it to Google Analytics
export async function GET() {
  const empty = { signups: 0, active_users: 0, waitlist: 0, page_views: 0 };
  if (!supabaseConfigured) return NextResponse.json(empty);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_metrics`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        "content-type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    });
    if (!res.ok) return NextResponse.json(empty);
    const m = (await res.json()) as Partial<typeof empty>;
    return NextResponse.json({
      signups: Number(m.signups ?? 0),
      active_users: Number(m.active_users ?? 0),
      waitlist: Number(m.waitlist ?? 0),
      page_views: 0,
    });
  } catch {
    return NextResponse.json(empty);
  }
}
