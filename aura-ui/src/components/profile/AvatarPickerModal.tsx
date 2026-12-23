import type { GraphicAsset } from "@/store/referenceDataApi";
import Avatar from "@mui/joy/Avatar";
import Box from "@mui/joy/Box";
import Tab from "@mui/joy/Tab";
import TabList from "@mui/joy/TabList";
import Tabs from "@mui/joy/Tabs";
import Typography from "@mui/joy/Typography";
import { useState } from "react";
import { AuraModal } from "../ui/AuraModal";
import { AuraButton as Button } from "../ui/AuraButton";
import { AuraInput as TextField } from "../ui/AuraInput";

interface AvatarPickerModalProps {
  open: boolean;
  onClose: () => void;
  avatars: GraphicAsset[];
  userInitials: string;
  onSelect: (value: string) => void;
  auraBg: string;
}

export function AvatarPickerModal({
  open,
  onClose,
  avatars,
  userInitials,
  onSelect,
  auraBg,
}: AvatarPickerModalProps) {
  const [tab, setTab] = useState<"image" | "initials">("image");
  const [initials, setInitials] = useState(userInitials);

  return (
    <AuraModal open={open} onClose={onClose} title="Select an Avatar" size="sm">
      <Box sx={{ py: 1 }}>
        <Typography level="title-sm" gutterBottom>
          Pick a profile picture
        </Typography>

        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value as "image" | "initials")}
          sx={{ mb: 2, bgcolor: "transparent" }}>
          <TabList sx={{ justifyContent: "center" }}>
            <Tab value="image">Image</Tab>
            <Tab value="initials">Initials</Tab>
          </TabList>
        </Tabs>

        {tab === "image" ? (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
            {avatars.map((img) => (
              <Box key={img.key}>
                <Avatar
                  src={img.path}
                  alt={img.alternativeText || img.displayName}
                  sx={{ width: 60, height: 60, cursor: "pointer" }}
                  onClick={() => {
                    onSelect(img.path);
                    onClose();
                  }}
                />
              </Box>
            ))}
          </Box>
        ) : (
          <Box sx={{ textAlign: "center" }}>
            <TextField
              value={initials}
              onChange={(e) =>
                setInitials(e.target.value.toUpperCase().slice(0, 3))
              }
              label="Initials"
              placeholder="AB"
              sx={{ mb: 2 }}
            />

            <Box sx={{ mb: 2 }}>
              <Avatar
                sx={{
                  color: "background.body",
                  bgcolor: auraBg,
                  width: 72,
                  height: 72,
                  mx: "auto",
                }}>
                {initials}
              </Avatar>
            </Box>

            <Button
              variant="contained"
              disabled={!initials}
              onClick={() => {
                onSelect(initials);
                onClose();
              }}>
              Select Initials
            </Button>
          </Box>
        )}
      </Box>
    </AuraModal>
  );
}
