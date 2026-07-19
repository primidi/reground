"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/utils/supabase/client";

export function AppNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (pathname.startsWith("/chat/")) return null;

  async function signOut() {
    if (signingOut) return;

    setSigningOut(true);
    setError(null);

    const { error: signOutError } = await createClient().auth.signOut();
    if (signOutError) {
      setError("We couldn’t sign you out. Please try again.");
      setSigningOut(false);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="border-b border-line bg-mist">
      <nav aria-label="Account navigation" className="mx-auto flex h-16 max-w-xl items-center justify-between px-6">
        <Link
          className="text-sm font-semibold tracking-[0.18em] text-sage focus:outline-none focus:ring-2 focus:ring-sage/30"
          href="/checkin"
        >
          REGROUND
        </Link>
        <button
          aria-describedby={error ? "sign-out-error" : undefined}
          className="text-sm font-medium text-sage underline underline-offset-4 transition hover:text-ink focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-wait disabled:opacity-60"
          disabled={signingOut}
          onClick={() => void signOut()}
          type="button"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </nav>
      {error ? <p className="mx-auto max-w-xl px-6 pb-4 text-sm text-red-700" id="sign-out-error" role="alert">{error}</p> : null}
    </header>
  );
}
