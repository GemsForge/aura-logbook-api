import Box from "@mui/joy/Box";
import Checkbox from "@mui/joy/Checkbox";
import FormControl from "@mui/joy/FormControl";
import FormHelperText from "@mui/joy/FormHelperText";
import FormLabel from "@mui/joy/FormLabel";
import Input from "@mui/joy/Input";
import Radio from "@mui/joy/Radio";
import RadioGroup from "@mui/joy/RadioGroup";
import Sheet from "@mui/joy/Sheet";
import Switch from "@mui/joy/Switch";
import Typography from "@mui/joy/Typography";
import { AuraInput } from "@/components/ui/AuraInput";
import { BirthplaceSelect } from "./profile/BirthplaceSelect";
import type { Control, FieldErrors, FieldValues, Path } from "react-hook-form";
import { Controller, useWatch, type UseFormSetValue } from "react-hook-form";
import { useGetReferenceDataQuery } from "@/store/referenceDataApi";
import type { PathwayPreferences } from "@/features/auth/models/Auth";
import { PATHWAY_MODULES } from "@/features/pathways/pathwayResources";

type PathwayField = { spiritualPathway: string; pathwayPreferences: PathwayPreferences };
/** Lets a user choose one pathway, discover its modules, and configure optional frameworks in Profile. */
export function MyPathwaySelector<TForm extends FieldValues & PathwayField>({
  control,
  setValue,
  name,
  errorMessage,
  preferenceErrors,
}: {
  control: Control<TForm>;
  name?: Path<TForm>;
  setValue: UseFormSetValue<TForm>;
  errorMessage?: string;
  /** Field-level errors for the selected pathway's optional profile details. */
  preferenceErrors?: FieldErrors<PathwayPreferences>;
}) {
  const { data, isError } = useGetReferenceDataQuery();
  const selected = useWatch({ control, name: (name ?? ("spiritualPathway" as Path<TForm>)) as Path<TForm> }) as string;
  const preferences = useWatch({ control, name: "pathwayPreferences" as Path<TForm> }) as PathwayPreferences;
  const modules = PATHWAY_MODULES[selected as keyof typeof PATHWAY_MODULES] ?? [];

  return (
    <Box sx={{ display: "grid", gap: 1.5 }}>
      <Typography level="body-sm" textColor="text.secondary">Choose one primary pathway. Its modules are enabled by default and appear in your navigation. Turn off any you don’t want to see.</Typography>
      {!data || isError ? <FormHelperText role="alert" sx={{ color: "danger.plainColor" }}>Pathway choices are unavailable. Reload to try again.</FormHelperText> : (
        <Controller
          name={(name ?? ("spiritualPathway" as Path<TForm>)) as Path<TForm>}
          control={control}
          render={({ field }) => (
            <RadioGroup {...field} aria-label="Choose your pathway" value={field.value || ""} onChange={(event) => {
              const value = event.target.value;
              field.onChange(value);
              const allowed = new Set((PATHWAY_MODULES[value as keyof typeof PATHWAY_MODULES] ?? []).map((module) => module.key));
              setValue("pathwayPreferences" as Path<TForm>, { ...preferences, focus: [...allowed] } as TForm[keyof TForm], { shouldDirty: true });
            }}>
              {data.pathways.map((pathway) => (
                <Box key={pathway.key} sx={{ borderBottom: "1px solid var(--al-theme-border)", py: 1 }}>
                  <Radio size="sm" value={pathway.key} label={<Box component="span" sx={{ display: "grid" }}>
                    <Typography component="span" level="title-sm" sx={{ fontWeight: 700 }}>{pathway.displayName}</Typography>
                    <Typography component="span" level="body-xs" textColor="text.secondary">{pathway.description}</Typography>
                  </Box>} />
                  {field.value === pathway.key && <Box sx={{ pl: 4.5, pt: 1 }}>
                    <Typography level="title-sm" sx={{ mt: .5, fontWeight: 700 }}>Your pathway modules</Typography>
                    <Typography level="body-xs" textColor="text.secondary" component="p" sx={{ mt: .25, mb: .75 }}>These are optional areas within {pathway.displayName}. Each can be turned on or off at any time.</Typography>
                    <Controller name={"pathwayPreferences" as Path<TForm>} control={control} render={({ field: preferenceField }) => {
                      const value = preferenceField.value as PathwayPreferences;
                      const focus = value.focus ?? [];
                      return <>
                        {modules.map((module) => <Box key={module.key} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, py: .5 }}>
                          <Box><Typography level="body-sm" textColor="text.primary">{module.label}</Typography>{module.hint && <Typography level="body-xs" textColor="text.secondary">{module.hint}</Typography>}</Box>
                          <Switch size="sm" checked={focus.includes(module.key)} onChange={(event) => preferenceField.onChange({ ...value, focus: event.target.checked ? [...focus, module.key] : focus.filter((key) => key !== module.key) })} slotProps={{ input: { "aria-label": `Show ${module.label}`, role: "switch" } }} />
                        </Box>)}
                        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mt: .5 }}>
                          <Box><Typography level="body-sm" textColor="text.primary">Breathing timer</Typography><Typography level="body-xs" textColor="text.secondary">Shared practice</Typography></Box>
                          <Switch size="sm" checked={value.breathingEnabled !== false} onChange={(event) => preferenceField.onChange({ ...value, breathingEnabled: event.target.checked })} slotProps={{ input: { "aria-label": "Show breathing timer", role: "switch" } }} />
                        </Box>
                        {selected === "energy" && <BirthDetailsFields control={control} errors={preferenceErrors} />}
                        {selected === "faith" && <FaithFrameworkField control={control} />}
                      </>;
                    }} />
                  </Box>}
                </Box>
              ))}
            </RadioGroup>
          )}
        />
      )}
      {errorMessage && <FormHelperText sx={{ color: "danger.plainColor" }}>{errorMessage}</FormHelperText>}
    </Box>
  );
}

