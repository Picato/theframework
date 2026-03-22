"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toggleUserRole, assignUserToGroups } from "@/app/(dashboard)/admin/actions";

interface User {
  id: string;
  email: string;
  name: string | null;
  role: string;
  created_at: string;
}

interface Group {
  id: string;
  name: string;
}

interface UserGroup {
  user_id: string;
  group_id: string;
}

interface UserTableProps {
  users: User[];
  groups: Group[];
  userGroups: UserGroup[];
}

export function UserTable({ users, groups, userGroups }: UserTableProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  function getUserGroups(userId: string): string[] {
    return userGroups.filter((ug) => ug.user_id === userId).map((ug) => ug.group_id);
  }

  function getGroupName(groupId: string): string {
    return groups.find((g) => g.id === groupId)?.name ?? groupId;
  }

  function openGroupDialog(user: User): void {
    setEditingUser(user);
    setSelectedGroupIds(getUserGroups(user.id));
  }

  function toggleGroup(groupId: string): void {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  }

  function handleToggleRole(user: User): void {
    const newRole = user.role === "admin" ? "member" : "admin";
    startTransition(async () => {
      await toggleUserRole(user.id, newRole);
      router.refresh();
    });
  }

  function handleSaveGroups(): void {
    if (!editingUser) return;
    startTransition(async () => {
      await assignUserToGroups(editingUser.id, selectedGroupIds);
      setEditingUser(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Groups</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  No users found.
                </TableCell>
              </TableRow>
            )}
            {users.map((user) => {
              const memberGroupIds = getUserGroups(user.id);
              return (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.name ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{user.email}</TableCell>
                  <TableCell>
                    <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {memberGroupIds.length === 0 ? (
                        <span className="text-xs text-muted-foreground">None</span>
                      ) : (
                        memberGroupIds.map((gid) => (
                          <Badge key={gid} variant="outline" className="text-xs">
                            {getGroupName(gid)}
                          </Badge>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(user.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openGroupDialog(user)}
                      >
                        Groups
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleToggleRole(user)}
                      >
                        {user.role === "admin" ? "Demote" : "Promote"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Assign Groups Dialog */}
      <Dialog open={editingUser !== null} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Groups — {editingUser?.name ?? editingUser?.email}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-2 py-2">
            {groups.length === 0 && (
              <p className="text-sm text-muted-foreground">No groups created yet.</p>
            )}
            {groups.map((group) => {
              const checked = selectedGroupIds.includes(group.id);
              return (
                <label
                  key={group.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={checked}
                    onChange={() => toggleGroup(group.id)}
                  />
                  <span className="text-sm">{group.name}</span>
                </label>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveGroups} disabled={isPending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
