import { useRef, useState } from "react";
import {
  Download,
  Upload,
  Check,
  Copy,
  Layers2,
  Plus,
  Trash2,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Frame, Hud, Stat } from "@/components/hud";
import { PageHeader } from "@/components/page-header";
import {
  activateProfile,
  desktop,
  saveProfile,
  importProfile,
  exportProfile,
} from "@/lib/bridge";
import { readProfileFile } from "@/lib/profile-transfer";
import { remapCount } from "@/lib/controls";
import { playSound } from "@/lib/sounds";
import type { Profile, Snapshot } from "@/lib/types";
import type { Run } from "@/pages/controller-page";

export function ProfilesPage({
  snapshot,
  activeId,
  busy,
  run,
  onEdit,
  onNew,
  onDelete,
}: {
  snapshot: Snapshot;
  activeId: string;
  busy: boolean;
  run: Run;
  onEdit: (profile: Profile) => void;
  onNew: () => void;
  onDelete: (profile: Profile) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  function review(profile: Profile | null) {
    if (profile) onEdit({ ...profile, id: crypto.randomUUID() });
  }
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Layouts"
        title="Profiles"
        description="One layout works on any controller. Switch anytime, even mid-game."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setNotice("");
                if (desktop)
                  void run(async () => review(await importProfile()));
                else fileInput.current?.click();
              }}
            >
              <Upload />
              Import profile
            </Button>
            <Button disabled={busy} onClick={onNew}>
              <Plus />
              New profile
            </Button>
          </div>
        }
      />

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Import profile file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void run(async () => review(await readProfileFile(file)));
        }}
      />
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Import opens a new draft to review. Export backs up one layout.
      </p>
      <div className="flex items-center justify-between">
        <Hud>
          {snapshot.profiles.length} saved{" "}
          {snapshot.profiles.length === 1 ? "profile" : "profiles"}
        </Hud>
        <span className="text-xs text-muted-foreground">
          {desktop ? "Stored on this PC" : "Preview · stored in this browser"}
        </span>
      </div>

      <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {snapshot.profiles.map((profile) => {
          const active = profile.id === activeId;
          const remaps = remapCount(profile.mappings);
          return (
            <section
              key={profile.id}
              data-selected={active ? "" : undefined}
              className={cn(
                "profile-card group/frame relative flex flex-col rounded-2xl border bg-card/80 p-5 transition-colors",
                active
                  ? "border-foreground/25"
                  : "border-border/80 hover:border-foreground/15",
              )}
            >
              <Frame radius={11} />
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl",
                    active
                      ? "bg-foreground text-background shadow-[0_3px_0_rgba(0,0,0,.45)]"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Layers2 className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-hud text-lg leading-tight font-bold tracking-[0.06em] uppercase">
                    {profile.name}
                  </h2>
                  <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-muted-foreground">
                    {profile.description || "Your controller layout."}
                  </p>
                </div>
                {active && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-foreground px-1.5 py-0.5 font-hud text-[10px] font-bold tracking-[0.14em] text-background uppercase">
                    <Check className="size-3" strokeWidth={3} />
                    Active
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                <Stat
                  label="DZ"
                  value={`${Math.round(profile.leftDeadzone * 100)}/${Math.round(profile.rightDeadzone * 100)}%`}
                />
                <Stat label="Remaps" value={remaps} />
                {profile.swapSticks && <Stat label="Sticks" value="swapped" />}
                {(profile.invertLeftY || profile.invertRightY) && (
                  <Stat
                    label="Invert"
                    value={[
                      profile.invertLeftY && "L",
                      profile.invertRightY && "R",
                    ]
                      .filter(Boolean)
                      .join("+")}
                  />
                )}
              </div>

              <div className="mt-5 flex items-center gap-1.5 border-t border-border/60 pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(profile)}
                >
                  Edit profile
                </Button>
                {!active && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      playSound("switch");
                      void run(
                        () => activateProfile(profile.id),
                        "Profile activated.",
                      );
                    }}
                  >
                    Use
                  </Button>
                )}
                <span className="flex-1" />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Export ${profile.name}`}
                  title="Export profile"
                  disabled={busy}
                  onClick={() => {
                    setNotice("");
                    void run(async () => {
                      if (await exportProfile(profile))
                        setNotice(
                          desktop
                            ? "Profile exported."
                            : "Profile download started.",
                        );
                    });
                  }}
                >
                  <Download />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Duplicate ${profile.name}`}
                  title="Duplicate"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        saveProfile({
                          ...structuredClone(profile),
                          id: crypto.randomUUID(),
                          name: `${profile.name.slice(0, 40)} copy`,
                        }),
                      "Profile duplicated.",
                    )
                  }
                >
                  <Copy />
                </Button>
                {profile.id !== "default" && !active && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${profile.name}`}
                    title="Delete"
                    className="hover:text-destructive"
                    onClick={() => onDelete(profile)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </section>
          );
        })}

        <button
          type="button"
          data-sound=""
          onClick={onNew}
          className="group/frame relative flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-5 text-center transition-colors hover:border-foreground/30 hover:bg-card/40"
        >
          <Frame radius={11} />
          <span className="grid size-11 place-items-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-colors group-hover/frame:text-foreground">
            <Plus className="size-5" />
          </span>
          <span className="font-hud text-sm font-bold tracking-[0.12em] uppercase">
            New profile
          </span>
          <span className="text-xs text-muted-foreground">
            Starts from your active layout.
          </span>
        </button>
      </div>
    </div>
  );
}
