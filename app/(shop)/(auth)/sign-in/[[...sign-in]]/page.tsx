"use client";

import dynamic from "next/dynamic";

import { AuthOverlay } from "@/components/auth/AuthOverlay";
import { authAppearance } from "@/lib/auth-appearance";

const SignIn = dynamic(() => import("@clerk/nextjs").then((mod) => mod.SignIn));

export default function SignInPage() {
  return (
    <AuthOverlay>
      <SignIn appearance={authAppearance} signUpUrl="/sign-up" fallbackRedirectUrl="/" />
    </AuthOverlay>
  );
}
