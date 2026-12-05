"use client";

import { Scanner, ScannerPage } from "@/components/Check";

export default function LinkRoute() {
  return (
    <ScannerPage>
      <Scanner initialMode="link" syncUrl />
    </ScannerPage>
  );
}
