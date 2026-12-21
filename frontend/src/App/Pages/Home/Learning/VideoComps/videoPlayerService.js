import axios from "axios";

const getStoredAccessToken = () => {
  const tokenRaw = localStorage.getItem("token");
  if (!tokenRaw) return null;

  try {
    return JSON.parse(tokenRaw)?.access ?? null;
  } catch {
    return null;
  }
};

export const markVideoWatched = async ({ api, onSettled, selectedVideoId }) => {
  const accessToken = getStoredAccessToken();
  if (!accessToken || !selectedVideoId) return false;

  try {
    await axios.post(
      `${api}/api/videos/${selectedVideoId}/mark_as_watched/`,
      {},
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    onSettled?.();
    return true;
  } catch (error) {
    console.error("Error marking video:", error);
    onSettled?.();
    return false;
  }
};

export async function reportVideoPlayback(api, selectedVideoId, checkpoint) {
  const response = await axios.post(`${api}/api/videos/${selectedVideoId}/playback/`, checkpoint,
    { headers: { Authorization: `Bearer ${getStoredAccessToken()}` } });
  return response.data;
}
