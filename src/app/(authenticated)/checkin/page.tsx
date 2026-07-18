import { CheckinForm } from "@/components/checkin-form";

export default function CheckinPage() {
  return (
    <main className="mx-auto min-h-screen max-w-xl px-6 py-12 sm:py-20">
      <p className="text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p>
      <h1 className="mt-10 text-3xl font-semibold tracking-tight">How are you arriving today?</h1>
      <p className="mt-4 max-w-md text-base leading-7 text-sage">One quiet check-in can open a short conversation with someone outside your workplace.</p>
      <CheckinForm />
    </main>
  );
}
