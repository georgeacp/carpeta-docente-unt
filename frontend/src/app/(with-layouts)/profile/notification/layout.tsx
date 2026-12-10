import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Preferencias de notificaciones",
};

export default function NotificationPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
