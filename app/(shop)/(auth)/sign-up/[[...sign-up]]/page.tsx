"use client";

import dynamic from "next/dynamic";

import { AuthOverlay } from "@/components/auth/AuthOverlay";
import { authAppearance } from "@/lib/auth-appearance";

const SignUp = dynamic(() => import("@clerk/nextjs").then((mod) => mod.SignUp));

export default function SignUpPage() {
  return (
    <AuthOverlay>
      <SignUp appearance={authAppearance} signInUrl="/sign-in" fallbackRedirectUrl="/" />
    </AuthOverlay>
  );
}
