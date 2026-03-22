"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { FileText, Layers } from "lucide-react";
import { assignGroupsToKnowledge } from "@/app/(dashboard)/admin/actions";

interface Group {
  id: string;
  name: string;
}

interface Document {
  id: string;
  filename: string;
  status: string;
  created_at: string;
}

interface KnowledgeDetailProps {
  knowledgeId: string;
  allGroups: Group[];
  assignedGroupIds: string[];
  documents: Document[];
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  ready: "default",
  processing: "secondary",
  pending: "outline",
  error: "destructive",
};

export function KnowledgeDetail({
  knowledgeId,
  allGroups,
  assignedGroupIds,
  documents,
}: KnowledgeDetailProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [groupsDialogOpen, setGroupsDialogOpen] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(assignedGroupIds);

  const assignedGroups = allGroups.filter((g) => assignedGroupIds.includes(g.id));

  function toggleGroup(id: string): void {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function openGroupsDialog(): void {
    setSelectedGroupIds([...assignedGroupIds]);
    setGroupsDialogOpen(true);
  }

  function handleSaveGroups(): void {
    startTransition(async () => {
      await assignGroupsToKnowledge(knowledgeId, selectedGroupIds);
      setGroupsDialogOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Tabs defaultValue="groups">
        <TabsList className="mb-4">
          <TabsTrigger value="groups">
            Groups
            <Badge variant="secondary" className="ml-2">{assignedGroups.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="documents">
            Documents
            <Badge variant="secondary" className="ml-2">{documents.length}</Badge>
          </TabsTrigger>
        </TabsList>

        {/* Groups Tab */}
        <TabsContent value="groups">
          <div className="mb-4 flex justify-end">
            <Button size="sm" onClick={openGroupsDialog}>
              <Layers className="h-4 w-4" />
              Manage Groups
            </Button>
          </div>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Group Name</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignedGroups.length === 0 && (
                  <TableRow>
                    <TableCell className="py-8 text-center text-muted-foreground">
                      No groups assigned. Click &quot;Manage Groups&quot; to grant access.
                    </TableCell>
                  </TableRow>
                )}
                {assignedGroups.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">{g.name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Documents Tab */}
        <TabsContent value="documents">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Filename</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Uploaded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <FileText className="h-8 w-8 text-muted-foreground/50" />
                        <p>No documents yet.</p>
                        <p className="text-xs">Document upload will be available in Phase 2.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="font-medium">{doc.filename}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[doc.status] ?? "outline"}>
                        {doc.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Manage Groups Dialog */}
      <Dialog open={groupsDialogOpen} onOpenChange={(open) => !open && setGroupsDialogOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Group Access</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2 py-2 max-h-64 overflow-y-auto">
            {allGroups.length === 0 && (
              <p className="text-sm text-muted-foreground">No groups created yet.</p>
            )}
            {allGroups.map((g) => (
              <label
                key={g.id}
                className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 hover:bg-muted"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={selectedGroupIds.includes(g.id)}
                  onChange={() => toggleGroup(g.id)}
                />
                <span className="text-sm">{g.name}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGroupsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveGroups} disabled={isPending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
