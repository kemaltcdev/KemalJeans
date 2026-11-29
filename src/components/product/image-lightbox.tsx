"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { IconArrow, IconBack, IconClose } from "@/components/icons";
import { outsidePhoto } from "./lightbox-hit";

export type LightboxPhoto = { src: string; alt: string };

/** Full-screen viewer for product photos: arrows, keyboard, swipe, Esc or tap outside to close. */
export function ImageLightbox({
  photos,
  index,
  onIndex,
  onClose,
}: {
  photos: LightboxPhoto[];
  /** The photo shown, or null when closed. */
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const open = index !== null;
  const count = photos.length;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const go = (step: number) => index !== null && count > 1 && onIndex((index + step + count) % count);

  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, count]);

  const photo = index !== null ? photos[index] : null;

  return (
    <dialog
      ref={ref}
      aria-label="Fotografija proizvoda"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-paper p-0 text-ink backdrop:bg-paper"
    >
      {photo && (
        <div
          className="relative h-full w-full"
          onClick={(e) => {
            // Tap on the paper around the photo closes; taps on the photo or the buttons do not.
            if ((e.target as HTMLElement).closest("button")) return;
            const img = e.currentTarget.querySelector("img");
            if (img && outsidePhoto(img.getBoundingClientRect(), { width: img.naturalWidth, height: img.naturalHeight }, e.clientX, e.clientY)) onClose();
          }}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
        >
          <Image key={photo.src} src={photo.src} alt={photo.alt} fill sizes="100vw" quality={85} priority className="object-contain" />
          <div className="absolute top-0 right-0 left-0 flex items-center justify-between p-3 md:p-5">
            {count > 1 ? (
              <span className="num glass px-3 py-2 text-meta-sm">
                {(index ?? 0) + 1} / {count}
              </span>
            ) : (
              <span />
            )}
            <button type="button" aria-label="Zatvori" onClick={onClose} className="glass inline-grid size-11 place-items-center">
              <IconClose size={20} />
            </button>
          </div>
          {count > 1 && (
            <>
              <button
                type="button"
                aria-label="Prethodna fotografija"
                onClick={() => go(-1)}
                className="glass absolute top-1/2 left-3 hidden size-12 -translate-y-1/2 place-items-center md:grid"
              >
                <IconBack size={18} />
              </button>
              <button
                type="button"
                aria-label="Sljedeća fotografija"
                onClick={() => go(1)}
                className="glass absolute top-1/2 right-3 hidden size-12 -translate-y-1/2 place-items-center md:grid"
              >
                <IconArrow size={18} />
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
