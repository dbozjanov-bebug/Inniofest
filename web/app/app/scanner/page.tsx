"use client";

import { Scanner, ScannerPage } from "@/components/Check";

export default function ScannerRoute() {
  return (
    <ScannerPage>
      <Scanner initialMode="text" syncUrl />
    </ScannerPage>
  );
}
