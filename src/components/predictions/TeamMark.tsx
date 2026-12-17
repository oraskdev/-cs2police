"use client";
import { useState } from "react";

/** Reserve the logo box even when a tournament provides no usable image. */
export function TeamMark({
  image,
  name,
  featured = false,
}: {
  image: string | null;
  name: string;
  featured?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const size = featured ? 70 : 36;
  return image && !failed ? (
    <img
      alt=""
      width={size}
      height={size}
      loading={featured ? "eager" : "lazy"}
      referrerPolicy="no-referrer"
      className="h-full w-full object-contain"
      src={image}
      onError={() => setFailed(true)}
    />
  ) : (
    <span aria-hidden="true" className="display grid h-full w-full place-items-center font-bold">
      {Array.from(name).slice(0, 2).join("").toUpperCase()}
    </span>
  );
}