/** Stores chart details only when the explicit save choice is on. */
function BirthDetailsFields<TForm extends FieldValues & PathwayField>({ control, errors }: { control: Control<TForm>; errors?: FieldErrors<PathwayPreferences> }) {
  return <Controller name={"pathwayPreferences" as Path<TForm>} control={control} render={({ field }) => {
    const preferences = field.value as PathwayPreferences;
    const save = preferences.saveBirthDetails === true;
    return <Sheet variant="soft" sx={{ mt: 1, p: 1.25, borderRadius: "md" }}>
      <Checkbox size="sm" checked={save} onChange={(event) => field.onChange({ ...preferences, saveBirthDetails: event.target.checked, birthTime: event.target.checked ? preferences.birthTime : "", birthPlace: event.target.checked ? preferences.birthPlace : "" })} label="Save optional birth details" />
      {save && <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1, mt: .5 }}>
        <AuraInput size="sm" label="Birth time" type="time" value={preferences.birthTime ?? ""} onChange={(event) => field.onChange({ ...preferences, birthTime: event.target.value })} error={!!errors?.birthTime} helperText={errors?.birthTime?.message} />
        <BirthplaceSelect value={preferences.birthPlace ?? ""} onChange={(birthPlace) => field.onChange({ ...preferences, birthPlace })} error={errors?.birthPlace?.message} />
      </Box>}
      <FormHelperText sx={{ "--FormHelperText-margin": "0px", mt: 1 }}>Choose your country, state or region, then city. Used only for your chart.</FormHelperText>
    </Sheet>;
  }} />;
}

/** The frameworks a user can pick; the empty value clears the choice. */
const faithOptions = <>
  <option value="">No framework selected</option>
  <option value="christian">Christian</option>
  <option value="muslim">Muslim</option>
  <option value="jewish">Jewish</option>
  <option value="other">Another tradition</option>
  <option value="custom">My own wording</option>
  <option value="neutral">Neutral reflection</option>
</>;

/** Keeps sacred-text content and links tied to a framework the user explicitly selected. */
function FaithFrameworkField<TForm extends FieldValues & PathwayField>({ control }: { control: Control<TForm> }) {
  return <Controller name={"pathwayPreferences" as Path<TForm>} control={control} render={({ field }) => {
    const preferences = field.value as PathwayPreferences;
    return <Box sx={{ mt: 1 }}>
      <Typography level="title-sm" sx={{ mb: .5, fontWeight: 700 }}>Optional reading framework</Typography>
      <FormHelperText sx={{ "--FormHelperText-margin": "0px", mb: 1 }}>Choose a tradition or style for Sacred Texts. You can leave this unset and change it later.</FormHelperText>
      <FormControl size="sm">
        <FormLabel>Reading framework</FormLabel>
        {/* A native select keeps the phone's own picker; Joy has no native Select, so Input renders one in its own frame. */}
        <Input value={preferences.faithTradition ?? ""} onChange={(event) => field.onChange({ ...preferences, faithTradition: event.target.value || null })} slotProps={{ input: { component: "select", children: faithOptions, sx: { "& option": { bgcolor: "background.surface", color: "text.primary" } } } }} />
      </FormControl>
      <FormHelperText sx={{ "--FormHelperText-margin": "0px", mt: 1 }}>Only content and links for your chosen framework appear. “Another tradition” and “My own wording” do not select a sacred text.</FormHelperText>
    </Box>;
  }} />;
}
