/** Shown when a page breaks, instead of an empty screen. */
export default function CrashPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-extrabold">Something broke on this page</h1>
      <p className="mt-3 text-muted">This is our mistake, not yours. Loading the page again usually helps.</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-11 underline">Load again</button>
    </main>
  );
}
