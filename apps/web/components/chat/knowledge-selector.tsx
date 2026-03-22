"use client";

import { useEffect, useState } from "react";
import { ChevronsUpDown, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";

interface Knowledge {
  id: string;
  name: string;
  description: string | null;
}

interface KnowledgeSelectorProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

export function KnowledgeSelector({ selectedIds, onChange }: KnowledgeSelectorProps): React.JSX.Element {
  const [knowledges, setKnowledges] = useState<Knowledge[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load(): Promise<void> {
      const supabase = createClient();
      const { data } = await supabase
        .from("knowledges")
        .select("id, name, description")
        .order("name");
      setKnowledges(data ?? []);
      setLoading(false);
    }
    void load();
  }, []);

  function toggle(id: string): void {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  const selectedKnowledges = knowledges.filter((k) => selectedIds.includes(k.id));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-9 min-w-[200px] justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-hidden">
            <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
            {selectedKnowledges.length === 0 ? (
              <span className="text-muted-foreground">Select knowledge bases…</span>
            ) : (
              <span className="flex items-center gap-1 overflow-hidden">
                {selectedKnowledges.slice(0, 2).map((k) => (
                  <Badge key={k.id} variant="secondary" className="truncate max-w-[100px]">
                    {k.name}
                  </Badge>
                ))}
                {selectedKnowledges.length > 2 && (
                  <Badge variant="secondary">+{selectedKnowledges.length - 2}</Badge>
                )}
              </span>
            )}
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Knowledge Bases</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {loading ? (
          <div className="py-2 px-2 text-sm text-muted-foreground">Loading…</div>
        ) : knowledges.length === 0 ? (
          <div className="py-2 px-2 text-sm text-muted-foreground">No knowledge bases available</div>
        ) : (
          knowledges.map((k) => (
            <DropdownMenuCheckboxItem
              key={k.id}
              checked={selectedIds.includes(k.id)}
              onCheckedChange={() => toggle(k.id)}
            >
              <div className="flex flex-col">
                <span>{k.name}</span>
                {k.description && (
                  <span className="text-xs text-muted-foreground truncate max-w-[180px]">
                    {k.description}
                  </span>
                )}
              </div>
            </DropdownMenuCheckboxItem>
          ))
        )}
        {selectedIds.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={false}
              onCheckedChange={() => onChange([])}
              className="text-muted-foreground"
            >
              Clear selection
            </DropdownMenuCheckboxItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
