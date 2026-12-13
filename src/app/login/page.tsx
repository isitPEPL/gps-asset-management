import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { DEMO_ACCOUNTS, DEMO_MODE } from "@/lib/demo";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center border-t-4 border-brand-700 bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-2xl font-bold text-brand-700">OPTR</p>
          <p className="text-sm text-slate-500">GPS Asset Management System</p>
          <p className="mt-1 text-xs font-semibold tracking-wide text-ink-700">PT SMART Tbk</p>
        </div>
        <LoginForm />
        {DEMO_MODE && (
          <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50 p-4 text-xs text-slate-600">
            <p className="mb-2 font-semibold text-slate-800">Akun demo (password: demo12345)</p>
            <ul className="space-y-1">
              {Object.values(DEMO_ACCOUNTS).map((a) => (
                <li key={a.email}>
                  <span className="inline-block w-24 font-medium">{a.label}</span> {a.email}
                </li>
              ))}
              <li><span className="inline-block w-24 font-medium">Asisten lain</span> asisten.[kode estate]@demo.local, mis. asisten.tswe@</li>
              <li><span className="inline-block w-24 font-medium">KTU lain</span> ktu.[kode estate]@demo.local</li>
              <li><span className="inline-block w-24 font-medium">ROSIT lain</span> rosit.[region]@demo.local, mis. rosit.babel@, rosit.kalteng5@</li>
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
