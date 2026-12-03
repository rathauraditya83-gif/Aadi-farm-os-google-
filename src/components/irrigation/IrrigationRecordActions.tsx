import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { softDeleteIrrigation } from "@/lib/services/irrigations";
import type { UUID } from "@/lib/db/types";

interface Props {
  irrigationId: UUID;
  farmerName: string;
  returnTo: "profile" | "list";
  compact?: boolean;
}

export function IrrigationRecordActions({
  irrigationId,
  farmerName,
  returnTo,
  compact = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    setBusy(true);
    try {
      await softDeleteIrrigation(irrigationId);
      toast.success("Irrigation moved to Trash");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete irrigation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button
        asChild
        variant="outline"
        size={compact ? "icon" : "sm"}
        className={compact ? "h-10 w-10 rounded-xl" : "h-10 rounded-xl px-3"}
        title="Edit irrigation"
      >
        <Link
          to="/irrigation/$id/edit"
          params={{ id: irrigationId }}
          search={{ from: returnTo }}
          aria-label="Edit irrigation"
        >
          <Pencil className="h-4 w-4" />
          {!compact ? <span>Edit</span> : null}
        </Link>
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size={compact ? "icon" : "sm"}
            className={compact ? "h-10 w-10 rounded-xl text-destructive" : "h-10 rounded-xl px-3 text-destructive"}
            aria-label="Delete irrigation"
            title="Delete irrigation"
          >
            <Trash2 className="h-4 w-4" />
            {!compact ? <span>Delete</span> : null}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Move irrigation to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              This irrigation entry for {farmerName} will be hidden from irrigation lists, ledger, dashboard, and reports. You can restore it later from More → Trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirmDelete()}>
              {busy ? "Moving…" : "Move to Trash"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}