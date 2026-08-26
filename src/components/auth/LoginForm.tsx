"use client";

import { useActionState } from "react";

import { signIn, type LoginState } from "@/app/login/actions";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const initial: LoginState = { error: null };

export function LoginForm({
  next,
  notice,
}: {
  next: string;
  notice: string | null;
}) {
  const [state, formAction, pending] = useActionState(signIn, initial);

  return (
    <form
      action={formAction}
      className="rounded-sm border border-rule border-l-[3px] border-l-desk bg-card p-5"
    >
      <input type="hidden" name="next" value={next} />

      {notice && (
        <p className="mb-4 rounded-sm border border-stamp/40 bg-stamp/10 px-3 py-2 text-[13.5px] text-ink">
          {notice}
        </p>
      )}

      <div className="mb-[18px]">
        <label
          htmlFor="email"
          className="t-field mb-[7px]"
        >
          Email
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoFocus
        />
      </div>

      <div className="mb-[18px]">
        <label
          htmlFor="password"
          className="t-field mb-[7px]"
        >
          Password
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className={cn(
          "focus-desk w-full cursor-pointer rounded-sm bg-desk py-3 font-display text-[15px] font-semibold text-white transition-colors",
          "hover:bg-desk-deep",
          "disabled:pointer-events-none disabled:opacity-60",
        )}
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>

      {state.error && (
        <p className="t-stub mt-3 text-warn">
          {state.error}
        </p>
      )}
    </form>
  );
}
