"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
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
import type { ActionResult } from "@/merchant/forms";
import { useDictionary } from "./dictionary-context";

type Props = { organizationId: string; who: string } & (
  | { kind: "member"; membershipId: string; role: string; roles: { value: string; label: string }[] }
  | { kind: "invitation"; invitationId: string }
);

/** The "…" menu on a team row. The table refreshes in place; a toast says what happened. */
export function TeamRowActions(props: Props) {
  const { t } = useDictionary();
  const copy = t.team;
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function run(action: () => Promise<ActionResult>, success: string) {
    startTransition(async () => {
      const result: ActionResult = await action().catch(() => ({ ok: false, error: "invalid" }));
      if (result.ok) toast.success(success);
      else toast.error(copy.errors[result.error as keyof typeof copy.errors] ?? copy.errors.invalid);
      setConfirming(false);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={copy.actionsFor(props.who)}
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
                <DropdownMenuSubTrigger>{copy.changeRole}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={props.role}
                    onValueChange={(role) =>
                      role !== props.role &&
                      run(() => changeMemberRole(props.organizationId, props.membershipId, role), copy.notices["role-changed"])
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
                {copy.remove}
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem
                onSelect={() => run(() => resendInvitation(props.organizationId, props.invitationId), copy.notices.resent)}
              >
                {copy.resend}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => run(() => revokeInvitation(props.organizationId, props.invitationId), copy.notices.revoked)}
              >
                {copy.revoke}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {props.kind === "member" ? (
        <AlertDialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{copy.removeTitle(props.who)}</AlertDialogTitle>
              <AlertDialogDescription>{copy.removeBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>{copy.cancel}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={pending}
                onClick={(event) => {
                  // Keep the dialog open, with a spinner, until the removal is done.
                  event.preventDefault();
                  run(() => removeMember(props.organizationId, props.membershipId), copy.notices.removed);
                }}
              >
                {pending ? <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin" /> : null}
                {copy.remove}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </>
  );
}
