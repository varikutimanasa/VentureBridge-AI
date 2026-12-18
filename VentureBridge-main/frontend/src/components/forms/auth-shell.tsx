import { Card } from "@/components/ui/card";

export function AuthShell({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="bg-gradient-to-b from-white to-surface py-12 sm:py-16">
      <div className={`container ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-muted-onblue">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </Card>
      </div>
    </div>
  );
}

/** Applies backend field errors to a react-hook-form instance. */
export function applyFieldErrors(
  details: { field: string; message: string }[],
  setError: (name: never, e: { message: string }) => void,
  known: string[],
): boolean {
  let applied = false;
  for (const d of details) {
    const name = d.field.split(".").pop() ?? d.field;
    if (known.includes(name)) {
      setError(name as never, { message: d.message });
      applied = true;
    }
  }
  return applied;
}
