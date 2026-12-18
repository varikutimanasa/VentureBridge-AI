"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsLeft, ChevronsRight, LogOut, Menu, Settings, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/marketing/logo";
import { NavList } from "@/components/app/sidebar";
import { NotificationBell } from "@/components/app/notification-bell";
import { SearchBox } from "@/components/app/search-box";
import { PageSkeleton } from "@/components/states";
import { dashboardPath, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = React.useState(false);
  const [rail, setRail] = React.useState(false);

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const roleSegment = (["entrepreneur", "investor", "mentor"] as Role[]).find((r) => pathname === `/${r}` || pathname.startsWith(`/${r}/`));
    if (roleSegment && roleSegment !== user.role) router.replace(dashboardPath(user.role));
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return (
      <div className="p-6">
        <PageSkeleton />
      </div>
    );
  }

  const profileHref = `/${user.role}/profile`;

  return (
    <div className="flex min-h-screen bg-surface">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-[width] md:flex lg:w-64",
          rail ? "md:w-64" : "md:w-[4.5rem]",
        )}
      >
        <div className={cn("flex h-16 items-center border-b border-line px-4", !rail && "md:justify-center lg:justify-start")}>
          <span className={cn(!rail && "md:hidden lg:inline-flex", rail && "inline-flex")}>
            <Logo href={dashboardPath(user.role)} />
          </span>
          {!rail ? <span className="hidden text-brand md:inline lg:hidden" aria-hidden>VB</span> : null}
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto">
          <div className="hidden lg:block"><NavList role={user.role} showLabels /></div>
          <div className="lg:hidden"><NavList role={user.role} showLabels={rail} /></div>
        </nav>
        <div className="border-t border-line p-3 lg:hidden">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => setRail((r) => !r)} aria-label={rail ? "Collapse sidebar" : "Expand sidebar"}>
            {rail ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <Sheet open={drawer} onOpenChange={setDrawer}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SheetDescription className="sr-only">Main navigation</SheetDescription>
              <div className="flex h-16 items-center border-b border-line px-4">
                <Logo href={dashboardPath(user.role)} />
              </div>
              <div className="overflow-y-auto">
                <NavList role={user.role} showLabels onNavigate={() => setDrawer(false)} />
              </div>
            </SheetContent>
          </Sheet>
          <SearchBox role={user.role} />
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {initials(user.full_name)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <span className="block truncate">{user.full_name}</span>
                  <span className="block truncate text-xs font-normal text-muted-onblue">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href={profileHref}><UserCircle className="h-4 w-4" /> Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings"><Settings className="h-4 w-4" /> Settings</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void logout()}>
                  <LogOut className="h-4 w-4" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
