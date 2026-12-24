import { yupResolver } from "@hookform/resolvers/yup";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import * as yup from "yup";
import { FormTextField } from "./FormTextField";
import { PasswordField } from "./PasswordField";

const schema = yup.object({ email: yup.string().required("Email is required"), password: yup.string().required("Password is required") });

function Example({ onSubmit }: { onSubmit: (values: { email: string; password: string }) => void }) {
  const { control, handleSubmit } = useForm<{ email: string; password: string }>({ resolver: yupResolver(schema) });
  return <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))}>
    <FormTextField control={control} name="email" label="Email" />
    <PasswordField control={control} name="password" label="Password" />
    <button>Send</button>
  </form>;
}

describe("form fields", () => {
  it("shows and links the validation message, focuses the first error and submits typed text", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Example onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Send" }));
    const email = screen.getByRole("textbox", { name: "Email" });
    expect(await screen.findByText("Email is required")).toBeVisible();
    expect(email).toHaveFocus();
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription("Email is required");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Password is required");

    await user.type(email, "test@example.com");
    await user.type(screen.getByLabelText("Password"), "synthetic-pass");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledWith({ email: "test@example.com", password: "synthetic-pass" });
  });

  it("reveals and hides the password without losing its text", async () => {
    const user = userEvent.setup();
    render(<Example onSubmit={vi.fn()} />);
    const password = screen.getByLabelText("Password");
    await user.type(password, "synthetic-pass");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveValue("synthetic-pass");
  });
});
