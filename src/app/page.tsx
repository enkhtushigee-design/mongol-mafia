"use client";

import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 gap-14">
      <div className="flex flex-col items-center gap-4 text-center fade-in-up">
        <div className="text-6xl">🎭</div>
        <h1 className="text-5xl font-black tracking-tight text-glow">МАФИ</h1>
        <p className="text-muted text-lg">Найзуудтайгаа тогло.</p>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-4 fade-in-up">
        <Link href="/create" className="btn-primary text-center text-lg">
          ТОГЛООМ ҮҮСГЭХ
        </Link>
        <Link href="/join" className="btn-secondary text-center text-lg">
          ТОГЛООМД НЭГДЭХ
        </Link>
      </div>

      <p className="text-muted-2 text-xs max-w-xs text-center leading-relaxed">
        Бүртгэл шаардлагагүй. Зөвхөн нэрээ оруулаад тоглоомоо эхлүүлээрэй — сервер өөрөө
        тоглоомын менежерээр ажиллана.
      </p>
    </main>
  );
}
