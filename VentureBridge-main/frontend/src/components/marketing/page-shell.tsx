export function PageShell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <>
      <section className="border-b border-line bg-gradient-to-b from-white to-surface py-14">
        <div className="container max-w-3xl">
          <h1 className="text-section text-ink">{title}</h1>
          {intro ? <p className="mt-3 text-[17px] text-muted-onblue">{intro}</p> : null}
        </div>
      </section>
      <div className="container max-w-3xl space-y-8 py-12">{children}</div>
    </>
  );
}

export function Prose({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-bold text-ink">{title}</h2>
      <div className="space-y-2 text-[15px] text-muted-onblue">{children}</div>
    </section>
  );
}
