import type { MoodEntry } from "@/features/mood/models/schema";
import Typography from "@mui/joy/Typography";
import { Button, Dialog } from "@gemsforge/ui";


export default function DeleteConfirmDialog({
  onClose,
  onConfirm,
}: {
  entry: MoodEntry;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open
      onClose={onClose}
      title="Confirm Deletion"
      width="sm"
      tone="danger"
      role="alertdialog"
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button tone="danger" onClick={onConfirm}>
            Delete
          </Button>
        </>
      }>
        <Typography textColor="text.primary">
          Are you sure you want to delete this mood entry? This action cannot be
          undone.
        </Typography>
    </Dialog>
  );
}
