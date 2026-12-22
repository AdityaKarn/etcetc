import { ActionForm, Submit } from "@/components/admin/forms";
import { PageHead, Panel } from "@/components/admin/ui";
import { changePassword } from "@/lib/admin/auth-actions";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Account" };
export default async function Account() {
  const staff = await requireStaff();
  return (
    <>
      <PageHead title="Account" />
      <Panel title="Change your password" note={`Signed in as ${staff.email}, ${staff.role}.`}>
        <ActionForm action={changePassword} className="max-w-sm space-y-4">
          <label className="block"><span className="font-semibold">New password</span><input className="field mt-1" type="password" name="password" autoComplete="new-password" minLength={12} required /></label>
          <label className="block"><span className="font-semibold">Once more</span><input className="field mt-1" type="password" name="again" autoComplete="new-password" required /></label>
          <Submit>Change password</Submit>
        </ActionForm>
      </Panel>
    </>
  );
}
