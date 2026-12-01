import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Call from a server action after it changes anything the dashboard shows.
 *
 * The browser keeps visited dashboard pages for a short while (staleTimes in
 * next.config.ts), so going back to one is instant. After a change, this
 * redraws the current page and drops every kept page, so none of them, like a
 * phone preview on another section, can show the old data. Sign-in, sign-out
 * and language changes call it too, so a kept page never shows the previous
 * account or language.
 */
export const refreshDashboard = () => {
  revalidatePath("/dashboard", "layout");
};
