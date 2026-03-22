"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Pencil, Trash2, ChevronRight } from "lucide-react";
import { createKnowledge, updateKnowledge, deleteKnowledge } from "@/app/(dashboard)/admin/actions";

interface Knowledge {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

interface KnowledgesManagerProps {
  knowledges: Knowledge[];
}

type DialogMode = "create" | "edit" | "delete" | null;

export function KnowledgesManager({ knowledges }: KnowledgesManagerProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<DialogMode>(null);
  const [selected, setSelected] = useState<Knowledge | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  function openCreate(): void {
    setName("");
    setDescription("");
    setSelected(null);
    setMode("create");
  }

  function openEdit(k: Knowledge): void {
    setName(k.name);
    setDescription(k.description ?? "");
    setSelected(k);
    setMode("edit");
  }

  function openDelete(k: Knowledge): void {
    setSelected(k);
    setMode("delete");
  }

  function closeDialog(): void {
    setMode(null);
    setSelected(null);
  }

  function handleSubmit(): void {
    if (!name.trim()) return;
    startTransition(async () => {
      if (mode === "create") {
        await createKnowledge(name, description);
      } else if (mode === "edit" && selected) {
        await updateKnowledge(selected.id, name, description);
      }
      closeDialog();
      router.refresh();
    });
  }

  function handleDelete(): void {
    if (!selected) return;
    startTransition(async () => {
      await deleteKnowledge(selected.id);
      closeDialog();
      router.refresh();
    });
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {knowledges.length} knowledge base{knowledges.length !== 1 ? "s" : ""}
        </p>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Knowledge Base
        </Button>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {knowledges.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  No knowledge bases yet. Create one to get started.
                </TableCell>
              </TableRow>
            )}
            {knowledges.map((k) => (
              <TableRow key={k.id}>
                <TableCell className="font-medium">{k.name}</TableCell>
                <TableCell className="text-muted-foreground">{k.description ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(k.created_at).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(k)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => openDelete(k)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" asChild>
                      <Link href={`/admin/knowledges/${k.id}`}>
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog
        open={mode === "create" || mode === "edit"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === "create" ? "Create Knowledge Base" : "Edit Knowledge Base"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-name">Name</Label>
              <Input
                id="kb-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Product Documentation"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-desc">Description</Label>
              <Textarea
                id="kb-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isPending || !name.trim()}>
              {mode === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={mode === "delete"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &quot;{selected?.name}&quot;?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently remove the knowledge base and all its document associations. Documents themselves will not be deleted.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
