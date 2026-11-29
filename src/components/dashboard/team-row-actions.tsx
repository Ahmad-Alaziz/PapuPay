"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, MoreHorizontal } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resendInvitation, revokeInvitation } from "@/merchant/actions/invitations";
import { changeMemberRole, removeMember } from "@/merchant/actions/team";

export type TeamRowLabels = {
  actionsFor: string;
  changeRole: string;
  remove: string;
  removeTitle: string;
  removeBody: string;
  cancel: string;
  resend: string;
  revoke: string;
};

type Props = {
  organizationId: string;
  labels: TeamRowLabels;
} & (
  | { kind: "member"; membershipId: string; role: string; roles: { value: string; label: string }[] }
  | { kind: "invitation"; invitationId: string }
);

/** The "…" menu on a team row. Each choice calls a server action, which redirects back with the result. */
export function TeamRowActions(props: Props) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function run(action: (form: FormData) => Promise<void>, fields: Record<string, string>) {
    const form = new FormData();
    form.set("organizationId", props.organizationId);
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    startTransition(() => action(form));
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={props.labels.actionsFor}
          disabled={pending}
          className="inline-grid size-9 place-items-center rounded-full text-leaf/70 outline-none hover:bg-leaf/[0.07] hover:text-leaf focus-visible:outline-3 focus-visible:outline-leaf data-[state=open]:bg-leaf/10"
        >
          {pending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <MoreHorizontal aria-hidden="true" className="size-4.5" />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {props.kind === "member" ? (
            <>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>{props.labels.changeRole}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={props.role}
                    onValueChange={(role) =>
                      role !== props.role && run(changeMemberRole, { membershipId: props.membershipId, role })
                    }
                  >
                    {props.roles.map((role) => (
                      <DropdownMenuRadioItem key={role.value} value={role.value}>
                        {role.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                {props.labels.remove}
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onSelect={() => run(resendInvitation, { invitationId: props.invitationId })}>
                {props.labels.resend}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => run(revokeInvitation, { invitationId: props.invitationId })}
              >
                {props.labels.revoke}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {props.kind === "member" ? (
        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{props.labels.removeTitle}</AlertDialogTitle>
              <AlertDialogDescription>{props.labels.removeBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{props.labels.cancel}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => run(removeMember, { membershipId: props.membershipId })}
              >
                {props.labels.remove}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </>
  );
}
