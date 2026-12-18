import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-6 text-center">
      <p className="text-sm font-bold text-brand">404</p>
      <h1 className="text-section">Page not found</h1>
      <p className="max-w-md text-muted-onblue">The page you are looking for does not exist or you do not have access to it.</p>
      <Button asChild>
        <Link href="/">Back to home</Link>
      </Button>
    </main>
  );
}
