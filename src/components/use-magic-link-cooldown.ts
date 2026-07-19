"use client";

import { useEffect, useState } from "react";

const MAGIC_LINK_COOLDOWN_MS = 60_000;
const MAGIC_LINK_COOLDOWN_STORAGE_KEY = "reground:magic-link-cooldown:v1";

type MagicLinkCooldown = {
  email: string;
  expiresAt: number;
};

export function normalizedEmail(value: string) {
  return value.trim().toLowerCase();
}

function clearStoredCooldown() {
  try {
    window.sessionStorage.removeItem(MAGIC_LINK_COOLDOWN_STORAGE_KEY);
  } catch {
    // The in-memory cooldown still controls this active view.
  }
}

function readCooldown(): MagicLinkCooldown | null {
  try {
    const stored = window.sessionStorage.getItem(MAGIC_LINK_COOLDOWN_STORAGE_KEY);
    if (!stored) return null;

    const parsed: unknown = JSON.parse(stored);
    if (
      !parsed
      || typeof parsed !== "object"
      || !("email" in parsed)
      || !("expiresAt" in parsed)
      || typeof parsed.email !== "string"
      || typeof parsed.expiresAt !== "number"
      || !Number.isFinite(parsed.expiresAt)
      || parsed.email !== normalizedEmail(parsed.email)
      || parsed.expiresAt <= Date.now()
    ) {
      clearStoredCooldown();
      return null;
    }

    return parsed as MagicLinkCooldown;
  } catch {
    clearStoredCooldown();
    return null;
  }
}

export function useMagicLinkCooldown(email: string) {
  const [cooldown, setCooldown] = useState<MagicLinkCooldown | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [announcement, setAnnouncement] = useState("");
  const requestedEmail = normalizedEmail(email);

  useEffect(() => {
    const storedCooldown = readCooldown();
    if (!storedCooldown) return;

    setCooldown(storedCooldown);
    setNow(Date.now());
    setAnnouncement("A magic link was recently requested. Please wait before requesting another link for the same email address.");
  }, []);

  useEffect(() => {
    if (!cooldown) return;
    const activeCooldown = cooldown;

    function updateCooldown() {
      const currentTime = Date.now();
      if (activeCooldown.expiresAt <= currentTime) {
        clearStoredCooldown();
        setCooldown(null);
        setNow(currentTime);
        setAnnouncement("You can request another magic link now.");
        return;
      }

      setNow(currentTime);
    }

    updateCooldown();
    const timer = window.setInterval(updateCooldown, 1_000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const cooldownSeconds = cooldown ? Math.max(0, Math.ceil((cooldown.expiresAt - now) / 1_000)) : 0;
  const isCoolingDownForRequestedEmail = Boolean(
    cooldown
    && cooldown.email === requestedEmail
    && cooldown.expiresAt > Date.now(),
  );

  function startCooldown(address: string, message: string) {
    const nextCooldown = {
      email: normalizedEmail(address),
      expiresAt: Date.now() + MAGIC_LINK_COOLDOWN_MS,
    };

    try {
      window.sessionStorage.setItem(MAGIC_LINK_COOLDOWN_STORAGE_KEY, JSON.stringify(nextCooldown));
    } catch {
      // The in-memory cooldown still prevents duplicate requests in this view.
    }

    setCooldown(nextCooldown);
    setNow(Date.now());
    setAnnouncement(message);
  }

  return {
    announcement,
    cooldownSeconds,
    isCoolingDownForRequestedEmail,
    requestedEmail,
    startCooldown,
  };
}
