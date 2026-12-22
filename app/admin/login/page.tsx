import { ActionForm, Submit } from "@/components/admin/forms";
import { Wordmark } from "@/components/wordmark";
import { signIn } from "@/lib/admin/auth-actions";

export const metadata = { title: "Sign in" };
export default function Login() {
  return (
    <main className="mx-auto max-w-sm px-5 pt-[14vh]">
      <h1 className="text-4xl"><Wordmark /></h1>
      <p className="mt-2 text-grey">Sign in to look after the club.</p>
      <ActionForm action={signIn} className="mt-8 space-y-4">
        <label className="block"><span className="font-semibold">Email</span><input className="field mt-1" name="email" type="email" autoComplete="username" required /></label>
        <label className="block"><span className="font-semibold">Password</span><input className="field mt-1" name="password" type="password" autoComplete="current-password" required /></label>
        <Submit className="w-full">Sign in</Submit>
      </ActionForm>
    </main>
  );
}
