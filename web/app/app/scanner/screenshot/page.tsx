"use client";

import { Scanner, ScannerPage } from "@/components/Check";

export default function ScreenshotRoute() {
  return (
    <ScannerPage>
      <Scanner initialMode="image" syncUrl />
    </ScannerPage>
  );
}
