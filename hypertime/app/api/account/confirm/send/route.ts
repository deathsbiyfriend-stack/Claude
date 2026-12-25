import { sendConfirmation } from "@/lib/account";
import { ApiError, route } from "@/lib/api";
import { takeToken } from "@/lib/rate-limit";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async () => {
  const viewer = await requireViewer();
  if (!viewer.needsConfirm) throw new ApiError(409, "Your email is already confirmed. Reload the page.");
  if (!takeToken(`confirm-send:${viewer.id}`, 4, 60 * 60_000)) throw new ApiError(429, "We have sent several already. Check your spam folder, or try again in an hour.");
  await sendConfirmation(viewer).catch((error) => {
    console.error("Email failed:", (error as Error).message);
    throw new ApiError(502, "The email could not be sent. Try again later, or ask an admin to confirm you by hand.");
  });
});
