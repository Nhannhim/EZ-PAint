"use client"

import { PaintApp } from "@/components/paint-app"

export default function Home() {
  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-[#d4d4d4]">
      <PaintApp />
    </main>
  )
}
