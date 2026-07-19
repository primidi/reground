import { CheckinForm } from "@/components/checkin-form";

export default function CheckinPage() {
  return (
    <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-xl px-6 py-12 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-tight">How are you arriving today?</h1>
      <p className="mt-4 max-w-md text-base leading-7 text-sage">One quiet check-in can open a short conversation with someone outside your workplace.</p>
      <CheckinForm />
    </main>
  );
}
