import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";

export const metadata: Metadata = {
  title: "Reground | A quiet place to land after layoffs",
  description: "Private, short peer conversations for people carrying the aftermath of layoffs at work.",
};

export default function HomePage() {
  return <LandingPage />;
}
