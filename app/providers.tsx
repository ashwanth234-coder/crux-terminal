"use client";

import type { ReactNode } from "react";
import { Web3Provider } from "@/providers/Web3Provider";
import { FarcasterProvider } from "@/providers/FarcasterProvider";
import { PrivyProvider } from "@/providers/PrivyProvider";
import { I18nProvider } from "@/providers/I18nProvider";
import { ReferralCapture } from "@/components/referral/ReferralCapture";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <PrivyProvider>
        <Web3Provider>
          <FarcasterProvider>
            <ReferralCapture />
            {children}
          </FarcasterProvider>
        </Web3Provider>
      </PrivyProvider>
    </I18nProvider>
  );
}
