import type { RegisterRequest } from "@/features/auth/models";
import { yupResolver } from "@hookform/resolvers/yup";
import Box from "@mui/joy/Box";
import Link from "@mui/joy/Link";
import Typography from "@mui/joy/Typography";
import Sheet from "@mui/joy/Sheet";
import { Button } from "@gemsforge/ui";
import { FormTextField } from "@/components/form/FormTextField";
import { PasswordField } from "@/components/form/PasswordField";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { AuthApi } from "../api/AuthApi";
import {
  registerSchema,
  type RegisterFormValues,
} from "../features/auth/models/RegisterSchema";
import { useToast } from "../hooks/useToast";

/**
 * Creates a private account with only email, display name and password (#342). Birthday and
 * pathway are gathered afterwards in onboarding, which the app opens after the first login.
 */
export default function RegisterForm() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const {
    control,
    handleSubmit,
  } = useForm<RegisterFormValues>({
    resolver: yupResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormValues) => {
    // Enter in a field can still submit while the button is pending.
    if (loading) return;
    const payload: RegisterRequest = {
      email: data.email,
      password: data.password,
      displayName: data.displayName,
    };
    setLoading(true);
    try {
      await AuthApi.register(payload);
      // Toast echoes the button's language ("Start my logbook") so the flow reads as one voice.
      showToast("Your logbook is ready. Log in to begin.", "success");
      navigate("/login");
    } catch (err: unknown) {
      const response =
        typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { data?: unknown } }).response
          : undefined;
      // Distinguish a server that cannot be reached from an API rejection.
      const message = !response
        ? "We couldn't reach the server. Please try again."
        : typeof response.data === "string"
          ? response.data
          : "Registration failed";
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "min(760px, calc(100vh - 150px))",
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        px: { xs: 0, sm: 2 },
        py: 2,
      }}>
      <Sheet
        variant="outlined"
        className="aura-panel"
        sx={{
          p: { xs: 2, sm: 3 }, // tighter than before (was sm: 4)
          width: "100%",
          maxWidth: 640, // narrower card suits a two-column form (was 720)
          minWidth: 0,
          boxSizing: "border-box",
          borderRadius: "lg",
          boxShadow: "lg",
          backgroundColor: "background.surface",
        }}>
        <Box sx={{ mb: 2 }}>
          {/* Eyebrow removed: it repeated what the heading and subline already say. */}
          {/* Heading stays an h1 for accessibility; fontSize is set directly so it can't balloon. */}
          <Typography
            level="h1"
            className="aura-page-heading"
            sx={{ fontSize: "clamp(1.5rem, 1.2rem + 1vw, 2rem)" }}>
            Create your space
          </Typography>
          <Typography level="body-sm" color="neutral" sx={{ mt: 0.5 }}>
            Your check-ins are private. Only you can see them.
          </Typography>
        </Box>

        {/* CSS grid: two columns on sm+, one on phones. `gap` replaces margin="normal". */}
        <Box
          component="form"
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            gap: 1.5,
          }}>
          <FormTextField control={control} name="email" label="Email" kind="email" />
          <FormTextField control={control} name="displayName" label="Display name" autoComplete="nickname" />
          <PasswordField control={control} name="password" label="Password" autoComplete="new-password" />

          <Button type="submit" size="lg" loading={loading} style={{ gridColumn: "1 / -1" }}>Create my space</Button>
        </Box>

        <Typography level="body-sm" sx={{ mt: 1.5 }}>
          Already have an account?{" "}
          <Link href="/login" underline="hover">
            Log in
          </Link>
        </Typography>
      </Sheet>
    </Box>
  );
}
