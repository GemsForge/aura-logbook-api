import { TextField, type TextFieldProps } from "@gemsforge/ui";
import { useController, type Control, type FieldPathByValue, type FieldPathValue, type FieldValues } from "react-hook-form";

type FormTextFieldProps<TForm extends FieldValues, TName extends FieldPathByValue<TForm, string | null | undefined>> =
  Omit<TextFieldProps, "name" | "value" | "defaultValue" | "onChange" | "onBlur" | "error"> & {
    control: Control<TForm>;
    name: TName;
  };

/**
 * Connects the library's TextField to React Hook Form. TextField reports a string instead of a DOM event,
 * so `register()` cannot drive it. An unset value reads as an empty string, and the field's own validation
 * message is shown and announced. The ref reaches the input, so a failed submit focuses the first error.
 */
export function FormTextField<TForm extends FieldValues, TName extends FieldPathByValue<TForm, string | null | undefined>>({ control, name, ...props }: FormTextFieldProps<TForm, TName>) {
  const { field, fieldState } = useController({ control, name, defaultValue: "" as FieldPathValue<TForm, TName> });
  return <TextField {...props} name={field.name} ref={field.ref} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />;
}
