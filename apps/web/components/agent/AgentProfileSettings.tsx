"use client";

import { useEffect, useState } from "react";
import { Save, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getProfile, updateProfile } from "@/lib/agent/agent-api";

type ProfileFileType = "PERSONA" | "INSTRUCTION" | "CONTEXT_GUIDE";

const TABS: { value: ProfileFileType; label: string; description: string }[] = [
  { value: "PERSONA", label: "Persona", description: "How your agent presents itself — tone, personality, communication style" },
  { value: "INSTRUCTION", label: "Instructions", description: "How your agent should behave — task handling, tool usage, memory guidelines" },
  { value: "CONTEXT_GUIDE", label: "Context Guide", description: "What context to load before responding" },
];

export function AgentProfileSettings(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<ProfileFileType>("PERSONA");
  const [contents, setContents] = useState<Partial<Record<ProfileFileType, string>>>({});
  const [loading, setLoading] = useState<Partial<Record<ProfileFileType, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [savedTab, setSavedTab] = useState<ProfileFileType | null>(null);

  async function loadProfile(fileType: ProfileFileType): Promise<void> {
    if (contents[fileType] !== undefined) return;
    setLoading((prev) => ({ ...prev, [fileType]: true }));
    try {
      const data = await getProfile(fileType);
      setContents((prev) => ({ ...prev, [fileType]: data.content }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading((prev) => ({ ...prev, [fileType]: false }));
    }
  }

  useEffect(() => {
    void loadProfile(activeTab);
  }, [activeTab]);

  async function handleSave(): Promise<void> {
    const content = contents[activeTab];
    if (!content) return;
    setSaving(true);
    try {
      await updateProfile(activeTab, content);
      setSavedTab(activeTab);
      setTimeout(() => setSavedTab(null), 2000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleRefresh(): Promise<void> {
    setContents((prev) => ({ ...prev, [activeTab]: undefined }));
    await loadProfile(activeTab);
  }

  const activeDesc = TABS.find((t) => t.value === activeTab)?.description ?? "";

  return (
    <div className="flex h-full flex-col p-4 gap-4">
      <div>
        <h3 className="text-sm font-semibold">Agent Profile</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Customize how your personal agent thinks and behaves
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ProfileFileType)}>
        <TabsList className="grid grid-cols-3 h-8">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="text-xs">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-3 flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">{activeDesc}</p>

            {loading[tab.value] ? (
              <div className="h-64 rounded-lg bg-muted animate-pulse" />
            ) : (
              <Textarea
                value={contents[tab.value] ?? ""}
                onChange={(e) =>
                  setContents((prev) => ({ ...prev, [tab.value]: e.target.value }))
                }
                placeholder={`Enter ${tab.label.toLowerCase()} instructions...`}
                className="min-h-64 resize-none font-mono text-xs"
              />
            )}

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleRefresh()}
                disabled={loading[tab.value]}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Reload
              </Button>
              <Button
                size="sm"
                onClick={() => void handleSave()}
                disabled={saving || !contents[tab.value] || loading[tab.value]}
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                )}
                {savedTab === tab.value ? "Saved!" : "Save"}
              </Button>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
