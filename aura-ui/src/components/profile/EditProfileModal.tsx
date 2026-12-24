import { resolvePathwayFocus } from "@/features/pathways/pathwayResources";
import { resolveTemperatureUnit, resolveWeatherLocationMode } from "@/features/weather/weatherLocation";
import {
  type UpdateUserRequest,
} from "@/features/auth/models";
import {
  editProfileSchema,
  type EditProfileFormData,
} from "@/features/auth/models/EditProfileSchema";
import { DEFAULT_INTERFACE_MODE } from "@/features/auth/models/InterfaceTheme";
import { resolveInterfaceTheme, resolveInterfaceMode } from "@/theme";
import { useToast } from "@/hooks/useToast";
import { useGetCurrentUserQuery, useUpdateUserMutation } from "@/store/authApi";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { closeProfileModal, selectProfileModalSection, setInterfaceThemePreview, setInterfaceModePreview } from "@/store/slices/uiSlice";
import { yupResolver } from "@hookform/resolvers/yup";
import Box from "@mui/joy/Box";
import LinearProgress from "@mui/joy/LinearProgress";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import EditProfileForm from "./EditProfile/EditProfileForm";
import { AuraModal } from "../ui/AuraModal";
import { useGetReferenceDataQuery } from "@/store/referenceDataApi";

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
}

/** Shows API validation explanations, including text responses RTK Query cannot parse as JSON. */
function profileSaveError(error: unknown): string {
  const fallback = "Failed to update profile. Please try again.";
  if (!error || typeof error !== "object") return fallback;
  const response = error as { status?: unknown; originalStatus?: unknown; data?: unknown };
  if (response.status !== 400 && response.originalStatus !== 400) return fallback;
  if (typeof response.data === "string") return response.data.trim() || fallback;
  if (!response.data || typeof response.data !== "object") return fallback;
  const problem = response.data as { errors?: Record<string, unknown>; message?: unknown };
  if (problem.errors && typeof problem.errors === "object") {
    const messages = Object.values(problem.errors).flat().filter((message): message is string => typeof message === "string");
    if (messages.length) return messages.join(" ");
  }
  return typeof problem.message === "string" ? problem.message : fallback;
}

