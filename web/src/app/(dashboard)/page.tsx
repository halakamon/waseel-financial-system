import type { Metadata } from "next";
import DashboardOverviewClient from "./_components/DashboardOverviewClient";
import DashboardCharts from "./_components/DashboardCharts";
import DashboardCash from "./_components/DashboardCash";

export const metadata: Metadata = {
  title: "لوحة التحكم",
};

export default function Page() {
  return (
    <div className="space-y-6">
      <DashboardCash />
      <DashboardOverviewClient />
      <DashboardCharts />
    </div>
  );
}
