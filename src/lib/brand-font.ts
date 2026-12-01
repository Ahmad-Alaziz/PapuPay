import { Outfit } from "next/font/google";

// The PapuPay wordmark's typeface (and the website's and dashboard's headings).
// Every root layout puts its variable on <html>.
export const brandFont = Outfit({
  variable: "--font-outfit",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  display: "swap",
});
