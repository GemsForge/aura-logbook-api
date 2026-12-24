import type { AuraColorDefinition } from "@/features/mood/models/aura";
import type { ReferenceDataConfiguration, ThemeToken } from "@/store/referenceDataApi";

/** API-shaped palette fixtures used to keep presentation tests independent of hard-coded enums. */
export const testAuraDefinitions: AuraColorDefinition[] = [
  { key: "blue", displayName: "Blue", baseHex: "#2196f3", chakraKey: "throat", description: "Clear expression.", isNeutral: false, sortOrder: 1, shades: { 50: "#e3f2fd", 100: "#bbdefb", 200: "#90caf9", 300: "#64b5f6", 400: "#42a5f5", 500: "#2196f3", 600: "#1e88e5", 700: "#1976d2", 800: "#1565c0", 900: "#0d47a1" } },
  { key: "green", displayName: "Green", baseHex: "#4caf50", chakraKey: "heart", description: "Growth and harmony.", isNeutral: false, sortOrder: 2, shades: { 50: "#e8f5e9", 100: "#c8e6c9", 200: "#a5d6a7", 300: "#81c784", 400: "#66bb6a", 500: "#4caf50", 600: "#43a047", 700: "#388e3c", 800: "#2e7d32", 900: "#1b5e20" } },
];

/** Minimal complete token set consumed by Material and Joy theme adapters. Values match the seed after migration 037. */
export const testThemeTokens: ThemeToken[] = [
  ["color.canvas", "#FBF6EC", "color"], ["color.surface", "#FFFCF7", "color"], ["color.surfaceSoft", "#F0E7D9", "color"], ["color.stone", "#CFC1AF", "color"], ["color.ink", "#352D2C", "color"], ["color.inkMuted", "#665D56", "color"], ["color.line", "#CFC1AF", "color"], ["color.focus", "#4C3451", "color"], ["color.terracotta", "#C87961", "color"],
  ["font.body", "'Avenir Next', Avenir, Figtree, 'Segoe UI', system-ui, sans-serif", "font"], ["font.display", "'Cormorant Garamond', Georgia, serif", "font"], ["radius.control", "6px", "radius"], ["radius.card", "16px", "radius"], ["radius.shell", "22px", "radius"], ["shadow.soft", "0 1px 2px rgba(20, 14, 8, 0.06), 0 8px 24px -6px rgba(20, 14, 8, 0.14)", "shadow"], ["shadow.raised", "0 2px 4px rgba(20, 14, 8, 0.06), 0 24px 60px -18px rgba(20, 14, 8, 0.28)", "shadow"],
].map(([key, value, category]) => ({ key, value, category }));

/** Stable reference response shared by UI component tests and their RTK Query store. */
export const testReferenceData: ReferenceDataConfiguration = {
  pathways: [
    { key: "mindfulness", displayName: "Mindful Living", description: "Calm and self-awareness.", sortOrder: 1 },
    { key: "energy", displayName: "Astrology & Energy", description: "Energy and star signs.", sortOrder: 2 },
    { key: "faith", displayName: "Faith & Religion", description: "A journey of faith.", sortOrder: 3 },
  ],
  auras: testAuraDefinitions,
  chakras: [{ key: "throat", displayName: "Throat", description: "Clear communication.", sortOrder: 1, sanskritName: "Viśuddha", bodyLocation: "Throat", colorAssociation: "Blue", elementAssociation: "Space", interpretiveTheme: "Truth and expression", challengeAssociation: "Lies", reflectionPrompt: "What would you like to express?", symbolAssetKey: "chakra-throat", moodAssociationKeys: [] }],
  moods: [
    ["Empowered", "green"], ["Centered", "green"], ["Harmonious", "blue"],
    ["Flowing", "green"], ["Weary", "blue"], ["Tense", "blue"],
    ["Frustrated", "blue"], ["Blocked", "blue"], ["Restless", "blue"],
    ["Disconnected", "blue"], ["Heavy", "blue"], ["Charged", "blue"],
    ["Scattered", "blue"], ["Abundant", "green"], ["Visionary", "green"], ["Neutral", "blue"],
  ].map(([key, auraColor]) => ({ key, icon: `/mood-icons/${key.toLowerCase()}.png`, auraColorKeys: [auraColor], displayName: key, description: `${key} mood`, sortOrder: 1 })),
  themeTokens: testThemeTokens,
  graphics: [{ key: "avatar-1", path: "/avatars/avatar-1.jpg", displayName: "Avatar 1", alternativeText: "Profile illustration", assetType: "avatar" }],
  zodiacSigns: [{ key: "virgo", symbol: "♍", description: "Virgo", element: "earth" }],
};
