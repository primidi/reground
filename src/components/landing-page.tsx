import Link from "next/link";
import { LandingPreview } from "@/components/landing-preview";

const steps = [
  {
    number: "01",
    title: "Name where you are",
    description: "Choose the feeling that is closest to the truth today. There is no right answer.",
  },
  {
    number: "02",
    title: "Meet someone outside work",
    description: "We match you with a peer from another company, where there are no shared career stakes.",
  },
  {
    number: "03",
    title: "Leave it there",
    description: "Each conversation is short and session-based. There are no persistent direct messages.",
  },
];

const principles = [
  {
    title: "Anonymous by design",
    description: "No usernames, profile photos, or public identity. Your email is never shown to a peer.",
  },
  {
    title: "Outside your company",
    description: "A little distance can make room for more honesty when work feels complicated.",
  },
  {
    title: "Built for a moment, not a feed",
    description: "No streaks, status updates, or pressure to keep a conversation going after it ends.",
  },
];

const primaryLinkClass =
  "inline-flex items-center justify-center bg-ink px-5 py-3 text-sm font-medium text-white transition hover:bg-ink/90 focus:outline-none focus:ring-2 focus:ring-sage focus:ring-offset-2 focus:ring-offset-mist";

const textLinkClass =
  "text-sm font-medium text-ink underline underline-offset-4 transition hover:text-sage focus:outline-none focus:ring-2 focus:ring-sage/40";

export function LandingPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-mist">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 sm:px-8 sm:py-8">
        <Link aria-label="Reground home" className="text-sm font-semibold tracking-[0.18em] text-ink focus:outline-none focus:ring-2 focus:ring-sage/40" href="/">
          REGROUND
        </Link>
        <Link className={textLinkClass} href="/login">
          Sign in
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-20 pt-12 sm:px-8 sm:pb-28 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(23rem,0.82fr)] lg:items-center lg:gap-16">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold tracking-[0.18em] text-sage">FOR THE PEOPLE WHO STAYED</p>
          <h1 className="mt-6 max-w-xl text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Layoffs change the people who stay, too.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-sage">
            Reground is a private daily check-in for the guilt, uncertainty, and lost trust that can follow a layoff. When you need it, we connect you with someone outside your company for a short, anonymous conversation.
          </p>
          <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Link className={primaryLinkClass} href="/login">
              Start a quiet check-in
            </Link>
            <p className="text-sm leading-6 text-sage">No public profile. No workplace audience.</p>
          </div>
        </div>
        <LandingPreview />
      </section>

      <section aria-labelledby="how-it-works" className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
          <div className="max-w-xl">
            <p className="text-sm font-semibold tracking-[0.18em] text-sage">HOW IT WORKS</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl" id="how-it-works">
              A small way to stop carrying it alone.
            </h2>
          </div>
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {steps.map((step) => (
              <li className="border-t border-line pt-5" key={step.number}>
                <p className="text-xs font-semibold tracking-[0.18em] text-sage">{step.number}</p>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-3 text-sm leading-6 text-sage">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="principles" className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div>
            <p className="text-sm font-semibold tracking-[0.18em] text-sage">WHY REGROUND</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl" id="principles">
              Built for honesty, not performance.
            </h2>
          </div>
          <div className="space-y-8">
            {principles.map((principle) => (
              <article className="border-t border-line pt-5" key={principle.title}>
                <h3 className="text-lg font-semibold">{principle.title}</h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-sage">{principle.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-[0.18em] text-sage">MAKE A LITTLE ROOM</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              You do not have to make sense of it all before you check in.
            </h2>
            <p className="mt-5 text-base leading-7 text-sage">
              Start with what feels closest today. A short conversation can be enough for this moment.
            </p>
            <Link className={`${primaryLinkClass} mt-8`} href="/login">
              Start a quiet check-in
            </Link>
          </div>
          <p className="mt-12 max-w-2xl text-xs leading-5 text-sage">
            This is peer support, not therapy or crisis care. If you need immediate help, visit{" "}
            <a className="underline underline-offset-2 focus:outline-none focus:ring-2 focus:ring-sage/40" href="https://findahelpline.com/" rel="noreferrer" target="_blank">
              Find A Helpline
            </a>.
          </p>
        </div>
      </section>
    </main>
  );
}
