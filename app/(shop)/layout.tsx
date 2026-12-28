import { ClerkProvider } from "@clerk/nextjs";
import { AppShell } from "@/components/layout/AppShell";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { CartSyncBanner } from "@/components/layout/CartSyncBanner";
import { HeroSection } from "@/components/home/HeroSection";
import { storeConfig } from "@/config/storeConfig";

// Public shell only. Clerk reads the session in the browser and protected
// server routes resolve their own customer on demand.
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      localization={{
        signIn: {
          start: {
            title: "Sign in to continue",
            subtitle: "Your cart and wishlist stay right where you left them.",
          },
        },
        signUp: {
          start: {
            title: "Create your account",
            subtitle: "Track orders, use wallet credit and save your wishlist.",
          },
        },
        // Deleting here removes the login only. Say so, and where to ask for more.
        userProfile: {
          deletePage: {
            messageLine1: "Deleting your account removes your EYRA login.",
            messageLine2: `Your past orders are kept for tax records. To erase your personal details, or to use your wallet credit first, email ${storeConfig.contact.adminEmail} from your account address. We reply within ${storeConfig.policy.grievanceResolutionDays} days.`,
          },
        },
      }}
    >
      <AppShell
        navbar={<Navbar />}
        footer={<Footer />}
        cartSyncBanner={<CartSyncBanner />}
        authBackdrop={<HeroSection />}
      >
        {children}
      </AppShell>
    </ClerkProvider>
  );
}
