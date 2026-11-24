import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { getSession } from "@/server/session";

import { LoginForm } from "../_components/login-form";

export const metadata: Metadata = {
  title: `Login | ${APP_CONFIG.name}`,
};

export default async function LoginPage() {
  if (await getSession()) redirect("/dashboard/overview");

  return (
    <>
      <div className="mx-auto flex w-full flex-col justify-center space-y-8 sm:w-[350px]">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-medium">Login to your account</h1>
          <p className="text-muted-foreground text-sm">Accounts are created by your administrator.</p>
        </div>
        <LoginForm />
      </div>

      <div className="absolute bottom-5 flex w-full px-10">
        <div className="text-sm">{APP_CONFIG.copyright}</div>
      </div>
    </>
  );
}
