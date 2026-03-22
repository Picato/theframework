import { Header } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { Users, Layers, BookOpen, FileText } from "lucide-react";

interface StatCard {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export default async function AdminOverviewPage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  const [
    { count: userCount },
    { count: groupCount },
    { count: knowledgeCount },
    { count: documentCount },
  ] = await Promise.all([
    supabase.from("users").select("*", { count: "exact", head: true }),
    supabase.from("groups").select("*", { count: "exact", head: true }),
    supabase.from("knowledges").select("*", { count: "exact", head: true }),
    supabase.from("documents").select("*", { count: "exact", head: true }),
  ]);

  const stats: StatCard[] = [
    {
      title: "Total Users",
      value: userCount ?? 0,
      icon: Users,
      description: "Registered platform users",
    },
    {
      title: "Groups",
      value: groupCount ?? 0,
      icon: Layers,
      description: "Access control groups",
    },
    {
      title: "Knowledge Bases",
      value: knowledgeCount ?? 0,
      icon: BookOpen,
      description: "Document collections",
    },
    {
      title: "Documents",
      value: documentCount ?? 0,
      icon: FileText,
      description: "Uploaded documents",
    },
  ];

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title="Admin"
        description="Platform overview and management"
      />

      <div className="flex-1 overflow-auto p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <stat.icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{stat.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
