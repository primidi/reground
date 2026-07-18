import { LoginForm } from "@/components/login-form";

export default function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  const initialError = searchParams.error === "auth" ? "We couldn’t complete that sign-in. Please request another magic link." : undefined;
  return <main className="min-h-screen px-6 py-12 sm:px-10"><div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-md flex-col justify-center"><p className="mb-10 text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">A little room to land.</h1><p className="mt-4 max-w-sm text-base leading-7 text-sage">A private, low-pressure place to check in with someone who understands.</p><div className="mt-10"><LoginForm initialError={initialError} /></div></div></main>;
}
