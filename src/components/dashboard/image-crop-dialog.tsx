"use client";

import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { LoaderCircle, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import type { DashboardDictionary } from "@/merchant/i18n/en";

// Below 1 the whole picture can fit inside the frame (a large or oddly shaped
// image needn't be cropped at all); the space around it is left empty.
const zoomRange = { min: 0.2, max: 3, step: 0.05 };

const loadImage = (src: string) => {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
};

/**
 * Draws the chosen area into an image no wider than `maxWidth`: a JPEG for
 * photos (transparent pixels become white) or a PNG that keeps transparency.
 * The area can reach past the picture's edges when zoomed out; that part
 * stays empty (transparent, or white in a JPEG).
 */
const cropToFile = async (
  src: string,
  area: Area,
  maxWidth: number,
  name: string,
  keepTransparency: boolean,
) => {
  const image = await loadImage(src);
  const scale = Math.min(1, maxWidth / area.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (!keepTransparency) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = "high";
  // Place the whole picture relative to the area, so any part outside it is simply left out.
  context.drawImage(
    image,
    -area.x * scale,
    -area.y * scale,
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );
  const [type, extension] = keepTransparency ? ["image/png", ".png"] : ["image/jpeg", ".jpg"];
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  return blob ? new File([blob], name.replace(/\.\w+$/, "") + extension, { type }) : null;
};

export interface ImageCropDialogProps {
  /** The picked file and an object URL for it; null keeps the dialog closed. */
  source: { file: File; url: string } | null;
  aspect: number;
  maxWidth: number;
  /** Saves a PNG that keeps transparent areas (logos), not a JPEG (photos). */
  keepTransparency?: boolean;
  labels: DashboardDictionary["venue"]["upload"];
  onCancel: () => void;
  onCropped: (file: File) => void;
}

/**
 * Lets the merchant drag and zoom a photo inside the shape guests will see,
 * then hands back the cropped image, ready to upload.
 */
export const ImageCropDialog = ({
  source,
  aspect,
  maxWidth,
  keepTransparency = false,
  labels,
  onCancel,
  onCropped,
}: ImageCropDialogProps) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [working, setWorking] = useState(false);

  const clampZoom = (value: number) => Math.min(zoomRange.max, Math.max(zoomRange.min, value));

  const confirm = async () => {
    if (!source || !area) return;
    setWorking(true);
    try {
      const file = await cropToFile(source.url, area, maxWidth, source.file.name, keepTransparency);
      if (file) onCropped(file);
    } finally {
      setWorking(false);
    }
  };

  return (
    <Dialog
      open={source !== null}
      onOpenChange={(open) => {
        if (!open && !working) onCancel();
      }}
    >
      <DialogContent
        className="gap-5 rounded-[1.75rem] bg-cream p-6 sm:max-w-xl"
        // Reset the position for each new photo.
        onOpenAutoFocus={() => {
          setCrop({ x: 0, y: 0 });
          setZoom(1);
        }}
      >
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-bold tracking-[-0.02em] text-leaf">
            {labels.cropTitle}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">{labels.cropBody}</DialogDescription>
        </DialogHeader>

        <div className="relative h-72 overflow-hidden rounded-2xl bg-leaf sm:h-80">
          {source ? (
            <Cropper
              image={source.url}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              minZoom={zoomRange.min}
              maxZoom={zoomRange.max}
              objectFit="cover"
              // Lets the picture shrink inside the frame and move freely when zoomed out.
              restrictPosition={false}
              showGrid
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
              style={{
                cropAreaStyle: { borderRadius: "1rem", border: "2px solid rgb(255 255 255 / 0.9)" },
              }}
            />
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setZoom((value) => clampZoom(value - 0.25))}
            aria-label={labels.zoomOut}
            className="grid size-9 shrink-0 place-items-center rounded-full text-leaf outline-none hover:bg-leaf/[0.07] focus-visible:outline-3 focus-visible:outline-leaf"
          >
            <ZoomOut aria-hidden="true" className="size-4.5" />
          </button>
          <Slider
            aria-label={labels.zoom}
            value={[zoom]}
            min={zoomRange.min}
            max={zoomRange.max}
            step={zoomRange.step}
            onValueChange={([value]) => setZoom(value)}
            className="flex-1"
          />
          <button
            type="button"
            onClick={() => setZoom((value) => clampZoom(value + 0.25))}
            aria-label={labels.zoomIn}
            className="grid size-9 shrink-0 place-items-center rounded-full text-leaf outline-none hover:bg-leaf/[0.07] focus-visible:outline-3 focus-visible:outline-leaf"
          >
            <ZoomIn aria-hidden="true" className="size-4.5" />
          </button>
        </div>

        <DialogFooter className="-mx-6 -mb-6 rounded-b-[1.75rem] bg-white/50 px-6 py-4">
          <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={working}>
            {labels.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={confirm}
            disabled={working || !area}
          >
            {working ? (
              <LoaderCircle data-icon="inline-start" aria-hidden="true" className="animate-spin" />
            ) : null}
            {labels.cropConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
