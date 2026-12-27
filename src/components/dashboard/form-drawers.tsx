"use client";

import { useState, useTransition, type ReactNode } from "react";
import {
  useForm,
  useWatch,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { createOrganization, createVenue } from "@/merchant/actions/admin";
import { inviteMember } from "@/merchant/actions/invitations";
import {
  invitationFormSchema,
  venueFormSchema,
  type VenueValues,
  merchantFormSchema,
  type ActionResult,
  type InvitationValues,
  type MerchantValues,
} from "@/merchant/forms";
import { dashboardLocaleNames, dashboardLocales } from "@/merchant/i18n/config";
import { useDictionary } from "./dictionary-context";
import { SelectField, SubmitButton, TextField } from "./form-fields";

const languageOptions = dashboardLocales.map((code) => ({
  value: code,
  label: dashboardLocaleNames[code],
}));

interface FormDrawerProps<T extends FieldValues> {
  trigger: ReactNode;
  title: string;
  description?: string;
  form: UseFormReturn<T>;
  submitLabel: string;
  messages: Record<string, string>;
  successMessage: string;
  save: (values: T) => Promise<ActionResult>;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A form in a drawer from the right. Success closes it; errors stay with their field. */
const FormDrawer = <T extends FieldValues>({
  trigger,
  title,
  description,
  form,
  submitLabel,
  messages,
  successMessage,
  save,
  children,
  open,
  onOpenChange,
}: FormDrawerProps<T>) => {
  const [pending, startTransition] = useTransition();

  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result: ActionResult = await save(values).catch(() => ({
        ok: false,
        error: "invalid",
      }));
      if (result.ok) {
        toast.success(successMessage);
        form.reset();
        onOpenChange(false);
        return;
      }
      if (result.field && result.field in form.getValues()) {
        form.setError(result.field as Path<T>, { message: result.error }, { shouldFocus: true });
      } else {
        toast.error(messages[result.error] ?? messages.invalid);
      }
    }),
  );

  return (
    <Sheet open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="right"
        className="gap-0 bg-cream data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
      >
        <SheetHeader className="border-b border-border px-6 py-5">
          <SheetTitle className="font-heading text-2xl font-bold tracking-[-0.02em] text-leaf">
            {title}
          </SheetTitle>
          {description ? (
            <SheetDescription className="leading-relaxed">{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-1 flex-col overflow-y-auto">
          <fieldset disabled={pending} className="grid gap-5 px-6 py-6">
            {children}
          </fieldset>
          <div className="mt-auto border-t border-border px-6 py-4">
            <SubmitButton pending={pending} className="w-full">
              {submitLabel}
            </SubmitButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
};

export const AddMerchantDrawer = () => {
  const { t } = useDictionary();
  const copy = t.admin;
  const [open, setOpen] = useState(false);
  const form = useForm<MerchantValues>({
    resolver: zodResolver(merchantFormSchema),
    defaultValues: { organizationName: "", ownerEmail: "", locale: "pl" },
    mode: "onTouched",
  });

  return (
    <FormDrawer
      open={open}
      onOpenChange={setOpen}
      form={form}
      title={copy.createTitle}
      description={copy.createBody}
      submitLabel={copy.submit}
      messages={copy.errors}
      successMessage={copy.notices.created}
      save={createOrganization}
      trigger={
        <Button size="lg" variant="primary">
          <Plus data-icon="inline-start" aria-hidden="true" />
          {copy.add}
        </Button>
      }
    >
      <TextField
        control={form.control}
        name="organizationName"
        label={copy.merchantName}
        description={copy.merchantHint}
        messages={copy.errors}
        maxLength={80}
        autoFocus
      />
      <TextField
        control={form.control}
        name="ownerEmail"
        type="email"
        label={copy.ownerEmail}
        messages={copy.errors}
        autoComplete="off"
      />
      <SelectField
        control={form.control}
        name="locale"
        label={copy.ownerLanguage}
        options={languageOptions}
      />
    </FormDrawer>
  );
};

export const AddVenueDrawer = ({ organizationId }: { organizationId: string }) => {
  const { t } = useDictionary();
  const [open, setOpen] = useState(false);
  const form = useForm<VenueValues>({
    resolver: zodResolver(venueFormSchema),
    defaultValues: { name: "" },
    mode: "onTouched",
  });
  return (
    <FormDrawer
      open={open}
      onOpenChange={setOpen}
      form={form}
      title={t.home.addVenue}
      description={t.home.addVenueHint}
      submitLabel={t.home.addVenue}
      messages={t.venue.branding.errors}
      successMessage={t.home.venueAdded}
      save={(values) => createVenue(organizationId, values)}
      trigger={
        <Button size="lg" variant="primary">
          <Plus data-icon="inline-start" aria-hidden="true" />
          {t.home.addVenue}
        </Button>
      }
    >
      <TextField
        control={form.control}
        name="name"
        label={t.venue.branding.nameLabel}
        messages={t.venue.branding.errors}
        autoComplete="off"
        autoFocus
      />
    </FormDrawer>
  );
};

export interface InviteMemberDrawerProps {
  venues: { value: string; label: string }[];
  organizationId: string;
  roles: { value: InvitationValues["role"]; label: string }[];
  roleHelp: { role: string; body: string }[];
  defaultLocale: InvitationValues["locale"];
}

export const InviteMemberDrawer = ({
  organizationId,
  roles,
  venues,
  roleHelp,
  defaultLocale,
}: InviteMemberDrawerProps) => {
  const { t } = useDictionary();
  const copy = t.team;
  const [open, setOpen] = useState(false);
  const form = useForm<InvitationValues>({
    resolver: zodResolver(invitationFormSchema),
    defaultValues: {
      email: "",
      role: roles.at(-1)?.value ?? "STAFF",
      venueId: venues[0]?.value ?? "all",
      locale: defaultLocale,
    },
    mode: "onTouched",
  });
  const role = useWatch({ control: form.control, name: "role" });

  return (
    <FormDrawer
      open={open}
      onOpenChange={setOpen}
      form={form}
      title={copy.inviteTitle}
      description={copy.inviteBody}
      submitLabel={copy.inviteSubmit}
      messages={copy.errors}
      successMessage={copy.notices.invited}
      save={(values) =>
        inviteMember(organizationId, {
          ...values,
          venueId: values.role === "OWNER" ? "all" : values.venueId,
        })
      }
      trigger={
        <Button size="lg" variant="primary">
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          {copy.inviteTitle}
        </Button>
      }
    >
      <TextField
        control={form.control}
        name="email"
        type="email"
        label={copy.emailLabel}
        messages={copy.errors}
        autoComplete="off"
        autoFocus
      />
      <SelectField control={form.control} name="role" label={copy.columns.role} options={roles} />
      {role !== "OWNER" && (
        <SelectField
          control={form.control}
          name="venueId"
          label={copy.accessLabel}
          options={[...venues, { value: "all", label: copy.allVenues }]}
        />
      )}
      <p className="text-sm text-muted-foreground">{copy.accessHint}</p>
      <ul className="grid gap-1.5 rounded-2xl bg-muted/60 p-4 text-sm leading-relaxed text-muted-foreground">
        {roleHelp.map(({ role, body }) => (
          <li key={role}>
            <span className="font-semibold text-leaf">{role}:</span> {body}
          </li>
        ))}
      </ul>
      <SelectField
        control={form.control}
        name="locale"
        label={copy.languageLabel}
        options={languageOptions}
      />
    </FormDrawer>
  );
};
