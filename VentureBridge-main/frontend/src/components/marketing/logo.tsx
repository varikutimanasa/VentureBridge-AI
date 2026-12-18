import Link from "next/link";
import { Network } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-extrabold tracking-tight text-ink", className)} aria-label="VentureBridge AI home">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
        <Network className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="text-lg">
        VentureBridge <span className="text-brand">AI</span>
      </span>
    </Link>
  );
}
