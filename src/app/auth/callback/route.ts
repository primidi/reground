import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { companyDomainFromEmail } from "@/utils/profile";

function safeInternalPath(value: string | null, origin: string) {
  if (!value) return "/checkin";
  try {
    const target = new URL(value, origin);
    if (target.origin !== origin || !target.pathname.startsWith("/")) return "/checkin";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/checkin";
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeInternalPath(url.searchParams.get("next"), url.origin);
  const supabase = await createClient();
  if (!code) return NextResponse.redirect(new URL("/login?error=auth", url.origin));

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) return NextResponse.redirect(new URL("/login?error=auth", url.origin));

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.email) return NextResponse.redirect(new URL("/login?error=auth", url.origin));

  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({ id: user.id, email: user.email, company_domain: companyDomainFromEmail(user.email), is_seed: false }, { onConflict: "id", ignoreDuplicates: true });
  if (profileError) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=auth", url.origin));
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
