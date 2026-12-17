import type { AppDispatch } from "@/store/store";
import api from "@/api/api";
import { authApi } from "@/store/authApi";
import { auraApi } from "@/store/auraApi";
import { moodApi } from "@/store/moodApi";
import { referenceDataApi } from "@/store/referenceDataApi";
import { spotifyApi } from "@/store/spotifyApi";
import { weatherApi } from "@/store/weatherApi";
import { logout } from "@/store/slices/authSlice";

/**
 * Drops the current session and every user-scoped RTK Query cache, so nothing from the previous user
 * survives a test-client switch.
 */
export function clearUserSession(dispatch: AppDispatch): void {
  delete api.defaults.headers.common.Authorization;
  dispatch(logout());
  dispatch(authApi.util.resetApiState());
  dispatch(auraApi.util.resetApiState());
  dispatch(moodApi.util.resetApiState());
  dispatch(referenceDataApi.util.resetApiState());
  dispatch(spotifyApi.util.resetApiState());
  dispatch(weatherApi.util.resetApiState());
}
