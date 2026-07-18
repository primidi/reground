export default function ChatLoading() {
  return (
    <main aria-busy="true" aria-label="Loading chat" className="mx-auto min-h-screen max-w-2xl px-4 py-4 sm:px-6 sm:py-6">
      <div className="border-b border-line pb-5">
        <div className="h-3 w-24 animate-pulse bg-line" />
        <div className="mt-5 h-5 w-56 animate-pulse bg-line" />
        <div className="mt-3 h-3 w-36 animate-pulse bg-line" />
      </div>
      <div className="space-y-5 py-6">
        <div className="h-16 max-w-sm animate-pulse bg-white" />
        <div className="ml-auto h-12 max-w-xs animate-pulse bg-line" />
      </div>
      <div className="border-t border-line pt-4"><div className="h-12 animate-pulse bg-white" /></div>
    </main>
  );
}
