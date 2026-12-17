// Store a handle, never an arbitrary redirect or tracking query.
export const instagramHandle = (value: string) => {
  const match = value
    .trim()
    .match(
      /^(?:(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/|@)?([a-z0-9._]{1,30})\/?(?:\?[^#\s]*)?$/i,
    );
  const name = match?.[1].toLowerCase();
  if (
    !name ||
    name.startsWith(".") ||
    name.endsWith(".") ||
    name.includes("..") ||
    ["p", "reel", "reels", "stories", "explore", "accounts", "direct", "about", "tv"].includes(name)
  )
    return null;
  return name;
};
