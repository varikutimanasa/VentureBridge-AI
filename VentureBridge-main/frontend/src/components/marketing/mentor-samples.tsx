"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Stagger, StaggerItem } from "@/components/motion";
import { DemoBadge } from "@/components/ai";
import { DEMO_MENTORS } from "@/lib/demo-data";
import { initials } from "@/lib/utils";

export function MentorCards() {
  return (
    <Stagger className="grid gap-5 md:grid-cols-3">
      {DEMO_MENTORS.map((m) => (
        <StaggerItem key={m.name}>
          <Card className="flex h-full flex-col p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-softblue text-lg font-extrabold text-brand-dark" aria-hidden>
                {initials(m.name)}
              </span>
              <div>
                <h3 className="font-bold leading-tight">{m.name}</h3>
                <Badge variant="outline" className="mt-1">Example profile</Badge>
              </div>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-onblue">Expertise</dt><dd className="font-semibold">{m.expertise}</dd></div>
              <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-onblue">Experience</dt><dd className="font-semibold">{m.years} years</dd></div>
              <div className="flex gap-2"><dt className="w-24 shrink-0 text-muted-onblue">Industry</dt><dd className="font-semibold">{m.industry}</dd></div>
            </dl>
            <div className="mt-5 flex-1" />
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full">View Profile</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{m.name}</DialogTitle>
                  <DialogDescription>{m.expertise}</DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2"><Badge variant="outline">Example profile</Badge><DemoBadge label="Demo data" /></div>
                <p className="text-sm text-muted-onblue">{m.bio}</p>
                <p className="text-sm text-muted-onblue">
                  {m.years} years of experience in {m.industry}. This person is fictional and exists only to show what a mentor profile looks like.
                </p>
              </DialogContent>
            </Dialog>
          </Card>
        </StaggerItem>
      ))}
    </Stagger>
  );
}
