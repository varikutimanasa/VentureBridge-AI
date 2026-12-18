"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";

export function useToggleSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }) =>
      saved ? api.del(`/saved-startups/${id}`) : api.post("/saved-startups", { startup_id: id }),
    onSuccess: (_d, v) => {
      toast.success(v.saved ? "Removed from saved startups" : "Saved");
      void qc.invalidateQueries({ queryKey: ["discover"] });
      void qc.invalidateQueries({ queryKey: ["discover-one"] });
      void qc.invalidateQueries({ queryKey: ["saved"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast.error(errorMessage(e, "Could not update your saved startups.")),
  });
}

/** Invalidates everything that shows connections, mentorships or sessions. */
export function useInvalidateNetwork() {
  const qc = useQueryClient();
  return () => {
    for (const k of ["connections", "mentorships", "sessions", "dashboard", "discover-one", "threads", "notifications", "mentors", "investors"]) {
      void qc.invalidateQueries({ queryKey: [k] });
    }
  };
}
