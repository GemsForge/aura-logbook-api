// Step 2 of account recovery (#329): choose a new password from the emailed link.
import { yupResolver } from "@hookform/resolvers/yup";
import Box from "@mui/joy/Box";
import Link from "@mui/joy/Link";
import Sheet from "@mui/joy/Sheet";
import Typography from "@mui/joy/Typography";
import { Button } from "@gemsforge/ui";
import { FormTextField } from "@/components/form/FormTextField";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { AuthApi } from "../api/AuthApi";
import {
  resetPasswordSchema,
  type ResetPasswordFormData,
} from "../features/auth/models/PasswordResetSchema";

/** Shown for missing, altered, expired, or already-used tokens; the API does not distinguish them. */
export const INVALID_RESET_LINK =
  "This reset link is invalid or has expired. Please request a new one.";

/**
 * Reads `?token=` and submits it with a new + confirm password (8–72, matching registration).
 * The token is only sent to the API; it is never stored client-side.
 */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : INVALID_RESET_LINK);
  const successRef = useRef<HTMLParagraphElement>(null);
  const { control, handleSubmit } = useForm<ResetPasswordFormData>({
    resolver: yupResolver(resetPasswordSchema),
  });

  const onSubmit = async ({ password }: ResetPasswordFormData) => {
    // Enter in a field can still submit while the button is pending.
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await AuthApi.resetPassword(token, password);
      setDone(true);
    } catch (e) {
      const res = (e as { response?: { status?: number; data?: unknown } }).response;
      setError(res?.status === 429
        ? "Too many attempts. Please wait a few minutes and try again."
        : typeof res?.data === "string" ? res.data : INVALID_RESET_LINK);
    } finally {
      setLoading(false);
    }
  };

  // Move keyboard focus to the success message when it replaces the focused submit button.
  useEffect(() => {
    if (done) successRef.current?.focus();
  }, [done]);

  return (
    <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "min(680px, calc(100vh - 150px))", px: { xs: 0, sm: 2 } }}>
      <Sheet variant="outlined" className="aura-panel" sx={{ p: { xs: 3, sm: 5 }, width: "100%", maxWidth: 440, boxSizing: "border-box" }}>
        <Typography level="h1" sx={{ fontSize: "2.4rem", fontWeight: 400, letterSpacing: "-.04em", mb: 1 }}>Choose a new password</Typography>
        {done ? (
          <Typography
            ref={successRef}
            role="status"
            tabIndex={-1}
            level="body-md"
            sx={{ mt: 2, "&:focus": { outline: "3px solid var(--al-theme-focus)", outlineOffset: 3 } }}>
            Your password has been reset. <Link href="/login" underline="hover">Sign in</Link>
          </Typography>
        ) : (
          <>
            {error && <Typography role="alert" color="danger" level="body-sm" sx={{ mb: 1 }}>{error}</Typography>}
            {token ? (
              <form onSubmit={handleSubmit(onSubmit)} noValidate>
                <FormTextField control={control} name="password" label="New password" kind="password" autoComplete="new-password" />
                <FormTextField control={control} name="confirmPassword" label="Confirm new password" kind="password" autoComplete="new-password" />
                <Button type="submit" size="lg" fullWidth loading={loading}>Reset password</Button>
              </form>
            ) : null}
            <Typography level="body-sm" sx={{ mt: 2 }}>
              <Link href="/forgot-password" underline="hover">Request a new link</Link>
            </Typography>
          </>
        )}
      </Sheet>
    </Box>
  );
}
