import { cacheLife } from "next/cache";

export const CurrentYear = async () => {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
};
