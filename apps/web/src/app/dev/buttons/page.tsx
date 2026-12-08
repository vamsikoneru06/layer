import { notFound } from "next/navigation";
import { ButtonsLab } from "./buttons-lab";

export const metadata = { title: "Buttons lab · VASH" };

/** Development-only: every button variant and size on both backgrounds, with the click effect switcher. */
export default function ButtonsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ButtonsLab />;
}
