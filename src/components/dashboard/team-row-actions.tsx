"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, MoreHorizontal, Send } from "lucide-react";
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
import { changeMemberRole, changeMemberVenue, removeMember } from "@/merchant/actions/team";
import type { ActionResult } from "@/merchant/forms";
import { useDictionary } from "./dictionary-context";

type Props = { organizationId: string; who: string } & (
  | {
      kind: "member";
      membershipId: string;
      venueId: string | null;
      venues: { value: string; label: string }[];
      role: string;
      roles: { value: string; label: string }[];
    }
  | { kind: "invitation"; invitationId: string }
);

/** The "…" menu on a team row. The table refreshes in place; a toast says what happened. */
export const TeamRowActions = (props: Props) => {
  const { t } = useDictionary();
  const copy = t.team;
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const run = (action: () => Promise<ActionResult>, success: string) => {
    startTransition(async () => {
      const result: ActionResult = await action().catch(() => ({ ok: false, error: "invalid" }));
      if (result.ok) toast.success(success);
      else
        toast.error(copy.errors[result.error as keyof typeof copy.errors] ?? copy.errors.invalid);
      setConfirming(false);
    });
  };

  const resend = () =>
    props.kind === "invitation" &&
    run(() => resendInvitation(props.organizationId, props.invitationId), copy.notices.resent);

  return (
    <div className="flex items-center justify-end gap-1">
      {/* Resending is the usual fix for a lost or expired invitation, so it's not hidden in the menu. */}
      {props.kind === "invitation" ? (
        <button
          type="button"
          onClick={resend}
          disabled={pending}
          className="hidden h-8 items-center gap-1.5 rounded-full border border-leaf/20 px-3 text-xs font-semibold text-leaf outline-none hover:border-leaf hover:bg-leaf/5 focus-visible:outline-3 focus-visible:outline-leaf disabled:opacity-50 sm:inline-flex"
        >
          <Send aria-hidden="true" className="size-3.5" />
          {copy.resendShort}
          <span className="sr-only">: {props.who}</span>
        </button>
      ) : null}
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
                      run(
                        () => changeMemberRole(props.organizationId, props.membershipId, role),
                        copy.notices["role-changed"],
                      )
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
              {props.role !== "OWNER" && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>{copy.accessLabel}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={props.venueId ?? "all"}
                      onValueChange={(value) =>
                        run(
                          () =>
                            changeMemberVenue(
                              props.organizationId,
                              props.membershipId,
                              value === "all" ? null : value,
                            ),
                          copy.accessUpdated,
                        )
                      }
                    >
                      {[...props.venues, { value: "all", label: copy.allVenues }].map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                {copy.remove}
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onSelect={resend}>{copy.resend}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() =>
                  run(
                    () => revokeInvitation(props.organizationId, props.invitationId),
                    copy.notices.revoked,
                  )
                }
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
                  run(
                    () => removeMember(props.organizationId, props.membershipId),
                    copy.notices.removed,
                  );
                }}
              >
                {pending ? (
                  <LoaderCircle
                    data-icon="inline-start"
                    aria-hidden="true"
                    className="animate-spin"
                  />
                ) : null}
                {copy.remove}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
};
