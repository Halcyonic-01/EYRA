import { Alex_Brush } from "next/font/google";

const alexBrush = Alex_Brush({ subsets: ["latin"], weight: "400", display: "swap", variable: "--font-alex-brush" });

export default function LaunchLayout({ children }: { children: React.ReactNode }) {
  return <div className={alexBrush.variable}>{children}</div>;
}
