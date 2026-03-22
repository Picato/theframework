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
import { Trash2, UserPlus, BookPlus } from "lucide-react";
import {
  removeUserFromGroup,
  addUsersToGroup,
  removeKnowledgeFromGroup,
  addKnowledgesToGroup,
} from "@/app/(dashboard)/admin/actions";

interface User {
  id: string;
  email: string;
  name: string | null;
}

interface Knowledge {
  id: string;
  name: string;
  description: string | null;
}

interface GroupDetailProps {
  groupId: string;
  allUsers: User[];
  allKnowledges: Knowledge[];
  memberIds: string[];
  knowledgeIds: string[];
}

export function GroupDetail({
  groupId,
  allUsers,
  allKnowledges,
  memberIds,
  knowledgeIds,
}: GroupDetailProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [addUsersOpen, setAddUsersOpen] = useState(false);
  const [addKnowledgesOpen, setAddKnowledgesOpen] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedKnowledgeIds, setSelectedKnowledgeIds] = useState<string[]>([]);

  const members = allUsers.filter((u) => memberIds.includes(u.id));
  const nonMembers = allUsers.filter((u) => !memberIds.includes(u.id));
  const assignedKnowledges = allKnowledges.filter((k) => knowledgeIds.includes(k.id));
  const unassignedKnowledges = allKnowledges.filter((k) => !knowledgeIds.includes(k.id));

  function toggleUser(id: string): void {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleKnowledge(id: string): void {
    setSelectedKnowledgeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleRemoveUser(userId: string): void {
    startTransition(async () => {
      await removeUserFromGroup(userId, groupId);
      router.refresh();
    });
  }

  function handleAddUsers(): void {
    startTransition(async () => {
      await addUsersToGroup(groupId, selectedUserIds);
      setAddUsersOpen(false);
      setSelectedUserIds([]);
      router.refresh();
    });
  }

  function handleRemoveKnowledge(knowledgeId: string): void {
    startTransition(async () => {
      await removeKnowledgeFromGroup(knowledgeId, groupId);
      router.refresh();
    });
  }

  function handleAddKnowledges(): void {
    startTransition(async () => {
      await addKnowledgesToGroup(groupId, selectedKnowledgeIds);
      setAddKnowledgesOpen(false);
      setSelectedKnowledgeIds([]);
      router.refresh();
    });
  }

  return (
    <>
      <Tabs defaultValue="members">
        <TabsList className="mb-4">
          <TabsTrigger value="members">
            Members
            <Badge variant="secondary" className="ml-2">{members.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="knowledges">
            Knowledges
            <Badge variant="secondary" className="ml-2">{assignedKnowledges.length}</Badge>
          </TabsTrigger>
        </TabsList>

        {/* Members Tab */}
        <TabsContent value="members">
          <div className="mb-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => { setSelectedUserIds([]); setAddUsersOpen(true); }}
              disabled={nonMembers.length === 0}
            >
              <UserPlus className="h-4 w-4" />
              Add Members
            </Button>
          </div>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      No members yet.
                    </TableCell>
                  </TableRow>
                )}
                {members.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleRemoveUser(user.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Knowledges Tab */}
        <TabsContent value="knowledges">
          <div className="mb-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => { setSelectedKnowledgeIds([]); setAddKnowledgesOpen(true); }}
              disabled={unassignedKnowledges.length === 0}
            >
              <BookPlus className="h-4 w-4" />
              Assign Knowledge
            </Button>
          </div>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignedKnowledges.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      No knowledge bases assigned to this group.
                    </TableCell>
                  </TableRow>
                )}
                {assignedKnowledges.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell className="text-muted-foreground">{k.description ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleRemoveKnowledge(k.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Add Members Dialog */}
      <Dialog open={addUsersOpen} onOpenChange={(open) => !open && setAddUsersOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Members</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2 py-2 max-h-64 overflow-y-auto">
            {nonMembers.length === 0 && (
              <p className="text-sm text-muted-foreground">All users are already members.</p>
            )}
            {nonMembers.map((user) => (
              <label
                key={user.id}
                className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 hover:bg-muted"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={selectedUserIds.includes(user.id)}
                  onChange={() => toggleUser(user.id)}
                />
                <div>
                  <p className="text-sm font-medium">{user.name ?? user.email}</p>
                  {user.name && (
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  )}
                </div>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddUsersOpen(false)}>Cancel</Button>
            <Button onClick={handleAddUsers} disabled={isPending || selectedUserIds.length === 0}>
              Add ({selectedUserIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Knowledges Dialog */}
      <Dialog open={addKnowledgesOpen} onOpenChange={(open) => !open && setAddKnowledgesOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Knowledge Bases</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2 py-2 max-h-64 overflow-y-auto">
            {unassignedKnowledges.length === 0 && (
              <p className="text-sm text-muted-foreground">All knowledge bases are already assigned.</p>
            )}
            {unassignedKnowledges.map((k) => (
              <label
                key={k.id}
                className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 hover:bg-muted"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={selectedKnowledgeIds.includes(k.id)}
                  onChange={() => toggleKnowledge(k.id)}
                />
                <div>
                  <p className="text-sm font-medium">{k.name}</p>
                  {k.description && (
                    <p className="text-xs text-muted-foreground">{k.description}</p>
                  )}
                </div>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddKnowledgesOpen(false)}>Cancel</Button>
            <Button
              onClick={handleAddKnowledges}
              disabled={isPending || selectedKnowledgeIds.length === 0}
            >
              Assign ({selectedKnowledgeIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
