import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Seguridad del perfil",
};

export default function SecurityPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
