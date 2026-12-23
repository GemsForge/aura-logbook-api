-- Align the seeded theme values from migration 010 with the GemsForge UI library (@gemsforge/tokens 0.8.0):
-- the Aurora light palette, the shared body stack, the Prism Garden heading serif, radii and shadows.
-- Each statement matches the old seeded value, so a customized token keeps its value and a rerun changes nothing.
-- Rose, orchid and turquoise already equal the library's prism hues. Sage, terracotta, amber, blueGray and
-- berry have no library equivalent and stay Aura's own.
-- aura-ui/src/theme/themeTokenSeed.test.ts fails when these values and the installed library differ.
UPDATE ThemeTokens SET TokenValue = '#FBF6EC' WHERE TokenKey = 'color.canvas' AND TokenValue = '#F7F2EA';
UPDATE ThemeTokens SET TokenValue = '#F0E7D9' WHERE TokenKey = 'color.surfaceSoft' AND TokenValue = '#EDE5D9';
UPDATE ThemeTokens SET TokenValue = '#CFC1AF' WHERE TokenKey = 'color.stone' AND TokenValue = '#DED3C3';
UPDATE ThemeTokens SET TokenValue = '#CFC1AF' WHERE TokenKey = 'color.line' AND TokenValue = '#D9CEC0';
UPDATE ThemeTokens SET TokenValue = '#4C3451' WHERE TokenKey = 'color.focus' AND TokenValue = '#654A5D';
UPDATE ThemeTokens SET TokenValue = '''Avenir Next'', Avenir, Figtree, ''Segoe UI'', system-ui, sans-serif' WHERE TokenKey = 'font.body' AND TokenValue = 'Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
UPDATE ThemeTokens SET TokenValue = '''Cormorant Garamond'', Georgia, serif' WHERE TokenKey = 'font.display' AND TokenValue = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
UPDATE ThemeTokens SET TokenValue = '6px' WHERE TokenKey = 'radius.control' AND TokenValue = '0.625rem';
UPDATE ThemeTokens SET TokenValue = '16px' WHERE TokenKey = 'radius.card' AND TokenValue = '1rem';
UPDATE ThemeTokens SET TokenValue = '22px' WHERE TokenKey = 'radius.shell' AND TokenValue = '1.5rem';
UPDATE ThemeTokens SET TokenValue = '0 1px 2px rgba(20, 14, 8, 0.06), 0 8px 24px -6px rgba(20, 14, 8, 0.14)' WHERE TokenKey = 'shadow.soft' AND TokenValue = '0 1px 2px rgba(53, 45, 44, 0.06), 0 12px 36px rgba(95, 76, 61, 0.08)';
UPDATE ThemeTokens SET TokenValue = '0 2px 4px rgba(20, 14, 8, 0.06), 0 24px 60px -18px rgba(20, 14, 8, 0.28)' WHERE TokenKey = 'shadow.raised' AND TokenValue = '0 18px 48px rgba(78, 62, 51, 0.14)';
