"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-section">Something went wrong</h1>
      <p className="max-w-md text-muted-onblue">An unexpected error occurred. You can try again.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
