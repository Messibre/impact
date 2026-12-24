import { Logo } from "../components/common/Logo";
import { Button } from "../components/ui/Button";

/** Shown when a page breaks, instead of an empty screen. Depends on as little as possible. */
export default function CrashPage() {
  return (
    <main className="mx-auto max-w-page px-4 py-12 sm:px-6 sm:py-20">
      <Logo className="h-12 w-11" />
      <h1 className="mt-6 text-display">Something broke on this page</h1>
      <p className="mt-4 max-w-text text-lg">This is our mistake, not yours. Loading the page again usually helps.</p>
      <Button size="lg" className="mt-8" onClick={() => window.location.reload()}>
        Load the page again
      </Button>
    </main>
  );
}
