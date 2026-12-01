import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}

/** What a list shows when it has nothing in it yet: what this is, and what to do first. */
export const EmptyState = ({ icon: Icon, title, body, action }: EmptyStateProps) => {
  return (
    <div className="grid justify-items-center gap-3 rounded-[1.5rem] border border-dashed border-border bg-card/60 px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-muted text-papaya-ink">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <h2 className="font-heading text-xl font-bold tracking-[-0.02em]">{title}</h2>
      <p className="max-w-md leading-relaxed text-muted-foreground">{body}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
};
