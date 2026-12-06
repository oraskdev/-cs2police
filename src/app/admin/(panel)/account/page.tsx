import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { Card, PageHead } from "@/components/admin/ui";
import { ChangePasswordForm, RegenerateRecoveryCodes } from "@/components/admin/AuthForms";

export const metadata = { title: "Account security" };

export default async function AccountSecurityPage() {
  const a = await adminPage("admin.access");
  const left = (await db.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { recoveryCodeHashes: true } })).recoveryCodeHashes.length;
  return (
    <>
      <PageHead title="Account security" lead="Your own sign-in settings. Changes here are written to the audit log." />
      <div className="grid max-w-3xl gap-4">
        {a.user.passwordHash && <Card title="Password"><div className="max-w-md"><ChangePasswordForm /></div></Card>}
        <Card title="Two-factor recovery codes">
          <p className="mb-3 text-sm text-mute">Unused codes remaining: <span className="mono text-silver">{left}</span>. Use one in place of an authenticator code if you lose your device.</p>
          <RegenerateRecoveryCodes />
        </Card>
      </div>
    </>
  );
}
