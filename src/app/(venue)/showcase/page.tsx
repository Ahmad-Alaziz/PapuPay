import type { Metadata } from "next";
import { Showcase } from "@/guest/Showcase";

export const metadata: Metadata = {
  title: "Café Papaya · PapuPay demo",
  description: "Wypróbuj menu, kartę lojalnościową i opinie w przykładowej kawiarni.",
};

const ShowcasePage = () => <Showcase />;

export default ShowcasePage;
