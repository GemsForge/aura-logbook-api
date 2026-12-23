import { Button, Field } from "@gemsforge/ui";
import { useState, type InputHTMLAttributes } from "react";
import { useController, type Control, type FieldPathByValue, type FieldPathValue, type FieldValues } from "react-hook-form";

type PasswordFieldProps<TForm extends FieldValues, TName extends FieldPathByValue<TForm, string | undefined>> =
  Pick<InputHTMLAttributes<HTMLInputElement>, "autoComplete"> & { control: Control<TForm>; name: TName; label: string };

/** Password input for React Hook Form with a button that shows or hides the typed text. */
export function PasswordField<TForm extends FieldValues, TName extends FieldPathByValue<TForm, string | undefined>>({ control, name, label, autoComplete }: PasswordFieldProps<TForm, TName>) {
  const [visible, setVisible] = useState(false);
  const { field, fieldState } = useController({ control, name, defaultValue: "" as FieldPathValue<TForm, TName> });
  return (
    <Field label={label} error={fieldState.error?.message}>
      {(controlProps) => (
        <div className="aura-password">
          <input {...controlProps} {...field} value={field.value ?? ""} type={visible ? "text" : "password"} autoComplete={autoComplete} className="gf-input" />
          <Button variant="ghost" label={visible ? "Hide password" : "Show password"} onClick={() => setVisible((current) => !current)}>
            {visible ? "Hide" : "Show"}
          </Button>
        </div>
      )}
    </Field>
  );
}
