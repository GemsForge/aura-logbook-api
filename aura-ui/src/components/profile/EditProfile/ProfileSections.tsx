import { useState, type ReactNode } from "react";
import Accordion from "@mui/joy/Accordion";
import AccordionDetails from "@mui/joy/AccordionDetails";
import AccordionSummary from "@mui/joy/AccordionSummary";
import Box from "@mui/joy/Box";
import Tab from "@mui/joy/Tab";
import TabList from "@mui/joy/TabList";
import Tabs from "@mui/joy/Tabs";
import Typography from "@mui/joy/Typography";
import { useTheme } from "@mui/joy/styles";
import { useMediaQuery } from "@mui/system";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

/** One group of Edit Profile fields. `id` is stable and used for error routing. */
export interface ProfileSection {
  id: string;
  title: string;
  content: ReactNode;
}

interface ProfileSectionsProps {
  sections: ProfileSection[];
  /** Sections open on first render in the phone accordion layout. */
  defaultExpanded: string[];
  /** Section the parent wants revealed (e.g. it holds the first validation error). */
  reveal?: { id: string; nonce: number };
  /** Rendered above the section navigation on desktop. */
  navHeader?: ReactNode;
}

/**
 * Lays out profile sections as accordions below `md` and as a vertical tab nav with one
 * visible panel at `md` and up. Every section stays mounted in both layouts so
 * react-hook-form keeps registered values and validation for hidden fields. Dividers use the
 * interface theme border token so chrome follows the theme, never the aura reveal tint.
 */
export function ProfileSections({ sections, defaultExpanded, reveal, navHeader }: ProfileSectionsProps) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("md"));
  const [expanded, setExpanded] = useState<string[]>(defaultExpanded);
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const [seenNonce, setSeenNonce] = useState(0);

  // Reveal requests are applied during render (not an effect) so the error is visible immediately.
  if (reveal && reveal.nonce !== seenNonce) {
    setSeenNonce(reveal.nonce);
    setActive(reveal.id);
    if (!expanded.includes(reveal.id)) setExpanded([...expanded, reveal.id]);
  }

  if (isPhone) {
    return (
      <Box sx={{ minWidth: 0 }}>
        {sections.map((section) => {
          const open = expanded.includes(section.id);
          return (
            <Accordion
              key={section.id}
              expanded={open}
              onChange={() => setExpanded(open ? expanded.filter((id) => id !== section.id) : [...expanded, section.id])}
              sx={{ listStyle: "none", px: 2, borderTop: "1px solid var(--al-theme-border)" }}>
              <AccordionSummary component="h3" sx={{ m: 0 }} indicator={<ExpandMoreIcon />} slotProps={{ button: { sx: { minHeight: 48, fontSize: "sm", fontWeight: 700 } } }}>
                {section.title}
              </AccordionSummary>
              <AccordionDetails slotProps={{ content: { sx: { gap: 2, minWidth: 0, pb: 2 } } }}>
                {section.content}
              </AccordionDetails>
            </Accordion>
          );
        })}
      </Box>
    );
  }

  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "180px minmax(0, 1fr)", minHeight: 420 }}>
      <Box sx={{ borderRight: "1px solid var(--al-theme-border)", py: 2, pr: 1 }}>
        {navHeader}
        <Tabs
          orientation="vertical"
          value={active}
          onChange={(_, id) => setActive(id as string)}
          sx={{ bgcolor: "transparent" }}>
          <TabList aria-label="Profile sections" disableUnderline>
          {sections.map((section) => (
            <Tab key={section.id} value={section.id} indicatorPlacement="right" id={`profile-${section.id}-tab`} aria-controls={`profile-${section.id}-panel`} sx={{ minHeight: 40, px: 1.5, fontSize: "sm", fontWeight: 600, whiteSpace: "nowrap", color: "text.secondary", "&[aria-selected=true]": { color: "var(--al-theme-primary)", "&::after": { bgcolor: "var(--al-theme-primary)" } } }}>{section.title}</Tab>
          ))}
          </TabList>
        </Tabs>
      </Box>
      {sections.map((section) => (
        <Box
          key={section.id}
          role="tabpanel"
          id={`profile-${section.id}-panel`}
          aria-labelledby={`profile-${section.id}-tab`}
          hidden={active !== section.id}
          sx={{ p: 3, minWidth: 0, flexDirection: "column", gap: 2, display: active === section.id ? "flex" : "none" }}>
          <Typography level="title-md" component="h3" sx={{ fontWeight: 700 }}>{section.title}</Typography>
          {section.content}
        </Box>
      ))}
    </Box>
  );
}
