export function LandingPreview() {
  return (
    <section aria-labelledby="preview-title" className="border border-line bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-sage">AN ILLUSTRATIVE SESSION</p>
          <h2 className="mt-2 text-lg font-semibold" id="preview-title">A little room to say it plainly.</h2>
        </div>
        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-sage" aria-hidden="true" />
      </div>

      <div className="mt-6 border border-line bg-mist p-4">
        <p className="text-xs font-medium text-sage">TODAY FEELS CLOSEST TO</p>
        <p className="mt-3 text-base font-medium">Anxious</p>
        <p className="mt-1 text-sm leading-6 text-sage">I&apos;m carrying a lot of uncertainty today.</p>
      </div>

      <div className="mt-5 border-l-2 border-sage pl-4">
        <p className="text-xs font-semibold tracking-[0.14em] text-sage">MATCHED OUTSIDE YOUR COMPANY</p>
        <p className="mt-2 text-sm font-medium">Someone from a company ending in .io</p>
      </div>

      <div className="mt-6 space-y-4" aria-label="Example peer conversation">
        <div className="ml-auto max-w-[86%] bg-ink px-4 py-3 text-sm leading-6 text-white">
          I&apos;ve been trying to act normal, but I&apos;m waiting for the next change.
        </div>
        <div className="max-w-[86%] border border-line px-4 py-3 text-sm leading-6 text-ink">
          That kind of uncertainty can take a real toll. You do not have to carry it silently.
        </div>
      </div>

      <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-sage">
        A short, session-based conversation. No public profile and no company name shared.
      </p>
    </section>
  );
}
