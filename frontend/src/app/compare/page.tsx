import type { Metadata } from "next";
import ParlineDashboard from "@/components/ParlineDashboard";

export const metadata: Metadata = {
  title: "Compare — Parline",
  description:
    "Compare Indian stocks and sector indices against Nifty 50 and Sensex from a normalized 0.00% baseline.",
};

export default function ComparePage() {
  return <ParlineDashboard />;
}