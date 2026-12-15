"use client";

import Image from "next/image";
import Link from "next/link";
import { HomeSearch } from "./HomeSearch";

export function HeroSection() {
  return (
    <section className="bg-white">
      {/* ── Announcement strip ───────────────────────── */}
      <div className="border-b border-cloud">
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-16 py-2.5 flex items-center justify-center gap-3 flex-wrap">
          <p className="text-center text-[0.7rem] sm:text-[0.72rem] font-sans font-normal tracking-[0.16em] sm:tracking-[0.22em] uppercase text-carbon">
            Made to order&nbsp;&nbsp;|&nbsp;&nbsp;Crafted within 7–10 days
          </p>
          <HomeSearch />
        </div>
      </div>

      {/* ── Display heading ──────────────────────────── */}
      <div className="max-w-screen-xl mx-auto px-6 lg:px-16 pt-10 sm:pt-14 lg:pt-16 pb-8 sm:pb-10 text-center">
        <h1 className="font-display font-light leading-[1.1] sm:leading-[1.05] tracking-[-0.01em] text-balance text-[clamp(2.1rem,7.5vw,7.5rem)] text-jet whitespace-nowrap sm:whitespace-normal">
          Timeless{" "}
          <span className="italic text-pearl">Silver.</span>
          {/* Forced break at every size so the heading is always two lines. */}
          <br />
          Modern Expression.
        </h1>
        <Link
          href="/collections"
          className="mt-7 sm:mt-9 inline-block font-sans text-[0.68rem] sm:text-[0.72rem] font-medium tracking-[0.22em] uppercase text-jet border-b border-jet/30 pb-1.5 hover:border-jet transition-colors duration-200"
        >
          Explore the collection
        </Link>
      </div>

      {/* ── Hero image / video container ─────────────── */}
      <div className="max-w-screen-xl mx-auto px-6 lg:px-16 pb-0">
        {/* Phones: the box takes the image's own shape (2472x1366), so nothing is cropped and both
            baked-in captions show in full. From sm up the height rule is the one it always had. */}
        <div className="relative overflow-hidden rounded-2xl bg-pewter aspect-[2472/1366] sm:aspect-auto sm:h-[clamp(340px,55vw,700px)]">
          {/* LCP element: preloaded and resized (was a source-less video's 228 KB PNG poster). */}
          <Image
            src="/images/Hero-bg.png"
            alt="A woman wearing EYRA 925 sterling silver rings. Inspired by timeless artistry and crafted to become a part of your everyday identity."
            fill
            preload
            sizes="(min-width: 1280px) 1152px, (min-width: 1024px) calc(100vw - 128px), calc(100vw - 48px)"
            className="object-cover object-top"
          />

          {/* Dark gradient overlay, bottom only, preserves image */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

          {/*
            No live caption overlay here on purpose: /images/Hero-bg.png
            already has both captions (plus their connector-line/dot
            treatment) composited into the image itself. This component used
            to ALSO render its own live DOM captions in roughly the same
            spots, which duplicated the image's baked-in text. On desktop the
            two happened to nearly coincide, so it read as a slightly bold
            single caption and went unnoticed; on mobile object-cover crops
            the same 2472x1366 source to a much narrower window, and the
            live captions' relative positions no longer lined up with where
            the baked-in ones actually landed, so mobile showed two
            different, overlapping texts. Removing the live duplicate is the
            fix, not repositioning it, since the image's own text is the
            "real" caption. If this poster is ever swapped for a real video
            with no baked-in text, captions will need to be reintroduced as
            live DOM elements again at that point.
          */}
        </div>
      </div>
    </section>
  );
}
