import { useQuery } from "@tanstack/react-query";
import UsersService, { getStoredAccessToken } from "../services/Users.service";

export const currentUserQueryKey = ["currentUser"];

export const getCurrentUserQueryOptions = (accessToken = getStoredAccessToken()) => ({
  queryKey: currentUserQueryKey,
  retry: false,
  queryFn: async () => {
    const response = await UsersService.getCurrentUser(accessToken);
    const user = response.data ?? null;

    if (!user) {
      throw new Error("Foydalanuvchi ma'lumotlari topilmadi.");
    }

    return user;
  },
});

export const useGetCurrentUser = (accessToken, enabled = true) => {
  return useQuery({
    ...getCurrentUserQueryOptions(accessToken),
    enabled: enabled && Boolean(accessToken),
  });
};