export default function EditProfileModal({
  open,
  onClose,
}: EditProfileModalProps) {
  const dispatch = useAppDispatch();
  const { showToast } = useToast();
  // 1) Unconditionally call your hooks at the top:
  const { data: user, isFetching: loadingUser } = useGetCurrentUserQuery();
  const { data: referenceData, isError: referenceDataError } = useGetReferenceDataQuery();
  const pathwayOptions = referenceData?.pathways ?? [];
  const [updateUser] = useUpdateUserMutation();
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  const initialSection = useAppSelector(selectProfileModalSection);

  // 1️⃣ grab the whole form API
  const form = useForm<EditProfileFormData>({
    resolver: yupResolver(editProfileSchema, {}) as Resolver<EditProfileFormData>,
    defaultValues: {
      displayName: "",
      email: user?.email ?? "",
      birthday: "",
      auraColor: undefined,
      auraIntensity: undefined,
      avatar: "",
      password: "",
      confirmPassword: "",
      motto: "",
      spiritualPathway: "",
      pathwayPreferences: { focus: ["mindfulness-guide", "practice-log"], breathingEnabled: true, saveBirthDetails: false },
      interfaceTheme: "Aurora",
      interfaceMode: DEFAULT_INTERFACE_MODE,
      weatherLocationMode: "Off",
      weatherCity: "",
      weatherRegion: "",
      weatherCountry: "",
      temperatureUnit: "F",
      auraRevealsEnabled: true,
      isChangingPassword: false,
    },
  });

  // 2️⃣ pull out only the helpers you need
  const { watch, setValue, reset } = form;

  // sync local checkbox state into the form so validation sees it immediately
  useEffect(() => {
    setValue("isChangingPassword", isChangingPassword, {
      shouldValidate: true,
    });
  }, [isChangingPassword, setValue]);

  useEffect(() => {
    if (open && user) {
      dispatch(setInterfaceThemePreview(null));
      dispatch(setInterfaceModePreview(null));
      form.reset({
        displayName: user.displayName || "",
        email: user.email || "",
        birthday: user.birthday
          ? dayjs(user.birthday).format("YYYY-MM-DD")
          : "",
        auraColor: user.auraColor ?? undefined,
        auraIntensity: user.auraIntensity ?? undefined,
        avatar: user.avatar || "",
        password: "",
        confirmPassword: "",
        motto: user.motto || "",
        spiritualPathway: pathwayOptions.some((pathway) => pathway.key === user.selectedPathway)
          ? user.selectedPathway!
          : pathwayOptions[0]?.key ?? "",
        pathwayPreferences: {
          focus: resolvePathwayFocus(user.selectedPathway, user.pathwayPreferences?.focus),
          breathingEnabled: user.pathwayPreferences?.breathingEnabled !== false,
          faithTradition: user.pathwayPreferences?.faithTradition ?? null,
          saveBirthDetails: user.pathwayPreferences?.saveBirthDetails === true,
          birthTime: user.pathwayPreferences?.saveBirthDetails ? user.pathwayPreferences.birthTime ?? "" : "",
          birthPlace: user.pathwayPreferences?.saveBirthDetails ? user.pathwayPreferences.birthPlace ?? "" : "",
        },
        interfaceTheme: resolveInterfaceTheme(user.interfaceTheme),
        interfaceMode: resolveInterfaceMode(user.interfaceMode),
        weatherLocationMode: resolveWeatherLocationMode(user.weatherLocationMode),
        weatherCity: user.weatherCity ?? "",
        weatherRegion: user.weatherRegion ?? "",
        weatherCountry: user.weatherCountry ?? "",
        temperatureUnit: resolveTemperatureUnit(user.temperatureUnit),
        auraRevealsEnabled: user.auraRevealsEnabled !== false,
      });
      setIsChangingPassword(false);
    } else if (!open) {
      dispatch(setInterfaceThemePreview(null));
      dispatch(setInterfaceModePreview(null));
    }
  }, [open, user, reset, form, dispatch, pathwayOptions]);

  if (referenceDataError) return <Box role="alert" sx={{ p: 2 }}>Profile definitions are unavailable. Please retry.</Box>;
  if (loadingUser || !user || !referenceData) return <LinearProgress aria-label="Loading profile definitions" />;

  const onSubmit = async (data: EditProfileFormData) => {
    const { spiritualPathway, ...rest } = data;
    const payload: UpdateUserRequest = {
      id: user!.id,
      ...rest,
      // Birthday is optional (#341): omit it when empty so the saved value is kept.
      birthday: data.birthday ? dayjs(data.birthday).format("YYYY-MM-DD") : undefined,
      password: isChangingPassword ? data.password : undefined,
      selectedPathway: spiritualPathway,
      pathwayPreferences: {
        ...data.pathwayPreferences,
        birthTime: data.pathwayPreferences.saveBirthDetails ? data.pathwayPreferences.birthTime || null : null,
        birthPlace: data.pathwayPreferences.saveBirthDetails ? data.pathwayPreferences.birthPlace || null : null,
      },
      // Only a typed place is sent; the API clears it for Off and Device (#331).
      weatherCity: data.weatherLocationMode === "City" ? data.weatherCity?.trim() : undefined,
      weatherRegion: data.weatherLocationMode === "City" ? data.weatherRegion?.trim() || undefined : undefined,
      weatherCountry: data.weatherLocationMode === "City" ? data.weatherCountry?.trim().toUpperCase() || undefined : undefined,
    };

    try {
      await updateUser(payload).unwrap(); // runs PUT /update
      dispatch(setInterfaceThemePreview(null));
      dispatch(setInterfaceModePreview(null));
      showToast("Profile updated!", "success");
      onClose(); // authApi invalidates “User” → refetches me
    } catch (error) {
      showToast(profileSaveError(error), "error");
    }
  };

  // Avatar initials follow the current derived aura accent instead of a manually selected color.
  const currentAuraBg = "var(--aura-accent)";
  // Initials fall back to the live display name when no avatar is chosen.
  const displayName = watch("displayName") || user?.displayName || "";
  const defaultInitials = displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <AuraModal
      open={open}
      onClose={() => {
        dispatch(setInterfaceThemePreview(null));
      dispatch(setInterfaceModePreview(null));
        onClose();
      }}
      title={<span>Edit Profile</span>}
      size="lg"
      fullScreenBelow="sm"
      // overflowX clips off-canvas native inputs (MUI Switch) so phones never scroll sideways.
      contentSx={{ p: 0, overflowX: "hidden", backgroundColor: "background.default", backgroundImage: "none" }}
    >
        <EditProfileForm
          form={form}
          initialSection={initialSection}
          isChangingPassword={isChangingPassword}
          onIsChangingPasswordChange={setIsChangingPassword}
          avatarPickerOpen={avatarPickerOpen}
          onAvatarPickerOpenChange={setAvatarPickerOpen}
          currentAuraBg={currentAuraBg}
          avatars={referenceData.graphics.filter((asset) => asset.assetType === "avatar")}
          defaultInitials={defaultInitials}
          onSubmit={onSubmit}
          onCancel={() => dispatch(closeProfileModal())}
          onModePreviewChange={(mode) => dispatch(setInterfaceModePreview(mode))}
          onThemePreviewChange={(theme) => dispatch(setInterfaceThemePreview(theme))}
        />
    </AuraModal>
  );
}
