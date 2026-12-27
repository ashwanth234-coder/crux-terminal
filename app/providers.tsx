"use client";

import { Suspense, type ReactNode } from "react";
import { Web3Provider } from "@/providers/Web3Provider";
import { FarcasterProvider } from "@/providers/FarcasterProvider";
import { PrivyProvider } from "@/providers/PrivyProvider";
import { I18nProvider } from "@/providers/I18nProvider";
import { BottomTabs } from "@/components/site/BottomTabs";
import { ReferralCapture } from "@/components/referral/ReferralCapture";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <PrivyProvider>
        <Web3Provider>
          <FarcasterProvider>
            <ReferralCapture />
            {children}
            <Suspense fallback={null}>
              <BottomTabs />
            </Suspense>
          </FarcasterProvider>
        </Web3Provider>
      </PrivyProvider>
    </I18nProvider>
  );
}
