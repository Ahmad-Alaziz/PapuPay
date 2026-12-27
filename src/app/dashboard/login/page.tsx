import { counterPath } from "@/merchant/counter";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MailCheck } from "lucide-react";
import { AuthFrame, AuthFrameFallback } from "@/components/dashboard/auth-frame";
import { Field, Notice, pickMessage } from "@/components/dashboard/form";
import { FormSubmit } from "@/components/dashboard/form-fields";
import { requestSignInLink, verifySignInCode } from "@/merchant/actions/auth";
import { pendingSignInEmail } from "@/merchant/auth/pending-email";
import { getCurrentUser } from "@/merchant/auth/session";
import { getDashboardDictionary } from "@/merchant/i18n";

const LoginPage = ({ searchParams }: PageProps<"/dashboard/login">) => {
  return (
    <Suspense fallback={<AuthFrameFallback />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
};

export default LoginPage;

const Login = async ({ searchParams }: Pick<PageProps<"/dashboard/login">, "searchParams">) => {
  const [{ locale, t }, query, pendingEmail] = await Promise.all([
    getDashboardDictionary(),
    searchParams,
    pendingSignInEmail(),
  ]);
  const next = counterPath(query.next);
  if (await getCurrentUser()) redirect(next ?? "/dashboard");
  const error = pickMessage(t.login.errors, query.error);
  const errorNotice = error ? (
    <div className="mt-6">
      <Notice tone="error">{error}</Notice>
    </div>
  ) : null;

  return (
    <AuthFrame
      locale={locale}
      languageLabel={t.shell.languageLabel}
      pendingLabel={t.shell.changingLanguage}
    >
      {query.sent && pendingEmail ? (
        <div>
          <MailCheck aria-hidden="true" className="size-10 text-papaya-ink" />
          <h1 className="mt-5 font-heading text-3xl font-extrabold tracking-[-0.03em]">
            {t.login.sentTitle}
          </h1>
          <p role="status" className="mt-3 leading-relaxed text-muted-foreground">
            {t.login.sentBody(pendingEmail)}
          </p>
          {errorNotice}
          <form action={verifySignInCode} className="mt-7 grid gap-5">
            {next && <input type="hidden" name="next" value={next} />}
            <Field
              id="code"
              name="code"
              label={t.login.codeLabel}
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              placeholder="000000"
              required
              autoFocus
              className="[&_input]:h-14 [&_input]:text-center [&_input]:font-mono [&_input]:text-2xl [&_input]:tracking-[0.4em]"
            />
            <FormSubmit className="w-full">{t.login.codeSubmit}</FormSubmit>
          </form>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-sm">
            <form action={requestSignInLink}>
              {next && <input type="hidden" name="next" value={next} />}
              <input type="hidden" name="email" value={pendingEmail} />
              <button
                type="submit"
                className="font-semibold text-leaf underline underline-offset-4"
              >
                {t.login.resend}
              </button>
            </form>
            <Link
              href={next ? `/dashboard/login?next=${encodeURIComponent(next)}` : "/dashboard/login"}
              className="font-semibold text-leaf underline underline-offset-4"
            >
              {t.login.tryAgain}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <h1 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">
            {t.login.title}
          </h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">{t.login.body}</p>
          {errorNotice}
          <form action={requestSignInLink} className="mt-7 grid gap-5">
            {next && <input type="hidden" name="next" value={next} />}
            <Field
              id="email"
              name="email"
              type="email"
              label={t.login.emailLabel}
              autoComplete="email"
              inputMode="email"
              defaultValue={pendingEmail ?? undefined}
              required
              autoFocus
            />
            <FormSubmit className="w-full">{t.login.submit}</FormSubmit>
          </form>
        </>
      )}
    </AuthFrame>
  );
};
